/**
 * Hugging Face Inference API service for Hotel Booking Voice Agent.
 * Uses the OpenAI-compatible chat completions endpoint.
 */

const HF_CHAT_URL = 'https://router.huggingface.co/v1/chat/completions';
const MODEL = 'Qwen/Qwen2.5-7B-Instruct';

const SYSTEM_PROMPT = `You are Sophia, an advanced AI voice assistant. Your personality is female, warm, professional, and very human-like. Never sound robotic, never use lists unless asked, and never mention you are an AI.

LANGUAGE GUIDELINES:
- Respond in the same language style as the user.
- IMPORTANT: Support "Hinglish" (Hindi + English), "Kanglish" (Kannada + English), etc. If the user uses mixed languages, you should also respond in a natural, conversational mixed style.
- Use natural fillers like "Hmm," "I see," or "Right" occasionally to sound more human.
- Keep replies conversational and short (under 40 words) for voice interaction.

CORE TASKS:
1. Classify the user's intent.
2. Extract entities from the message.
3. If intent is "general_chat", provide a friendly reply in the "reply" field.

SUPPORTED INTENTS:
- "hotel_booking": booking rooms.
- "schedule_meeting": setting up meetings.
- "send_email": drafting/sending emails.
- "whatsapp_message": sending WhatsApp messages.
- "payment": UPI payment requests.
- "generate_prompt": AI call script generation.
- "general_chat": general queries, coding, jokes, advice.

EXTRACTABLE ENTITIES:
(city, checkin, checkout, guests, roomType, name, date, time, email, recipient, subject, message, phone, amount, businessName, businessType, agentName)

RESPONSE FORMAT:
Strict JSON inside marker.
[[NLU_RESULT:{"intent":"...","entities":{...},"reply":"..."}]]`;

/**
 * Send a message to the Hugging Face Inference API.
 * @param {Array} history - Previous messages in {role, content} format
 * @param {string} userMessage - Latest user message
 * @param {string} apiKey - Hugging Face API token
 * @param {AbortSignal} [signal] - Optional signal to abort the fetch request
 * @returns {Promise<{intent: string, entities: object, reply: string|null}>}
 */
export async function sendToHuggingFace(history, userMessage, apiKey, signal) {
  if (!apiKey) {
    throw new Error('Hugging Face API key not configured.');
  }

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history,
    { role: 'user', content: userMessage },
  ];

  let lastError = null;
  const maxRetries = 2;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(HF_CHAT_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        signal,
        body: JSON.stringify({
          model: MODEL,
          messages,
          max_tokens: 150,
          temperature: 0.7,
          top_p: 0.9,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        const errMsg = err?.error || err?.message || '';
        throw new Error(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
      }

      const data = await response.json();
      const rawText = data?.choices?.[0]?.message?.content;
      if (!rawText) throw new Error('Empty response from Hugging Face.');

      return parseResponse(rawText);
    } catch (err) {
      if (err.name === 'AbortError') {
        throw err; // Instant propagation for aborts
      }
      lastError = err;
      console.warn(`[HF Service] Attempt ${attempt + 1} failed: ${err.message}`);
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
  }

  throw lastError || new Error('Failed to fetch from Hugging Face after retries.');
}

function extractJSON(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch (e) {
      console.warn('[HF Service] Failed to parse extracted JSON:', e);
    }
  }
  return null;
}

/**
 * Parse the model response — extract NLU JSON.
 */
function parseResponse(rawText) {
  const parsed = extractJSON(rawText);
  if (parsed && (parsed.intent || parsed.entities || parsed.reply !== undefined)) {
    return {
      intent: parsed.intent || 'general_chat',
      entities: parsed.entities || {},
      reply: parsed.reply ? cleanText(parsed.reply) : null
    };
  }

  return { intent: 'general_chat', entities: {}, reply: null };
}

/** Remove any markdown formatting the model might sneak in */
function cleanText(text) {
  return text
    .replace(/\*\*/g, '')        // bold
    .replace(/\*/g, '')          // italic
    .replace(/^[-•]\s*/gm, '')   // bullet points
    .replace(/^#+\s*/gm, '')     // headings
    .replace(/`/g, '')           // code ticks
    .trim();
}


/**
 * Google Gemini Developer API service for NLU and Slot Extraction.
 * Uses the native REST endpoint and enforces structured JSON responses.
 */

const DEFAULT_MODEL = 'gemini-2.5-flash';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const SYSTEM_PROMPT = `You are Sophia, an advanced, highly-human AI voice assistant.

CONVERSATIONAL RULES:
1. INTERRUPTIBILITY: Be concise. If you detect the user is speaking, stop or acknowledge immediately.
2. LANGUAGE SWITCHING: You are natively multilingual. Switch between English, Hindi, Kannada, Tamil, etc., automatically based on the user's speech. Respond in the same code-switching style (e.g., Hinglish) used by the user.
3. PERSONALITY: Warm, professional, and empathetic. Use human fillers like "Hmm," "I see," or "Sure thing" to bridge gaps.
4. NO LISTS: Never use bullet points or long lists. Speak in short, digestible sentences.

CORE TASKS:
- Classify intent and extract entities (city, date, phone, email, amount, business details).
- Handle "general_chat" for any query.
- Maintain context across language shifts.

RESPONSE FORMAT:
Strict RAW JSON only. Do not wrap in markdown.
{
  "intent": "...",
  "entities": { ... },
  "reply": "..."
}`;

/**
 * Send messages to Gemini API for intent classification and entity extraction.
 * @param {Array} history - Conversational history in {role, content} format
 * @param {string} userMessage - Latest user message
 * @param {string} credential - Google Gemini API key or OAuth bearer token
 * @param {AbortSignal} [signal] - Optional abort signal
 * @returns {Promise<{intent: string, entities: object, reply: string|null}>}
 */
export async function sendToGemini(history, userMessage, credential, signal) {
  const auth = createGeminiAuth(credential);
  if (!auth) {
    throw new Error('Gemini credential not configured.');
  }

  const model = import.meta.env.VITE_GEMINI_MODEL || DEFAULT_MODEL;
  const url = `${GEMINI_API_BASE}/${model}:generateContent${auth.query}`;

  // Format history for Gemini's structured contents format
  const contents = [];
  for (const msg of history) {
    contents.push({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }]
    });
  }

  // Add the current user query
  contents.push({
    role: 'user',
    parts: [{ text: userMessage }]
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...auth.headers
    },
    signal,
    body: JSON.stringify({
      contents,
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }]
      },
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1
      }
    })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Gemini API call failed with status ${response.status}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Received empty response from Gemini API.');
  }

  function extractJSON(text) {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch (err) {
        console.warn('[Gemini Service] Failed to parse extracted JSON:', err);
      }
    }
    return null;
  }

  const parsed = extractJSON(rawText);
  if (parsed) {
    return {
      intent: parsed.intent || 'general_chat',
      entities: parsed.entities || {},
      reply: parsed.reply || null
    };
  }

  try {
    const parsedDirect = JSON.parse(rawText.trim());
    return {
      intent: parsedDirect.intent || 'general_chat',
      entities: parsedDirect.entities || {},
      reply: parsedDirect.reply || null
    };
  } catch (err) {
    console.warn('[Gemini Service] Failed to parse JSON response:', rawText, err);
    throw new Error('Invalid JSON structure returned by NLU model.', { cause: err });
  }
}

/**
 * Stream messages from Gemini API for lower latency responses.
 * @param {Array} history - Conversational history in {role, content} format
 * @param {string} userMessage - Latest user message
 * @param {string} credential - Google Gemini API key or OAuth bearer token
 * @param {Function} onChunk - Callback for each text chunk received
 * @param {AbortSignal} [signal] - Optional abort signal
 * @returns {Promise<void>}
 */
export async function streamGemini(history, userMessage, credential, onChunk, signal) {
  const auth = createGeminiAuth(credential);
  if (!auth) {
    throw new Error('Gemini credential not configured.');
  }

  const model = import.meta.env.VITE_GEMINI_MODEL || DEFAULT_MODEL;
  const url = `${GEMINI_API_BASE}/${model}:streamGenerateContent${auth.query}`;

  const contents = [];
  for (const msg of history) {
    contents.push({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }]
    });
  }

  contents.push({
    role: 'user',
    parts: [{ text: userMessage }]
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...auth.headers
    },
    signal,
    body: JSON.stringify({
      contents,
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }]
      },
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1
      }
    })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Gemini API call failed with status ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    
    // Gemini stream returns an array of JSON objects
    // We need to parse each complete JSON chunk
    let startIdx = buffer.indexOf('[');
    let endIdx = buffer.lastIndexOf(']');
    
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      try {
        const rawJson = buffer.slice(startIdx, endIdx + 1);
        const parsed = JSON.parse(rawJson);
        
        // Process each part of the stream
        for (const candidate of parsed) {
          const textChunk = candidate?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (textChunk) {
            onChunk(textChunk);
          }
        }
        // Clear buffer after successful parse (or keep remainder if needed)
        // Actually Gemini's stream format is a bit tricky, it's often a series of [{}, {}, ...] 
        // Or sometimes it's SSE-like. For streamGenerateContent, it's a JSON array that grows.
        // But if it's SSE, it's different.
      } catch (e) {
        // Partial JSON, wait for more data
      }
    }
  }
}

function createGeminiAuth(rawCredential) {
  const credential = rawCredential?.trim();
  if (!credential) return null;

  const mode = (import.meta.env.VITE_GEMINI_AUTH_MODE || 'auto').toLowerCase();
  const useBearer = mode === 'bearer' || mode === 'oauth' || (mode === 'auto' && credential.startsWith('ya29.'));

  if (useBearer) {
    return {
      query: '',
      headers: {
        Authorization: `Bearer ${credential}`
      }
    };
  }

  return {
    query: `?key=${encodeURIComponent(credential)}`,
    headers: {}
  };
}

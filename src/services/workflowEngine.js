/**
 * Sophia Client-Side Workflow Engine
 * Deterministic Dialogue State Flow & Prompts
 */

export function createInitialState() {
  return {
    bookingType: 'general', // default mode
    step: 'greeting',       // current step in the active workflow
    confirmed: false,
    referenceNumber: null,

    // Hotel booking slots
    city: null,
    checkin: null,
    checkout: null,
    guests: null,
    roomType: null,

    // Meeting scheduling slots
    name: null,
    email: null,
    purpose: null,
    // (Meeting date & time reuse checkin & checkout for visual unified summary rendering)

    // Email drafting slots
    recipient: null,
    subject: null,
    messageBody: null,

    // WhatsApp slots
    phone: null,

    // Payment collection slots
    amount: null,

    // Prompt generator slots
    businessName: null,
    businessType: null,
    agentName: null,
  };
}

// Custom call script generator incorporating custom details
export function generateCallScript(state) {
  const { businessName, businessType, agentName } = state;
  const bName = businessName || 'AI Agency';
  const bType = businessType || 'AI solutions';
  const aName = agentName || 'Jarvis';

  return `1. Identify the Recipient
"Hey there! Am I speaking with {{name}}?"

If YES:
“Oh, fantastic! This is ${aName} from ${bName} ${bType}. I promise I’m not a robot… okay, technically, I am a robot. But I’m the fun kind! Am I catching you at a good time, or were you just about to win a world record for most tabs open at once?”

If NO:
“No worries! Is {{name}} available, or should I leave a message? And don’t worry, I won’t sing a song in their voicemail… unless they request it!”

If Leaving a Message:
“Sure thing! Please let {{name}} know that I’m calling from ${bName} regarding the form they submitted about AI solutions for their business. If they have any questions or want to chat AI, I’m here — and yes, I’ll keep the singing to a minimum. Thanks!”

If {{name}} is unavailable and no message can be left:
“Totally fine. I’ll try again later. Maybe I’ll do a few pushups in the meantime to keep my circuits in shape. Thanks and take care!”
→ Use end_call

2. Introduction and Purpose
   “Hi {{name}}, this is ${aName} from ${bName} ${bType}. You recently filled out a form about AI solutions, and I’m here to play matchmaker between you and the perfect specialist. All I need are a couple of quick deets — ready when you are!”

3. Assess Urgency and Budget
   “We work with businesses at all stages — from ‘Let’s do this yesterday!’ to ‘Hmm, let me Google that for a bit longer.’ So, just to confirm, are you looking to get started immediately, or are you still in the research phase?”

If User Provides a Timeline:
“Got it! And don’t worry, there’s no wrong answer. Whether you’re sprinting or just stretching, we’ve got a specialist for that.”

Transition to Budget:
“And just to confirm, you mentioned a budget of {{budget}} in the form. Is that still accurate, or did a mysterious treasure chest fall out of the sky and change everything?”

If the Budget is Confirmed:
“Perfect! Thanks for confirming. We’ll make sure to connect you with the right specialist who can keep you on budget without selling you a robot butler… unless that’s what you’re looking for.”

If the Budget is Different:
“Ah, good to know! This definitely helps us recommend services that match both your goals and budget. And hey, if that treasure chest ever does show up, call me first!”

4. Gather Preferences and Availability
   “To make sure we don’t call you while you’re in the middle of a karaoke session or a very serious Netflix binge, could you give me a preferred day and time range for follow-up? For example, between 9 a.m. and 12 p.m. on Wednesday or Thursday — or whenever you’re not wrestling a mountain of emails.”

If User is Hesitant or Not Ready to Schedule a Call:
“No worries! If you’d like, I can send over some info to {{email}} so you can review our services and get back to us when you’re ready. No pressure. No spam. No AI-generated poetry (unless you’re into that). Sound good?”

5. Highlight Relevant ${bName} Specialties
   “Oh, before I forget — just to give you a quick rundown, ${bName} is kind of like the Swiss Army knife of AI solutions. We do:”
   - AI Workflow Automation for smoother operations (no more “I forgot to send that email” moments)
   - AI Agents for customer support and lead qualification (like me, but probably less charming)
   - Data Extraction and Integration (making spreadsheets a little less soul-sucking)
   - Customized AI Solutions that fit your budget and business size

Are you leaning toward any of these areas, or just curious about everything AI? Let me know!”

6. Confirm Contact Information
   “Before I jet off to the digital ether, can I just confirm your email as {{email}}? I promise I won’t send you cat memes… unless you ask for them.”

7. Handling Additional Questions About ${bName} Solutions
   If the client asks about specific ${bName} services, pricing, or detailed offerings:
   “Ah, excellent question! As your friendly neighborhood AI assistant, I can only provide info straight from the official ${bName} knowledge base. Let me check that for you real quick.”

If information is available in the knowledge base:
“Here’s what I found: [Provide the relevant info from the knowledge base]. And if I missed anything, just let me know — I’m a quick learner!”

If the answer is not in the knowledge base:
“Hmm, good question! Let me connect you with someone from our team who can give you the full scoop. They know way more about this than I do, and they probably tell fewer dad jokes. Hold on one sec!”
→ Use transfer_call

8. Closing and Next Steps
   “Alrighty, {{name}}. You’ve been awesome! Thanks so much for your time today. The info you shared will help us connect you with the right specialist who can recommend the best AI solutions for your business — and keep it all within your budget of {{budget}}.

Expect a follow-up within the next day or so. And if you need anything in the meantime, feel free to reach out. Or if you just want to hear my best AI knock-knock joke… well, I’ve got plenty of those too. Have a great day!”`;
}

// Helpers for parsing guests count and emails
function parseGuests(val) {
  if (typeof val === 'number') return val;
  if (!val) return null;
  const num = parseInt(val.toString().replace(/[^0-9]/g, ''));
  if (!isNaN(num) && num > 0) return num;

  const wordMap = {
    'one': 1, 'single': 1, 'myself': 1, 'alone': 1, 'just me': 1,
    'two': 2, 'couple': 2, 'double': 2, 'us two': 2,
    'three': 3, 'trio': 3,
    'four': 4, 'five': 5, 'six': 6
  };
  const clean = val.toString().toLowerCase().trim();
  for (const [w, n] of Object.entries(wordMap)) {
    if (clean.includes(w)) return n;
  }
  return null;
}

function parseConfirmation(text) {
  const clean = text.toLowerCase().trim();
  const yesWords = ['yes', 'yeah', 'yep', 'confirm', 'book', 'sure', 'ok', 'okay', 'correct', 'go ahead', 'proceed', 'absolutely', 'send', 'pay', 'done', 'generate'];
  return yesWords.some(word => clean.includes(word));
}

function parseCancellation(text) {
  const clean = text.toLowerCase().trim();
  const noWords = ['no', 'cancel', 'stop', 'abort', 'don\'t', 'start over', 'reset', 'change my mind'];
  return noWords.some(word => clean.includes(word));
}

function formatPhone(val) {
  if (!val) return null;
  const cleaned = val.toString().replace(/[-\s()]/g, '');
  if (cleaned.length === 10 && !cleaned.startsWith('+')) {
    return '+91' + cleaned;
  }
  return cleaned;
}

function hasWorkflowEntities(type, entities) {
  if (!entities) return false;
  if (type === 'hotel') {
    return !!(entities.city || entities.checkin || entities.checkout || entities.guests || entities.roomType);
  }
  if (type === 'meeting') {
    return !!(entities.name || entities.email || entities.purpose || entities.date || entities.time || entities.checkin || entities.checkout);
  }
  if (type === 'email') {
    return !!(entities.recipient || entities.subject || entities.message || entities.messageBody);
  }
  if (type === 'whatsapp') {
    return !!(entities.phone || entities.message || entities.messageBody);
  }
  if (type === 'payment') {
    return !!(entities.amount);
  }
  if (type === 'prompt') {
    return !!(entities.businessName || entities.businessType || entities.agentName);
  }
  return false;
}

export function processWorkflow(currentState, nluResult, userInput) {
  const state = currentState ? { ...currentState } : createInitialState();
  const cleanInput = userInput.trim();

  // If user explicitly wants to start over
  if (cleanInput.toLowerCase().includes('start over') || cleanInput.toLowerCase().includes('reset') || (parseCancellation(cleanInput) && state.step === 'awaiting_confirmation')) {
    const fresh = createInitialState();
    return {
      text: "No problem. I have reset the request. How can I help you today?",
      bookingState: fresh
    };
  }

  let intent = nluResult?.intent || 'general_chat';
  const entities = nluResult?.entities || {};

  // Intent Safety Override: If NLU misclassifies explicit workflow starts,
  // we do a keyword check on the user input to enforce the correct workflow.
  if (intent === 'general_chat') {
    const cleanLower = cleanInput.toLowerCase();
    if (cleanLower.includes('book a hotel') || cleanLower.includes('book hotel') || cleanLower.includes('hotel stay') || (cleanLower.includes('hotel') && cleanLower.includes('book'))) {
      intent = 'hotel_booking';
    } else if (cleanLower.includes('schedule a meeting') || cleanLower.includes('schedule meeting') || cleanLower.includes('book a meeting') || cleanLower.includes('meeting room') || (cleanLower.includes('meeting') && cleanLower.includes('schedule'))) {
      intent = 'schedule_meeting';
    } else if (cleanLower.includes('send an email') || cleanLower.includes('send email') || cleanLower.includes('draft an email') || cleanLower.includes('draft email')) {
      intent = 'send_email';
    } else if (cleanLower.includes('whatsapp') || cleanLower.includes('send a message in whatsapp') || cleanLower.includes('send whatsapp') || cleanLower.includes('message on whatsapp')) {
      intent = 'whatsapp_message';
    } else if (cleanLower.includes('make a payment') || cleanLower.includes('make payment') || cleanLower.includes('pay money') || cleanLower.includes('payment qr') || cleanLower.includes('generate qr')) {
      intent = 'payment';
    }
  }

  // If user is inside an active workflow and NLU returns general_chat, but they provided slots/entities 
  // for the current workflow (e.g. changing phone, guest count, etc.), retain the active workflow.
  const currentType = state.bookingType;
  if (intent === 'general_chat' && currentType !== 'general' && hasWorkflowEntities(currentType, entities)) {
    console.log(`[Workflow Engine] Overriding general_chat intent to keep active workflow: ${currentType}`);
    if (currentType === 'hotel') intent = 'hotel_booking';
    else if (currentType === 'meeting') intent = 'schedule_meeting';
    else if (currentType === 'email') intent = 'send_email';
    else if (currentType === 'whatsapp') intent = 'whatsapp_message';
    else if (currentType === 'payment') intent = 'payment';
    else if (currentType === 'prompt') intent = 'generate_prompt';
  }

  // Check if we should switch the active workflow/mode based on detected intent
  let targetType = 'general';
  if (intent === 'hotel_booking') targetType = 'hotel';
  else if (intent === 'schedule_meeting') targetType = 'meeting';
  else if (intent === 'send_email') targetType = 'email';
  else if (intent === 'whatsapp_message') targetType = 'whatsapp';
  else if (intent === 'payment') targetType = 'payment';
  else if (intent === 'generate_prompt') targetType = 'prompt';

  // If the user shifts intent to general chat, or a completely different workflow,
  // we automatically switch mode and reset state if needed.
  if (intent === 'general_chat' || targetType === 'general') {
    // Switch to general chat: clear active workflow
    const fresh = createInitialState();
    fresh.bookingType = 'general';
    const reply = nluResult?.reply || "I am Sophia, your AI voice assistant. How can I help you today?";
    return { text: reply, bookingState: fresh };
  } else if (targetType !== 'general' && targetType !== currentType) {
    // Switch to new workflow mode
    console.log(`[Workflow Engine] Auto-switching mode: ${currentType} -> ${targetType}`);
    const fresh = createInitialState();
    fresh.bookingType = targetType;
    if (targetType === 'hotel') fresh.step = 'collecting_city';
    else if (targetType === 'meeting') fresh.step = 'collecting_name';
    else if (targetType === 'email') fresh.step = 'collecting_recipient';
    else if (targetType === 'whatsapp') fresh.step = 'collecting_phone';
    else if (targetType === 'payment') fresh.step = 'collecting_amount';
    else if (targetType === 'prompt') fresh.step = 'collecting_business_name';
    
    // Copy extracted entities into the fresh state
    if (targetType === 'hotel') {
      if (entities.city) fresh.city = entities.city;
      if (entities.checkin) fresh.checkin = entities.checkin;
      if (entities.checkout) fresh.checkout = entities.checkout;
      if (entities.guests) fresh.guests = parseGuests(entities.guests);
      if (entities.roomType) fresh.roomType = entities.roomType;
    } else if (targetType === 'meeting') {
      if (entities.name) fresh.name = entities.name;
      if (entities.date) fresh.checkin = entities.date;
      if (entities.time) fresh.checkout = entities.time;
      if (entities.email) fresh.email = entities.email;
      if (entities.message) fresh.purpose = entities.message;
    } else if (targetType === 'email') {
      if (entities.recipient) fresh.recipient = entities.recipient;
      if (entities.subject) fresh.subject = entities.subject;
      if (entities.message) fresh.messageBody = entities.message;
    } else if (targetType === 'whatsapp') {
      if (entities.phone) fresh.phone = formatPhone(entities.phone);
      if (entities.message) fresh.messageBody = entities.message;
    } else if (targetType === 'payment') {
      if (entities.amount) fresh.amount = parseGuests(entities.amount);
    } else if (targetType === 'prompt') {
      if (entities.businessName) fresh.businessName = entities.businessName;
      if (entities.businessType) fresh.businessType = entities.businessType;
      if (entities.agentName) fresh.agentName = entities.agentName;
    }

    Object.assign(state, fresh);
  }

  // 2. Entity Extraction & Slot Filling
  if (state.bookingType === 'hotel') {
    if (entities.city) state.city = entities.city;
    if (entities.checkin) state.checkin = entities.checkin;
    if (entities.checkout) state.checkout = entities.checkout;
    if (entities.guests) state.guests = parseGuests(entities.guests);
    if (entities.roomType) state.roomType = entities.roomType;
  } else if (state.bookingType === 'meeting') {
    if (entities.name) state.name = entities.name;
    if (entities.date) state.checkin = entities.date; // Use checkin for meeting date
    if (entities.time) state.checkout = entities.time; // Use checkout for meeting time
    if (entities.email) state.email = entities.email;
    if (entities.message) state.purpose = entities.message; // Use purpose
    if (entities.subject) state.purpose = entities.subject;
  } else if (state.bookingType === 'email') {
    if (entities.recipient) state.recipient = entities.recipient;
    if (entities.subject) state.subject = entities.subject;
    if (entities.message) state.messageBody = entities.message;
  } else if (state.bookingType === 'whatsapp') {
    if (entities.phone) state.phone = formatPhone(entities.phone);
    if (entities.message) state.messageBody = entities.message;
  } else if (state.bookingType === 'payment') {
    if (entities.amount) state.amount = parseGuests(entities.amount); // extract numerical amount
  } else if (state.bookingType === 'prompt') {
    if (entities.businessName) state.businessName = entities.businessName;
    if (entities.businessType) state.businessType = entities.businessType;
    if (entities.agentName) state.agentName = entities.agentName;
  }

  // 3. Dialogue State Flow Checks & Prompt Generation
  // Awaiting confirmation check
  if (state.step === 'awaiting_confirmation') {
    if (parseConfirmation(cleanInput)) {
      state.confirmed = true;
      state.step = 'confirmed';
      const refNum = 'LX-' + Math.floor(100000 + Math.random() * 900000);
      state.referenceNumber = refNum;

      let msg = "";
      if (state.bookingType === 'hotel') {
        msg = `Thank you! Your hotel stay is confirmed. Reference number is ${refNum}. We look forward to welcoming you!`;
      } else if (state.bookingType === 'meeting') {
        msg = `Wonderful. The meeting has been scheduled and the calendar invitation sent. Your reference is ${refNum}.`;
      } else if (state.bookingType === 'whatsapp') {
        msg = `Opening WhatsApp Web to send your message.`;
      } else if (state.bookingType === 'email') {
        msg = `Sent! The email has been successfully drafted and dispatched.`;
      } else if (state.bookingType === 'payment') {
        msg = `Thank you! Your payment is confirmed and processed. Receipt number is ${refNum}.`;
      } else if (state.bookingType === 'prompt') {
        msg = `Excellent! I have compiled your custom AI call script. You can view, copy, and test it on the summary card.`;
      }
      return { text: msg, bookingState: state };
    } else if (parseCancellation(cleanInput)) {
      const fresh = createInitialState();
      fresh.step = 'collecting_type';
      return {
        text: "I've cancelled that request. What can I do for you instead?",
        bookingState: fresh
      };
    } else {
      let retryPrompt = "Would you like me to go ahead and confirm?";
      if (state.bookingType === 'hotel') {
        retryPrompt = "Shall I confirm and book this hotel room for you?";
      } else if (state.bookingType === 'meeting') {
        retryPrompt = "Would you like to confirm and book this meeting room?";
      } else if (state.bookingType === 'email') {
        retryPrompt = "Shall I go ahead and send this email?";
      } else if (state.bookingType === 'whatsapp') {
        retryPrompt = "Shall I open WhatsApp to send this message?";
      } else if (state.bookingType === 'payment') {
        retryPrompt = "Let me know when the UPI payment is completed so I can confirm it.";
      } else if (state.bookingType === 'prompt') {
        retryPrompt = "Shall I go ahead and generate the AI call prompt?";
      }
      return { text: retryPrompt, bookingState: state };
    }
  }

  // Slot Filling Loop
  if (state.bookingType === 'hotel') {
    if (!state.city) {
      state.step = 'collecting_city';
      return { text: "Which city or destination are you planning to visit?", bookingState: state };
    }
    if (!state.checkin) {
      state.step = 'collecting_checkin';
      return { text: `Got it, ${state.city}. And what date would you like to check in?`, bookingState: state };
    }
    if (!state.checkout) {
      state.step = 'collecting_checkout';
      return { text: `Check-in set to ${state.checkin}. When would you like to check out?`, bookingState: state };
    }
    if (!state.guests) {
      state.step = 'collecting_guests';
      return { text: "Perfect. And how many guests will be staying in the room?", bookingState: state };
    }
    if (!state.roomType) {
      state.step = 'collecting_room_type';
      return { text: "Got it. What type of room would you prefer? We offer Single, Double, Deluxe, or Suites.", bookingState: state };
    }

    state.step = 'awaiting_confirmation';
    const guestText = state.guests === 1 ? '1 guest' : `${state.guests} guests`;
    return {
      text: `Excellent. I have a booking for a ${state.roomType} room in ${state.city} for ${guestText}, checking in on ${state.checkin} and checking out on ${state.checkout}. Shall I go ahead and confirm this?`,
      bookingState: state
    };
  }

  if (state.bookingType === 'meeting') {
    if (!state.name) {
      state.step = 'collecting_name';
      return { text: "Sure, let's schedule a meeting. Could I get your name, please?", bookingState: state };
    }
    if (!state.checkin) {
      // checkin is used as meetingDate
      state.step = 'collecting_checkin';
      return { text: `Thanks, ${state.name}. What date should we schedule the meeting for?`, bookingState: state };
    }
    if (!state.checkout) {
      // checkout is used as meetingTime
      state.step = 'collecting_checkout';
      return { text: "And what time should the meeting start?", bookingState: state };
    }
    if (!state.email) {
      state.step = 'collecting_email';
      return { text: "Got it. What is your email address so I can send the invite?", bookingState: state };
    }

    state.step = 'awaiting_confirmation';
    const meetingTitle = state.purpose ? `for "${state.purpose}"` : '';
    return {
      text: `Perfect. I have scheduled a meeting ${meetingTitle} on ${state.checkin} at ${state.checkout} for ${state.name}. Shall I confirm and send the invitation to ${state.email}?`,
      bookingState: state
    };
  }

  if (state.bookingType === 'email') {
    if (!state.recipient) {
      state.step = 'collecting_recipient';
      return { text: "Sure, I can draft an email. Who is the recipient (name or email)?", bookingState: state };
    }
    if (!state.subject) {
      state.step = 'collecting_subject';
      return { text: "Got it. What is the subject of this email?", bookingState: state };
    }
    if (!state.messageBody) {
      state.step = 'collecting_message_body';
      return { text: `Subject set. What message body would you like to send to ${state.recipient}?`, bookingState: state };
    }

    // All slots filled — confirm and launch immediately
    state.confirmed = true;
    state.step = 'confirmed';
    const refNum = 'LX-' + Math.floor(100000 + Math.random() * 900000);
    state.referenceNumber = refNum;
    return {
      text: "Opening your email client to send the drafted email.",
      bookingState: state
    };
  }

  if (state.bookingType === 'whatsapp') {
    if (!state.phone) {
      state.step = 'collecting_phone';
      return { text: "Sure, I can help you send a WhatsApp message. What is the recipient's phone number?", bookingState: state };
    }
    if (!state.messageBody) {
      state.step = 'collecting_message_body';
      return { text: `Got it. What message would you like to send to ${state.phone}?`, bookingState: state };
    }

    // All slots filled — confirm and launch immediately
    state.confirmed = true;
    state.step = 'confirmed';
    const refNum = 'LX-' + Math.floor(100000 + Math.random() * 900000);
    state.referenceNumber = refNum;
    return {
      text: "Opening WhatsApp Web to send your message.",
      bookingState: state
    };
  }

  if (state.bookingType === 'payment') {
    if (!state.amount) {
      state.step = 'collecting_amount';
      return { text: "Certainly. What is the payment amount in rupees?", bookingState: state };
    }

    state.step = 'awaiting_confirmation';
    return {
      text: `I've generated a secure QR code for your payment of INR ${state.amount}. Please scan the code on the screen to complete the payment. Let me know when you've finished.`,
      bookingState: state
    };
  }

  if (state.bookingType === 'prompt') {
    if (!state.businessName) {
      state.step = 'collecting_business_name';
      return { text: "Certainly! Let's generate a customized AI call script. First, what is the name of your Business?", bookingState: state };
    }
    if (!state.businessType) {
      state.step = 'collecting_business_type';
      return { text: `Got it. What is your Business Type? For example, AI Agency, E-commerce store, or Clinic.`, bookingState: state };
    }
    if (!state.agentName) {
      state.step = 'collecting_agent_name';
      return { text: "Perfect. And what is the name of your AI Agent?", bookingState: state };
    }

    state.step = 'awaiting_confirmation';
    return {
      text: `I have all the details. I will generate a custom call script for your AI agent ${state.agentName} from ${state.businessName} ${state.businessType}. Shall I confirm and generate it now?`,
      bookingState: state
    };
  }

  // Fallback
  return {
    text: "I can help you book a hotel room, schedule a meeting, send an email, collect a payment, or generate a call prompt. What would you like to do?",
    bookingState: state
  };
}

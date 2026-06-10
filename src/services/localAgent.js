/**
 * Local State-Machine NLU Parser Fallback
 * Runs completely in-browser when Hugging Face API is unavailable.
 */

function parseDate(text, referenceDate = new Date()) {
  const clean = text.toLowerCase().trim();
  
  if (clean.includes('tomorrow')) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() + 1);
    return formatDate(d);
  }
  if (clean.includes('today')) {
    return formatDate(referenceDate);
  }
  if (clean.includes('day after tomorrow')) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() + 2);
    return formatDate(d);
  }
  
  // Parse month names and days, e.g. "december 15", "dec 15"
  const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const shortMonths = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  
  for (let i = 0; i < 12; i++) {
    if (clean.includes(months[i]) || clean.includes(shortMonths[i])) {
      const numMatch = clean.match(/\d+/);
      if (numMatch) {
        const day = parseInt(numMatch[0]);
        const year = referenceDate.getFullYear();
        const monthName = months[i].charAt(0).toUpperCase() + months[i].slice(1);
        return `${monthName} ${day}, ${year}`;
      }
    }
  }

  // Fallback: Capitalize input words
  return text.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

function formatDate(date) {
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

function parseGuests(text) {
  const clean = text.toLowerCase().trim();
  const numMatch = clean.match(/\d+/);
  if (numMatch) return parseInt(numMatch[0]);

  const wordMap = {
    'one': 1, 'single': 1, 'just me': 1, 'myself': 1, 'alone': 1,
    'two': 2, 'couple': 2, 'double': 2, 'us two': 2,
    'three': 3, 'trio': 3,
    'four': 4, 'five': 5, 'six': 6
  };

  for (const [word, num] of Object.entries(wordMap)) {
    if (clean.includes(word)) return num;
  }
  return null;
}

function parseCity(text) {
  let clean = text.trim();
  
  // Try to find the city after "in "
  const inMatch = clean.match(/\bin\s+([a-zA-Z\s]+)$/i);
  if (inMatch) {
    clean = inMatch[1];
  } else {
    // Remove fillers
    clean = clean.replace(/^(hello|hi|hey|hola|good morning|good afternoon)\b/gi, '');
    clean = clean.replace(/^(i want to visit|i am planning to visit|i'd like to visit|i want to go to|going to|take me to|to|book a hotel|book a room|book)\b/gi, '');
  }
  
  clean = clean.trim();
  return clean.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

function parseRoomType(text, bookingType) {
  const clean = text.toLowerCase().trim();
  if (bookingType === 'meeting') {
    if (clean.includes('boardroom') || clean.includes('board')) return 'Boardroom';
    if (clean.includes('conference') || clean.includes('hall')) return 'Conference Hall';
    if (clean.includes('huddle') || clean.includes('small')) return 'Huddle Room';
    return null;
  }
  if (clean.includes('single')) return 'Single';
  if (clean.includes('double')) return 'Double';
  if (clean.includes('deluxe')) return 'Deluxe';
  if (clean.includes('suite')) return 'Suite';
  return null;
}

function parseEmail(text) {
  const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0] : null;
}

function parsePhone(text) {
  if (!text) return null;
  const normalized = text.toLowerCase();
  // Replace non-digit/non-plus characters with spaces to separate numbers cleanly
  const cleaned = normalized.replace(/[^0-9+]/g, ' ');
  const matches = cleaned.match(/\+?\d{10,14}/g);
  
  if (matches && matches.length > 0) {
    const lastNum = matches[matches.length - 1];
    if (lastNum.length === 10 && !lastNum.startsWith('+')) {
      return '+91' + lastNum;
    }
    return lastNum;
  }
  return null;
}

function parseBookingType(text) {
  const clean = text.toLowerCase();
  // English keywords
  if (clean.includes('whatsapp') || clean.includes('wa.me') || clean.includes('watsapp')) return 'whatsapp_message';
  if (clean.includes('hotel') || clean.includes('stay') || clean.includes('room') || clean.includes('overnight')) return 'hotel_booking';
  if (clean.includes('meeting') || clean.includes('task') || clean.includes('conference') || clean.includes('boardroom') || clean.includes('schedule') || clean.includes('work') || clean.includes('appointment')) return 'schedule_meeting';
  if (clean.includes('email') || clean.includes('send') || clean.includes('mail') || clean.includes('message')) return 'send_email';
  if (clean.includes('pay') || clean.includes('payment') || clean.includes('upi') || clean.includes('rupees') || clean.includes('amount')) return 'payment';
  if (clean.includes('prompt') || clean.includes('script') || clean.includes('agent call') || clean.includes('call script')) return 'generate_prompt';

  // Hindi keywords
  if (clean.includes('होटल') || clean.includes('बुक') || clean.includes('रहने')) return 'hotel_booking';
  if (clean.includes('मीटिंग') || clean.includes('समय')) return 'schedule_meeting';
  if (clean.includes('ईमेल') || clean.includes('भेजें')) return 'send_email';
  if (clean.includes('भुगतान') || clean.includes('पैसे') || clean.includes('रुपये')) return 'payment';

  return null;
}

export function processLocalMessage(userMessage, currentState) {
  const clean = userMessage.trim();
  const state = currentState || {};

  // 1. Detect Intent
  let detectedIntent = parseBookingType(clean);

  // Also detect if the message is general chat
  const cleanLower = clean.toLowerCase();
  const isQuestionOrJoke = cleanLower.startsWith('what') || 
                           cleanLower.startsWith('who') || 
                           cleanLower.startsWith('tell me') || 
                           cleanLower.startsWith('explain') || 
                           cleanLower.startsWith('how to') || 
                           cleanLower.startsWith('why') || 
                           cleanLower.startsWith('create') ||
                           cleanLower.startsWith('write') ||
                           cleanLower.includes('joke') || 
                           cleanLower.includes('help') ||
                           cleanLower.includes('कैसे') ||
                           cleanLower.includes('क्या') ||
                           cleanLower.includes('कौन');

  let intent;
  if (detectedIntent) {
    intent = detectedIntent;
  } else if (isQuestionOrJoke) {
    intent = 'general_chat';
  } else if (state.bookingType && state.bookingType !== 'general') {
    // Map internal bookingState.bookingType to system intents
    const map = {
      'hotel': 'hotel_booking',
      'meeting': 'schedule_meeting',
      'email': 'send_email',
      'payment': 'payment',
      'prompt': 'generate_prompt',
      'whatsapp': 'whatsapp_message'
    };
    intent = map[state.bookingType];
  } else {
    intent = 'general_chat';
  }

  // 2. Extract Entities
  const entities = {};

  // General global entity sweeps that can be matched anywhere in user message
  const foundEmail = parseEmail(clean);
  if (foundEmail) {
    entities.email = foundEmail;
    entities.recipient = foundEmail;
  }

  const foundPhone = parsePhone(clean);
  if (foundPhone) {
    entities.phone = foundPhone;
  }
  
  const foundGuests = parseGuests(clean);
  if (foundGuests !== null) {
    entities.guests = foundGuests;
    entities.amount = foundGuests;
  }

  const roomType = parseRoomType(clean, state.bookingType || (intent === 'schedule_meeting' ? 'meeting' : 'hotel'));
  if (roomType) {
    entities.roomType = roomType;
  }

  // Step/Context specific extraction
  if (intent === 'hotel_booking') {
    if (state.step === 'collecting_city') {
      entities.city = parseCity(clean);
    } else if (state.step === 'collecting_checkin') {
      entities.checkin = parseDate(clean);
    } else if (state.step === 'collecting_checkout') {
      let refDate = new Date();
      if (state.checkin) {
        const parsed = Date.parse(state.checkin);
        if (!isNaN(parsed)) refDate = new Date(parsed);
      }
      entities.checkout = parseDate(clean, refDate);
    } else if (state.step === 'collecting_guests') {
      entities.guests = foundGuests;
    } else if (state.step === 'collecting_room_type') {
      entities.roomType = roomType;
    } else {
      // General sweeps for first message
      const city = parseCity(clean);
      if (city && city.toLowerCase() !== 'hotel' && city.toLowerCase() !== 'book' && city.length > 0) {
        entities.city = city;
      }
      const dateMatch = parseDate(clean);
      if (dateMatch && dateMatch !== clean) {
        entities.checkin = dateMatch;
      }
    }
  } else if (intent === 'schedule_meeting') {
    if (state.step === 'collecting_name') {
      entities.name = clean;
    } else if (state.step === 'collecting_checkin') {
      entities.date = parseDate(clean);
    } else if (state.step === 'collecting_checkout') {
      entities.time = clean;
    } else if (state.step === 'collecting_email') {
      entities.email = foundEmail || clean;
    } else {
      // General sweeps for first message
      const nameMatch = clean.match(/(?:with|for)\s+([a-zA-Z\s]+)$/i);
      if (nameMatch) {
        entities.name = nameMatch[1].trim();
      }
    }
  } else if (intent === 'send_email') {
    if (state.step === 'collecting_recipient') {
      entities.recipient = foundEmail || clean;
    } else if (state.step === 'collecting_subject') {
      entities.subject = clean;
    } else if (state.step === 'collecting_message_body') {
      entities.message = clean;
    }
  } else if (intent === 'whatsapp_message') {
    if (state.step === 'collecting_phone') {
      entities.phone = foundPhone || clean;
    } else if (state.step === 'collecting_message_body') {
      entities.message = clean;
    } else {
      if (foundPhone) entities.phone = foundPhone;
      const msgMatch = clean.match(/(?:saying|message|msg|text)\s+(.+)$/i);
      if (msgMatch) {
        entities.message = msgMatch[1].trim();
      }
    }
  } else if (intent === 'payment') {
    if (state.step === 'collecting_amount') {
      entities.amount = foundGuests;
    }
  } else if (intent === 'generate_prompt') {
    if (state.step === 'collecting_business_name') {
      entities.businessName = clean;
    } else if (state.step === 'collecting_business_type') {
      entities.businessType = clean;
    } else if (state.step === 'collecting_agent_name') {
      entities.agentName = clean;
    }
  }

  // 3. Formulate Reply
  let reply = null;
  if (intent === 'general_chat') {
    const cleanLower = clean.toLowerCase();
    if (cleanLower.includes('hello') || cleanLower.includes('hi') || cleanLower.includes('hey') || cleanLower.includes('नमस्ते')) {
      reply = "Hello! I'm Sophia, your general-purpose AI voice assistant. How can I help you today?";
    } else if (cleanLower.includes('what can you do') || cleanLower.includes('help') || cleanLower.includes('मदद')) {
      reply = "I can answer questions, book hotel stays, schedule meetings, draft emails, or collect UPI payments. Just ask me anything!";
    } else if (cleanLower.includes('joke') || cleanLower.includes('चुटकुला')) {
      reply = "Why don't scientists trust atoms? Because they make up everything! Hope that brought a smile to your face.";
    } else if (cleanLower.includes('react')) {
      reply = "React is a popular open-source JavaScript library developed by Meta for building user interfaces, specifically for single-page applications using components.";
    } else if (cleanLower.includes('machine learning') || cleanLower.includes('ml')) {
      reply = "Machine learning is a branch of AI focused on building systems that learn from data, identify patterns, and make decisions with minimal human intervention.";
    } else if (cleanLower.includes('prime minister of india') || cleanLower.includes('प्रधानमंत्री')) {
      reply = "The current Prime Minister of India is Narendra Modi.";
    } else if (cleanLower.includes('elon musk')) {
      reply = "Elon Musk is a technology entrepreneur and businessman, known for co-founding Tesla, SpaceX, Neuralink, and OpenAI, and leading X (Twitter).";
    } else if (cleanLower.includes('python')) {
      reply = "Python is a high-level, interpreted programming language known for its readability, simplicity, and versatility in web development, data science, and AI.";
    } else if (cleanLower.includes('what is ai') || cleanLower.includes('artificial intelligence') || cleanLower.includes('एआई')) {
      reply = "Artificial Intelligence, or AI, is the simulation of human intelligence processes by machines, especially computer systems.";
    } else {
      reply = `You asked: "${clean}". I am Sophia, your general-purpose AI assistant. I can help with general questions, bookings, email drafts, meetings, or payments.`;
    }
  }

  return {
    intent,
    entities,
    reply
  };
}

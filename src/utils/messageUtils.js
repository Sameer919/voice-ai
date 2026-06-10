/**
 * Chat message model
 * @typedef {{ id: string, role: 'user'|'assistant', text: string, timestamp: Date }} Message
 */

export function createMessage(role, text) {
  return {
    id: crypto.randomUUID(),
    role,
    text,
    timestamp: new Date(),
  };
}

/**
 * Convert app messages array to Hugging Face chat history format
 */
export function toHuggingFaceHistory(messages) {
  return messages.map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.text,
  }));
}

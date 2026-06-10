import { useEffect, useRef } from 'react';
import MessageBubble      from '../MessageBubble/MessageBubble';
import TypingIndicator    from '../TypingIndicator/TypingIndicator';
import BookingSummaryCard from '../BookingSummaryCard/BookingSummaryCard';
import styles             from './ChatWindow.module.css';

const WELCOME_TIPS = [
  'Say "I want to book a hotel in Paris"',
  'Say "Book me a room in Tokyo next week"',
  'Say "Find a hotel in New York for 2 guests"',
];

export default function ChatWindow({ messages, isLoading, bookingState }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const showSummaryCard = bookingState?.step === 'awaiting_confirmation';

  return (
    <main
      className={styles.chatWindow}
      id="chat-window"
      aria-label="Conversation"
      aria-live="polite"
    >
      {messages.length === 0 && !isLoading && (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>
            <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <rect x="4" y="18" width="56" height="40" rx="4" stroke="url(#hotelGrad)" strokeWidth="2.5"/>
              <path d="M20 58V44h24v14" stroke="url(#hotelGrad)" strokeWidth="2.5" strokeLinejoin="round"/>
              <rect x="18" y="26" width="8" height="8" rx="1" fill="url(#hotelGrad)" opacity="0.7"/>
              <rect x="38" y="26" width="8" height="8" rx="1" fill="url(#hotelGrad)" opacity="0.7"/>
              <path d="M32 8L4 18h56L32 8z" fill="url(#hotelGrad)" opacity="0.4"/>
              <circle cx="32" cy="51" r="2" fill="url(#hotelGrad)"/>
              <defs>
                <linearGradient id="hotelGrad" x1="4" y1="8" x2="60" y2="58" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#818cf8"/>
                  <stop offset="1" stopColor="#f59e0b"/>
                </linearGradient>
              </defs>
            </svg>
          </div>
          <h2 className={styles.emptyTitle}>Your AI Booking Assistant</h2>
          <p className={styles.emptyDesc}>
            Sophia will guide you through booking your perfect hotel room — step by step, hands-free.
          </p>
          <div className={styles.tips}>
            {WELCOME_TIPS.map((tip) => (
              <div key={tip} className={styles.tip}>
                <span className={styles.tipIcon}>💬</span>
                <span>{tip}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={styles.list}>
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {isLoading && <TypingIndicator />}

        {showSummaryCard && !isLoading && (
          <div className={styles.summarySlide}>
            <BookingSummaryCard bookingState={bookingState} />
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </main>
  );
}

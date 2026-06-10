import styles from './MessageBubble.module.css';

function formatTime(date) {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export default function MessageBubble({ message }) {
  const isUser = message.role === 'user';

  return (
    <div className={`${styles.wrapper} ${isUser ? styles.wrapperUser : styles.wrapperAI}`}>
      {/* AI avatar */}
      {!isUser && (
        <div className={styles.avatar} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <rect x="3" y="6" width="18" height="15" rx="1" stroke="currentColor" strokeWidth="1.8"/>
            <path d="M8 21V15h8v6" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
            <rect x="6.5" y="9" width="3" height="3" rx="0.5" fill="currentColor" opacity="0.8"/>
            <rect x="14.5" y="9" width="3" height="3" rx="0.5" fill="currentColor" opacity="0.8"/>
            <path d="M12 3L3 6h18L12 3z" fill="currentColor" opacity="0.5"/>
          </svg>
        </div>
      )}

      <div className={styles.bubble}>
        <div className={`${styles.text} ${isUser ? styles.textUser : styles.textAI}`}>
          {message.text}
        </div>
        <span className={`${styles.time} ${isUser ? styles.timeRight : styles.timeLeft}`}>
          {isUser ? 'You' : 'Sophia'} · {formatTime(message.timestamp)}
        </span>
      </div>

      {/* User avatar */}
      {isUser && (
        <div className={`${styles.avatar} ${styles.avatarUser}`} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="8" r="3.5" fill="currentColor"/>
            <path d="M5 20c0-3.87 3.13-7 7-7s7 3.13 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          </svg>
        </div>
      )}
    </div>
  );
}

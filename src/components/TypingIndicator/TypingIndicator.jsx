import styles from './TypingIndicator.module.css';

export default function TypingIndicator() {
  return (
    <div className={styles.wrapper} aria-label="Sophia is thinking" role="status">
      <div className={styles.avatar} aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <rect x="3" y="6" width="18" height="15" rx="1" stroke="currentColor" strokeWidth="1.8"/>
          <path d="M8 21V15h8v6" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
          <rect x="6.5" y="9" width="3" height="3" rx="0.5" fill="currentColor" opacity="0.8"/>
          <rect x="14.5" y="9" width="3" height="3" rx="0.5" fill="currentColor" opacity="0.8"/>
          <path d="M12 3L3 6h18L12 3z" fill="currentColor" opacity="0.5"/>
        </svg>
      </div>
      <div className={styles.bubble} aria-hidden="true">
        <span className={styles.dot} style={{ animationDelay: '0ms' }} />
        <span className={styles.dot} style={{ animationDelay: '150ms' }} />
        <span className={styles.dot} style={{ animationDelay: '300ms' }} />
      </div>
    </div>
  );
}

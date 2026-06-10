import styles from './MicButton.module.css';

export default function MicButton({ isListening, isLoading, disabled, onClick }) {
  return (
    <button
      id="mic-btn"
      type="button"
      className={`${styles.mic} ${isListening ? styles.micActive : ''}`}
      onClick={onClick}
      disabled={isLoading || disabled}
      aria-label={isListening ? 'Stop listening' : 'Start voice input'}
      aria-pressed={isListening}
      title={isListening ? 'Stop' : 'Speak'}
    >
      {/* Ripple rings when listening */}
      {isListening && (
        <>
          <span className={styles.ring1} aria-hidden="true" />
          <span className={styles.ring2} aria-hidden="true" />
        </>
      )}

      {isListening ? (
        /* Stop icon */
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>
        </svg>
      ) : (
        /* Mic icon */
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="9" y="2" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="2"/>
          <path d="M5 10a7 7 0 0 0 14 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          <line x1="12" y1="17" x2="12" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          <line x1="8"  y1="21" x2="16" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      )}
    </button>
  );
}

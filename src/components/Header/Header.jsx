import styles from './Header.module.css';

const headerSteps = ['collecting_type','collecting_city','collecting_checkin','collecting_checkout','collecting_guests','collecting_room_type','awaiting_confirmation'];

const STEP_LABELS = {
  greeting:              'Welcome',
  collecting_type:       'Service Type',
  collecting_city:       'Location',
  collecting_checkin:    'Date & Time',
  collecting_checkout:   'Duration / Checkout',
  collecting_guests:     'Guests / Attendees',
  collecting_purpose:    'Meeting Details',
  collecting_room_type:  'Space / Room Type',
  awaiting_confirmation: 'Review & Confirm',
  confirmed:             'Complete',
};

export default function Header({ 
  isListening, 
  isSpeaking, 
  bookingStep, 
  onReset,
  voices,
  selectedVoice,
  onVoiceChange,
  onExport,
  sttLang,
  onLangChange,
}) {
  const stepLabel = STEP_LABELS[bookingStep] || 'AI Assistant';

  return (
    <header className={styles.header}>
      <div className={styles.left}>
        <div className={`${styles.orb} ${isSpeaking ? styles.orbSpeaking : ''} ${isListening ? styles.orbListening : ''}`}>
          {/* Voice Microphone icon */}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ width: '20px', height: '20px' }}>
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
            <path d="M19 10v1a7 7 0 0 1-14 0v-1"/>
            <line x1="12" x2="12" y1="19" y2="22"/>
          </svg>
        </div>

        <div className={styles.titleGroup}>
          <h1 className={styles.title}>Sophia AI</h1>
          <p className={styles.subtitle}>
            <span className={`${styles.dot} ${isListening ? styles.dotListening : isSpeaking ? styles.dotSpeaking : styles.dotIdle}`} />
            {isListening ? 'Listening…' : isSpeaking ? 'Speaking…' : stepLabel}
          </p>
        </div>
      </div>

      <div className={styles.right}>
        {/* Progress pips */}
          {bookingStep && bookingStep !== 'greeting' && bookingStep !== 'confirmed' && (
            <div className={styles.progress} aria-label="Booking progress">
              {headerSteps.map((s, i) => (
                <span
                  key={s}
                  className={`${styles.pip} ${i <= headerSteps.indexOf(bookingStep) ? styles.pipActive : ''} ${i === headerSteps.indexOf(bookingStep) ? styles.pipCurrent : ''}`}
                />
              ))}
            </div>
          )}

        {/* Language Selector */}
        <select
          className={styles.voiceSelect}
          value={sttLang}
          onChange={(e) => onLangChange(e.target.value)}
          aria-label="Select language"
        >
          <option value="en-US">English (US)</option>
          <option value="en-IN">English (India)</option>
          <option value="hi-IN">Hindi (India)</option>
          <option value="kn-IN">Kannada (India)</option>
          <option value="ta-IN">Tamil (India)</option>
          <option value="te-IN">Telugu (India)</option>
          <option value="mr-IN">Marathi (India)</option>
          <option value="gu-IN">Gujarati (India)</option>
          <option value="bn-IN">Bengali (India)</option>
        </select>

        {/* Voice Selector */}
        {voices.length > 0 && (
          <select
            className={styles.voiceSelect}
            value={selectedVoice}
            onChange={(e) => onVoiceChange(e.target.value)}
            aria-label="Select voice"
          >
            {voices
              .filter(v => v.lang.startsWith(sttLang?.split('-')[0] || 'en'))
              .map(v => (
                <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>
              ))}
          </select>
        )}

        {/* Export Button */}
        <button
          className={styles.exportBtn}
          onClick={onExport}
          title="Export conversation"
          aria-label="Export conversation"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <polyline points="7 10 12 15 17 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <line x1="12" y1="15" x2="12" y2="3" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </button>

        <button
          className={styles.resetBtn}
          onClick={onReset}
          title="Reset conversation"
          aria-label="Reset conversation"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            <path d="M3 3v5h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          New
        </button>
      </div>
    </header>
  );
}

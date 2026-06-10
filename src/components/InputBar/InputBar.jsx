import { useState, useRef } from 'react';
import MicButton from '../MicButton/MicButton';
import AudioVisualizer from '../AudioVisualizer/AudioVisualizer';
import styles    from './InputBar.module.css';

export default function InputBar({
  onSend,
  onToggleMic,
  onStopSpeaking,
  isListening,
  isSpeaking,
  isLoading,
  sttSupported,
  interimTranscript,
  audioLevel,
}) {
  const [text, setText] = useState('');
  const inputRef = useRef(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    onSend(trimmed);
    setText('');
    inputRef.current?.focus();
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      handleSubmit(e);
    }
  };

  return (
    <div className={styles.bar}>
      {/* Listening ribbon */}
      {isListening && (
        <div className={styles.listeningRibbon} aria-live="polite">
          <span className={styles.ribbonDot} />
          <span className={styles.liveTranscriptText}>
            {interimTranscript || 'Listening — speak now…'}
          </span>
          <AudioVisualizer 
            level={audioLevel} 
            isListening={isListening} 
          />
        </div>
      )}

      {/* Speaking banner */}
      {isSpeaking && !isListening && (
        <div className={styles.speakingRibbon}>
          <span className={styles.ribbonDotGreen} />
          <span>Sophia is speaking…</span>
          <AudioVisualizer 
            isSpeaking={isSpeaking} 
          />
          <button className={styles.stopBtn} onClick={onStopSpeaking} aria-label="Stop speaking">
            Stop
          </button>
        </div>
      )}

      <form className={styles.form} onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          id="chat-input"
          className={styles.input}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKey}
          placeholder={isListening ? (interimTranscript || 'Listening…') : isLoading ? 'Sophia is thinking…' : 'Type your message…'}
          disabled={isListening || isLoading}
          aria-label="Message input"
          autoComplete="off"
        />

        <div className={styles.actions}>
          {/* Send button */}
          <button
            type="submit"
            id="send-btn"
            className={styles.sendBtn}
            disabled={!text.trim() || isLoading || isListening}
            aria-label="Send message"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M22 2L11 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M22 2L15 22 11 13 2 9l20-7z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>

          {/* Mic button */}
          {sttSupported && (
            <MicButton
              isListening={isListening}
              isLoading={isLoading}
              onClick={onToggleMic}
            />
          )}
        </div>
      </form>
    </div>
  );
}

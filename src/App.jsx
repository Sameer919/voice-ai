import { useState, useRef, useEffect } from 'react';
import { useBookingAgent } from './hooks/useBookingAgent';
import Header              from './components/Header/Header';
import ChatWindow          from './components/ChatWindow/ChatWindow';
import InputBar            from './components/InputBar/InputBar';
import ConfirmationScreen  from './components/ConfirmationScreen/ConfirmationScreen';
import { runStressTests }  from './utils/stressTest';
import styles              from './App.module.css';

export default function App() {
  const {
    messages,
    bookingState,
    isLoading,
    isListening,
    isSpeaking,
    error,
    sttSupported,
    sendMessage,
    toggleMic,
    resetBooking,
    stopSpeaking,
    isInitialized,
    startConversation,
    voiceState,
    interimTranscript,
    voices,
    selectedVoice,
    setSelectedVoice,
    exportConversation,
    sttLang,
    setSttLang,
    audioLevel,
  } = useBookingAgent();

  const voiceStateRef = useRef(voiceState);
  const isSpeakingRef = useRef(isSpeaking);
  const bookingStateRef = useRef(bookingState);

  useEffect(() => { voiceStateRef.current = voiceState; }, [voiceState]);
  useEffect(() => { isSpeakingRef.current = isSpeaking; }, [isSpeaking]);
  useEffect(() => { bookingStateRef.current = bookingState; }, [bookingState]);

  // Stress test states
  const [testLogs, setTestLogs] = useState([]);
  const [testResults, setTestResults] = useState([]);
  const [isRunningTests, setIsRunningTests] = useState(false);
  const logsBoxRef = useRef(null);

  useEffect(() => {
    if (logsBoxRef.current) {
      logsBoxRef.current.scrollTop = logsBoxRef.current.scrollHeight;
    }
  }, [testLogs]);

  const handleRunTests = async () => {
    setIsRunningTests(true);
    setTestLogs([]);
    setTestResults([]);

    const agentObj = {
      get voiceState() { return voiceStateRef.current; },
      get isSpeaking() { return isSpeakingRef.current; },
      get bookingState() { return bookingStateRef.current; },
      sendMessage,
      resetBooking,
      startConversation
    };

    try {
      const res = await runStressTests(agentObj, (msg) => {
        setTestLogs((prev) => [...prev, msg]);
      });
      setTestResults(res);
    } catch (e) {
      setTestLogs((prev) => [...prev, `Error running tests: ${e.message}`]);
    } finally {
      setIsRunningTests(false);
    }
  };

  const isConfirmed = bookingState?.confirmed === true || bookingState?.step === 'confirmed';

  return (
    <div className={styles.app}>
      {/* Ambient background blobs */}
      <div className={styles.blob1} aria-hidden="true" />
      <div className={styles.blob2} aria-hidden="true" />

      <div className={styles.shell}>
        <Header
          isListening={isListening}
          isSpeaking={isSpeaking}
          bookingStep={bookingState?.step}
          onReset={resetBooking}
          voices={voices}
          selectedVoice={selectedVoice}
          onVoiceChange={setSelectedVoice}
          onExport={exportConversation}
          sttLang={sttLang}
          onLangChange={setSttLang}
        />

        <div className={styles.body}>
          {isConfirmed ? (
            <ConfirmationScreen
              bookingState={bookingState}
              onNewBooking={resetBooking}
            />
          ) : !isInitialized ? (
            <div className={styles.welcomeScreen} style={{ flexDirection: 'column', gap: '20px' }}>
              <div className={styles.welcomeCard}>
                <div className={styles.agentAvatar} aria-hidden="true">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
                    <path d="M19 10v1a7 7 0 0 1-14 0v-1"/>
                    <line x1="12" x2="12" y1="19" y2="22"/>
                  </svg>
                </div>
                <h2 className={styles.welcomeTitle}>Talk to Sophia</h2>
                <p className={styles.welcomeDesc}>
                  Experience next-generation general-purpose AI voice assistance. Sophia can answer any questions, draft emails, schedule meetings, generate UPI payment requests, or compile custom call prompts.
                </p>
                <button className={styles.startBtn} onClick={startConversation}>
                  Start Conversation
                </button>
              </div>
              {/* Stress Test Control Card */}
              <div className={styles.stressTestContainer}>
                <h3 className={styles.stressTestTitle}>🧪 AI Agent Stress Test Suite</h3>
                <button 
                  className={styles.stressTestBtn} 
                  onClick={handleRunTests}
                  disabled={isRunningTests}
                >
                  {isRunningTests ? 'Running stress tests...' : 'Run Stress Test Suite'}
                </button>

                {testLogs.length > 0 && (
                  <div className={styles.testLogsBox} ref={logsBoxRef}>
                    {testLogs.map((logLine, idx) => (
                      <pre key={idx} className={styles.testLogLine}>{logLine}</pre>
                    ))}
                  </div>
                )}

                {testResults.length > 0 && (
                  <div className={styles.testResultGrid}>
                    {testResults.map((result, idx) => (
                      <div key={idx} className={styles.testResultRow}>
                        <span>{result.name}</span>
                        <span className={result.passed ? styles.passBadge : styles.failBadge}>
                          {result.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              <ChatWindow
                messages={messages}
                isLoading={isLoading}
                bookingState={bookingState}
              />

              {error && (
                <div className={styles.errorBanner} role="alert">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
                    <line x1="12" y1="8" x2="12" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    <circle cx="12" cy="16" r="1" fill="currentColor" />
                  </svg>
                  {error}
                </div>
              )}

              <InputBar
                onSend={sendMessage}
                onToggleMic={toggleMic}
                onStopSpeaking={stopSpeaking}
                isListening={isListening}
                isSpeaking={isSpeaking}
                isLoading={isLoading}
                sttSupported={sttSupported}
                interimTranscript={interimTranscript}
                audioLevel={audioLevel}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

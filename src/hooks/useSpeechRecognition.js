/**
 * useSpeechRecognition — VAD-assisted STT Hook (Microphone Lifecycle Refactored)
 *
 * Acquires microphone audio and initializes the VAD engine once when startListening is called.
 * The SpeechRecognition session can restart in a loop without recreating audio contexts.
 */
import { useState, useRef, useCallback, useEffect } from 'react';
import { startVAD } from '../utils/vad';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export function normalizePhoneWords(text) {
  if (!text) return '';
  
  const digitsOnlyMap = {
    zero: '0', one: '1', two: '2', three: '3', four: '4',
    five: '5', six: '6', seven: '7', eight: '8', nine: '9'
  };

  const words = text.split(/\s+/);
  const processedWords = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i].toLowerCase().replace(/[^a-z0-9+]/g, '');
    
    // Handle double/triple prefix
    if (w === 'double' && i + 1 < words.length) {
      const nextWord = words[i + 1].toLowerCase().replace(/[^a-z0-9+]/g, '');
      if (digitsOnlyMap[nextWord]) {
        processedWords.push(digitsOnlyMap[nextWord]);
        processedWords.push(digitsOnlyMap[nextWord]);
        i++;
        continue;
      }
    }
    if (w === 'triple' && i + 1 < words.length) {
      const nextWord = words[i + 1].toLowerCase().replace(/[^a-z0-9+]/g, '');
      if (digitsOnlyMap[nextWord]) {
        processedWords.push(digitsOnlyMap[nextWord]);
        processedWords.push(digitsOnlyMap[nextWord]);
        processedWords.push(digitsOnlyMap[nextWord]);
        i++;
        continue;
      }
    }
    
    if (digitsOnlyMap[w]) {
      processedWords.push(digitsOnlyMap[w]);
    } else {
      processedWords.push(words[i]);
    }
  }

  // Merge consecutive digit parts (e.g. "9", "8", "7" -> "987")
  const mergedWords = [];
  let tempDigits = '';

  for (const word of processedWords) {
    const isDigitPart = /^[0-9+-]+$/.test(word);
    
    if (isDigitPart) {
      tempDigits += word.replace(/[-]/g, '');
    } else {
      if (tempDigits) {
        mergedWords.push(tempDigits);
        tempDigits = '';
      }
      mergedWords.push(word);
    }
  }
  
  if (tempDigits) {
    mergedWords.push(tempDigits);
  }

  return mergedWords.join(' ');
}

export function useSpeechRecognition({ onResult, onSpeechDetected, onSpeechStart, onLevelChange, onError, isSpeakingRef, lang = 'en-US' }) {
  const [isListening, setIsListening] = useState(false);
  const [isSupported]                 = useState(() => !!SR);
  const [interimTranscript, setInterimTranscript] = useState('');

  const recRef      = useRef(null);
  const wantRef     = useRef(false);
  const timerRef    = useRef(null);
  const finalsRef   = useRef('');
  const interimRef  = useRef('');
  const firedRef    = useRef(false);
  const stoppedRef  = useRef(false); // tracks programmatic stop
  const launchRef   = useRef(null);
  const speechStartedRef = useRef(false);
  const resetSilenceRef = useRef(false);

  // References for VAD and media streams
  const streamRef = useRef(null);
  const vadCleanupRef = useRef(null);

  const clearTimer = () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
  };

  const flush = useCallback(() => {
    clearTimer();
    setInterimTranscript('');
    if (firedRef.current) return;
    const rawText = (finalsRef.current + ' ' + interimRef.current).trim();
    const text = normalizePhoneWords(rawText);
    if (!text) return;
    firedRef.current  = true;
    finalsRef.current = '';
    interimRef.current = '';
    speechStartedRef.current = false;
    console.log('[STT] VAD-flushed ✔', text);
    onResult?.(text);
    
    // Prevent re-flush for a short window
    setTimeout(() => { firedRef.current = false; }, 1000);
  }, [onResult]);

  const launch = useCallback(() => {
    if (!wantRef.current || !isSupported) return;
    stoppedRef.current = false;

    // Clean up previous instance and detach event handlers to avoid ghost calls
    if (recRef.current) {
      try {
        recRef.current.onstart = null;
        recRef.current.onresult = null;
        recRef.current.onerror = null;
        recRef.current.onend = null;
        recRef.current.abort();
      } catch {
        /* ignore */
      }
      recRef.current = null;
    }

    const rec = new SR();
    rec.lang            = lang;
    rec.continuous      = true;
    rec.interimResults  = true;
    rec.maxAlternatives = 3; // Get more alternatives for better accuracy
    recRef.current = rec;

    rec.onstart = () => { if (wantRef.current) setIsListening(true); };

    rec.onresult = (e) => {
      // Don't reset firedRef here — let flush() guard handle it
      clearTimer();
      resetSilenceRef.current = true;

      let currentInterim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) {
          finalsRef.current += t + ' ';
        } else {
          currentInterim = t;
        }
      }
      interimRef.current = currentInterim;

      const rawText = (finalsRef.current + ' ' + interimRef.current).trim();
      const currentText = normalizePhoneWords(rawText);
      setInterimTranscript(currentText);
      if (currentText) {
        if (!speechStartedRef.current) {
          speechStartedRef.current = true;
          onSpeechStart?.();
        }
        onSpeechDetected?.(currentText);

        // Watchdog timer: automatically flush text if silence exceeds 3.0 seconds
        timerRef.current = setTimeout(() => {
          console.log('[STT] Watchdog timer triggered flush.');
          flush();
        }, 3000);
      }
    };

    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') {
        // Ignore expected timeouts
        return;
      }
      recRef.current = null;
      onError?.(e.error);
    };

    rec.onend = () => {
      recRef.current = null; // Mark instance as dead
      if (!wantRef.current || stoppedRef.current) {
        // Programmatic stop or user finished speaking — flush and cleanup
        if (!firedRef.current) flush();
        firedRef.current = false;
        setIsListening(false);
      } else {
        // Browser terminated the session naturally — restart with longer delay
        setTimeout(() => { launchRef.current?.(); }, 300);
      }
    };

    try { rec.start(); } catch { /* already running */ }
  }, [isSupported, flush, onError, onSpeechDetected, onSpeechStart, lang]);

  useEffect(() => {
    launchRef.current = launch;
  }, [launch]);

  const startListening = useCallback(() => {
    if (!isSupported || wantRef.current) return;
    wantRef.current    = true;
    stoppedRef.current = false;
    finalsRef.current  = '';
    interimRef.current = '';
    firedRef.current   = false;
    setInterimTranscript('');

    // Start Audio VAD once on startListening call
    navigator.mediaDevices.getUserMedia({ 
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        sampleRate: 16000,
      }
    }).then((stream) => {
      streamRef.current = stream;
      if (vadCleanupRef.current) {
        vadCleanupRef.current();
      }

      vadCleanupRef.current = startVAD({
        stream,
        onSpeechStart: () => {
          if (wantRef.current) {
            console.log('[STT] VAD Speech Start detected');
            speechStartedRef.current = true;
            onSpeechStart?.();
          }
        },
        onSpeechEnd: () => {
          if (wantRef.current) {
            flush();
            firedRef.current = false;
            finalsRef.current = '';
            interimRef.current = '';
            speechStartedRef.current = false;
          }
        },
        onLevelChange,
        isSpeakingRef,
        resetSilenceRef,
      });

      // Launch the Web Speech API recognizer
      launch();
    }).catch((err) => {
      console.warn('[STT] Failed to acquire microphone stream:', err);
      onError?.('permission-denied');
      wantRef.current = false;
      setIsListening(false);
    });
  }, [isSupported, launch, flush, onSpeechStart, onLevelChange, onError, isSpeakingRef]);

  const stopListening = useCallback(() => {
    wantRef.current    = false;
    stoppedRef.current = true;
    clearTimer();
    setInterimTranscript('');

    if (vadCleanupRef.current) {
      vadCleanupRef.current();
      vadCleanupRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        /* ignore */
      }
      recRef.current = null;
    }
    setIsListening(false);
  }, []);

  const clearBuffer = useCallback(() => {
    finalsRef.current = '';
    interimRef.current = '';
    setInterimTranscript('');
    clearTimer();
  }, []);

  useEffect(() => () => {
    wantRef.current = false;
    clearTimer();
    if (vadCleanupRef.current) {
      vadCleanupRef.current();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }
    if (recRef.current) {
      try {
        recRef.current.onstart = null;
        recRef.current.onresult = null;
        recRef.current.onerror = null;
        recRef.current.onend = null;
        recRef.current.abort();
      } catch {
        /* ignore */
      }
    }
  }, []);

  return { isListening, isSupported, startListening, stopListening, clearBuffer, interimTranscript };
}

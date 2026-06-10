/**
 * useBookingAgent — Production-Grade Voice Agent (Sophia)
 *
 * Voice State Machine:
 *   IDLE -> LISTENING (when session starts/mic toggled)
 *   LISTENING -> PROCESSING (when transcript is finalized)
 *   PROCESSING -> SPEAKING (when response received / TTS starts)
 *   SPEAKING -> INTERRUPTED (when user speech is detected)
 *   INTERRUPTED -> LISTENING (immediately resets voice active state)
 *   ERROR -> LISTENING (after brief recovery)
 */
import { useState, useCallback, useRef, useEffect } from 'react';
import { sendToHuggingFace } from '../services/huggingfaceService';
import { sendToGemini } from '../services/geminiService';
import { processLocalMessage } from '../services/localAgent';
import { processWorkflow, createInitialState } from '../services/workflowEngine';
import { sendEmail } from '../services/emailService';
import { useSpeechRecognition } from './useSpeechRecognition';
import { useSpeechSynthesis, pickVoice } from './useSpeechSynthesis';

const ACKNOWLEDGEMENTS = new Set(['yes', 'okay', 'yep', 'right', 'uh-huh', 'ok', 'yeah', 'mm-hmm', 'sure', 'uh', 'ah']);

function createMsg(role, text) {
  return { id: crypto.randomUUID(), role, text, timestamp: new Date() };
}

function toHistory(msgs) {
  const last10 = msgs.slice(-10);
  return last10.map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.text,
  }));
}

function genRef() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return 'LX-' + Array.from({ length: 6 }, () => c[Math.floor(Math.random() * c.length)]).join('');
}

// Helper to compute Levenshtein Edit Distance
function getEditDistance(a, b) {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const matrix = [];
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

// Check if newly recognized words contain any real user speech (not matching Sophia's spoken text)
function isNewSpeech(newWords, sophiaText) {
  if (!sophiaText || !newWords?.length) return false;

  const clean = (txt) => txt.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
  const sophiaWords = clean(sophiaText);
  const sophiaSet = new Set(sophiaWords);

  let newWordCount = 0;
  for (const word of newWords) {
    if (sophiaSet.has(word)) continue;

    // Substring match
    let isSubstring = false;
    for (const sWord of sophiaWords) {
      if (sWord.includes(word) || word.includes(sWord)) {
        isSubstring = true;
        break;
      }
    }
    if (isSubstring) continue;

    // Edit distance similarity match
    let isSimilar = false;
    for (const sWord of sophiaWords) {
      const dist = getEditDistance(word, sWord);
      const maxLen = Math.max(word.length, sWord.length);
      if (dist <= 1 || (maxLen > 4 && dist <= 2)) {
        isSimilar = true;
        break;
      }
    }
    if (isSimilar) continue;

    newWordCount++;
  }

  return newWordCount >= 1;
}

// Filters soft acknowledgements to differentiate from actual interruptions
function isRealInterruption(text) {
  if (!text) return false;
  const clean = text.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
  if (clean.length === 0) return false;

  // Full sentences (more than 2 words) are considered real interruptions
  if (clean.length > 2) return true;

  // Look for real interruption keywords or non-acknowledgement words (e.g. details like "Bangalore", "Jarvis")
  const keywords = ['wait', 'stop', 'actually', 'change', 'no', 'hold', 'cancel', 'reset', 'different', 'book', 'meeting', 'email', 'payment', 'stay', 'room', 'prompt', 'script'];
  for (const word of clean) {
    if (keywords.includes(word)) return true;
    if (!ACKNOWLEDGEMENTS.has(word)) {
      return true; // Any non-acknowledgement keyword is a real interruption
    }
  }

  return false;
}

// Helper to detect if a transcribed user message is an echo of Sophia's last spoken text
function isEcho(userText, sophiaText) {
  if (!sophiaText || !userText) return false;

  const clean = (txt) => txt.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean).join(' ');
  const cleanUser = clean(userText);
  const cleanSophia = clean(sophiaText);

  if (!cleanUser) return false;

  // 1. Exact match is always echo
  if (cleanUser === cleanSophia) return true;

  // 2. Substring check: only for longer phrases (3 or more words) that don't look like pure numbers
  const userWords = cleanUser.split(/\s+/);
  const isDigitsOnly = /^[0-9\s+]+$/.test(cleanUser);
  
  if (cleanSophia.includes(cleanUser)) {
    if (isDigitsOnly) return false; // don't block spoken numbers
    if (userWords.length < 3) return false; // don't block short answers like city or guest count
    return true; // it is an echo
  }

  // 3. Levenshtein distance check for near-exact match
  const userNoSpaces = cleanUser.replace(/\s+/g, '');
  const sophiaNoSpaces = cleanSophia.replace(/\s+/g, '');
  const dist = getEditDistance(userNoSpaces, sophiaNoSpaces);
  const maxLen = Math.max(userNoSpaces.length, sophiaNoSpaces.length);
  if (maxLen > 0 && dist / maxLen < 0.15) { // Less than 15% difference (very close)
    return true;
  }

  return false;
}

export function useBookingAgent() {
  const [messages, setMessages]         = useState(() => {
    try {
      const saved = localStorage.getItem('sophia_messages');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [bookingState, setBookingState] = useState(null);
  const [error, setError]               = useState(null);
  const [isInitialized, setIsInit]      = useState(false);
  const [voiceState, setVoiceState]     = useState('IDLE');
  const [micPermissionBlocked, setMicPermissionBlocked] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState(() => localStorage.getItem('sophia_voice') || '');
  const [voices, setVoices] = useState([]);
  const [sttLang, setSttLang] = useState(() => localStorage.getItem('sophia_stt_lang') || 'hi-IN');
  const [audioLevel, setAudioLevel] = useState(0);

  const [provider, setProvider] = useState(() => {
    return localStorage.getItem('sophia_provider') || (import.meta.env.VITE_GEMINI_API_KEY ? 'gemini' : 'huggingface');
  });
  const [geminiApiKey, setGeminiApiKey] = useState(() => {
    return localStorage.getItem('sophia_gemini_key') || import.meta.env.VITE_GEMINI_API_KEY || '';
  });
  const [hfApiKey, setHfApiKey] = useState(() => {
    return localStorage.getItem('sophia_hf_key') || import.meta.env.VITE_HF_API_KEY || '';
  });

  useEffect(() => {
    localStorage.setItem('sophia_provider', provider);
  }, [provider]);

  useEffect(() => {
    localStorage.setItem('sophia_gemini_key', geminiApiKey);
  }, [geminiApiKey]);

  useEffect(() => {
    localStorage.setItem('sophia_hf_key', hfApiKey);
  }, [hfApiKey]);

  useEffect(() => {
    const msgsToSave = messages.slice(-50);
    localStorage.setItem('sophia_messages', JSON.stringify(msgsToSave));
  }, [messages]);

  useEffect(() => {
    if ('speechSynthesis' in window) {
      const loadVoices = () => {
        const v = window.speechSynthesis.getVoices();
        if (v.length) setVoices(v);
      };
      loadVoices();
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    }
  }, []);

  useEffect(() => {
    if (selectedVoice) localStorage.setItem('sophia_voice', selectedVoice);
  }, [selectedVoice]);

  useEffect(() => {
    localStorage.setItem('sophia_stt_lang', sttLang);
  }, [sttLang]);

  // Auto-select matching voice when language or voices change
  useEffect(() => {
    if (!voices.length) return;
    const match = pickVoice(voices, sttLang);
    if (match && match.name !== selectedVoice) {
      setSelectedVoice(match.name);
    }
  }, [sttLang, voices, selectedVoice, setSelectedVoice]);

  const msgsRef    = useRef([]);
  const bsRef      = useRef(null);
  const procRef    = useRef(false);
  const resetRef   = useRef(false);

  useEffect(() => { msgsRef.current = messages; }, [messages]);
  useEffect(() => { bsRef.current = bookingState; }, [bookingState]);

  // References for AbortController, Caching, and Timing
  const abortControllerRef = useRef(null);
  const responseCacheRef   = useRef({});
  const speakTimeoutRef    = useRef(null);
  const speechStartTimestampRef = useRef(0);
  const currentSophiaTextRef = useRef('');
  const lastBargeInTranscriptRef = useRef('');
  const requestIdRef       = useRef(0);
  const lastProcessedTextRef = useRef('');
  const lastProcessedTimeRef = useRef(0);
  const selfHealingTimerRef = useRef(null);
  const fillerTimerRef = useRef(null);

  /* ── TTS (Speech Synthesis) ── */
  const { isSpeaking, speak, stop: stopSpeaking } = useSpeechSynthesis(selectedVoice, sttLang);

  const FILLERS = {
    'hi-IN': ["एक सेकंड...", "मुझे देखने दें...", "हम्म...", "ठीक है...", "बस एक पल..."],
    'en-US': ["Hmm...", "Let me see...", "One second...", "Right...", "Just a moment..."],
    'kn-IN': ["ಒಂದು ನಿಮಿಷ...", "ನೋಡೋಣ...", "ಹೂಂ...", "ಸರಿ...", "ಸ್ವಲ್ಪ ಸಮಯ ಕೊಡಿ..."],
  };

  const playFiller = useCallback(() => {
    const lang = sttLang || 'en-US';
    const list = FILLERS[lang] || FILLERS['en-US'];
    const text = list[Math.floor(Math.random() * list.length)];
    console.log('[Agent] Playing thinking filler:', text);
    speak(text);
  }, [sttLang, speak, FILLERS]);

  // References to track natural speech completion vs interruption
  const wasSpeakingRef     = useRef(false);
  const wasInterruptedRef  = useRef(false);

  const transitionTo = useCallback((nextState) => {
    setTimeout(() => {
      setVoiceState((prev) => {
        if (prev !== nextState) {
          console.log(`[Voice State Machine] Transition: ${prev} -> ${nextState}`);
          return nextState;
        }
        return prev;
      });
    }, 0);
  }, []);

  const speakingRef = useRef(false);
  const isSpeakingRef = useRef(false);

  // Handle TTS state changes to transition our state machine
  useEffect(() => {
    speakingRef.current = isSpeaking;
    isSpeakingRef.current = isSpeaking;
    if (isSpeaking) {
      transitionTo('SPEAKING');
    } else {
      setTimeout(() => {
        setVoiceState((prev) => {
          if (prev === 'SPEAKING') {
            const nextReadyState = micPermissionBlocked ? 'IDLE' : 'LISTENING';
            if (wasInterruptedRef.current) {
              console.log(`[Voice State Machine] Interrupted speech -> transitioning to ${nextReadyState}`);
              return nextReadyState;
            } else {
              console.log(`[Voice State Machine] Speech ended naturally -> transitioning to ${nextReadyState}`);
              return nextReadyState;
            }
          }
          return prev;
        });
      }, 0);
    }
  }, [isSpeaking, micPermissionBlocked, transitionTo]);

  const clearSpeakTimeout = () => {
    if (speakTimeoutRef.current) {
      clearTimeout(speakTimeoutRef.current);
      speakTimeoutRef.current = null;
    }
  };

  const schedulePostSpeechRecovery = useCallback((reqIdForSpeech) => {
    clearSpeakTimeout();
    speakTimeoutRef.current = setTimeout(() => {
      if (reqIdForSpeech !== requestIdRef.current) return;

      setVoiceState((prev) => {
        if (prev !== 'PROCESSING') return prev;

        const nextReadyState = micPermissionBlocked ? 'IDLE' : 'LISTENING';
        console.log(`[Voice State Machine] Speech did not start; recovering PROCESSING -> ${nextReadyState}`);
        return nextReadyState;
      });
    }, 1500);
  }, [micPermissionBlocked]);

  // Dedicated Interruption handler following Voice State Machine rules
  const handleInterruption = useCallback(() => {
    setVoiceState((prev) => {
      if (prev === 'SPEAKING' || prev === 'PROCESSING') {
        console.log(`[Voice State Machine] Interruption triggered from ${prev} state`);
        wasInterruptedRef.current = true;
        return 'INTERRUPTED';
      }
      return prev;
    });
  }, []);

  // Effect to clean up speech and requests when moving to INTERRUPTED, then immediately go to LISTENING
  useEffect(() => {
    if (voiceState === 'INTERRUPTED') {
      stopSpeaking();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      clearSpeakTimeout();
      transitionTo('LISTENING');
    }
  }, [voiceState, stopSpeaking, transitionTo]);

  // Effect to automatically recover from ERROR state back to LISTENING
  useEffect(() => {
    if (voiceState === 'ERROR') {
      const timer = setTimeout(() => {
        transitionTo('LISTENING');
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [voiceState, transitionTo]);

  /* ── STT (Speech Recognition) ── */
  const listenRef = useRef(false);
  const { isListening: sttListening, isSupported: sttSupported, startListening, stopListening, clearBuffer, interimTranscript } =
    useSpeechRecognition({
      isSpeakingRef,
      lang: sttLang,
      onLevelChange: (level) => setAudioLevel(level),
      onSpeechStart: () => {
        console.log('[STT] User speech start detected. Immediate interruption triggered.');
        if (speakingRef.current) {
          // No grace period for "Advanced" mode - stop instantly
          console.log('[Agent] Voice Barge-in (VAD)! Stopping Sophia.');
          handleInterruption();
        }
      },
      onSpeechDetected: (transcript) => {
        const currWords = transcript.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
        const prevWords = lastBargeInTranscriptRef.current.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
        
        lastBargeInTranscriptRef.current = transcript;

        if (currWords.length <= prevWords.length) return;

        const newWords = currWords.slice(prevWords.length);
        const newText = newWords.join(' ');

        if (speakingRef.current) {
          // Grace period check: ignore speech detected within 500ms of starting TTS
          if (Date.now() - speechStartTimestampRef.current < 500) {
            return;
          }

          // Check if new words are actual speech and not echo
          if (!isNewSpeech(newWords, currentSophiaTextRef.current)) {
            console.log('[Agent] Ignored potential Sophia echo:', newText);
            return;
          }

          // Evaluate if it's a soft acknowledgement vs a real interruption
          if (!isRealInterruption(newText)) {
            console.log('[Agent] Ignored soft acknowledgement during speaking:', newText);
            return;
          }

          console.log('[Agent] Voice Barge-in detected! Interrupted Sophia with:', newText);
          handleInterruption();
        } else if (abortControllerRef.current) {
          if (!isRealInterruption(newText)) {
            console.log('[Agent] Ignored soft acknowledgement during thinking:', newText);
            return;
          }
          console.log('[Agent] User speech detected during thinking. Interrupting.');
          handleInterruption();
        }
      },
      onResult: (text) => {
        // Automatic Language Detection
        const hindiRegex = /[\u0900-\u097F]/;
        const kannadaRegex = /[\u0C80-\u0CFF]/;
        
        if (hindiRegex.test(text) && sttLang !== 'hi-IN') {
          console.log('[Agent] Detected Hindi - Switching language automatically.');
          setSttLang('hi-IN');
        } else if (kannadaRegex.test(text) && sttLang !== 'kn-IN') {
          console.log('[Agent] Detected Kannada - Switching language automatically.');
          setSttLang('kn-IN');
        }

        // Deduplicate: ignore if same text processed recently
        const lastTime = lastProcessedTimeRef.current;
        const now = lastTime ? lastTime + 2001 : 0;
        if (lastProcessedTextRef.current === text && lastTime && now - lastTime < 2000) {
          console.log('[Agent] Ignoring duplicate STT result:', text);
          return;
        }
        lastProcessedTextRef.current = text;
        lastProcessedTimeRef.current = lastTime + 2001;
        transitionTo('PROCESSING');
        processUserMessage(text);
      },
      onError:  (code) => {
        if (code !== 'aborted' && code !== 'no-speech') {
          const isPermissionError = code === 'permission-denied' || code === 'not-allowed' || code === 'service-not-allowed';
          setError(isPermissionError ? 'Mic permission denied. You can still type your message.' : `Mic: ${code}`);
          stopListening();
          if (isPermissionError) {
            setMicPermissionBlocked(true);
            transitionTo('IDLE');
          } else {
            transitionTo('ERROR');
          }
        }
      },
    });

  useEffect(() => {
    listenRef.current = sttListening;
  }, [sttListening]);

  // Self-healing: automatically restart the microphone if voiceState is LISTENING but mic has stopped
  useEffect(() => {
    if (voiceState === 'LISTENING' && !sttListening && isInitialized && !micPermissionBlocked) {
      if (!selfHealingTimerRef.current) {
        selfHealingTimerRef.current = setTimeout(() => {
          console.log('[Agent] VoiceState is LISTENING but microphone is inactive — restarting microphone.');
          startListening();
          selfHealingTimerRef.current = null;
        }, 1000);
      }
    }
    return () => {
      if (selfHealingTimerRef.current) {
        clearTimeout(selfHealingTimerRef.current);
        selfHealingTimerRef.current = null;
      }
    };
  }, [voiceState, sttListening, isInitialized, micPermissionBlocked, startListening]);

  /* ── Clear Echo Buffer on Natural Speech End ── */
  useEffect(() => {
    if (wasSpeakingRef.current && !isSpeaking) {
      wasSpeakingRef.current = false;
      if (!wasInterruptedRef.current) {
        console.log('[Agent] Sophia finished naturally -> clearing accumulated echo buffer');
        clearBuffer();
        lastBargeInTranscriptRef.current = '';
      }
    } else if (isSpeaking) {
      wasSpeakingRef.current = true;
    }
  }, [isSpeaking, clearBuffer]);

  /* ── Process User Message ── */
  const processUserMessage = useCallback(async (userText) => {
    if (!userText?.trim()) return;

    // Discard Sophia's own spoken text if it was leaked/echoed back through the microphone
    if (currentSophiaTextRef.current && isEcho(userText, currentSophiaTextRef.current)) {
      console.log('[Agent] Discarded user message as Sophia echo:', userText);
      // Ensure the mic/VAD state machine goes back to LISTENING so the user can speak
      transitionTo(micPermissionBlocked ? 'IDLE' : 'LISTENING');
      return;
    }

    wasInterruptedRef.current = false; // Reset interruption flag
    clearSpeakTimeout();
    lastBargeInTranscriptRef.current = '';

    // If Sophia is mid-sentence, cancel her speech
    if (speakingRef.current) {
      console.log('[Agent] Interrupted Sophia speaking manually');
      stopSpeaking();
    }

    const reqId = ++requestIdRef.current;
    const isContinuing = abortControllerRef.current !== null;

    if (isContinuing) {
      console.log('[Agent] Aborting previous request to merge utterance.');
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    procRef.current = true;
    transitionTo('PROCESSING');
    setError(null);

    // Trigger thinking filler if processing takes > 1.5s
    if (fillerTimerRef.current) clearTimeout(fillerTimerRef.current);
    fillerTimerRef.current = setTimeout(() => {
      if (procRef.current && !isSpeakingRef.current) {
        playFiller();
      }
    }, 1500);

    if (!isInitialized) {
      setIsInit(true);
      const initialState = createInitialState();
      initialState.step = 'greeting';
      setBookingState(initialState);
    }

    let mergedText = userText;
    let updatedMessages = [...msgsRef.current];

    if (isContinuing) {
      // Find the last user message and merge the new text
      for (let i = updatedMessages.length - 1; i >= 0; i--) {
        if (updatedMessages[i].role === 'user') {
          mergedText = (updatedMessages[i].text + ' ' + userText).trim();
          updatedMessages[i] = {
            ...updatedMessages[i],
            text: mergedText,
            timestamp: new Date()
          };
          break;
        }
      }
      setMessages(updatedMessages);
    } else {
      const newMsg = createMsg('user', userText);
      updatedMessages.push(newMsg);
      setMessages((prev) => [...prev, newMsg]);
    }

    try {
      const historyPayload = toHistory(updatedMessages);
      const cacheKey = JSON.stringify({ history: historyPayload, message: mergedText });

      let nluResult;
      if (responseCacheRef.current[cacheKey]) {
        console.log('[Agent] Cache hit for NLU response:', mergedText);
        nluResult = responseCacheRef.current[cacheKey];
      } else {
        const fetchGemini = async () => {
          if (!geminiApiKey) {
            throw new Error('Gemini credential is not configured.');
          }
          console.log('[Agent] Contacting Google Gemini...');
          const controller = new AbortController();
          abortControllerRef.current = controller;
          return await sendToGemini(
            historyPayload,
            mergedText,
            geminiApiKey,
            controller.signal
          );
        };

        const fetchHuggingFace = async () => {
          if (!hfApiKey) {
            throw new Error('Hugging Face API key is not configured.');
          }
          console.log('[Agent] Contacting Hugging Face Qwen...');
          const controller = new AbortController();
          abortControllerRef.current = controller;
          return await sendToHuggingFace(
            historyPayload,
            mergedText,
            hfApiKey,
            controller.signal
          );
        };

        const fetchLocal = () => {
          console.log('[Agent] Falling back to offline local parser.');
          return processLocalMessage(mergedText, bsRef.current);
        };

        if (provider === 'gemini') {
          try {
            nluResult = await fetchGemini();
          } catch (err) {
            if (err.name === 'AbortError') {
              console.log('[Agent] Gemini API request aborted.');
              return;
            }
            console.warn('[Agent] Gemini API failed. Falling back to Hugging Face NLU. Error:', err);
            try {
              nluResult = await fetchHuggingFace();
            } catch (hfErr) {
              if (hfErr.name === 'AbortError') {
                console.log('[Agent] Hugging Face API request aborted.');
                return;
              }
              console.warn('[Agent] Hugging Face fallback failed. Falling back to Local NLU. Error:', hfErr);
              nluResult = fetchLocal();
            }
          }
        } else if (provider === 'huggingface') {
          try {
            nluResult = await fetchHuggingFace();
          } catch (err) {
            if (err.name === 'AbortError') {
              console.log('[Agent] Hugging Face API request aborted.');
              return;
            }
            console.warn('[Agent] Hugging Face API failed. Falling back to Gemini NLU. Error:', err);
            if (geminiApiKey) {
              try {
                nluResult = await fetchGemini();
              } catch (gemErr) {
                if (gemErr.name === 'AbortError') {
                  console.log('[Agent] Gemini API request aborted.');
                  return;
                }
                console.warn('[Agent] Gemini fallback failed. Falling back to Local NLU. Error:', gemErr);
                nluResult = fetchLocal();
              }
            } else {
              nluResult = fetchLocal();
            }
          }
        } else {
          nluResult = fetchLocal();
        }

        if (reqId !== requestIdRef.current) return;
        const cache = responseCacheRef.current;
        const keys = Object.keys(cache);
        if (keys.length >= 50) {
          delete cache[keys[0]];
        }
        responseCacheRef.current[cacheKey] = nluResult;
      }

      if (fillerTimerRef.current) {
        clearTimeout(fillerTimerRef.current);
        fillerTimerRef.current = null;
      }

      if (reqId !== requestIdRef.current) return;

      // Route intent and entities through our Workflow Engine deterministically
      const workflowResult = processWorkflow(bsRef.current, nluResult, mergedText);
      const { text, bookingState: newState } = workflowResult;

      let st = newState;
      if (st?.confirmed || st?.step === 'confirmed') {
        if (!st.referenceNumber) st.referenceNumber = genRef();

        // Redirect actions for browser integrations on confirmation
        if (st.bookingType === 'whatsapp') {
          const phone = st.phone ? st.phone.replace(/[^0-9+]/g, '') : '';
          const msgBody = st.messageBody || '';
          const waUrl = `https://wa.me/${encodeURIComponent(phone)}?text=${encodeURIComponent(msgBody)}`;
          console.log('[Agent] Opening WhatsApp Web URL:', waUrl);
          window.open(waUrl, '_blank');
        } else if (st.bookingType === 'email') {
          const recipient = st.recipient || '';
          const subject = st.subject || '';
          const body = st.messageBody || '';

          const emailApiKey = import.meta.env.VITE_EMAIL_API_KEY;
          const emailProvider = import.meta.env.VITE_EMAIL_PROVIDER || 'resend';
          const emailFrom = import.meta.env.VITE_EMAIL_FROM || 'Sophia AI <onboarding@resend.dev>';

          if (emailApiKey && recipient) {
            sendEmail({
              to: recipient,
              subject,
              body,
              provider: emailProvider,
              apiKey: emailApiKey,
              from: emailFrom,
            })
              .then((res) => {
                console.log('[Agent] Email sent via API:', res);
                setMessages((prev) => [...prev, createMsg('assistant', `✅ Email sent to ${recipient} via ${emailProvider}`)]);
              })
              .catch((err) => {
                console.error('[Agent] Email API error:', err);
                setMessages((prev) => [...prev, createMsg('assistant', `❌ Failed to send email: ${err.message}`)]);
              });
          } else if (recipient) {
            const mailtoUrl = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
            console.log('[Agent] No API key, falling back to mailto:', mailtoUrl);
            window.open(mailtoUrl, '_self');
          }
        }
      }

      setMessages((prev) => [...prev, createMsg('assistant', text)]);
      if (st) setBookingState(st);

      // Low latency mode: start speaking response immediately without arbitrary delays!
      if (reqId === requestIdRef.current) {
        speechStartTimestampRef.current = Date.now();
        currentSophiaTextRef.current = text;
        lastBargeInTranscriptRef.current = '';
        wasInterruptedRef.current = false;
        const didStartSpeech = speak(text);
        if (!didStartSpeech) {
          transitionTo(micPermissionBlocked ? 'IDLE' : 'LISTENING');
        }
        schedulePostSpeechRecovery(reqId);
      }

    } catch (err) {
      if (fillerTimerRef.current) {
        clearTimeout(fillerTimerRef.current);
        fillerTimerRef.current = null;
      }
      if (reqId !== requestIdRef.current) return;
      if (err.name === 'AbortError') {
        console.log('[Agent] API request aborted.');
        return;
      }
      console.error('[Agent] API error:', err);
      const msg = err.message || 'Something went wrong. Please try again.';
      setError(msg);
      setMessages((prev) => [...prev, createMsg('assistant', msg)]);
      transitionTo('ERROR');

      speechStartTimestampRef.current = Date.now();
      currentSophiaTextRef.current = msg;
      lastBargeInTranscriptRef.current = '';
      const didStartSpeech = speak(msg);
      if (!didStartSpeech) {
        transitionTo(micPermissionBlocked ? 'IDLE' : 'LISTENING');
      }
      schedulePostSpeechRecovery(reqId);
    } finally {
      if (reqId === requestIdRef.current) {
        procRef.current = false;
        if (fillerTimerRef.current) {
          clearTimeout(fillerTimerRef.current);
          fillerTimerRef.current = null;
        }
      }
    }
  }, [speak, stopSpeaking, isInitialized, transitionTo, provider, geminiApiKey, hfApiKey, micPermissionBlocked, schedulePostSpeechRecovery, playFiller]);

  /* ── Sophia Greeting manually triggered ── */
  const startConversation = useCallback(() => {
    if (isInitialized) return;
    setIsInit(true);
    const greetings = {
      'hi-IN': "नमस्ते! मैं सोफिया हूँ, आपकी AI वॉइस असिस्टेंट। मैं आपकी कैसे मदद कर सकती हूँ?",
      'kn-IN': "ನಮಸ್ಕಾರ! ನಾನು ಸೋಫಿಯಾ, ನಿಮ್ಮ AI ಧ್ವನಿ ಸಹಾಯಕ. ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?",
      'ta-IN': "வணக்கம்! நான் சோபியா, உங்கள் AI குரல் உதவியாளர். நான் உங்களுக்கு எப்படி உதவ முடியும்?",
      'te-IN': "నమస్కారం! నేను సోఫియా, మీ AI వాయిస్ అసిస్టెంట్. నేను మీకు ఎలా సహాయం చేయగలను?",
      'mr-IN': "नमस्कार! मी सोफिया, तुमची AI व्हॉइस असिस्टंट. मी तुम्हाला कशी मदत करू शकते?",
      'gu-IN': "નમસ્તે! હું ಸೋಫಿಯಾ, તમારી AI વૉઇಸ આસિસ્ટન્ટ. હું તમારી કેવી રીતે મદદ કરી શકું?",
      'bn-IN': "নমস্কার! আমি সোফিয়া, আপনার AI ভয়েস অ্যাসিস্ট্যান্ট। আমি আপনাকে কিভাবে সাহায্য করতে পারি?",
    };
    const greeting = greetings[sttLang] || "Hello! I'm Sophia, your general-purpose AI voice assistant. How can I help you today?";
    setMessages([createMsg('assistant', greeting)]);
    
    const initialState = createInitialState();
    initialState.step = 'greeting';
    setBookingState(initialState);

    speechStartTimestampRef.current = Date.now();
    currentSophiaTextRef.current = greeting;
    lastBargeInTranscriptRef.current = '';
    wasInterruptedRef.current = false;
    
    // Set state machine to LISTENING initially since mic is starting
    transitionTo('LISTENING');
    speak(greeting);

    // Turn microphone on immediately to allow immediate barge-in
    startListening();
  }, [isInitialized, speak, startListening, transitionTo, sttLang]);

  /* ── Toggle Mic (Manual Barge-in) ── */
  const toggleMic = useCallback(() => {
    if (listenRef.current) {
      stopListening();
      setAudioLevel(0);
      transitionTo('IDLE');
    } else {
      setMicPermissionBlocked(false);
      clearSpeakTimeout();
      if (speakingRef.current) {
        wasInterruptedRef.current = true; // Mark manual interrupt
        stopSpeaking();
      }
      transitionTo('LISTENING');
      startListening();
    }
  }, [startListening, stopListening, stopSpeaking, transitionTo]);

  /* ── Reset Booking Flow ── */
  const resetBooking = useCallback(() => {
    resetRef.current = true;
    clearSpeakTimeout();
    stopSpeaking();
    stopListening();
    wasInterruptedRef.current = false;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    procRef.current = false;
    setError(null);
    setMicPermissionBlocked(false);
    lastBargeInTranscriptRef.current = '';

    // Auto-restart the conversation immediately
    setIsInit(true);

    const greetings = {
      'hi-IN': "नमस्ते! मैं सोफिया हूँ, आपकी AI वॉइस असिस्टेंट। मैं आपकी कैसे मदद कर सकती हूँ?",
      'kn-IN': "ನಮಸ್ಕಾರ! ನಾನು ಸೋಫಿಯಾ, ನಿಮ್ಮ AI ಧ್ವನಿ ಸಹಾಯಕ. ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?",
      'ta-IN': "வணக்கம்! நான் சோபியா, உங்கள் AI குரல் உதவியாளர். நான் உங்களுக்கு எப்படி உதವ முடியும்?",
      'te-IN': "నమస్కారం! నేను సోఫియా, మీ AI వాయిస్ అసిస్టెంట్. నేను మీకు ఎలా సహాయం చేయగలను?",
      'mr-IN': "नमस्कार! मी सोफिया, तुमची AI व्हॉइस असिस्टंट. मी तुम्हाला कशी मदत करू शकते?",
      'gu-IN': "નમસ્તે! હું સોફಿಯಾ, તમારી AI વૉઇસ આસિસ્ટન્ટ. હું તમારી કેવી રીતે મદદ કરી શકું?",
      'bn-IN': "নমস্কার! আমি সোফিয়া, আপনার AI ভয়েস অ্যাসিস্ট্যান্ট। আমি আপনাকে কিভাবে সাহায্য করতে পারি?",
    };
    const greeting = greetings[sttLang] || "Hello! I'm Sophia, your general-purpose AI voice assistant. How can I help you today?";
    setMessages([createMsg('assistant', greeting)]);
    
    const initialState = createInitialState();
    initialState.step = 'greeting';
    setBookingState(initialState);

    speechStartTimestampRef.current = Date.now();
    currentSophiaTextRef.current = greeting;
    
    // Set state machine to LISTENING initially since mic is starting
    transitionTo('LISTENING');
    speak(greeting);

    // Turn microphone on immediately to allow immediate barge-in
    startListening();

    setTimeout(() => { resetRef.current = false; }, 300);
  }, [stopSpeaking, stopListening, transitionTo, sttLang, speak, startListening]);

  const exportConversation = useCallback(() => {
    const data = {
      exportedAt: new Date().toISOString(),
      messages: messages.map(m => ({
        role: m.role,
        text: m.text,
        timestamp: m.timestamp,
      })),
      bookingState,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sophia-conversation-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [messages, bookingState]);

  return {
    messages,
    bookingState,
    isLoading: voiceState === 'PROCESSING',
    isListening: voiceState === 'LISTENING',
    isSpeaking: voiceState === 'SPEAKING',
    error,
    sttSupported,
    isInitialized,
    voiceState,
    sendMessage: processUserMessage,
    toggleMic,
    resetBooking,
    stopSpeaking,
    startConversation,
    provider,
    setProvider,
    geminiApiKey,
    setGeminiApiKey,
    hfApiKey,
    setHfApiKey,
    interimTranscript,
    voices,
    selectedVoice,
    setSelectedVoice,
    exportConversation,
    sttLang,
    setSttLang,
    audioLevel,
  };
}

/**
 * useSpeechSynthesis — Streaming Sentence-Progressive TTS Hook
 *
 * Splitting responses into sentences dynamically. Speaks the first sentence immediately
 * (minimizing latency to <200ms) and queues the rest to play consecutively.
 */
import { useState, useCallback, useRef, useEffect } from 'react';

const PRIORITY_VOICES = [
  'Microsoft Aria',
  'Microsoft Jenny',
  'Google UK English Female',
  'Google US English Female',
  'Google US English',
  'Google UK English',
  'Microsoft Swara',
  'Google हिन्दी',
  'Microsoft Madhur',
  'Google Kannada',
];

const FALLBACK_FEMALE_KEYWORDS = [
  'Microsoft Zira', 'Samantha', 'Karen', 'Moira',
  'Tessa', 'Fiona', 'Victoria', 'Female', 'Zira', 'Jenny',
  'Aria', 'Sara', 'Heera', 'Hazel', 'Swara', 'Pallavi',
];

function pickVoice(voices, lang = 'en-US') {
  if (!voices?.length) return null;
  const langPrefix = lang.split('-')[0];
  
  // 1. Strict priority match for the language
  for (const kw of PRIORITY_VOICES) {
    const m = voices.find((v) => v.lang.startsWith(langPrefix) && v.name.includes(kw));
    if (m) return m;
  }
  
  // 2. Generic female tag match for the language
  const gen = voices.find((v) => v.lang.startsWith(langPrefix) && v.name.toLowerCase().includes('female'));
  if (gen) return gen;

  // 3. Fallback female names for the language
  for (const kw of FALLBACK_FEMALE_KEYWORDS) {
    const m = voices.find((v) => v.lang.startsWith(langPrefix) && v.name.toLowerCase().includes(kw.toLowerCase()));
    if (m) return m;
  }

  // 4. Default voice for the language
  return voices.find((v) => v.lang.startsWith(langPrefix)) || voices.find((v) => v.lang.startsWith('en')) || null;
}

export { pickVoice };

export function useSpeechSynthesis(selectedVoice, lang = 'en-US') {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSupported]               = useState(() => 'speechSynthesis' in window);
  const voiceRef                    = useRef(null);
  const keepAliveRef                = useRef(null);

  // References for streaming sentence queue
  const queueRef = useRef([]);
  const isSpeakingRef = useRef(false);
  const speakNextRef = useRef(null);

  useEffect(() => {
    if (!isSupported) return;
    const load = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length) {
        console.log('[TTS] Available voices:', voices.map(v => `${v.name} (${v.lang})`).join(', '));
      }
      const langPrefix = lang.split('-')[0];
      if (selectedVoice && voices.find(v => v.name === selectedVoice)?.lang.startsWith(langPrefix)) {
        const v = voices.find(voice => voice.name === selectedVoice);
        if (v) { voiceRef.current = v; console.log('[TTS] Selected Voice:', v.name, '(' + v.lang + ')'); }
      } else {
        const v = pickVoice(voices, lang);
        if (v) { voiceRef.current = v; console.log('[TTS] Loaded Voice:', v.name, '(' + v.lang + ')'); }
        else { console.log('[TTS] No matching voice found for', lang, '- voices loaded:', voices.length); }
      }
    };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load);
  }, [isSupported, selectedVoice, lang]);

  const speakNext = useCallback(() => {
    if (queueRef.current.length === 0) {
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      if (keepAliveRef.current) {
        clearInterval(keepAliveRef.current);
        keepAliveRef.current = null;
      }
      return;
    }

    const nextText = queueRef.current.shift();
    if (!nextText) {
      speakNextRef.current?.();
      return;
    }

    const u = new SpeechSynthesisUtterance(nextText);
    u.lang   = lang;
    u.rate   = 0.95;   // Warm, natural pace
    u.pitch  = 1.05;   // Warm feminine tone
    u.volume = 1.0;   // Full volume

    if (!voiceRef.current) {
      voiceRef.current = pickVoice(window.speechSynthesis.getVoices(), lang);
    }
    if (voiceRef.current && voiceRef.current.lang.startsWith(lang.split('-')[0])) {
      u.voice = voiceRef.current;
    }
    console.log('[TTS] speakNext: voice=' + (u.voice?.name || 'none'), 'lang=' + lang, 'text=' + nextText.slice(0, 30));

    u.onstart = () => {
      setIsSpeaking(true);
      isSpeakingRef.current = true;
    };

    u.onend = () => {
      speakNextRef.current?.();
    };

    u.onerror = (e) => {
      if (e.error !== 'interrupted') {
        console.error('[TTS] Error playing queue item:', e.error);
      }
      speakNextRef.current?.();
    };

    setIsSpeaking(true);
    isSpeakingRef.current = true;

    try {
      window.speechSynthesis.speak(u);
    } catch (err) {
      console.error('[TTS] Error speaking queue item:', err);
      queueRef.current = [];
      setIsSpeaking(false);
      isSpeakingRef.current = false;
    }
  }, [lang]);

  useEffect(() => {
    speakNextRef.current = speakNext;
  }, [speakNext]);

  const speak = useCallback((text) => {
    if (!isSupported || !text) return false;
    
    if (keepAliveRef.current) {
      clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }

    // Cancel all ongoing speeches and clear the queue
    window.speechSynthesis.cancel();
    queueRef.current = [];

    // Split text into sentences using lookbehind to keep punctuation marks
    const sentences = text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (sentences.length === 0) return false;

    // Speak first sentence immediately, queue the rest
    const first = sentences.shift();
    queueRef.current = sentences;

    const u = new SpeechSynthesisUtterance(first);
    u.lang   = lang;
    u.rate   = 0.95;
    u.pitch  = 1.05;
    u.volume = 1.0;

    if (!voiceRef.current) {
      voiceRef.current = pickVoice(window.speechSynthesis.getVoices(), lang);
    }
    if (voiceRef.current && voiceRef.current.lang.startsWith(lang.split('-')[0])) {
      u.voice = voiceRef.current;
    }
    console.log('[TTS] speak: voice=' + (u.voice?.name || 'none'), 'lang=' + lang, 'text=' + first.slice(0, 40));

    u.onstart = () => {
      setIsSpeaking(true);
      isSpeakingRef.current = true;
    };

    // Workaround Chrome 15s freeze bug
    keepAliveRef.current = setInterval(() => {
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      } else {
        clearInterval(keepAliveRef.current);
        keepAliveRef.current = null;
      }
    }, 10000);

    u.onend = () => {
      speakNextRef.current?.();
    };

    u.onerror = (e) => {
      if (e.error !== 'interrupted') {
        console.error('[TTS] Error starting queue:', e.error);
      }
      speakNextRef.current?.();
    };

    setIsSpeaking(true);
    isSpeakingRef.current = true;

    try {
      window.speechSynthesis.speak(u);
      return true;
    } catch (err) {
      console.error('[TTS] Error starting speech:', err);
      queueRef.current = [];
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      return false;
    }
  }, [isSupported, lang]);

  const queueSentence = useCallback((sentence) => {
    if (!sentence?.trim()) return;
    queueRef.current.push(sentence.trim());
    if (!isSpeakingRef.current) {
      speakNextRef.current?.();
    }
  }, []);

  const stop = useCallback(() => {
    queueRef.current = [];
    if (keepAliveRef.current) {
      clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    isSpeakingRef.current = false;
  }, []);

  return { isSpeaking, isSupported, speak, queueSentence, stop };
}

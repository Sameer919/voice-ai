/**
 * Web Audio API Voice Activity Detector (VAD)
 * Performs real-time volume energy analysis on the microphone stream.
 */
export function startVAD({ stream, onSpeechStart, onSpeechEnd, onLevelChange, isSpeakingRef, resetSilenceRef }) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    console.warn('[VAD] AudioContext not supported in this browser.');
    return () => {};
  }

  const audioContext = new AudioContextClass();
  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 256;
  source.connect(analyser);

  const bufferLength = analyser.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);

  let speechActive = false;
  let silenceStart = 0;
  let speechStartCounter = 0;
  let intervalId = null;
  let wasSpeaking = false;

  // Configuration Constants
  const BASE_THRESHOLD = 1.2; // Even more sensitive
  const SPEAKING_THRESHOLD_OFFSET = 30; // Slightly lower offset to allow easier barge-in
  const SPEECH_START_FRAMES = 1; // Instant start
  const SILENCE_TIMEOUT = 1200; // Much shorter silence window for faster conversational turn-taking (1.2s)

  intervalId = setInterval(() => {
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }

    analyser.getByteFrequencyData(dataArray);

    // Calculate level for visualization
    if (onLevelChange) {
      let sum = 0;
      for (let i = 0; i < bufferLength; i++) {
        sum += dataArray[i];
      }
      const level = sum / bufferLength;
      onLevelChange(level);
    }

    // Explicit silence timer reset (triggered by Web Speech API activity)
    if (resetSilenceRef?.current) {
      silenceStart = 0;
      resetSilenceRef.current = false;
    }

    // Reset silence timer when Sophia finishes speaking to give user a full window
    const isSpeaking = !!isSpeakingRef?.current;
    if (wasSpeaking && !isSpeaking) {
      console.log('[VAD] Sophia stopped speaking — resetting silence timer to prevent premature flush.');
      silenceStart = 0;
    }
    wasSpeaking = isSpeaking;

    analyser.getByteFrequencyData(dataArray);

    // Calculate energy/RMS focusing on speech frequencies (indices 4-30 ≈ 150Hz-1.2kHz)
    // Human speech formants are typically in this range. Skip very low (fan noise) and very high.
    let sum = 0;
    let count = 0;
    const speechStartIdx = 4;   // ~150Hz
    const speechEndIdx = Math.min(30, bufferLength - 1); // ~1.2kHz
    for (let i = speechStartIdx; i <= speechEndIdx; i++) {
      sum += dataArray[i] * dataArray[i];
      count++;
    }
    const rms = Math.sqrt(sum / count);

    // Adaptive threshold depending on whether the AI agent is actively speaking
    const threshold = isSpeakingRef?.current 
      ? (BASE_THRESHOLD + SPEAKING_THRESHOLD_OFFSET)
      : BASE_THRESHOLD;

    if (rms > threshold) {
      silenceStart = 0;
      if (!speechActive) {
        speechStartCounter++;
        if (speechStartCounter >= SPEECH_START_FRAMES) {
          speechActive = true;
          console.log('[VAD] Speech started! RMS:', rms.toFixed(1));
          onSpeechStart?.();
        }
      }
    } else {
      speechStartCounter = 0;
      if (speechActive) {
        if (silenceStart === 0) {
          silenceStart = Date.now();
        } else if (Date.now() - silenceStart > SILENCE_TIMEOUT) {
          speechActive = false;
          silenceStart = 0;
          console.log('[VAD] Speech ended (silence limit).');
          onSpeechEnd?.();
        }
      }
    }
  }, 30);

  return () => {
    clearInterval(intervalId);
    try {
      source.disconnect();
      analyser.disconnect();
      audioContext.close();
    } catch {
      // ignore context cleanup errors
    }
  };
}

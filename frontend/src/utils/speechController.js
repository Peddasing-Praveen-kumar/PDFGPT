import { useCallback, useEffect, useRef, useState } from 'react';
import { transcribeAudioBlob } from '../api';

export const VOICE_SETTINGS_KEY = 'workshop_omega_voice_settings';

export const DEFAULT_VOICE_SETTINGS = {
  language: 'en',
  rate: 1.0,
  pitch: 1.0,
  volume: 1.0,
  selectedVoiceURI: '',
  micDeviceId: '',
  autoSubmitVoice: true,
  importantOnly: false,
  showCaptions: true,
  readCode: false,
};

export function useVoiceSettings() {
  const [settings, setSettings] = useState(() => {
    if (typeof window === 'undefined') return DEFAULT_VOICE_SETTINGS;
    try {
      const saved = window.localStorage.getItem(VOICE_SETTINGS_KEY);
      if (!saved) return DEFAULT_VOICE_SETTINGS;
      return { ...DEFAULT_VOICE_SETTINGS, ...JSON.parse(saved) };
    } catch {
      return DEFAULT_VOICE_SETTINGS;
    }
  });

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) };
      try {
        window.localStorage.setItem(VOICE_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  return { settings, updateSettings };
}

/**
 * Attaches an explicit MediaStream to a Web Audio AnalyserNode for genuine live
 * microphone level + frequency bar visualization. Strictly stops RAF & closes AudioContext on cleanup.
 */
export function useAudioLevelAnalyser() {
  const [audioLevel, setAudioLevel] = useState(0);
  const [frequencyBins, setFrequencyBins] = useState(null);
  const ctxRef = useRef(null);
  const sourceRef = useRef(null);
  const rafRef = useRef(0);

  const stopAnalyser = useCallback(() => {
    if (rafRef.current && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    try {
      sourceRef.current?.disconnect?.();
    } catch {
      // Ignore disconnect errors
    }
    sourceRef.current = null;
    if (ctxRef.current) {
      try {
        ctxRef.current.close?.().catch?.(() => {});
      } catch {
        // Ignore close errors
      }
      ctxRef.current = null;
    }
    setAudioLevel(0);
    setFrequencyBins(null);
  }, []);

  const attachStream = useCallback(
    (stream) => {
      stopAnalyser();
      if (typeof window === 'undefined' || !stream) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        const ctx = new AudioCtx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(analyser);
        ctxRef.current = ctx;
        sourceRef.current = source;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!ctxRef.current) return;
          analyser.getByteFrequencyData(dataArray);
          let sumSq = 0;
          const bins = [];
          const count = Math.min(16, dataArray.length);
          for (let i = 0; i < dataArray.length; i += 1) {
            const norm = dataArray[i] / 255;
            sumSq += norm * norm;
            if (i < count) bins.push(Number(norm.toFixed(3)));
          }
          const rms = Math.min(1, Math.sqrt(sumSq / Math.max(1, dataArray.length)) * 1.9);
          setAudioLevel(Number(rms.toFixed(3)));
          setFrequencyBins(bins);
          rafRef.current = window.requestAnimationFrame(tick);
        };
        rafRef.current = window.requestAnimationFrame(tick);
      } catch {
        stopAnalyser();
      }
    },
    [stopAnalyser]
  );

  useEffect(() => () => stopAnalyser(), [stopAnalyser]);

  return { audioLevel, frequencyBins, attachStream, stopAnalyser };
}

export const LANGUAGE_BCP47 = {
  en: 'en-US',
  te: 'te-IN',
  hi: 'hi-IN',
};

const LANGUAGE_LABELS = {
  en: 'English',
  te: 'Telugu',
  hi: 'Hindi',
};

export function isSpeechRecognitionSupported() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
  );
}

export function isSpeechSynthesisSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Normalize assistant Markdown + inline citations into clean, speakable plain text.
 * By default code blocks are replaced with a concise spoken cue unless readCode is true.
 */
export function prepareSpeechText(rawText, { readCode = false } = {}) {
  let text = String(rawText || '');
  if (!text.trim()) return '';

  // Handle fenced code blocks first so internal symbols don't pollute normal prose cleanup.
  text = text.replace(/```[\w-]*\r?\n([\s\S]*?)```/g, (_match, codeBody) => {
    if (readCode) {
      return ` Code snippet: ${String(codeBody || '').trim()}. `;
    }
    return ' See the code snippet on screen. ';
  });

  // Unclosed trailing fence fallback.
  text = text.replace(/```[\w-]*\r?\n([\s\S]*)$/g, (_match, codeBody) =>
    readCode ? ` ${String(codeBody || '').trim()} ` : ' See code snippet on screen. '
  );

  // Remove citation brackets like [1], [2], or [P1].
  text = text.replace(/\[(?:\d+|D\d+-P\d+|P\d+)\]/g, '');
  // Convert markdown links [label](url) -> label.
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1');
  // Strip inline code backticks while preserving identifier text.
  text = text.replace(/`([^`]+)`/g, '$1');
  // Strip headings, bold/italic markers, blockquotes, and math delimiters.
  text = text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\$\$([\s\S]*?)\$\$/g, ' $1 ')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/^[-*]\s+/gm, '');

  // Clean up table pipes.
  text = text.replace(/\|/g, ', ');

  return text
    .replace(/\r?\n+/g, '. ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();
}

/**
 * Split long speech text into sentence-aware chunks (<= maxChars) so SpeechSynthesis
 * avoids silent truncation on desktop/mobile browser engines.
 */
export function splitSpeechChunks(text, maxChars = 220) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.split(/(?<=[.!?])\s+/);
  const chunks = [];
  let buf = '';

  for (const sentence of sentences) {
    const s = sentence.trim();
    if (!s) continue;
    if (!buf) {
      if (s.length <= maxChars) {
        buf = s;
      } else {
        // Word-split extra-long sentence safely.
        const words = s.split(/\s+/);
        let wordBuf = '';
        for (const w of words) {
          if (wordBuf && wordBuf.length + 1 + w.length > maxChars) {
            chunks.push(wordBuf);
            wordBuf = w;
          } else {
            wordBuf = wordBuf ? `${wordBuf} ${w}` : w;
          }
        }
        if (wordBuf) buf = wordBuf;
      }
    } else if (buf.length + 1 + s.length <= maxChars) {
      buf = `${buf} ${s}`;
    } else {
      chunks.push(buf);
      buf = s.length <= maxChars ? s : '';
      if (!buf) {
        chunks.push(...splitSpeechChunks(s, maxChars));
      }
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

export function findBestVoice(voices, language) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const targetLocale = (LANGUAGE_BCP47[language] || 'en-US').toLowerCase();
  const baseLang = targetLocale.split('-')[0];

  const exact = voices.find((v) => String(v.lang || '').toLowerCase() === targetLocale);
  if (exact) return exact;

  const prefix = voices.find((v) =>
    String(v.lang || '')
      .toLowerCase()
      .startsWith(`${baseLang}-`)
  );
  if (prefix) return prefix;

  const bare = voices.find((v) => String(v.lang || '').toLowerCase() === baseLang);
  return bare || null;
}

export function mapRecognitionError(errorCode) {
  switch (String(errorCode || '').toLowerCase()) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission denied. Enable mic access in browser settings or type your question.';
    case 'no-speech':
      return 'No speech was detected. Try speaking clearly closer to your microphone.';
    case 'audio-capture':
      return 'No working microphone was detected on this device.';
    case 'network':
      return 'Browser speech recognition service is unavailable (network error). Please type your question.';
    case 'aborted':
      return '';
    default:
      return 'Voice input could not complete. Please try again or type your question.';
  }
}

export function useSpeechRecognition({
  language = 'en',
  onFinalTranscript,
  onBeforeStart,
} = {}) {
  const supported = isSpeechRecognitionSupported();
  const [status, setStatus] = useState(supported ? 'idle' : 'unsupported');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState(null);

  const recRef = useRef(null);
  const activeLockRef = useRef(false);
  const manualStopRef = useRef(false);
  const latestFinalCbRef = useRef(onFinalTranscript);
  const beforeStartCbRef = useRef(onBeforeStart);

  latestFinalCbRef.current = onFinalTranscript;
  beforeStartCbRef.current = onBeforeStart;

  const cleanupInstance = useCallback((rec) => {
    if (!rec) return;
    rec.onstart = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
  }, []);

  const stop = useCallback(() => {
    manualStopRef.current = true;
    const rec = recRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors on already-ended instances.
      }
    }
    activeLockRef.current = false;
    setInterimTranscript('');
    setStatus(isSpeechRecognitionSupported() ? 'idle' : 'unsupported');
  }, []);

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      const rec = recRef.current;
      if (rec) {
        cleanupInstance(rec);
        try {
          if (typeof rec.abort === 'function') rec.abort();
          else rec.stop?.();
        } catch {
          // Ignore unmount cleanup errors.
        }
        recRef.current = null;
      }
      activeLockRef.current = false;
    };
  }, [cleanupInstance]);

  const toggle = useCallback(() => {
    setError(null);
    if (!isSpeechRecognitionSupported()) {
      setStatus('unsupported');
      setError('Speech recognition is unavailable in this browser; please type your question.');
      return;
    }

    if (activeLockRef.current || status === 'listening' || status === 'requesting_permission') {
      stop();
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setStatus('unsupported');
      setError('Speech recognition is unavailable in this browser.');
      return;
    }

    // Always cancel any active TTS playback before turning on microphone capture.
    try {
      beforeStartCbRef.current?.();
    } catch {
      // Ignore pre-start hook errors.
    }

    manualStopRef.current = false;
    activeLockRef.current = true;
    setInterimTranscript('');
    setStatus('requesting_permission');

    try {
      const rec = new SpeechRec();
      rec.lang = LANGUAGE_BCP47[language] || 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        setStatus('listening');
      };

      rec.onresult = (evt) => {
        const results = evt?.results;
        if (!results) return;
        let finalJoined = '';
        let interimJoined = '';
        const startIdx = typeof evt.resultIndex === 'number' ? evt.resultIndex : 0;
        for (let i = startIdx; i < results.length; i += 1) {
          const item = results[i];
          const textPart = item?.[0]?.transcript || '';
          if (!textPart) continue;
          if (item.isFinal) {
            finalJoined = finalJoined ? `${finalJoined} ${textPart}` : textPart;
          } else {
            interimJoined = interimJoined ? `${interimJoined} ${textPart}` : textPart;
          }
        }
        setInterimTranscript(interimJoined.trim());
        const cleanFinal = finalJoined.trim();
        if (cleanFinal) {
          setStatus('processing');
          latestFinalCbRef.current?.(cleanFinal);
          setInterimTranscript('');
          setStatus('transcript_ready');
        }
      };

      rec.onerror = (evt) => {
        cleanupInstance(rec);
        recRef.current = null;
        activeLockRef.current = false;
        setInterimTranscript('');
        if (manualStopRef.current && evt?.error === 'aborted') {
          setStatus('idle');
          return;
        }
        const friendly = mapRecognitionError(evt?.error);
        if (friendly) {
          setError(friendly);
          setStatus('error');
        } else {
          setStatus('idle');
        }
      };

      rec.onend = () => {
        cleanupInstance(rec);
        recRef.current = null;
        activeLockRef.current = false;
        setInterimTranscript('');
        setStatus((prev) => (prev === 'error' || prev === 'transcript_ready' ? prev : 'idle'));
      };

      recRef.current = rec;
      rec.start();
    } catch {
      recRef.current = null;
      activeLockRef.current = false;
      setInterimTranscript('');
      setStatus('error');
      setError('Could not start voice input. Check browser microphone support and permissions.');
    }
  }, [cleanupInstance, language, status, stop]);

  const clearError = useCallback(() => setError(null), []);

  return {
    supported,
    status,
    listening: status === 'listening' || status === 'requesting_permission',
    interimTranscript,
    error,
    toggle,
    stop,
    clearError,
  };
}

export function useSpeechSynthesis({ language = 'en', onPlaybackComplete, onSentenceChange } = {}) {
  const supported = isSpeechSynthesisSupported();
  const [status, setStatus] = useState(supported ? 'idle' : 'unsupported');
  const [activeMessageId, setActiveMessageId] = useState(null);
  const [voices, setVoices] = useState(() => {
    if (!supported) return [];
    try {
      return window.speechSynthesis.getVoices() || [];
    } catch {
      return [];
    }
  });
  const [rate, setRate] = useState(1.0);
  const [pitch, setPitch] = useState(1.0);
  const [volume, setVolume] = useState(1.0);
  const [readCode, setReadCode] = useState(false);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [voiceWarning, setVoiceWarning] = useState(null);
  const [sentences, setSentences] = useState([]);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState(-1);

  const tokenRef = useRef(0);
  const lastSpokenRef = useRef({ messageId: null, rawText: '', chunks: [] });
  const completeCbRef = useRef(onPlaybackComplete);
  const sentenceCbRef = useRef(onSentenceChange);
  completeCbRef.current = onPlaybackComplete;
  sentenceCbRef.current = onSentenceChange;

  useEffect(() => {
    if (!supported) return undefined;
    const syncVoices = () => {
      try {
        setVoices(window.speechSynthesis.getVoices() || []);
      } catch {
        setVoices([]);
      }
    };
    syncVoices();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', syncVoices);
      return () => synth.removeEventListener('voiceschanged', syncVoices);
    }
    const prevHandler = synth.onvoiceschanged;
    synth.onvoiceschanged = syncVoices;
    return () => {
      if (synth.onvoiceschanged === syncVoices) {
        synth.onvoiceschanged = prevHandler || null;
      }
    };
  }, [supported]);

  const stop = useCallback(() => {
    tokenRef.current += 1;
    if (isSpeechSynthesisSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors.
      }
    }
    setActiveMessageId(null);
    setActiveSentenceIndex(-1);
    setStatus(isSpeechSynthesisSupported() ? 'idle' : 'unsupported');
  }, []);

  useEffect(() => {
    return () => {
      tokenRef.current += 1;
      if (isSpeechSynthesisSupported()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore unmount cancel errors.
        }
      }
    };
  }, []);

  const speakMessage = useCallback(
    (messageId, rawText, { readCodeOverride, rateOverride, pitchOverride, volumeOverride, startIndex = 0 } = {}) => {
      setVoiceWarning(null);
      if (!isSpeechSynthesisSupported()) {
        setStatus('unsupported');
        setVoiceWarning('Text-to-speech is not supported in this browser.');
        return;
      }

      const effectiveReadCode =
        typeof readCodeOverride === 'boolean' ? readCodeOverride : readCode;
      const effectiveRate = typeof rateOverride === 'number' ? rateOverride : rate;
      const effectivePitch = typeof pitchOverride === 'number' ? pitchOverride : pitch;
      const effectiveVolume = typeof volumeOverride === 'number' ? volumeOverride : volume;
      const spokenText = prepareSpeechText(rawText, { readCode: effectiveReadCode });
      if (!spokenText) {
        setVoiceWarning('There is no readable text in this response.');
        return;
      }

      const chunks = splitSpeechChunks(spokenText);
      if (chunks.length === 0) return;

      lastSpokenRef.current = { messageId, rawText, chunks };
      setSentences(chunks);
      const playbackToken = ++tokenRef.current;

      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore stale cancel errors.
      }

      let currentVoices = voices;
      if (currentVoices.length === 0) {
        try {
          currentVoices = window.speechSynthesis.getVoices() || [];
        } catch {
          currentVoices = [];
        }
      }

      const matchedVoice =
        (selectedVoiceURI && currentVoices.find((v) => v.voiceURI === selectedVoiceURI)) ||
        findBestVoice(currentVoices, language);
      if (!matchedVoice && currentVoices.length > 0 && language !== 'en') {
        const langLabel = LANGUAGE_LABELS[language] || language;
        setVoiceWarning(
          `No ${langLabel} system voice detected in this browser; fallback voice or text mode is active.`
        );
      }

      setActiveMessageId(messageId);
      setStatus('speaking');

      const speakChunkAt = (idx) => {
        if (tokenRef.current !== playbackToken) return;
        if (idx >= chunks.length) {
          setActiveMessageId(null);
          setActiveSentenceIndex(-1);
          setStatus('idle');
          completeCbRef.current?.(messageId);
          return;
        }

        setActiveSentenceIndex(idx);
        sentenceCbRef.current?.(idx, chunks[idx], chunks.length);

        try {
          const utter = new window.SpeechSynthesisUtterance(chunks[idx]);
          utter.lang = LANGUAGE_BCP47[language] || 'en-US';
          utter.rate = effectiveRate;
          utter.pitch = effectivePitch;
          utter.volume = effectiveVolume;
          if (matchedVoice) utter.voice = matchedVoice;

          utter.onend = () => {
            if (tokenRef.current !== playbackToken) return;
            speakChunkAt(idx + 1);
          };
          utter.onerror = () => {
            if (tokenRef.current !== playbackToken) return;
            setActiveMessageId(null);
            setActiveSentenceIndex(-1);
            setStatus('error');
            setVoiceWarning('Audio playback interrupted in this browser.');
          };

          window.speechSynthesis.speak(utter);
        } catch {
          if (tokenRef.current === playbackToken) {
            setActiveMessageId(null);
            setActiveSentenceIndex(-1);
            setStatus('error');
            setVoiceWarning('Could not play audio in this browser.');
          }
        }
      };

      const safeStart = Math.max(0, Math.min(startIndex, chunks.length - 1));
      speakChunkAt(safeStart);
    },
    [language, pitch, rate, readCode, selectedVoiceURI, voices, volume]
  );

  const pause = useCallback(() => {
    if (!isSpeechSynthesisSupported()) return;
    try {
      window.speechSynthesis.pause();
      setStatus('paused');
    } catch {
      stop();
    }
  }, [stop]);

  const resume = useCallback(() => {
    if (!isSpeechSynthesisSupported()) return;
    try {
      window.speechSynthesis.resume();
      setStatus('speaking');
    } catch {
      stop();
    }
  }, [stop]);

  const replay = useCallback(() => {
    const { messageId, rawText } = lastSpokenRef.current;
    if (messageId && rawText) {
      speakMessage(messageId, rawText, { startIndex: 0 });
    }
  }, [speakMessage]);

  const jumpToSentence = useCallback(
    (index) => {
      const { messageId, rawText, chunks } = lastSpokenRef.current;
      if (!messageId || !rawText || !chunks?.length) return;
      const targetIdx = Math.max(0, Math.min(index, chunks.length - 1));
      speakMessage(messageId, rawText, { startIndex: targetIdx });
    },
    [speakMessage]
  );

  const prevSentence = useCallback(() => {
    jumpToSentence(Math.max(0, activeSentenceIndex - 1));
  }, [activeSentenceIndex, jumpToSentence]);

  const nextSentence = useCallback(() => {
    jumpToSentence(activeSentenceIndex + 1);
  }, [activeSentenceIndex, jumpToSentence]);

  const clearWarning = useCallback(() => setVoiceWarning(null), []);

  return {
    supported,
    status,
    isSpeaking: status === 'speaking',
    isPaused: status === 'paused',
    activeMessageId,
    sentences,
    activeSentenceIndex,
    voices,
    selectedVoiceURI,
    setSelectedVoiceURI,
    rate,
    setRate,
    pitch,
    setPitch,
    volume,
    setVolume,
    readCode,
    setReadCode,
    voiceWarning,
    clearWarning,
    speakMessage,
    pause,
    resume,
    stop,
    replay,
    prevSentence,
    nextSentence,
    jumpToSentence,
  };
}

export function isWhisperRecorderSupported() {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof window.MediaRecorder !== 'undefined'
  );
}

/**
 * Explicit opt-in audio clip capture sent to backend /api/audio/transcribe only on Stop & Transcribe.
 * Cancel discards buffers completely in memory; never captures background audio silently.
 */
export function useWhisperRecorder({
  language = 'en',
  model = 'whisper-large-v3-turbo',
  mode = 'transcribe',
  maxSeconds = 90,
  deviceId = '',
  onBeforeStart,
  onStreamReady,
  onStreamEnd,
  onTranscriptReady,
} = {}) {
  const supported = isWhisperRecorderSupported();
  const [status, setStatus] = useState(supported ? 'idle' : 'unsupported');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState(null);

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const discardRef = useRef(false);
  const beforeStartRef = useRef(onBeforeStart);
  const streamReadyRef = useRef(onStreamReady);
  const streamEndRef = useRef(onStreamEnd);
  const onReadyRef = useRef(onTranscriptReady);

  beforeStartRef.current = onBeforeStart;
  streamReadyRef.current = onStreamReady;
  streamEndRef.current = onStreamEnd;
  onReadyRef.current = onTranscriptReady;

  const releaseMedia = useCallback(() => {
    try {
      streamEndRef.current?.();
    } catch {
      // Ignore cleanup callback errors
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const stream = streamRef.current;
    if (stream && typeof stream.getTracks === 'function') {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop failure
        }
      });
    }
    streamRef.current = null;
    recorderRef.current = null;
  }, []);

  useEffect(() => () => {
    discardRef.current = true;
    releaseMedia();
  }, [releaseMedia]);

  const cancel = useCallback(() => {
    discardRef.current = true;
    chunksRef.current = [];
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
    releaseMedia();
    setElapsedSeconds(0);
    setStatus(isWhisperRecorderSupported() ? 'idle' : 'unsupported');
  }, [releaseMedia]);

  const stopAndTranscribe = useCallback(() => {
    discardRef.current = false;
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        releaseMedia();
        setStatus('error');
        setError('Could not finalize audio capture.');
      }
    }
  }, [releaseMedia]);

  const start = useCallback(async () => {
    setError(null);
    if (!isWhisperRecorderSupported()) {
      setStatus('unsupported');
      setError('Audio clip recording is not available in this browser.');
      return;
    }
    if (status === 'recording' || status === 'requesting_permission' || status === 'transcribing') {
      return;
    }
    try {
      beforeStartRef.current?.();
    } catch {
      // Ignore pre-start hook errors
    }

    discardRef.current = false;
    chunksRef.current = [];
    setElapsedSeconds(0);
    setStatus('requesting_permission');

    try {
      const audioConstraint = deviceId ? { deviceId: { exact: deviceId } } : true;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
      streamRef.current = stream;
      try {
        streamReadyRef.current?.(stream);
      } catch {
        // Ignore visualizer attach errors
      }
      const mimeType =
        typeof window.MediaRecorder.isTypeSupported === 'function' &&
        window.MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : typeof window.MediaRecorder.isTypeSupported === 'function' &&
              window.MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';

      const recorder = mimeType ? new window.MediaRecorder(stream, { mimeType }) : new window.MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (evt) => {
        if (evt?.data && evt.data.size > 0) {
          chunksRef.current.push(evt.data);
        }
      };

      recorder.onstop = async () => {
        const wasDiscarded = discardRef.current;
        const rawChunks = chunksRef.current;
        chunksRef.current = [];
        releaseMedia();
        setElapsedSeconds(0);

        if (wasDiscarded) {
          setStatus(isWhisperRecorderSupported() ? 'idle' : 'unsupported');
          return;
        }
        const blob = new Blob(rawChunks, { type: mimeType || 'audio/webm' });
        if (!blob.size) {
          setStatus('error');
          setError('No audio was captured. Speak into your microphone before stopping.');
          return;
        }
        if (blob.size > 25 * 1024 * 1024) {
          setStatus('error');
          setError('Recorded audio exceeds the 25 MB Groq Whisper upload limit.');
          return;
        }

        setStatus('transcribing');
        try {
          const res = await transcribeAudioBlob({
            blob,
            filename: 'workshop_question.webm',
            model,
            language,
            mode,
          });
          const cleanText = String(res?.text || '').trim();
          if (!cleanText) {
            setStatus('error');
            setError('Whisper returned an empty transcript. Try recording clearly again.');
            return;
          }
          onReadyRef.current?.(cleanText, res);
          setStatus('transcript_ready');
        } catch (err) {
          setStatus('error');
          setError(err?.message || 'Groq Whisper audio transcription failed.');
        }
      };

      recorder.start();
      setStatus('recording');
      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          if (next >= maxSeconds) {
            try {
              recorderRef.current?.stop();
            } catch {
              // Ignore timer stop error
            }
          }
          return next;
        });
      }, 1000);
    } catch {
      releaseMedia();
      setStatus('error');
      setError('Microphone permission denied or audio device unavailable.');
    }
  }, [deviceId, language, maxSeconds, mode, model, releaseMedia, status]);

  const clearError = useCallback(() => setError(null), []);

  return {
    supported,
    status,
    recording: status === 'recording' || status === 'requesting_permission',
    transcribing: status === 'transcribing',
    elapsedSeconds,
    error,
    start,
    stopAndTranscribe,
    cancel,
    clearError,
  };
}

import { useEffect, useRef, useState } from 'react';

interface UseVoiceDictationOptions {
  newTaskText: string;
  setNewTaskText: (val: string) => void;
  onCommitTask: (cleanText: string) => void;
  taskInputRef: React.RefObject<HTMLInputElement | null>;
}

export function useVoiceDictation({
  newTaskText,
  setNewTaskText,
  onCommitTask,
  taskInputRef,
}: UseVoiceDictationOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribingFallback, setIsTranscribingFallback] = useState(false);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>(
    () => localStorage.getItem('pomodoro-mic-device-id') || ''
  );
  const [voiceStatusText, setVoiceStatusText] = useState<string>('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const onCommitTaskRef = useRef(onCommitTask);
  useEffect(() => {
    onCommitTaskRef.current = onCommitTask;
  }, [onCommitTask]);

  const recognitionRef = useRef<any>(null);
  const shouldListenRef = useRef<boolean>(false);
  const committedTextRef = useRef<string>('');
  const sessionTranscriptRef = useRef<string>('');
  const latestTaskTextRef = useRef<string>(newTaskText);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Parallel Audio Capture & Off-Main-Thread Whisper Web Worker Refs
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const captureSessionIdRef = useRef<number>(0);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const preRollChunksRef = useRef<Float32Array[]>([]);
  const hasActiveUtteranceRef = useRef<boolean>(false);
  const speechFrameCountRef = useRef<number>(0);
  const utteranceSamplesRef = useRef<number>(0);
  const noiseFloorRef = useRef<number>(0.008);
  const lastVoiceTimeRef = useRef<number>(0);
  const lastMeterUpdateRef = useRef<number>(0);
  const webSpeechGotResultRef = useRef<boolean>(false);
  const whisperWorkerRef = useRef<Worker | null>(null);
  const whisperModelReadyRef = useRef<boolean>(false);
  const nextWorkerJobIdRef = useRef<number>(1);
  const pendingWorkerJobsRef = useRef<number>(0);
  const pendingAutoAddRef = useRef<boolean>(false);

  useEffect(() => {
    latestTaskTextRef.current = newTaskText;
  }, [newTaskText]);

  const commitText = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    onCommitTaskRef.current(clean);
    setNewTaskText('');
    latestTaskTextRef.current = '';
    committedTextRef.current = '';
    sessionTranscriptRef.current = '';
  };

  const ensureWhisperWorker = () => {
    if (whisperWorkerRef.current) return whisperWorkerRef.current;

    try {
      const worker = new Worker(new URL('../workers/whisperWorker.ts', import.meta.url), {
        type: 'module',
      });

      worker.onmessage = (event: MessageEvent) => {
        const msg = event.data;
        if (!msg || !msg.type) return;

        if (msg.type === 'status') {
          if (msg.status === 'ready') {
            whisperModelReadyRef.current = true;
            if (shouldListenRef.current && pendingWorkerJobsRef.current === 0) {
              setVoiceStatusText('🎙️ Listening... Speak your task now');
            }
          } else if (msg.status === 'loading') {
            whisperModelReadyRef.current = false;
            const pct =
              typeof msg.progress === 'number' && msg.progress > 0 ? ` (${msg.progress}%)` : '';
            if (pendingWorkerJobsRef.current > 0) {
              setVoiceStatusText(`🧠 Loading speech helper${pct}...`);
            }
          } else if (msg.status === 'error') {
            if (pendingWorkerJobsRef.current > 0) {
              setVoiceError(`Voice helper error: ${msg.message || 'Could not load speech model'}`);
            }
          }
          return;
        }

        if (msg.type === 'result') {
          pendingWorkerJobsRef.current = Math.max(0, pendingWorkerJobsRef.current - 1);
          const doneAll = pendingWorkerJobsRef.current === 0;
          if (doneAll) {
            setIsTranscribingFallback(false);
          }

          const rawText = typeof msg.text === 'string' ? msg.text.trim() : '';
          let finalFullText = latestTaskTextRef.current;

          if (rawText) {
            committedTextRef.current = `${committedTextRef.current}${rawText} `.replace(/\s+/g, ' ');
            const combined = committedTextRef.current.trim();
            finalFullText =
              combined.length > 0 ? combined.charAt(0).toUpperCase() + combined.slice(1) : '';
            setNewTaskText(finalFullText);
            latestTaskTextRef.current = finalFullText;
            setVoiceStatusText(`🎙️ Heard: "${rawText}"`);
          } else if (shouldListenRef.current && doneAll) {
            setVoiceStatusText('🎙️ Listening... Speak your task clearly');
          }

          if ((msg.autoAdd || pendingAutoAddRef.current) && doneAll) {
            pendingAutoAddRef.current = false;
            if (finalFullText.trim()) {
              commitText(finalFullText);
              setVoiceStatusText('');
            } else {
              setVoiceStatusText('');
              setVoiceError('No clear speech was detected. Try speaking closer to the selected mic.');
            }
          } else if (!shouldListenRef.current && doneAll) {
            setVoiceStatusText('');
            taskInputRef.current?.focus();
          }
          return;
        }

        if (msg.type === 'error') {
          pendingWorkerJobsRef.current = Math.max(0, pendingWorkerJobsRef.current - 1);
          const doneAll = pendingWorkerJobsRef.current === 0;
          if (doneAll) {
            setIsTranscribingFallback(false);
            setVoiceStatusText('');
          }
          console.warn('Whisper worker transcription error:', msg.message);
          setVoiceError(`Voice transcription failed: ${msg.message || 'Please try again.'}`);
          if ((msg.autoAdd || pendingAutoAddRef.current) && doneAll) {
            pendingAutoAddRef.current = false;
            if (latestTaskTextRef.current.trim()) {
              commitText(latestTaskTextRef.current);
            }
          }
        }
      };

      worker.onerror = err => {
        console.warn('Whisper Web Worker error:', err);
        pendingWorkerJobsRef.current = 0;
        setIsTranscribingFallback(false);
      };

      whisperWorkerRef.current = worker;
      return worker;
    } catch (err) {
      console.warn('Could not start Whisper Web Worker:', err);
      return null;
    }
  };

  useEffect(() => {
    return () => {
      shouldListenRef.current = false;
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach(t => t.stop());
      }
      if (micAudioCtxRef.current) {
        micAudioCtxRef.current.close().catch(() => {});
      }
      if (whisperWorkerRef.current) {
        whisperWorkerRef.current.terminate();
        whisperWorkerRef.current = null;
      }
    };
  }, []);

  const resampleTo16kHz = (samples: Float32Array, inputRate: number): Float32Array => {
    if (!inputRate || inputRate === 16000) return samples;
    const ratio = inputRate / 16000;
    const outLength = Math.round(samples.length / ratio);
    const result = new Float32Array(outLength);
    for (let i = 0; i < outLength; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = samples[idx] || 0;
      const s1 = samples[Math.min(idx + 1, samples.length - 1)] || 0;
      result[i] = s0 + frac * (s1 - s0);
    }
    return result;
  };

  const dispatchAudioToWhisperWorker = (
    chunks: Float32Array[],
    sampleRate: number,
    autoAdd = false
  ): boolean => {
    if (!chunks.length) return false;
    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
    if (totalLen < sampleRate * 0.2) return false;

    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const resampled = resampleTo16kHz(merged, sampleRate);

    // Peak-normalize audio so quiet Windows microphones still transcribe accurately
    let maxAbs = 0;
    for (let i = 0; i < resampled.length; i++) {
      const a = Math.abs(resampled[i]);
      if (a > maxAbs) maxAbs = a;
    }
    if (maxAbs < 0.0015) return false;
    if (maxAbs < 0.78) {
      const gain = 0.85 / maxAbs;
      for (let i = 0; i < resampled.length; i++) {
        resampled[i] *= gain;
      }
    }

    const worker = ensureWhisperWorker();
    if (!worker) return false;

    const jobId = nextWorkerJobIdRef.current++;
    pendingWorkerJobsRef.current += 1;
    setIsTranscribingFallback(true);
    setVoiceStatusText(
      whisperModelReadyRef.current
        ? autoAdd
          ? '🧠 Transcribing & adding task...'
          : '🧠 Transcribing your voice...'
        : '🧠 Loading voice helper (1st time ~3s)...'
    );

    worker.postMessage(
      { type: 'transcribe', id: jobId, audio: resampled, autoAdd },
      [resampled.buffer]
    );
    return true;
  };

  const cleanupAudioCapture = () => {
    captureSessionIdRef.current += 1;
    if (micProcessorRef.current) {
      micProcessorRef.current.onaudioprocess = null;
      try {
        micProcessorRef.current.disconnect();
      } catch {
        // Ignore
      }
      micProcessorRef.current = null;
    }
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      micSourceRef.current = null;
    }
    if (micGainRef.current) {
      try {
        micGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      micGainRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(t => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      micStreamRef.current = null;
    }
    if (micAudioCtxRef.current) {
      try {
        micAudioCtxRef.current.close().catch(() => {});
      } catch {
        // Ignore
      }
      micAudioCtxRef.current = null;
    }
    setMicLevel(0);
  };

  const cleanupRecognitionInstance = (method: 'stop' | 'abort' = 'abort') => {
    if (recognitionRef.current) {
      const old = recognitionRef.current;
      old.onstart = null;
      old.onresult = null;
      old.onerror = null;
      old.onend = null;
      try {
        old[method]();
      } catch {
        // Ignore if recognition has already stopped
      }
      recognitionRef.current = null;
    }
  };

  const stopListening = (flushPendingAudio = true, autoAddTask = false) => {
    shouldListenRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    if (sessionTranscriptRef.current) {
      committedTextRef.current = `${committedTextRef.current}${sessionTranscriptRef.current} `.replace(
        /\s+/g,
        ' '
      );
      sessionTranscriptRef.current = '';
    }

    const pendingChunks = [...pcmChunksRef.current];
    const sr = micAudioCtxRef.current?.sampleRate || 16000;
    const webSpeechHandledIt = webSpeechGotResultRef.current;

    pcmChunksRef.current = [];
    preRollChunksRef.current = [];
    hasActiveUtteranceRef.current = false;
    speechFrameCountRef.current = 0;
    utteranceSamplesRef.current = 0;

    setIsListening(false);
    cleanupRecognitionInstance('abort');
    cleanupAudioCapture();

    if (autoAddTask) {
      pendingAutoAddRef.current = true;
    }

    let dispatchedToWorker = false;
    if (flushPendingAudio && !webSpeechHandledIt && pendingChunks.length > 0) {
      dispatchedToWorker = dispatchAudioToWhisperWorker(pendingChunks, sr, autoAddTask);
    }

    if (!dispatchedToWorker && pendingWorkerJobsRef.current === 0) {
      pendingAutoAddRef.current = false;
      setVoiceStatusText('');
      if (autoAddTask) {
        if (latestTaskTextRef.current.trim()) {
          commitText(latestTaskTextRef.current);
        }
      } else {
        taskInputRef.current?.focus();
      }
    } else if (autoAddTask && pendingWorkerJobsRef.current > 0) {
      setVoiceStatusText('🧠 Finishing transcription & adding task...');
    }
  };

  const startAudioCapture = async (overrideMicId?: string) => {
    cleanupAudioCapture();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

    const mySessionId = captureSessionIdRef.current;
    const targetId = overrideMicId !== undefined ? overrideMicId : selectedMicId;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: targetId
          ? {
              deviceId: { exact: targetId },
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          : {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
      });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        console.warn('Microphone getUserMedia failed:', err);
        stopListening(false, false);
        setVoiceError(
          'Microphone permission denied or no mic available. Please allow microphone access in your browser address bar.'
        );
        return;
      }
    }

    if (!shouldListenRef.current || captureSessionIdRef.current !== mySessionId) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }

    micStreamRef.current = stream;

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter(d => d.kind === 'audioinput');
      setAudioInputDevices(mics);
      const activeTrackDeviceId = stream.getAudioTracks()[0]?.getSettings?.()?.deviceId;
      if (activeTrackDeviceId && !targetId) {
        setSelectedMicId(activeTrackDeviceId);
      }
    } catch {
      // Ignore device enumeration errors
    }

    if (!shouldListenRef.current || captureSessionIdRef.current !== mySessionId) {
      return;
    }

    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtxClass) return;
      let audioCtx: AudioContext;
      try {
        audioCtx = new AudioCtxClass({ sampleRate: 16000 });
      } catch {
        audioCtx = new AudioCtxClass();
      }
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }
      if (!shouldListenRef.current || captureSessionIdRef.current !== mySessionId) {
        audioCtx.close().catch(() => {});
        return;
      }

      micAudioCtxRef.current = audioCtx;
      noiseFloorRef.current = 0.008;
      pcmChunksRef.current = [];
      preRollChunksRef.current = [];
      hasActiveUtteranceRef.current = false;
      speechFrameCountRef.current = 0;
      utteranceSamplesRef.current = 0;

      // Retain ALL nodes in refs so Chromium/Edge V8 GC never kills the audio graph
      const source = audioCtx.createMediaStreamSource(stream);
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioCtx.destination);

      micSourceRef.current = source;
      micProcessorRef.current = processor;
      micGainRef.current = silentGain;

      const maxBufferSamples = audioCtx.sampleRate * 22;

      processor.onaudioprocess = (e: AudioProcessingEvent) => {
        if (!shouldListenRef.current || captureSessionIdRef.current !== mySessionId) return;
        const input = e.inputBuffer.getChannelData(0);
        const frame = new Float32Array(input.length);
        frame.set(input);

        let sumSq = 0;
        for (let i = 0; i < frame.length; i++) {
          sumSq += frame[i] * frame[i];
        }
        const rms = Math.sqrt(sumSq / frame.length);

        const now = Date.now();
        if (now - lastMeterUpdateRef.current > 90) {
          lastMeterUpdateRef.current = now;
          const level = Math.min(
            100,
            Math.round(Math.pow(Math.max(0, rms - 0.0012) / 0.09, 0.55) * 100)
          );
          setMicLevel(level);
        }

        pcmChunksRef.current.push(frame);
        utteranceSamplesRef.current += frame.length;
        while (utteranceSamplesRef.current > maxBufferSamples && pcmChunksRef.current.length > 1) {
          const dropped = pcmChunksRef.current.shift()!;
          utteranceSamplesRef.current -= dropped.length;
        }

        const isVoiceActive = rms > 0.012;
        if (isVoiceActive) {
          if (!hasActiveUtteranceRef.current) {
            hasActiveUtteranceRef.current = true;
            speechFrameCountRef.current = 0;
          }
          speechFrameCountRef.current += 1;
          lastVoiceTimeRef.current = now;

          if (
            !webSpeechGotResultRef.current &&
            speechFrameCountRef.current === 1 &&
            pendingWorkerJobsRef.current === 0
          ) {
            setVoiceStatusText('🎙️ Hearing your voice... (Click ✓ Add Task when done)');
          }
        } else if (hasActiveUtteranceRef.current) {
          const silenceMs = now - lastVoiceTimeRef.current;
          if (silenceMs > 1100 && speechFrameCountRef.current >= 2) {
            const chunksToProcess = [...pcmChunksRef.current];
            pcmChunksRef.current = [];
            hasActiveUtteranceRef.current = false;
            speechFrameCountRef.current = 0;
            utteranceSamplesRef.current = 0;

            if (!webSpeechGotResultRef.current) {
              dispatchAudioToWhisperWorker(chunksToProcess, audioCtx.sampleRate, false);
            }
            webSpeechGotResultRef.current = false;
          }
        }
      };
    } catch (err) {
      console.warn('Audio processor setup failed:', err);
    }
  };

  const startRecognitionInstance = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return;
    }

    cleanupRecognitionInstance('abort');

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      if (!shouldListenRef.current) {
        cleanupRecognitionInstance('abort');
        return;
      }
      setIsListening(true);
      setVoiceError(null);
    };

    recognition.onresult = (event: any) => {
      if (!shouldListenRef.current) return;

      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        const item = event.results[i];
        if (item && item[0] && typeof item[0].transcript === 'string') {
          transcript += `${item[0].transcript} `;
        }
      }

      const cleanSession = transcript.replace(/\s+/g, ' ').trim();
      if (!cleanSession) return;

      webSpeechGotResultRef.current = true;
      pcmChunksRef.current = [];
      hasActiveUtteranceRef.current = false;
      speechFrameCountRef.current = 0;
      utteranceSamplesRef.current = 0;

      sessionTranscriptRef.current = cleanSession;
      const combined = `${committedTextRef.current}${cleanSession}`.replace(/\s+/g, ' ').trim();
      const formatted =
        combined.length > 0 ? combined.charAt(0).toUpperCase() + combined.slice(1) : '';
      setNewTaskText(formatted);
      latestTaskTextRef.current = formatted;
      setVoiceStatusText(`🎙️ Heard: "${cleanSession}"`);
    };

    recognition.onerror = (event: any) => {
      const errCode = event?.error;
      console.warn('Web Speech notice (off-thread Whisper worker active):', errCode);
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        if (!micStreamRef.current) {
          stopListening(false, false);
          setVoiceError(
            'Microphone permission denied. Please allow microphone access in your browser address bar.'
          );
        }
      }
    };

    recognition.onend = () => {
      if (sessionTranscriptRef.current) {
        committedTextRef.current = `${committedTextRef.current}${sessionTranscriptRef.current} `.replace(
          /\s+/g,
          ' '
        );
        sessionTranscriptRef.current = '';
      }
    };

    try {
      recognition.start();
    } catch {
      // Off-thread Whisper worker handles transcription seamlessly
    }
  };

  const handleMicDeviceChange = (newDeviceId: string) => {
    setSelectedMicId(newDeviceId);
    localStorage.setItem('pomodoro-mic-device-id', newDeviceId);
    if (shouldListenRef.current) {
      webSpeechGotResultRef.current = false;
      setVoiceStatusText('🎙️ Switched microphone — speak your task now');
      void startAudioCapture(newDeviceId);
    }
  };

  const toggleListening = () => {
    if (isListening || shouldListenRef.current) {
      stopListening(true, false);
      return;
    }

    setVoiceError(null);
    pendingAutoAddRef.current = false;
    committedTextRef.current = latestTaskTextRef.current.trim()
      ? `${latestTaskTextRef.current.trim()} `
      : '';
    sessionTranscriptRef.current = '';
    pcmChunksRef.current = [];
    preRollChunksRef.current = [];
    hasActiveUtteranceRef.current = false;
    speechFrameCountRef.current = 0;
    utteranceSamplesRef.current = 0;
    webSpeechGotResultRef.current = false;
    shouldListenRef.current = true;
    setIsListening(true);
    setVoiceStatusText('🎙️ Listening... Speak your task now');
    taskInputRef.current?.focus();

    const worker = ensureWhisperWorker();
    worker?.postMessage({ type: 'preload' });

    void startAudioCapture();
    if (!selectedMicId) {
      startRecognitionInstance();
    }
  };

  const syncManualInput = (nextVal: string) => {
    setNewTaskText(nextVal);
    latestTaskTextRef.current = nextVal;
    if (isListening || shouldListenRef.current) {
      committedTextRef.current = nextVal.trim() ? `${nextVal.trim()} ` : '';
      sessionTranscriptRef.current = '';
    }
  };

  const submitManualTask = () => {
    const clean = latestTaskTextRef.current.trim() || newTaskText.trim();
    if (!clean) return;
    if (isListening || shouldListenRef.current) {
      stopListening(false, false);
    }
    commitText(clean);
  };

  return {
    isListening,
    isTranscribingFallback,
    micLevel,
    audioInputDevices,
    selectedMicId,
    voiceStatusText,
    voiceError,
    setVoiceError,
    toggleListening,
    stopListening,
    handleMicDeviceChange,
    syncManualInput,
    submitManualTask,
  };
}

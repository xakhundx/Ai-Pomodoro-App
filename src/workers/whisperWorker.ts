// Dedicated Web Worker for Off-Main-Thread Local Whisper Speech-to-Text
// Fixes Vite Worker WASM 404s by pointing wasmPaths explicitly to jsDelivr CDN,
// enforces single-threaded WASM to prevent Edge/Chrome deadlocks, and queues jobs sequentially.

interface TranscribeJob {
  id: number;
  audio: Float32Array;
  autoAdd: boolean;
}

const TRANSFORMERS_VERSION = '2.17.2';
const TRANSFORMERS_CDN = `https://cdn.jsdelivr.net/npm/@xenova/transformers@${TRANSFORMERS_VERSION}`;
const WASM_CDN_PATH = `https://cdn.jsdelivr.net/npm/@xenova/transformers@${TRANSFORMERS_VERSION}/dist/`;

let transcriber: any = null;
let loadingPromise: Promise<any> | null = null;
const jobQueue: TranscribeJob[] = [];
let isProcessing = false;

function trimSilence(audio: Float32Array, sampleRate = 16000): Float32Array {
  const threshold = 0.015;
  let start = 0;
  let end = audio.length - 1;

  while (start < audio.length && Math.abs(audio[start]) < threshold) {
    start++;
  }
  while (end > start && Math.abs(audio[end]) < threshold) {
    end--;
  }

  // Keep 150ms padding around detected speech so Whisper doesn't clip edges
  const pad = Math.floor(sampleRate * 0.15);
  start = Math.max(0, start - pad);
  end = Math.min(audio.length - 1, end + pad);

  if (end - start < sampleRate * 0.15) {
    return audio;
  }
  return audio.slice(start, end + 1);
}

async function getTranscriber() {
  if (transcriber) return transcriber;
  if (loadingPromise) return loadingPromise;

  self.postMessage({ type: 'status', status: 'loading', progress: 0 });

  loadingPromise = (async () => {
    const mod: any = await import(/* @vite-ignore */ TRANSFORMERS_CDN);

    if (mod.env) {
      mod.env.allowLocalModels = false;
      mod.env.useBrowserCache = true;
      if (mod.env.backends?.onnx?.wasm) {
        mod.env.backends.onnx.wasm.numThreads = 1;
        mod.env.backends.onnx.wasm.proxy = false;
        mod.env.backends.onnx.wasm.wasmPaths = WASM_CDN_PATH;
      }
    }

    const pipe = await mod.pipeline(
      'automatic-speech-recognition',
      'Xenova/whisper-tiny.en',
      {
        quantized: true,
        progress_callback: (info: any) => {
          if (info && typeof info.progress === 'number') {
            self.postMessage({
              type: 'status',
              status: 'loading',
              progress: Math.round(info.progress),
            });
          }
        },
      }
    );

    transcriber = pipe;
    self.postMessage({ type: 'status', status: 'ready', progress: 100 });
    return pipe;
  })().catch((err) => {
    loadingPromise = null;
    self.postMessage({
      type: 'status',
      status: 'error',
      message: err?.message || 'Failed to load local AI speech engine',
    });
    throw err;
  });

  return loadingPromise;
}

async function processQueue() {
  if (isProcessing) return;
  isProcessing = true;

  try {
    while (jobQueue.length > 0) {
      const job = jobQueue.shift()!;
      try {
        const pipe = await getTranscriber();
        const trimmed = trimSilence(job.audio, 16000);

        // Xenova/whisper-tiny.en is English-only (.en): never pass { language, task }
        const output = await pipe(trimmed);

        const rawText = (typeof output?.text === 'string' ? output.text : '')
          .replace(/\[.*?\]|\(.*?\)/g, '')
          .replace(/\s+/g, ' ')
          .trim();

        const isHallucinatedSilence =
          !rawText ||
          /^(you\.?|thank you\.?|thanks for watching\.?|\.+|-+)$/i.test(rawText);

        self.postMessage({
          type: 'result',
          id: job.id,
          text: isHallucinatedSilence ? '' : rawText,
          autoAdd: job.autoAdd,
        });
      } catch (err: any) {
        self.postMessage({
          type: 'error',
          id: job.id,
          message: err?.message || 'Transcription failed',
          autoAdd: job.autoAdd,
        });
      }
    }
  } finally {
    isProcessing = false;
  }
}

self.onmessage = (event: MessageEvent) => {
  const data = event.data;
  if (!data || !data.type) return;

  if (data.type === 'preload') {
    void getTranscriber().catch(() => {});
    return;
  }

  if (data.type === 'transcribe' && data.audio instanceof Float32Array) {
    jobQueue.push({
      id: data.id,
      audio: data.audio,
      autoAdd: Boolean(data.autoAdd),
    });
    void processQueue();
  }
};

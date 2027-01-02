// Perekam mikrofon di peramban. Hasilnya selalu WAV mono 16 kHz, karena format asli tiap HP berbeda (iPhone MP4, Android WebM).
// Pengenal suara bawaan Safari tidak dipakai: tidak tersedia di aplikasi yang dipasang ke layar utama (bugs.webkit.org 225298).
const RATE = 16000;
export const MAX_SECONDS = 60;

export interface Recording {
  /** Kekerasan suara saat ini, 0 sampai 1. */
  level: () => number;
  /** Selesai merekam. null = rekaman hening. */
  finish: () => Promise<Blob | null>;
  cancel: () => void;
}

export async function startRecording(): Promise<Recording> {
  const ctx = new AudioContext(); // dibuat sebelum await supaya masih dianggap hasil ketukan di iPhone
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    void ctx.close();
    throw e;
  }
  const release = () => { stream.getTracks().forEach((t) => t.stop()); if (ctx.state !== "closed") void ctx.close(); };
  try {
    void ctx.resume();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const wave = new Float32Array(analyser.fftSize);

    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
    recorder.start();

    return {
      level: () => {
        analyser.getFloatTimeDomainData(wave);
        return Math.min(1, Math.sqrt(wave.reduce((t, v) => t + v * v, 0) / wave.length) * 6);
      },
      cancel: () => { if (recorder.state !== "inactive") recorder.stop(); release(); },
      finish: async () => {
        try {
          if (recorder.state !== "inactive") recorder.stop();
          await stopped;
          const audio = await ctx.decodeAudioData(await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer());
          const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(Math.min(audio.duration, MAX_SECONDS + 2) * RATE)), RATE);
          const source = offline.createBufferSource();
          source.buffer = audio;
          source.connect(offline.destination);
          source.start();
          const samples = (await offline.startRendering()).getChannelData(0);
          const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
          return peak < 0.01 ? null : toWav(samples);
        } finally {
          release();
        }
      },
    };
  } catch (e) {
    release();
    throw e;
  }
}

function toWav(samples: Float32Array): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  ascii(36, "data"); view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  return new Blob([view.buffer as ArrayBuffer], { type: "audio/wav" });
}

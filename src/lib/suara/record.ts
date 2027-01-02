// Perekam mikrofon di peramban. Hasilnya selalu WAV mono 16 kHz, karena format asli tiap HP berbeda (iPhone MP4, Android WebM).
// Pengenal suara bawaan Safari tidak dipakai: tidak tersedia di aplikasi yang dipasang ke layar utama (bugs.webkit.org 225298).
const RATE = 16000;
export const MAX_SECONDS = 60;

export interface Recording {
  /** Nama mikrofon yang dipakai; kosong bila peramban tidak menyebutkannya. */
  device: string;
  /** Kekerasan suara saat ini, 0 sampai 1. null = tidak bisa diukur. */
  level: () => number | null;
  /** Selesai merekam. null = rekaman benar-benar hening. */
  finish: () => Promise<Blob | null>;
  cancel: () => void;
}

/** Pengukur untuk tampilan saja. Kalau gagal dibuat, rekamannya tetap jalan. */
function createMeter(stream: MediaStream) {
  try {
    const ctx = new AudioContext(); // setelah mikrofon menyala, supaya laju sampelnya mengikuti mikrofon di iPhone
    void ctx.resume();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const wave = new Float32Array(analyser.fftSize);
    return {
      level: () => {
        if (ctx.state !== "running") return null;
        analyser.getFloatTimeDomainData(wave);
        const rms = Math.sqrt(wave.reduce((t, v) => t + v * v, 0) / wave.length);
        return Math.min(1, Math.sqrt(rms) * 1.8); // akar: suara pelan tetap terlihat bergerak
      },
      close: () => void ctx.close().catch(() => {}),
    };
  } catch {
    return { level: () => null, close: () => {} };
  }
}

export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const stopTracks = () => stream.getTracks().forEach((t) => t.stop());
  let recorder: MediaRecorder;
  const chunks: Blob[] = [];
  try {
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.start();
  } catch (e) {
    stopTracks();
    throw e;
  }
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
  const meter = createMeter(stream);
  const release = () => { stopTracks(); meter.close(); };

  return {
    device: stream.getAudioTracks()[0]?.label ?? "",
    level: meter.level,
    cancel: () => { if (recorder.state !== "inactive") recorder.stop(); release(); },
    finish: async () => {
      try {
        if (recorder.state !== "inactive") recorder.stop();
        await stopped;
      } finally {
        release();
      }
      const raw = await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer();
      // Konteks 16 kHz sekaligus mengubah laju sampelnya saat membaca.
      const audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(raw);
      const samples = mono(audio).slice(0, (MAX_SECONDS + 2) * RATE);
      const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      if (peak < 0.0005) return null;
      // Suara pelan dikeraskan, bukan ditolak.
      const gain = Math.min(50, 0.9 / peak);
      return toWav(gain > 1 ? samples.map((v) => v * gain) : samples);
    },
  };
}

function mono(audio: AudioBuffer): Float32Array {
  const out = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) audio.getChannelData(c).forEach((v, i) => { out[i] += v / audio.numberOfChannels; });
  return out;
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

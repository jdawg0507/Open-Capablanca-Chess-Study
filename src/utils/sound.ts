let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    audioCtx = new AudioContextCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  endFreq: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'triangle',
  delay = 0
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playMoveSound(enabled: boolean): void {
  if (!enabled) return;
  // Crisp wooden piece tap
  playTone(290, 120, 0.065, 0.14, 'triangle');
  playTone(880, 320, 0.025, 0.04, 'sine');
}

export function playCaptureSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(210, 78, 0.095, 0.22, 'triangle');
  playTone(620, 190, 0.045, 0.08, 'sine', 0.01);
}

export function playCheckSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(520, 390, 0.09, 0.11, 'sine');
  playTone(780, 660, 0.14, 0.09, 'sine', 0.05);
}

export function playSuccessSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(440, 440, 0.12, 0.08, 'sine', 0);
  playTone(554.37, 554.37, 0.14, 0.08, 'sine', 0.08);
  playTone(659.25, 659.25, 0.22, 0.09, 'sine', 0.16);
}

export function playErrorSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(190, 145, 0.14, 0.12, 'triangle', 0);
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor) {
      audioCtx = new AudioContextCtor();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  frequency: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.06,
  delaySec = 0
) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationMs / 1000 + 0.02);
  } catch {
    // Ignore audio context restrictions
  }
}

export function playMoveSound(symbol: 'X' | 'O', enabled: boolean) {
  if (!enabled) return;
  playTone(symbol === 'X' ? 520 : 410, 95, 'triangle', 0.055);
}

export function playWinSound(enabled: boolean) {
  if (!enabled) return;
  playTone(523.25, 120, 'triangle', 0.06, 0);
  playTone(659.25, 120, 'triangle', 0.06, 0.08);
  playTone(783.99, 220, 'triangle', 0.065, 0.16);
}

export function playDrawSound(enabled: boolean) {
  if (!enabled) return;
  playTone(392, 110, 'sine', 0.045, 0);
  playTone(349.23, 160, 'sine', 0.045, 0.09);
}

export function playRollbackSound(enabled: boolean) {
  if (!enabled) return;
  playTone(587.33, 90, 'sine', 0.045, 0);
  playTone(440, 120, 'sine', 0.045, 0.07);
}

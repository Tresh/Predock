import { RoundPhase, Side } from './constants';

let audioCtx: AudioContext | null = null;
let soundEnabled = true;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
  if (enabled) {
    unlockAudio();
  }
}

export function unlockAudio(): void {
  if (!soundEnabled) return;
  getAudioContext();
}

function playTone(
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0,
): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const startAt = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startAt);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        startAt + durationSec,
      );
    }

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(gainPeak, startAt + Math.min(0.015, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startAt);
    osc.stop(startAt + durationSec + 0.01);
  } catch {
    // Ignore audio synthesis errors in restricted contexts
  }
}

export function playTapSound(): void {
  playTone(540, 680, 0.045, 'triangle', 0.045);
}

export function playSideSelectSound(side: number): void {
  if (side === Side.Up) {
    playTone(440, 660, 0.075, 'triangle', 0.06);
  } else {
    playTone(390, 260, 0.075, 'triangle', 0.06);
  }
}

export function playCountdownTickSound(secondsLeft: number): void {
  if (secondsLeft <= 0 || secondsLeft > 5) return;
  // Slightly higher urgency pitch as timer approaches 1s
  const pitch = 620 + (5 - secondsLeft) * 85;
  playTone(pitch, pitch * 0.96, 0.055, 'sine', 0.055);
}

export function playPhaseTransitionSound(phase: number): void {
  if (phase === RoundPhase.Locked) {
    // Crisp lock double-tone
    playTone(520, 440, 0.08, 'triangle', 0.075, 0);
    playTone(440, 330, 0.12, 'triangle', 0.075, 0.085);
  } else if (phase === RoundPhase.Betting) {
    // Fresh round open chime
    playTone(440, 587.33, 0.09, 'triangle', 0.065, 0);
    playTone(587.33, 880, 0.14, 'triangle', 0.065, 0.08);
  } else if (phase === RoundPhase.AwaitingSettlement) {
    // End of round whistle/tone
    playTone(660, 523.25, 0.11, 'sine', 0.065, 0);
  }
}

export function playBetConfirmedSound(side: number): void {
  if (side === Side.Up) {
    playTone(523.25, 523.25, 0.08, 'triangle', 0.07, 0);
    playTone(659.25, 659.25, 0.08, 'triangle', 0.07, 0.065);
    playTone(783.99, 1046.5, 0.18, 'triangle', 0.08, 0.13);
  } else {
    playTone(440, 440, 0.08, 'triangle', 0.07, 0);
    playTone(349.23, 349.23, 0.08, 'triangle', 0.07, 0.065);
    playTone(293.66, 261.63, 0.18, 'triangle', 0.08, 0.13);
  }
}

export function playSettlementSound(didWin: boolean, isRefund: boolean): void {
  if (didWin) {
    // Bright arcade victory fanfare
    playTone(523.25, 523.25, 0.09, 'triangle', 0.08, 0);
    playTone(659.25, 659.25, 0.09, 'triangle', 0.08, 0.08);
    playTone(783.99, 783.99, 0.09, 'triangle', 0.08, 0.16);
    playTone(1046.5, 1046.5, 0.24, 'triangle', 0.09, 0.24);
  } else if (isRefund) {
    // Clean balanced two-note chime
    playTone(493.88, 493.88, 0.1, 'sine', 0.06, 0);
    playTone(587.33, 587.33, 0.16, 'sine', 0.06, 0.09);
  } else {
    // Subtle neutral round-settled cue
    playTone(392, 329.63, 0.16, 'sine', 0.055, 0);
  }
}

export function playWinHurraySound(): void {
  // High-energy "You won! Hurray!" celebratory fanfare + octave sparkle
  playTone(523.25, 523.25, 0.08, 'triangle', 0.085, 0);
  playTone(659.25, 659.25, 0.08, 'triangle', 0.085, 0.075);
  playTone(783.99, 783.99, 0.08, 'triangle', 0.085, 0.15);
  playTone(1046.5, 1046.5, 0.22, 'triangle', 0.095, 0.225);
  playTone(1318.51, 1318.51, 0.26, 'sine', 0.07, 0.31);
  playTone(1567.98, 1567.98, 0.3, 'sine', 0.065, 0.36);
}

export function playClaimSound(): void {
  playTone(659.25, 659.25, 0.07, 'triangle', 0.08, 0);
  playTone(880, 880, 0.08, 'triangle', 0.08, 0.06);
  playTone(1318.5, 1318.5, 0.2, 'triangle', 0.09, 0.12);
}

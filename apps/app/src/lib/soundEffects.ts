import { RoundPhase, Side } from './constants';

let audioCtx: AudioContext | null = null;
let musicBusGain: GainNode | null = null;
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
      musicBusGain = audioCtx.createGain();
      musicBusGain.gain.setValueAtTime(soundEnabled ? 1 : 0, audioCtx.currentTime);
      musicBusGain.connect(audioCtx.destination);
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

export function stopActiveMusic(): void {
  if (!audioCtx || !musicBusGain) return;
  try {
    const now = audioCtx.currentTime;
    musicBusGain.gain.cancelScheduledValues(now);
    musicBusGain.gain.setValueAtTime(musicBusGain.gain.value, now);
    musicBusGain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
  } catch {
    // Ignore audio teardown errors
  }
}

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
  if (enabled) {
    if (audioCtx && musicBusGain) {
      try {
        musicBusGain.gain.cancelScheduledValues(audioCtx.currentTime);
        musicBusGain.gain.setValueAtTime(1, audioCtx.currentTime);
      } catch {
        // Ignore
      }
    }
    unlockAudio();
  } else {
    stopActiveMusic();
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
  useMusicBus = false,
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
    gain.gain.linearRampToValueAtTime(gainPeak, startAt + Math.min(0.02, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

    osc.connect(gain);
    gain.connect(useMusicBus && musicBusGain ? musicBusGain : ctx.destination);

    osc.start(startAt);
    osc.stop(startAt + durationSec + 0.02);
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
  if (secondsLeft <= 0) return;
  if (secondsLeft <= 5) {
    // Urgent final-5s heartbeat double-tick
    const pitch = 780 + (5 - secondsLeft) * 85;
    playTone(pitch, pitch * 0.94, 0.05, 'triangle', 0.055);
    playTone(pitch * 1.5, pitch * 1.45, 0.035, 'sine', 0.028, 0.03);
  } else if (secondsLeft <= 10) {
    // Crisp last-10s warning tick
    playTone(680, 560, 0.04, 'triangle', 0.04);
  } else {
    // Clean, subtle mechanical watch tick every second
    playTone(620, 410, 0.028, 'triangle', 0.025);
  }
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

export function playPriceTickSound(isFavorable: boolean): void {
  if (isFavorable) {
    playTone(740, 920, 0.04, 'sine', 0.032, 0);
  } else {
    playTone(360, 290, 0.04, 'sine', 0.028, 0);
  }
}

/**
 * Upbeat energetic synth intro phrase (~2.2s) played when a round/game starts.
 */
export function playGameStartMusic(): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx || !musicBusGain) return;
  try {
    musicBusGain.gain.cancelScheduledValues(ctx.currentTime);
    musicBusGain.gain.setValueAtTime(1, ctx.currentTime);
  } catch {
    // Ignore
  }

  // Warm bass pulse (C3 -> G2 -> A2 -> C3)
  const bassNotes: Array<[number, number, number]> = [
    [130.81, 0.0, 0.42],
    [130.81, 0.46, 0.42],
    [146.83, 0.92, 0.42],
    [164.81, 1.38, 0.55],
  ];
  for (const [freq, delay, dur] of bassNotes) {
    playTone(freq, freq, dur, 'triangle', 0.045, delay, true);
  }

  // Rising arcade synth arpeggio (C4-E4-G4-B4-C5-D5-E5-G5)
  const leadNotes = [
    261.63, 329.63, 392.0, 493.88,
    523.25, 587.33, 659.25, 783.99,
    659.25, 783.99, 1046.5,
  ];
  leadNotes.forEach((freq, idx) => {
    const delay = idx * 0.14;
    const dur = idx === leadNotes.length - 1 ? 0.55 : 0.16;
    playTone(freq, freq, dur, 'sine', 0.042, delay, true);
  });

  // Soft pad chord swell
  playTone(261.63, 261.63, 1.6, 'sine', 0.022, 0.05, true);
  playTone(392.0, 392.0, 1.6, 'sine', 0.02, 0.05, true);
}

/**
 * Musical cadence (~2.0s) played when a round/game ends or settles.
 */
export function playGameEndMusic(
  outcome: 'won' | 'lost' | 'refund' | 'neutral' = 'neutral',
): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx || !musicBusGain) return;
  try {
    musicBusGain.gain.cancelScheduledValues(ctx.currentTime);
    musicBusGain.gain.setValueAtTime(1, ctx.currentTime);
  } catch {
    // Ignore
  }

  if (outcome === 'won') {
    // Victorious bright cadence
    const notes: Array<[number, number, number]> = [
      [523.25, 0.0, 0.16],
      [659.25, 0.14, 0.16],
      [783.99, 0.28, 0.16],
      [1046.5, 0.44, 0.36],
      [987.77, 0.82, 0.14],
      [1046.5, 0.98, 0.65],
    ];
    for (const [freq, delay, dur] of notes) {
      playTone(freq, freq, dur, 'triangle', 0.05, delay, true);
    }
    playTone(261.63, 261.63, 0.9, 'sine', 0.032, 0.44, true);
    playTone(523.25, 523.25, 0.9, 'sine', 0.028, 0.98, true);
  } else if (outcome === 'lost') {
    // Smooth resolving minor-to-fifth outro
    const notes: Array<[number, number, number]> = [
      [493.88, 0.0, 0.22],
      [440.0, 0.2, 0.22],
      [392.0, 0.42, 0.28],
      [329.63, 0.72, 0.65],
    ];
    for (const [freq, delay, dur] of notes) {
      playTone(freq, freq * 0.99, dur, 'sine', 0.04, delay, true);
    }
    playTone(164.81, 164.81, 0.85, 'triangle', 0.03, 0.42, true);
  } else {
    // Balanced round-close harmonic chime cadence
    const notes: Array<[number, number, number]> = [
      [587.33, 0.0, 0.18],
      [523.25, 0.17, 0.18],
      [440.0, 0.34, 0.22],
      [523.25, 0.58, 0.55],
    ];
    for (const [freq, delay, dur] of notes) {
      playTone(freq, freq, dur, 'sine', 0.04, delay, true);
    }
    playTone(261.63, 261.63, 0.75, 'triangle', 0.028, 0.58, true);
  }
}


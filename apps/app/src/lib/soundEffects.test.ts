import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSoundEnabled,
  playBetConfirmedSound,
  playClaimSound,
  playCountdownTickSound,
  playGameEndMusic,
  playGameStartMusic,
  playPhaseTransitionSound,
  playSettlementSound,
  playSideSelectSound,
  playTapSound,
  setSoundEnabled,
  stopActiveMusic,
} from './soundEffects';
import { RoundPhase, Side } from './constants';

test('soundEffects safely handles SSR/Node without AudioContext and toggles mute state', () => {
  assert.equal(isSoundEnabled(), true);
  setSoundEnabled(false);
  assert.equal(isSoundEnabled(), false);
  setSoundEnabled(true);
  assert.equal(isSoundEnabled(), true);

  assert.doesNotThrow(() => {
    playTapSound();
    playSideSelectSound(Side.Up);
    playSideSelectSound(Side.Down);
    playCountdownTickSound(45);
    playCountdownTickSound(8);
    playCountdownTickSound(3);
    playPhaseTransitionSound(RoundPhase.Locked);
    playPhaseTransitionSound(RoundPhase.Betting);
    playBetConfirmedSound(Side.Up);
    playSettlementSound(true, false);
    playSettlementSound(false, true);
    playSettlementSound(false, false);
    playClaimSound();
    playGameStartMusic();
    playGameEndMusic('won');
    playGameEndMusic('lost');
    playGameEndMusic('neutral');
    stopActiveMusic();
  });
});

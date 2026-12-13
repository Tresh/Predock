import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTooltipPosition } from './tourPosition';

test('places tooltip below target with upward arrow when space below is plentiful', () => {
  const layout = calculateTooltipPosition(
    { top: 100, left: 20, width: 350, height: 180 },
    390,
    844,
    148,
  );
  assert.equal(layout.arrowPlacement, 'top');
  assert.ok(layout.boxTop >= 290);
  assert.ok(layout.boxLeft >= 12);
  assert.ok(layout.boxLeft + layout.boxWidth <= 378);
});

test('flips tooltip above target with downward arrow for bottom elements', () => {
  const layout = calculateTooltipPosition(
    { top: 780, left: 0, width: 390, height: 56 },
    390,
    844,
    148,
  );
  assert.equal(layout.arrowPlacement, 'bottom');
  assert.ok(layout.boxTop + 148 <= 780);
  assert.ok(layout.arrowLeftOffset >= 24 && layout.arrowLeftOffset <= layout.boxWidth - 24);
});

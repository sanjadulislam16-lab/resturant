import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LIQUID_PAGE_VARIANTS,
  LIQUID_SNAPPY_SPRING,
  LIQUID_SPRING,
  computeSpecularGlint,
  getStaggerDelay,
} from './motionPresets';

test('liquid spring configs settle quickly with responsive stiffness and damping', () => {
  assert.ok('stiffness' in LIQUID_SPRING && (LIQUID_SPRING.stiffness ?? 0) >= 300);
  assert.ok('stiffness' in LIQUID_SNAPPY_SPRING && (LIQUID_SNAPPY_SPRING.stiffness ?? 0) >= 400);
  assert.ok(LIQUID_PAGE_VARIANTS.initial && LIQUID_PAGE_VARIANTS.animate);
});

test('computeSpecularGlint centers at zero and clamps out-of-bounds pointer ratios', () => {
  const center = computeSpecularGlint(0.5, 0.5, 40, 3);
  assert.deepEqual(center, { xPx: 0, yPx: 0, tiltXDeg: 0, tiltYDeg: 0 });

  const extreme = computeSpecularGlint(2.5, -1.5, 40, 3);
  assert.deepEqual(extreme, { xPx: 40, yPx: -40, tiltXDeg: 3, tiltYDeg: 3 });

  const invalid = computeSpecularGlint(Number.NaN, Number.POSITIVE_INFINITY, 40, 3);
  assert.deepEqual(invalid, { xPx: 0, yPx: 0, tiltXDeg: 0, tiltYDeg: 0 });
});

test('getStaggerDelay caps stagger latency so large grids stay crisp', () => {
  assert.equal(getStaggerDelay(0), 0);
  assert.equal(getStaggerDelay(-3), 0);
  assert.equal(getStaggerDelay(2), 0.08);
  assert.equal(getStaggerDelay(50), 0.24);
});

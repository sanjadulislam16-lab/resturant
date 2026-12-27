import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getRecipeTotalDurationMs,
  parseSoundEnabledPreference,
  shouldThrottleSound,
  SOUND_RECIPES,
} from './soundFx';

test('parseSoundEnabledPreference defaults to enabled and respects mute values', () => {
  assert.equal(parseSoundEnabledPreference(null), true);
  assert.equal(parseSoundEnabledPreference(undefined), true);
  assert.equal(parseSoundEnabledPreference('true'), true);
  assert.equal(parseSoundEnabledPreference('false'), false);
  assert.equal(parseSoundEnabledPreference('0'), false);
});

test('all electric sound recipes define valid bounded oscillators and spark bursts', () => {
  const requiredIds = [
    'addToCart',
    'cartIncrement',
    'cartRemove',
    'orderConfirmed',
    'orderAlert',
    'waiterCall',
    'error',
  ] as const;

  for (const id of requiredIds) {
    const recipe = SOUND_RECIPES[id];
    assert.ok(recipe, `Missing recipe ${id}`);
    assert.ok(recipe.masterGain > 0 && recipe.masterGain <= 0.35);
    assert.ok(recipe.tones.length > 0);
    for (const tone of recipe.tones) {
      assert.ok(tone.startFreq >= 80 && tone.startFreq <= 6000);
      assert.ok(tone.endFreq >= 80 && tone.endFreq <= 6000);
      assert.ok(tone.durationSec > 0 && tone.durationSec <= 1.0);
      assert.ok(tone.gain > 0 && tone.gain <= 1.0);
    }
    const durationMs = getRecipeTotalDurationMs(recipe);
    assert.ok(durationMs >= 40 && durationMs <= 1200);
  }

  assert.ok(SOUND_RECIPES.addToCart.spark, 'Add to cart should include electric spark burst');
  assert.ok(SOUND_RECIPES.orderConfirmed.spark, 'Order confirmation should include electric spark burst');
  assert.ok(SOUND_RECIPES.orderAlert.spark, 'Track order notification should include electric spark burst');
});

test('shouldThrottleSound prevents rapid duplicate playback within debounce window', () => {
  assert.equal(shouldThrottleSound(undefined, 1000, 450), false);
  assert.equal(shouldThrottleSound(1000, 1200, 450), true);
  assert.equal(shouldThrottleSound(1000, 1450, 450), false);
  assert.equal(shouldThrottleSound(1000, 2000, 450), false);
});

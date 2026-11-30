import test from 'node:test';
import assert from 'node:assert/strict';
import { DISH_PRESET_IMAGES, isValidDishImageUrl, sanitizeDishImageUrl } from './imageUpload';

test('validates safe dish image URLs and rejects unsafe schemes', () => {
  assert.equal(isValidDishImageUrl('https://images.example.com/biryani.jpg'), true);
  assert.equal(isValidDishImageUrl('http://localhost:3000/src/assets/images/dish.jpg'), true);
  assert.equal(isValidDishImageUrl(DISH_PRESET_IMAGES[0].url), true);
  assert.equal(isValidDishImageUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);

  assert.equal(isValidDishImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidDishImageUrl('   '), false);
  assert.equal(isValidDishImageUrl('not-a-url'), false);

  assert.equal(sanitizeDishImageUrl('  https://cdn.example.com/a.png  '), 'https://cdn.example.com/a.png');
  assert.equal(sanitizeDishImageUrl('javascript:alert(1)'), null);
});

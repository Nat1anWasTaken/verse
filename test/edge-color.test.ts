import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backgroundTone } from '../src/lib/edge-color.ts';

test('backgroundTone dims the mean colour like the background', () => {
  // Two opaque pixels, white and black: mean grey 127.5, dimmed to 65 %.
  assert.deepEqual(backgroundTone([255, 255, 255, 255, 0, 0, 0, 255]), [83, 83, 83]);
});

test('backgroundTone weights pixels by alpha and ignores transparent ones', () => {
  assert.deepEqual(backgroundTone([200, 0, 0, 255, 0, 0, 255, 0], 1, 1), [200, 0, 0]);
  assert.deepEqual(backgroundTone([0, 0, 0, 0]), [0, 0, 0]);
});

test('backgroundTone saturates around the luma', () => {
  const [r, g, b] = backgroundTone([200, 100, 100, 255], 1, 1.1);
  assert.ok(r > 200 && g < 100 && b < 100);
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGamepadController, isTouchDevice } = require('../js/inputControls.js');

function makePad({ connected = true, buttons = [], axes = [] } = {}) {
  return {
    index: 0,
    id: 'Test Gamepad',
    connected,
    buttons: Array.from({ length: 16 }, (_, index) => ({
      pressed: buttons.includes(index),
      value: buttons.includes(index) ? 1 : 0
    })),
    axes
  };
}

test('gamepad actions fire only on button press edges and re-arm after release', () => {
  let pad = makePad();
  const controller = createGamepadController(() => [pad]);

  assert.deepEqual(controller.poll().pressed, []);
  pad = makePad({ buttons: [0] });
  assert.deepEqual(controller.poll().pressed, [0]);
  assert.deepEqual(controller.poll().pressed, []);
  pad = makePad();
  assert.deepEqual(controller.poll().pressed, []);
  pad = makePad({ buttons: [0] });
  assert.deepEqual(controller.poll().pressed, [0]);
});

test('a button already held when a gamepad connects does not trigger an action', () => {
  const controller = createGamepadController(() => [makePad({ buttons: [0] })]);
  assert.deepEqual(controller.poll().pressed, []);
});

test('gamepad analog stick drives the cursor while d-pad directions navigate on press edges', () => {
  let pad = makePad();
  const controller = createGamepadController(() => [pad]);
  controller.poll();
  pad = makePad({ axes: [0.1, 0], buttons: [15, 12] });

  const first = controller.poll();
  assert.equal(first.moveX, 0);
  assert.equal(first.moveY, 0);
  assert.deepEqual(new Set(first.directions), new Set(['right', 'up']));
  assert.deepEqual(controller.poll().directions, []);

  pad = makePad({ axes: [0.5, 0] });
  assert.equal(controller.poll().moveX, 0.5);
  assert.deepEqual(controller.poll().directions, []);
  pad = makePad({ connected: false });
  assert.equal(controller.poll().connected, false);
});

test('touch detection recognizes touch points and coarse pointers only', () => {
  assert.equal(isTouchDevice({ navigator: { maxTouchPoints: 1 } }), true);
  assert.equal(isTouchDevice({ navigator: { maxTouchPoints: 0 }, matchMedia: () => ({ matches: true }) }), true);
  assert.equal(isTouchDevice({ navigator: { maxTouchPoints: 0 }, matchMedia: () => ({ matches: false }) }), false);
});

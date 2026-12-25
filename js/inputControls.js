// Shared device detection and edge-triggered Gamepad API polling.
(() => {
  function isTouchDevice(scope = window) {
    const nav = scope.navigator || {};
    return (Number(nav.maxTouchPoints) || 0) > 0
      || !!(scope.matchMedia && scope.matchMedia('(pointer: coarse)').matches);
  }

  function createGamepadController(getGamepads = () => {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
    return navigator.getGamepads();
  }) {
    let previousButtons = [];
    let previousDirections = new Set();
    let activeIndex = -1;

    function poll() {
      const pads = getGamepads() || [];
      let pad = pads[activeIndex];
      if (!pad || !pad.connected) {
        pad = Array.from(pads).find(item => item && item.connected);
      }

      if (!pad) {
        activeIndex = -1;
        previousButtons = [];
        previousDirections = new Set();
        return { connected: false, pressed: [], directions: [], moveX: 0, moveY: 0 };
      }

      const padChanged = activeIndex !== pad.index;
      activeIndex = pad.index;
      const pressed = [];
      const currentButtons = Array.from(pad.buttons || [], button =>
        !!button && (button.pressed || button.value > 0.6)
      );
      currentButtons.forEach((down, index) => {
        if (!padChanged && down && !previousButtons[index]) pressed.push(index);
      });

      const axes = pad.axes || [];
      let moveX = Math.max(-1, Math.min(1, Math.abs(axes[0] || 0) > 0.18 ? axes[0] : 0));
      let moveY = Math.max(-1, Math.min(1, Math.abs(axes[1] || 0) > 0.18 ? axes[1] : 0));
      const magnitude = Math.hypot(moveX, moveY);
      if (magnitude > 1) {
        moveX /= magnitude;
        moveY /= magnitude;
      }

      const directionsNow = new Set();
      if (currentButtons[14]) directionsNow.add('left');
      if (currentButtons[15]) directionsNow.add('right');
      if (currentButtons[12]) directionsNow.add('up');
      if (currentButtons[13]) directionsNow.add('down');
      const directions = padChanged
        ? []
        : [...directionsNow].filter(direction => !previousDirections.has(direction));
      previousButtons = currentButtons;
      previousDirections = directionsNow;
      return { connected: true, id: pad.id, index: pad.index, pressed, directions, moveX, moveY };
    }

    return { poll };
  }

  const api = { isTouchDevice, createGamepadController };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.InputControls = api;
})();

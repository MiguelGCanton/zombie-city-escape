// Procedural Web Audio API synthesizer for arcade sound effects
window.AudioFX = (() => {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type = 'square', vol = 0.08, slideTo = null) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  function noise(dur, vol = 0.1) {
    const c = ensure();
    if (!c) return;
    const bufferSize = Math.floor(c.sampleRate * dur);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(gain);
    gain.connect(c.destination);
    src.start();
  }

  return {
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    shoot() {
      tone(520 + Math.random() * 120, 0.055, 'sawtooth', 0.035, 160);
    },
    shotgun() {
      noise(0.11, 0.09);
      tone(190, 0.09, 'triangle', 0.07, 65);
    },
    sniper() {
      tone(980, 0.14, 'sawtooth', 0.07, 140);
      noise(0.08, 0.06);
    },
    zap() {
      tone(880, 0.09, 'sawtooth', 0.05, 320);
    },
    hit() {
      tone(180 + Math.random() * 60, 0.04, 'square', 0.03, 90);
    },
    barrelBreak() {
      noise(0.16, 0.12);
      tone(220, 0.18, 'triangle', 0.09, 55);
    },
    explode() {
      noise(0.32, 0.16);
      tone(120, 0.34, 'sawtooth', 0.12, 32);
    },
    gateGood() {
      tone(523, 0.09, 'sine', 0.09, 659);
      setTimeout(() => tone(784, 0.13, 'sine', 0.09, 1046), 70);
    },
    gateBad() {
      tone(240, 0.14, 'sawtooth', 0.08, 130);
      setTimeout(() => tone(150, 0.18, 'sawtooth', 0.08, 90), 90);
    },
    build() {
      tone(330, 0.08, 'triangle', 0.08, 440);
      setTimeout(() => tone(554, 0.1, 'triangle', 0.08, 660), 65);
    },
    victory() {
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => tone(f, 0.18, 'triangle', 0.09), i * 110);
      });
    },
    alarm() {
      tone(440, 0.16, 'sawtooth', 0.07, 320);
      setTimeout(() => tone(320, 0.16, 'sawtooth', 0.07, 440), 180);
    },
    emp() {
      tone(920, 0.28, 'sine', 0.1, 140);
      tone(460, 0.34, 'triangle', 0.08, 70);
      noise(0.18, 0.07);
    },
    airstrike() {
      tone(680, 0.24, 'sawtooth', 0.06, 150);
      setTimeout(() => {
        noise(0.38, 0.18);
        tone(110, 0.4, 'sawtooth', 0.13, 28);
      }, 120);
    },
    powerup() {
      tone(440, 0.09, 'triangle', 0.08, 660);
      setTimeout(() => tone(660, 0.11, 'triangle', 0.08, 880), 65);
      setTimeout(() => tone(880, 0.14, 'sine', 0.08, 1175), 130);
    },
    levelup() {
      [523, 659, 784, 1046, 1318].forEach((f, i) => {
        setTimeout(() => tone(f, 0.15, 'triangle', 0.085), i * 80);
      });
    },
    uiClick() {
      tone(620, 0.04, 'sine', 0.045, 780);
    },
    bossRoar() {
      noise(0.35, 0.13);
      tone(135, 0.42, 'sawtooth', 0.12, 48);
      setTimeout(() => tone(98, 0.3, 'triangle', 0.1, 38), 110);
    }
  };
})();

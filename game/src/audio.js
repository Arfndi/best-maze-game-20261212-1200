// Synthesized WebAudio sounds: no audio files, everything is oscillators.
ED.audio = (() => {
let ctx = null;
let muted = false;

function setMuted(value) { muted = value; }
function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo, delay) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + (delay || 0);
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain || 0.08, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const sfx = {
  step() { tone(140 + Math.random() * 40, 0.05, 'triangle', 0.015); },
  bump() { tone(90, 0.09, 'square', 0.03, 60); },
  gem() { tone(1180, 0.14, 'sine', 0.07); tone(1770, 0.2, 'sine', 0.05, null, 0.06); },
  key() { tone(740, 0.12, 'triangle', 0.08); tone(1108, 0.22, 'triangle', 0.08, null, 0.1); },
  gate() { tone(196, 0.4, 'sawtooth', 0.05, 98); tone(587, 0.3, 'triangle', 0.06, null, 0.18); },
  locked() { tone(220, 0.12, 'square', 0.04); tone(208, 0.16, 'square', 0.04, null, 0.13); },
  alarm() { tone(880, 0.16, 'square', 0.05, 660); tone(880, 0.16, 'square', 0.05, 660, 0.2); },
  caught() { tone(520, 0.5, 'sawtooth', 0.08, 130); },
  torch() { tone(523, 0.18, 'sine', 0.05); tone(784, 0.26, 'sine', 0.05, null, 0.1); },
  escape() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, null, i * 0.13));
  },
  click() { tone(660, 0.06, 'triangle', 0.04); },
};
return { sfx, setMuted, isMuted };
})();

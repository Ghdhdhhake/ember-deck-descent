// Tiny synthesized sound effects — WebAudio oscillators, no audio files.
// The context is created lazily on the first user gesture.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain = 0.1, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1400;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  cardPlay() { tone(520, 0.12, 'triangle', 0.1, 780); noiseBurst(0.06, 0.04); },
  hit() { noiseBurst(0.14, 0.16); tone(160, 0.16, 'square', 0.07, 70); },
  hurt() { tone(220, 0.22, 'sawtooth', 0.09, 110); noiseBurst(0.1, 0.08); },
  block() { tone(340, 0.14, 'triangle', 0.11, 300); tone(680, 0.1, 'sine', 0.06, null, 0.03); },
  burn() { noiseBurst(0.3, 0.07); tone(180, 0.3, 'sawtooth', 0.04, 90); },
  heal() { tone(523, 0.18, 'sine', 0.09); tone(784, 0.24, 'sine', 0.09, null, 0.1); },
  coin() { tone(988, 0.09, 'square', 0.05); tone(1319, 0.16, 'square', 0.05, null, 0.07); },
  draw() { noiseBurst(0.05, 0.05); },
  turn() { tone(392, 0.14, 'triangle', 0.09); tone(587, 0.18, 'triangle', 0.09, null, 0.09); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.11, null, i * 0.13)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.17)); },
  select() { tone(660, 0.07, 'sine', 0.06); },
};

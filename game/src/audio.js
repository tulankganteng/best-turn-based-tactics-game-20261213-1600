// Sawah Sentinels — synthesized WebAudio: gamelan-flavoured plucks for
// the menu and battle, plus short effects. No audio files, no network.

let ctx = null;
let muted = false;
let unlocked = false; // browsers refuse AudioContext before a user gesture
export function unlockAudio() { unlocked = true; ensure(); }
let musicTimer = null;
let step = 0;

// Pelog-ish scale in Hz around A3, chosen to feel like a village gamelan
// without copying any recorded melody: the pattern is generated.
const SCALE = [220, 246.9, 261.6, 293.7, 329.6, 349.2, 392, 440, 493.9, 523.3];
const PATTERN = [4, 6, 7, 6, 4, 3, 4, 2, 4, 6, 9, 7, 6, 4, 3, 2];

function ensure() {
  if (!unlocked) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, gain, filterFreq) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = filterFreq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  select() { tone(660, 0.08, "sine", 0.05); },
  move() { noise(0.12, 0.04, 900); },
  hit() { noise(0.16, 0.14, 500); tone(140, 0.16, "triangle", 0.12, 70); },
  crit() { noise(0.22, 0.18, 700); tone(880, 0.2, "square", 0.05, 440); },
  miss() { noise(0.14, 0.05, 2400); },
  splash() { noise(0.35, 0.12, 700); },
  zap() { tone(1400, 0.18, "sawtooth", 0.06, 180); noise(0.12, 0.08, 3200); },
  heal() { tone(523.3, 0.25, "sine", 0.06); setTimeout(() => tone(784, 0.3, "sine", 0.06), 90); },
  death() { tone(320, 0.4, "triangle", 0.1, 60); noise(0.3, 0.08, 400); },
  turn() { tone(440, 0.1, "sine", 0.04); },
  tide() { noise(0.7, 0.1, 500); tone(196, 0.6, "sine", 0.07, 294); },
  victory() { [4, 6, 7, 9].forEach((n, i) => setTimeout(() => tone(SCALE[n], 0.5, "triangle", 0.09), i * 140)); },
  defeat() { [4, 3, 2, 0].forEach((n, i) => setTimeout(() => tone(SCALE[n], 0.55, "triangle", 0.09), i * 170)); },
  toggleMute() { muted = !muted; return muted; },
  get muted() { return muted; },
};

export function startMusic() {
  if (musicTimer) return;
  ensure();
  musicTimer = setInterval(() => {
    if (muted || !ctx) return;
    const note = SCALE[PATTERN[step % PATTERN.length]];
    tone(note, 0.9, "triangle", 0.028);
    tone(note * 2, 0.4, "sine", 0.012);
    if (step % 8 === 0) tone(110, 1.4, "sine", 0.05);
    if (step % 4 === 2) noise(0.05, 0.012, 5000);
    step++;
  }, 420);
}

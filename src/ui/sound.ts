/** 程式合成的音效（不使用音檔）：轉盤喀噠聲、錯誤、解鎖 */
let ctx: AudioContext | null = null;
const audio = () => (ctx ??= new AudioContext());

function click(at: number, freq: number, gain: number) {
  const ac = audio();
  const len = Math.floor(ac.sampleRate * 0.03);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 2;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(ac.currentTime + at);
}

function tone(at: number, freq: number, duration: number, gain: number, type: OscillatorType = 'sine') {
  const ac = audio(), t = ac.currentTime + at;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + duration);
}

export const sound = {
  tick() { click(0, 3200, 0.5); },
  wrong() {
    tone(0, 150, 0.18, 0.08, 'square');
    tone(0.12, 110, 0.25, 0.08, 'square');
  },
  unlock() {
    click(0, 1800, 0.8);
    click(0.09, 1200, 0.8);
    tone(0.15, 880, 0.5, 0.08);
    tone(0.25, 1320, 0.7, 0.06);
  },
};

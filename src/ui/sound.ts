import type { Ambience } from '../core/types';

/**
 * 程式合成的音效（不使用音檔）：轉盤喀噠聲、錯誤、解鎖、撿東西、開門、翻紙、腳步、通關，
 * 以及房間的背景聲（雨、風、壁爐、時鐘）。
 * 所有聲音都經過同一個總音量；靜音的設定記在瀏覽器裡。
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const MUTE_KEY = 'pb.muted';
let muted = loadMuted();

function loadMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
  }
  // 瀏覽器規定要等使用者點過畫面才能出聲；每次播放前試著恢復
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
const out = () => { audio(); return master!; };

/** 一段白噪音（每次產生的都不同，聽起來比較自然） */
function noise(seconds: number, shape: (t: number) => number = () => 1): AudioBuffer {
  const ac = audio();
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * shape(i / len);
  return buf;
}

/** 播一段噪音，經過濾波器（決定聽起來是喀噠、沙沙還是咚） */
function burst(at: number, seconds: number, type: BiquadFilterType, freq: number, gain: number, shape?: (t: number) => number, q = 2) {
  const ac = audio();
  const src = ac.createBufferSource();
  src.buffer = noise(seconds, shape ?? (t => Math.pow(1 - t, 4)));
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(out());
  src.start(ac.currentTime + at);
}

function click(at: number, freq: number, gain: number) {
  burst(at, 0.03, 'bandpass', freq, gain);
}

function tone(at: number, freq: number, duration: number, gain: number, type: OscillatorType = 'sine', slideTo?: number) {
  const ac = audio(), t = ac.currentTime + at;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(g).connect(out());
  osc.start(t);
  osc.stop(t + duration);
}

/** 門軸的嘎吱聲：低沉的鋸齒波，音高忽高忽低 */
function creak(at: number, seconds: number, base: number, gain: number) {
  const ac = audio(), t = ac.currentTime + at;
  const osc = ac.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(base, t);
  for (let i = 1; i <= 6; i++) osc.frequency.linearRampToValueAtTime(base * (0.8 + Math.random() * 0.6), t + (seconds * i) / 6);
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = base * 6;
  filter.Q.value = 4;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.05);
  g.gain.setValueAtTime(gain, t + seconds * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(filter).connect(g).connect(out());
  osc.start(t);
  osc.stop(t + seconds);
}

/** 打開的是什麼：箱蓋、門（木門、櫃門）、保險箱（鐵門）、抽屜 */
export type OpenKind = 'lid' | 'door' | 'metal' | 'drawer';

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
  /** 撿起東西放進背包：清脆的兩個音 */
  pickup() {
    click(0, 2400, 0.3);
    tone(0.02, 784, 0.25, 0.07);
    tone(0.1, 1175, 0.4, 0.06);
  },
  /** 東西打開了（delay：前面已經有解鎖聲時晚一點再播） */
  open(kind: OpenKind, delay = 0) {
    if (kind === 'metal') {
      click(delay, 600, 0.9);
      tone(delay + 0.02, 180, 0.35, 0.06, 'triangle');
      creak(delay + 0.1, 0.5, 70, 0.025);
    } else if (kind === 'drawer') {
      // 木頭抽屜拉出來的摩擦聲，最後碰到底的一聲
      burst(delay, 0.32, 'bandpass', 700, 0.35, t => Math.sin(t * Math.PI));
      click(delay + 0.33, 500, 0.5);
    } else if (kind === 'lid') {
      creak(delay, 0.45, 95, 0.035);
      burst(delay + 0.42, 0.12, 'lowpass', 260, 0.6);
    } else {
      creak(delay, 0.8, 80, 0.04);
    }
  },
  /** 鎖住了，打不開：門把轉不動的喀喀聲 */
  locked() {
    click(0, 900, 0.6);
    click(0.08, 750, 0.5);
    click(0.17, 900, 0.4);
  },
  /** 打開信、紙條：翻紙的沙沙聲 */
  paper() {
    burst(0, 0.35, 'highpass', 2500, 0.25, t => (1 - t) * (0.5 + 0.5 * Math.sin(t * 40)) ** 2, 0.7);
  },
  /** 走到另一個房間：兩步腳步聲 */
  steps() {
    burst(0, 0.12, 'lowpass', 180, 0.9);
    burst(0.32, 0.12, 'lowpass', 160, 0.8);
  },
  /** 打火機點燭台：打火輪擦一下（沙）+ 火點起來的呼一聲 */
  ignite() {
    burst(0, 0.08, 'bandpass', 3800, 0.5, t => Math.pow(1 - t, 2), 1.2);
    click(0.01, 5200, 0.25);
    burst(0.07, 0.4, 'lowpass', 700, 0.35, t => Math.sin(Math.PI * t) * (1 - t * 0.5), 0.8);
  },
  /** 開關手電筒 */
  switch() { click(0, 1500, 0.5); click(0.04, 2600, 0.3); },
  /** 通關：上行的琶音，最後一個和弦 */
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(i * 0.12, f, 0.6, 0.06, 'triangle'));
    for (const f of [523, 659, 784]) tone(0.5, f, 1.6, 0.04);
  },
  get muted() { return muted; },
  setMuted(v: boolean) {
    muted = v;
    try { localStorage.setItem(MUTE_KEY, v ? '1' : '0'); } catch { /* 無法儲存時只是不記住 */ }
    if (master && ctx) master.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.05);
  },
};

// ---------- 背景聲 ----------

/** 背景聲音量（比音效小聲，不會蓋過其他聲音） */
const AMBIENCE_GAIN: Record<Ambience, number> = { rain: 0.08, wind: 0.1, fire: 0.12, clock: 0.18 };
export const AMBIENCE_LABEL: Record<Ambience, string> = { rain: '🌧️ 雨聲', wind: '🌬️ 風聲', fire: '🔥 壁爐', clock: '🕰️ 時鐘' };

/** 產生可以一直重複播放的一段聲音（頭尾接得起來） */
function ambienceBuffer(kind: Ambience): AudioBuffer {
  const ac = audio();
  const seconds = kind === 'clock' ? 2 : 4;
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  const rate = ac.sampleRate;
  if (kind === 'clock') {
    // 滴、答：一秒一下，第二下比較低沉
    for (const [start, freq, amp] of [[0, 3000, 1], [1, 1900, 0.8]] as const) {
      const from = Math.floor(start * rate);
      for (let i = 0; i < rate * 0.025; i++) data[from + i] = Math.sin((i / rate) * freq * Math.PI * 2) * Math.pow(1 - i / (rate * 0.025), 3) * amp;
    }
    return buf;
  }
  // 棕色噪音（比白噪音低沉）：每一點等於上一點加一點亂數
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = kind === 'rain' ? white * 0.5 + last * 2 : last * 3.5;
  }
  if (kind === 'fire') {
    // 木柴的劈啪聲：隨機的短促爆裂
    for (let k = 0; k < 14; k++) {
      const from = Math.floor(Math.random() * (len - rate * 0.02));
      const amp = 0.3 + Math.random() * 0.7;
      for (let i = 0; i < rate * 0.006; i++) data[from + i] += (Math.random() * 2 - 1) * amp * (1 - i / (rate * 0.006));
    }
  }
  if (kind === 'rain') {
    // 雨滴打在窗上的小聲響
    for (let k = 0; k < 120; k++) {
      const from = Math.floor(Math.random() * (len - rate * 0.004));
      for (let i = 0; i < rate * 0.004; i++) data[from + i] += (Math.random() * 2 - 1) * 0.25 * (1 - i / (rate * 0.004));
    }
  }
  // 把最後 0.2 秒疊到開頭（交叉淡入淡出）再切掉，重複播放時接縫聽不出來
  const fade = Math.floor(rate * 0.2);
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    data[i] = data[i] * t + data[len - fade + i] * (1 - t);
  }
  const looped = ac.createBuffer(1, len - fade, rate);
  looped.getChannelData(0).set(data.subarray(0, len - fade));
  return looped;
}

let current: { kind: Ambience; stop(): void } | null = null;
const buffers = new Map<Ambience, AudioBuffer>();

/** 換房間時切換背景聲（null = 安靜）；同一種聲音就繼續播，不會重來 */
export function setAmbience(kind: Ambience | null) {
  if (current?.kind === kind) return;
  current?.stop();
  current = null;
  if (!kind) return;
  const ac = audio();
  const buffer = buffers.get(kind) ?? ambienceBuffer(kind);
  buffers.set(kind, buffer);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ac.createBiquadFilter();
  if (kind === 'rain') { filter.type = 'bandpass'; filter.frequency.value = 1800; filter.Q.value = 0.4; }
  else if (kind === 'wind') { filter.type = 'lowpass'; filter.frequency.value = 500; }
  else if (kind === 'fire') { filter.type = 'lowpass'; filter.frequency.value = 2200; }
  else { filter.type = 'allpass'; }
  const g = ac.createGain();
  const t = ac.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(AMBIENCE_GAIN[kind], t + 1.2);   // 慢慢變大聲，不會嚇一跳
  // 風聲：音高和大小聲慢慢起伏
  const lfos: OscillatorNode[] = [];
  if (kind === 'wind') {
    for (const [target, depth, speed] of [[filter.frequency, 250, 0.13], [g.gain, AMBIENCE_GAIN.wind * 0.5, 0.07]] as const) {
      const lfo = ac.createOscillator();
      lfo.frequency.value = speed;
      const amount = ac.createGain();
      amount.gain.value = depth;
      lfo.connect(amount).connect(target);
      lfo.start();
      lfos.push(lfo);
    }
  }
  src.connect(filter).connect(g).connect(out());
  src.start();
  current = {
    kind,
    stop() {
      const now = ac.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0, now, 0.3);    // 慢慢變小聲再停
      src.stop(now + 1.5);
      for (const l of lfos) l.stop(now + 1.5);
    },
  };
}

/** 編輯器試聽：播 3 秒就停 */
export function previewAmbience(kind: Ambience) {
  setAmbience(kind);
  const me = current;
  setTimeout(() => { if (current === me) setAmbience(null); }, 3000);
}

/** 使用者點了畫面：讓聲音可以開始播（瀏覽器規定點過畫面才能出聲） */
export function resumeAudio() {
  audio();
}

/** 現在播的背景聲（測試用） */
export const currentAmbience = (): Ambience | null => current?.kind ?? null;

import type { Ambience } from '../core/types';

/**
 * 程式合成的音效（不使用音檔）：轉盤喀噠聲、錯誤、解鎖、撿東西、開門、翻紙、腳步、通關，
 * 以及房間的背景聲（雨、風、壁爐、時鐘）。
 * 音效和背景聲各自有音量（玩家在 ⚙ 設定裡用拉桿調），最後再經過同一個總音量（靜音就是總音量 0）；
 * 靜音和兩個音量都記在瀏覽器裡。
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** 音效、背景聲各自的音量（接到總音量前面） */
let effectsBus: GainNode | null = null;
let ambienceBus: GainNode | null = null;
const MUTE_KEY = 'pb.muted';
const VOLUME_KEY = { effects: 'pb.volume.effects', ambience: 'pb.volume.ambience' } as const;
type VolumeKind = keyof typeof VOLUME_KEY;
/** 整體音量（使用者覺得整個太大聲，從 1 調小到 0.7；音效和背景聲一起變小） */
const MASTER_VOLUME = 0.7;
let muted = loadMuted();
/** 玩家調的音量 0 ~ 1（拉桿的位置；1 = 預設的大小） */
const volumes: Record<VolumeKind, number> = { effects: loadVolume('effects'), ambience: loadVolume('ambience') };

function loadMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}

function loadVolume(kind: VolumeKind): number {
  try {
    const v = Number(localStorage.getItem(VOLUME_KEY[kind]) ?? 1);
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
  } catch { return 1; }
}

/** 拉桿位置 → 實際音量：用平方，拉桿在小聲的那一半也調得細（耳朵對小聲的變化比較敏感） */
const volumeGain = (v: number) => v * v;

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOLUME;
    master.connect(ctx.destination);
    effectsBus = ctx.createGain();
    effectsBus.gain.value = volumeGain(volumes.effects);
    effectsBus.connect(master);
    ambienceBus = ctx.createGain();
    ambienceBus.gain.value = volumeGain(volumes.ambience);
    ambienceBus.connect(master);
  }
  // 瀏覽器規定要等使用者點過畫面才能出聲；每次播放前試著恢復
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
/** 音效接到這裡 */
const out = () => { audio(); return effectsBus!; };
/** 背景聲接到這裡 */
const ambienceOut = () => { audio(); return ambienceBus!; };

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
    if (master && ctx) master.gain.setTargetAtTime(v ? 0 : MASTER_VOLUME, ctx.currentTime, 0.05);
  },
  /** 音效 / 背景聲的音量（0 ~ 1，拉桿的位置） */
  volume(kind: VolumeKind) { return volumes[kind]; },
  setVolume(kind: VolumeKind, v: number) {
    volumes[kind] = Math.min(1, Math.max(0, v));
    try { localStorage.setItem(VOLUME_KEY[kind], String(volumes[kind])); } catch { /* 無法儲存時只是不記住 */ }
    const bus = kind === 'effects' ? effectsBus : ambienceBus;
    if (bus && ctx) bus.gain.setTargetAtTime(volumeGain(volumes[kind]), ctx.currentTime, 0.05);
  },
};

// ---------- 背景聲 ----------

/** 背景聲音量（比音效小聲很多，只是氣氛；使用者試聽後一路調小，壁爐的火本來就不大聲，又特別再小一點） */
const AMBIENCE_GAIN: Record<Ambience, number> = { rain: 0.02, wind: 0.03, fire: 0.018, clock: 0.055 };
export const AMBIENCE_LABEL: Record<Ambience, string> = { rain: '🌧️ 雨聲', wind: '🌬️ 風聲', fire: '🔥 壁爐', clock: '🕰️ 時鐘' };

/**
 * 背景聲一陣一陣的（使用者回饋：一直播會煩）：慢慢變大聲 → 響一段 → 慢慢變小聲 → 安靜一段，再重來。
 * 每段多長在範圍裡隨機挑（秒），聽起來不會像打拍子一樣規律
 */
const GUSTS: Record<Ambience, { on: [number, number]; off: [number, number]; fadeIn: number; fadeOut: number }> = {
  rain: { on: [12, 22], off: [7, 15], fadeIn: 4, fadeOut: 5 },
  wind: { on: [6, 12], off: [8, 16], fadeIn: 2.5, fadeOut: 3.5 },
  fire: { on: [14, 26], off: [6, 12], fadeIn: 3, fadeOut: 4 },
  clock: { on: [15, 30], off: [8, 15], fadeIn: 1.5, fadeOut: 2.5 },
};

const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);

/**
 * 雨聲（左右聲道各算一份，聽起來比較寬）：只有一層噪音聽起來像收音機的雜訊，真的雨是好幾層疊起來的——
 * 遠處的雨幕（粉紅噪音，大小聲慢慢起伏）、近處細細密密的雨點（很短的沙沙聲，大部分很小聲、偶爾一滴大的）、
 * 落在水面的「滴」聲（很短、音高往上滑的聲音，水滴打進水裡的氣泡就是這個聲音）
 */
function rainChannel(data: Float32Array, rate: number) {
  const len = data.length;
  // 遠處的雨幕：粉紅噪音（Paul Kellet 的近似算法），比白噪音柔和
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  const p1 = Math.random() * 6, p2 = Math.random() * 6;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
    const t = i / rate;
    data[i] = pink * 0.55 * (0.8 + 0.12 * Math.sin(t * 0.9 + p1) + 0.08 * Math.sin(t * 2.3 + p2));
  }
  // 近處的雨點：一秒大約 140 滴，每滴是 1～4 毫秒的沙沙聲（先減掉前一點，去掉低沉的部分，聽起來比較清脆）
  for (let k = 0; k < (len / rate) * 140; k++) {
    const from = Math.floor(Math.random() * len);
    const dur = Math.floor(rate * (0.001 + Math.random() * 0.003));
    const amp = 0.04 + Math.pow(Math.random(), 4) * 0.32;
    let prev = 0;
    for (let i = 0; i < dur && from + i < len; i++) {
      const w = Math.random() * 2 - 1;
      data[from + i] += (w - prev) * 0.5 * amp * Math.pow(1 - i / dur, 2);
      prev = w;
    }
  }
  // 落在水面的「滴」：一秒大約 5 滴，音高 1.4～4 kHz 往上滑，很快消失
  for (let k = 0; k < (len / rate) * 5; k++) {
    const from = Math.floor(Math.random() * len);
    const f0 = 1400 + Math.random() * 2600, tau = 0.006 + Math.random() * 0.012;
    const amp = 0.05 + Math.pow(Math.random(), 2) * 0.14;
    const dur = Math.floor(rate * tau * 6);
    let phase = 0;
    for (let i = 0; i < dur && from + i < len; i++) {
      const t = i / rate;
      phase += (2 * Math.PI * f0 * (1 + t / (tau * 4))) / rate;
      data[from + i] += Math.sin(phase) * amp * Math.exp(-t / tau);
    }
  }
}

/** 產生可以一直重複播放的一段聲音（頭尾接得起來） */
function ambienceBuffer(kind: Ambience): AudioBuffer {
  const ac = audio();
  if (kind === 'rain') return rainBuffer(ac);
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
    data[i] = last * 3.5;
  }
  if (kind === 'fire') {
    // 木柴的劈啪聲：隨機的短促爆裂
    for (let k = 0; k < 14; k++) {
      const from = Math.floor(Math.random() * (len - rate * 0.02));
      const amp = 0.3 + Math.random() * 0.7;
      for (let i = 0; i < rate * 0.006; i++) data[from + i] += (Math.random() * 2 - 1) * amp * (1 - i / (rate * 0.006));
    }
  }
  return seamless(ac, [data], rate);
}

/** 雨聲：12 秒、左右聲道各自算（比較長才聽不出重複），音量整理成固定的大小 */
function rainBuffer(ac: AudioContext): AudioBuffer {
  const rate = ac.sampleRate, len = Math.floor(rate * 12);
  const channels = [new Float32Array(len), new Float32Array(len)];
  for (const ch of channels) rainChannel(ch, rate);
  let sum = 0, peak = 0;
  for (const ch of channels) for (let i = 0; i < len; i++) { sum += ch[i] * ch[i]; peak = Math.max(peak, Math.abs(ch[i])); }
  // 平均音量整理成 0.25，但最大的那一滴不能超過 0.95（超過會被切掉，聽起來是「啪」的爆音）
  const scale = Math.min(0.25 / Math.sqrt(sum / (len * 2) || 1), 0.95 / (peak || 1));
  for (const ch of channels) for (let i = 0; i < len; i++) ch[i] *= scale;
  return seamless(ac, channels, rate);
}

/** 把最後 0.2 秒疊到開頭（交叉淡入淡出）再切掉，重複播放時接縫聽不出來 */
function seamless(ac: AudioContext, channels: Float32Array[], rate: number): AudioBuffer {
  const len = channels[0].length, fade = Math.floor(rate * 0.2);
  const looped = ac.createBuffer(channels.length, len - fade, rate);
  channels.forEach((data, c) => {
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      data[i] = data[i] * t + data[len - fade + i] * (1 - t);
    }
    looped.getChannelData(c).set(data.subarray(0, len - fade));
  });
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
  // 雨聲本身已經是好幾層疊好的，只輕輕去掉最低沉和最刺耳的部分（以前用很窄的濾波器，聽起來像收音機雜訊）
  if (kind === 'rain') { filter.type = 'lowpass'; filter.frequency.value = 6000; filter.Q.value = 0.5; }
  else if (kind === 'wind') { filter.type = 'lowpass'; filter.frequency.value = 500; }
  else if (kind === 'fire') { filter.type = 'lowpass'; filter.frequency.value = 2200; }
  else { filter.type = 'allpass'; }
  const lowCut = ac.createBiquadFilter();
  lowCut.type = 'highpass';
  lowCut.frequency.value = kind === 'rain' ? 120 : 20;
  // sway = 風聲本身的起伏（在 1 上下），g = 一陣一陣的大小聲：分成兩個，安靜的時候才會真的沒有聲音
  const sway = ac.createGain();
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, ac.currentTime);
  // 風聲：音高和大小聲慢慢起伏
  const lfos: OscillatorNode[] = [];
  if (kind === 'wind') {
    for (const [target, depth, speed] of [[filter.frequency, 250, 0.13], [sway.gain, 0.5, 0.07]] as const) {
      const lfo = ac.createOscillator();
      lfo.frequency.value = speed;
      const amount = ac.createGain();
      amount.gain.value = depth;
      lfo.connect(amount).connect(target);
      lfo.start();
      lfos.push(lfo);
    }
  }
  src.connect(lowCut).connect(filter).connect(sway).connect(g).connect(ambienceOut());
  src.start();

  // 一陣一陣：先慢慢變大聲（剛進房間就聽得到），響一段時間後慢慢變小聲，安靜一段再來。
  // 剛進房間的第一陣比較小聲、變大聲得更慢（使用者覺得一開始太大聲）
  const gust = GUSTS[kind];
  let timer = 0;
  const swell = (on: boolean, first = false) => {
    const now = ac.currentTime;
    const fadeIn = first ? gust.fadeIn * 2 : gust.fadeIn;
    g.gain.cancelScheduledValues(now);
    g.gain.setTargetAtTime(on ? AMBIENCE_GAIN[kind] * (first ? 0.7 : 1) : 0, now, (on ? fadeIn : gust.fadeOut) / 3);
    const hold = on ? fadeIn + between(gust.on) : gust.fadeOut + between(gust.off);
    timer = window.setTimeout(() => swell(!on), hold * 1000);
  };
  swell(true, true);
  current = {
    kind,
    stop() {
      clearTimeout(timer);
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

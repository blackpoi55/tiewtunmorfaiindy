"use client";

/**
 * Loud, attention-grabbing kitchen alert built with Web Audio (no sound files to load).
 * Browsers only allow sound after a tap, so call `unlockAudio()` from a click first.
 */
let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function unlockAudio() {
  const c = getCtx();
  if (!c) return;
  // a silent blip fully unlocks iOS/Android
  const o = c.createOscillator();
  const g = c.createGain();
  g.gain.value = 0;
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + 0.02);
}

export type AlertLevel = 1 | 2 | 3;
const VOLUME: Record<AlertLevel, number> = { 1: 0.35, 2: 0.7, 3: 1 };

/** One bell strike: fundamental + bright overtones, fast attack, ringing decay. */
function bell(c: AudioContext, out: AudioNode, freq: number, at: number, peak: number, length = 0.7) {
  const partials: [number, number, OscillatorType][] = [
    [1, 1, "triangle"],
    [2, 0.55, "sine"],
    [3, 0.3, "sine"],
    [4.2, 0.18, "sine"],
  ];
  for (const [mult, amp, type] of partials) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq * mult, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak * amp, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length / mult ** 0.3);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + length + 0.05);
  }
}

/**
 * "Ding-ding-DING" ×2 rising, about 1.8 s. Runs through a compressor + makeup gain so it is
 * as loud as the device allows without crackling.
 */
export function playAlert(level: AlertLevel = 3) {
  const c = getCtx();
  if (!c) return;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -24;
  comp.knee.value = 6;
  comp.ratio.value = 8;
  comp.attack.value = 0.002;
  comp.release.value = 0.2;
  const master = c.createGain();
  master.gain.value = VOLUME[level] * 2.2; // makeup gain after compression
  comp.connect(master).connect(c.destination);

  const t0 = c.currentTime + 0.02;
  const peak = 0.9;
  const phrase = [
    [1318.5, 0],
    [1568, 0.14],
    [2093, 0.28],
  ] as const;
  for (let rep = 0; rep < 2; rep++) {
    const base = t0 + rep * 0.75;
    for (const [f, dt] of phrase) bell(c, comp, f, base + dt, peak, dt === 0.28 ? 0.9 : 0.45);
  }
  // low "thump" under the first strike so it cuts through kitchen noise
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "square";
  o.frequency.setValueAtTime(220, t0);
  o.frequency.exponentialRampToValueAtTime(110, t0 + 0.18);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
  o.connect(g).connect(comp);
  o.start(t0);
  o.stop(t0 + 0.25);
}

export function vibrate() {
  try {
    navigator.vibrate?.([350, 120, 350, 120, 600]);
  } catch {
    /* not supported */
  }
}

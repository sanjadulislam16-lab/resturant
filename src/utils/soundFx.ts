export type SoundEffectId =
  | 'addToCart'
  | 'cartIncrement'
  | 'cartRemove'
  | 'orderConfirmed'
  | 'orderAlert'
  | 'waiterCall'
  | 'error';

export type OscWave = 'sine' | 'triangle' | 'sawtooth' | 'square';

export interface ToneStep {
  delaySec: number;
  durationSec: number;
  startFreq: number;
  endFreq: number;
  gain: number;
  wave: OscWave;
  detuneCents?: number;
}

export interface SparkBurstSpec {
  delaySec: number;
  durationSec: number;
  bandpassFreq: number;
  q: number;
  gain: number;
}

export interface SoundRecipe {
  label: string;
  minIntervalMs: number;
  masterGain: number;
  tones: ToneStep[];
  spark?: SparkBurstSpec;
}

export const SOUND_STORAGE_KEY = 'se_sound_enabled_v1';

/**
 * Crystalline "electric chime" synth recipes synthesized via Web Audio API.
 * Zero external audio assets needed; works instantly offline and on serverless hosts.
 */
export const SOUND_RECIPES: Record<SoundEffectId, SoundRecipe> = {
  addToCart: {
    label: 'Add to Cart Spark',
    minIntervalMs: 65,
    masterGain: 0.24,
    tones: [
      { delaySec: 0, durationSec: 0.095, startFreq: 660, endFreq: 1320, gain: 0.55, wave: 'triangle' },
      { delaySec: 0.032, durationSec: 0.14, startFreq: 1320, endFreq: 1760, gain: 0.34, wave: 'sine' },
      { delaySec: 0.015, durationSec: 0.06, startFreq: 2100, endFreq: 2640, gain: 0.14, wave: 'sine', detuneCents: 6 },
    ],
    spark: { delaySec: 0, durationSec: 0.028, bandpassFreq: 3400, q: 2.8, gain: 0.16 },
  },
  cartIncrement: {
    label: 'Quantity Up Blip',
    minIntervalMs: 45,
    masterGain: 0.14,
    tones: [
      { delaySec: 0, durationSec: 0.065, startFreq: 820, endFreq: 1080, gain: 0.45, wave: 'triangle' },
    ],
  },
  cartRemove: {
    label: 'Remove Item Tick',
    minIntervalMs: 60,
    masterGain: 0.14,
    tones: [
      { delaySec: 0, durationSec: 0.095, startFreq: 520, endFreq: 260, gain: 0.45, wave: 'sine' },
    ],
  },
  orderConfirmed: {
    label: 'Order Confirmed Electric Chime',
    minIntervalMs: 400,
    masterGain: 0.26,
    tones: [
      { delaySec: 0, durationSec: 0.16, startFreq: 523.25, endFreq: 523.25, gain: 0.48, wave: 'triangle' },
      { delaySec: 0.09, durationSec: 0.18, startFreq: 659.25, endFreq: 659.25, gain: 0.48, wave: 'triangle' },
      { delaySec: 0.18, durationSec: 0.22, startFreq: 783.99, endFreq: 783.99, gain: 0.52, wave: 'triangle' },
      { delaySec: 0.28, durationSec: 0.46, startFreq: 1046.5, endFreq: 1046.5, gain: 0.56, wave: 'sine' },
      { delaySec: 0.28, durationSec: 0.36, startFreq: 1567.98, endFreq: 1567.98, gain: 0.2, wave: 'sine', detuneCents: 7 },
      { delaySec: 0.3, durationSec: 0.42, startFreq: 2093.0, endFreq: 2110.0, gain: 0.12, wave: 'sine' },
    ],
    spark: { delaySec: 0.27, durationSec: 0.04, bandpassFreq: 4200, q: 3.0, gain: 0.14 },
  },
  orderAlert: {
    label: 'Track Order Notification',
    minIntervalMs: 450,
    masterGain: 0.25,
    tones: [
      { delaySec: 0, durationSec: 0.12, startFreq: 987.77, endFreq: 1020, gain: 0.5, wave: 'triangle' },
      { delaySec: 0.095, durationSec: 0.24, startFreq: 1318.51, endFreq: 1318.51, gain: 0.55, wave: 'sine' },
      { delaySec: 0.095, durationSec: 0.14, startFreq: 1975.53, endFreq: 1975.53, gain: 0.18, wave: 'sine', detuneCents: 5 },
    ],
    spark: { delaySec: 0, durationSec: 0.025, bandpassFreq: 3800, q: 3.2, gain: 0.12 },
  },
  waiterCall: {
    label: 'Waiter Call Spark',
    minIntervalMs: 450,
    masterGain: 0.22,
    tones: [
      { delaySec: 0, durationSec: 0.14, startFreq: 739.99, endFreq: 739.99, gain: 0.45, wave: 'sine' },
      { delaySec: 0.11, durationSec: 0.18, startFreq: 1108.73, endFreq: 1108.73, gain: 0.45, wave: 'triangle' },
      { delaySec: 0.28, durationSec: 0.24, startFreq: 1108.73, endFreq: 1108.73, gain: 0.36, wave: 'sine' },
    ],
    spark: { delaySec: 0.11, durationSec: 0.022, bandpassFreq: 3600, q: 2.5, gain: 0.09 },
  },
  error: {
    label: 'Error Pulse',
    minIntervalMs: 250,
    masterGain: 0.2,
    tones: [
      { delaySec: 0, durationSec: 0.09, startFreq: 220, endFreq: 190, gain: 0.45, wave: 'triangle' },
      { delaySec: 0.11, durationSec: 0.12, startFreq: 185, endFreq: 150, gain: 0.45, wave: 'triangle' },
    ],
  },
};

export function parseSoundEnabledPreference(raw: string | null | undefined): boolean {
  if (raw === 'false' || raw === '0') return false;
  return true;
}

export function getRecipeTotalDurationMs(recipe: SoundRecipe): number {
  let maxEndSec = 0;
  for (const t of recipe.tones) {
    maxEndSec = Math.max(maxEndSec, t.delaySec + t.durationSec);
  }
  if (recipe.spark) {
    maxEndSec = Math.max(maxEndSec, recipe.spark.delaySec + recipe.spark.durationSec);
  }
  return Math.round(maxEndSec * 1000);
}

export function shouldThrottleSound(
  lastPlayedAtMs: number | undefined,
  nowMs: number,
  minIntervalMs: number
): boolean {
  if (lastPlayedAtMs === undefined) return false;
  return nowMs - lastPlayedAtMs < minIntervalMs;
}

export function readSoundEnabled(): boolean {
  try {
    return parseSoundEnabledPreference(window.localStorage.getItem(SOUND_STORAGE_KEY));
  } catch {
    return true;
  }
}

export function writeSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, String(enabled));
  } catch {
    // ignore storage quota errors
  }
}

let sharedAudioCtx: AudioContext | null = null;
const lastPlayedMap = new Map<SoundEffectId, number>();

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function scheduleElectricSpark(ctx: AudioContext, dest: AudioNode, baseTime: number, spark: SparkBurstSpec) {
  const sampleCount = Math.max(64, Math.floor(ctx.sampleRate * spark.durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    const env = Math.pow(1 - i / sampleCount, 2.2);
    data[i] = (Math.random() * 2 - 1) * env;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(spark.bandpassFreq, baseTime + spark.delaySec);
  filter.Q.setValueAtTime(spark.q, baseTime + spark.delaySec);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(spark.gain, baseTime + spark.delaySec);
  gain.gain.exponentialRampToValueAtTime(0.0001, baseTime + spark.delaySec + spark.durationSec);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  noise.start(baseTime + spark.delaySec);
  noise.stop(baseTime + spark.delaySec + spark.durationSec + 0.01);
}

/**
 * Plays a synthesized electric UI sound effect if enabled and allowed by debounce timing.
 * Returns true if the sound was scheduled, false if skipped/muted/unavailable.
 */
export function playSoundEffect(
  id: SoundEffectId,
  options?: { force?: boolean; enabled?: boolean }
): boolean {
  const isEnabled = options?.force ? true : (options?.enabled ?? readSoundEnabled());
  if (!isEnabled) return false;

  const recipe = SOUND_RECIPES[id];
  const nowMs = Date.now();
  if (!options?.force && shouldThrottleSound(lastPlayedMap.get(id), nowMs, recipe.minIntervalMs)) {
    return false;
  }

  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    const baseTime = ctx.currentTime + 0.004;
    const master = ctx.createGain();
    master.gain.setValueAtTime(recipe.masterGain, baseTime);
    master.connect(ctx.destination);

    for (const step of recipe.tones) {
      const osc = ctx.createOscillator();
      osc.type = step.wave;
      const startTime = baseTime + step.delaySec;
      const endTime = startTime + step.durationSec;
      osc.frequency.setValueAtTime(step.startFreq, startTime);
      if (step.endFreq !== step.startFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, step.endFreq), endTime);
      }
      if (step.detuneCents) {
        osc.detune.setValueAtTime(step.detuneCents, startTime);
      }

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(step.gain, startTime + Math.min(0.012, step.durationSec * 0.2));
      env.gain.exponentialRampToValueAtTime(0.0001, endTime);

      osc.connect(env);
      env.connect(master);
      osc.start(startTime);
      osc.stop(endTime + 0.02);
    }

    if (recipe.spark) {
      scheduleElectricSpark(ctx, master, baseTime, recipe.spark);
    }

    lastPlayedMap.set(id, nowMs);
    return true;
  } catch {
    return false;
  }
}

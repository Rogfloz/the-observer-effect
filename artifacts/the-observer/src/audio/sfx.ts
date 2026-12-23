import type { Reality } from '@workspace/game-engine';

/**
 * THE OBSERVER EFFECT — synthesized audio (Web Audio API).
 *
 * Every sound is generated procedurally at play time; there are no audio files.
 * Nothing is created until the first user interaction (browser autoplay rules),
 * after which the engine follows the player's settings: master on/off, volume
 * and an optional ambience bed for the current reality:
 *
 *   Mind    a soft heartbeat beneath warm, low tones
 *   Earth   gentle waves, wind and falling water drops
 *   Cosmos  a slow, spacious pad with distant starlight sparkles
 *
 * Usage from the UI:
 *   sfx.play('reelStop', { index: reel })      // fire-and-forget, silent until unlocked
 *   sfx.overrideReality('earth')               // bonus scenes: ambience follows the scene
 *   sfx.overrideReality(null)                  // …and hand it back when the scene ends
 *
 * Settings (sound/volume/ambience) and the selected reality are synced
 * automatically by the game controller (see src/game/useGame.ts).
 */

export const SOUND_NAMES = [
  /** UI press: buttons, toggles, bet chips. */
  'click',
  /** The reels start moving. */
  'spinStart',
  /** One reel lands. index = reel 0–4 (pitch rises slightly per reel). */
  'reelStop',
  /** An Observer scatter lands. index = how many scatters have landed so far, 0-based. */
  'scatterLand',
  /** One payline is highlighted. index = order of the highlight (0, 1, 2…). */
  'lineWin',
  /** Payout below the bet: a neutral, unexciting tone (never celebratory). */
  'returned',
  /** Net win below the "big" tier. */
  'winSmall',
  /** Big win tier. */
  'winBig',
  /** Epic win tier. */
  'winEpic',
  /** 3+ Observers: a bonus has been triggered. */
  'featureTrigger',
  /** Moving between realities / scenes. */
  'transition',
  /** A bonus board or round appears. */
  'boardReveal',
  /** Clouds of possibility shimmering (Observer Effect). */
  'superposition',
  /** One cloud resolves to a definite symbol. index = order of the collapse. */
  'collapse',
  /** The entanglement travels along the filament (pans left → right). */
  'entangle',
  /** The black hole forms / symbols fall into the rings (Gravity Well). */
  'gravityDrop',
  /** A ring pays. index = ring 0 inner, 1 middle, 2 outer. */
  'ringWin',
  /** The luminous mask cracks apart (Ego Dissolution). */
  'maskCrack',
  /** A cluster pays. index = order of the cluster highlight. */
  'clusterWin',
  /** One step of the Cosmic Mirror zoom. index = step 0–5 (pitch rises). */
  'zoom',
  /** The galaxy becomes a neuron: the mirror moment. */
  'mirror',
  /** Two beams meet in the collider (Higgs Boson). Soft swell and a muted bloom. */
  'collision',
  /** The detector settles on a mass. index = order of the multiplier tier (0 = x2 … 3 = x10). */
  'massReading',
  /** Final totals screen. */
  'total',
] as const;

export type SoundName = (typeof SOUND_NAMES)[number];

export interface PlayOptions {
  /** Loudness scale 0–1 (default 1). */
  intensity?: number;
  /** Variation index — reel number, highlight order, zoom step… (default 0). */
  index?: number;
  /** Start this many seconds from now (default 0). */
  delay?: number;
}

export interface AudioSettings {
  enabled: boolean;
  /** 0–1. */
  volume: number;
  ambience: boolean;
}

/* ----------------------------------------------------------------------------
 * Tuning
 * ------------------------------------------------------------------------- */

/** Ambience sits well below effects. */
const AMBIENCE_LEVEL = 0.5;
const SFX_LEVEL = 0.9;
/** Hard cap on overlapping one-shot sounds. */
const MAX_EVENTS = 48;
const AMBIENCE_FADE_IN = 2.5;
const AMBIENCE_FADE_OUT = 1.6;

/** A bright pentatonic ladder (C major pentatonic, C5 → D7) used by chimes. */
const LADDER = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093, 2349.32];

function note(step: number): number {
  const length = LADDER.length;
  return LADDER[((Math.floor(step) % length) + length) % length];
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Perceptual volume curve for the 0–1 slider. */
function volumeToGain(volume: number): number {
  return Math.pow(clamp01(volume), 1.6);
}

/* ----------------------------------------------------------------------------
 * Voice kit — small helpers that build and clean up one-shot node chains
 * ------------------------------------------------------------------------- */

interface Routing {
  pan?: number;
  /** Pan target reached at the end of the sound. */
  panEnd?: number;
  /** Reverb send level 0–1. */
  reverb?: number;
  /** Echo send level 0–1. */
  echo?: number;
}

interface ToneSpec extends Routing {
  type?: OscillatorType;
  freq: number;
  /** Glide target frequency. */
  freqEnd?: number;
  /** Glide duration in seconds (default: the whole sound). */
  glide?: number;
  start: number;
  attack?: number;
  hold?: number;
  decay: number;
  /** Peak gain. */
  gain: number;
  lowpass?: number;
  detune?: number;
  /** Amplitude shimmer rate in Hz. */
  tremolo?: number;
}

interface NoiseSpec extends Routing {
  start: number;
  attack?: number;
  hold?: number;
  decay: number;
  gain: number;
  filter: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  q?: number;
  /** Softer, darker noise. */
  brown?: boolean;
}

interface BellOptions extends Routing {
  type?: OscillatorType;
}

class Kit {
  constructor(
    readonly ctx: AudioContext,
    private readonly out: AudioNode,
    private readonly reverb: AudioNode,
    private readonly echo: AudioNode,
    private readonly white: AudioBuffer,
    private readonly brown: AudioBuffer,
  ) {}

  private envelope(param: AudioParam, start: number, attack: number, hold: number, decay: number, peak: number): number {
    const top = Math.max(peak, 0.0002);
    param.setValueAtTime(0.0001, start);
    param.exponentialRampToValueAtTime(top, start + attack);
    if (hold > 0) param.setValueAtTime(top, start + attack + hold);
    const end = start + attack + hold + decay;
    param.exponentialRampToValueAtTime(0.0001, end);
    return end;
  }

  /** Connects `node` to the output (with optional pan and sends). Returns the extra nodes created. */
  private route(node: AudioNode, routing: Routing, start: number, end: number): AudioNode[] {
    const created: AudioNode[] = [];
    let last: AudioNode = node;
    if ((routing.pan !== undefined || routing.panEnd !== undefined) && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(routing.pan ?? 0, start);
      if (routing.panEnd !== undefined) panner.pan.linearRampToValueAtTime(routing.panEnd, end);
      last.connect(panner);
      last = panner;
      created.push(panner);
    }
    last.connect(this.out);
    if (routing.reverb) {
      const send = this.ctx.createGain();
      send.gain.value = routing.reverb;
      last.connect(send);
      send.connect(this.reverb);
      created.push(send);
    }
    if (routing.echo) {
      const send = this.ctx.createGain();
      send.gain.value = routing.echo;
      last.connect(send);
      send.connect(this.echo);
      created.push(send);
    }
    return created;
  }

  private cleanup(source: AudioScheduledSourceNode, nodes: AudioNode[]): void {
    source.onended = () => {
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          /* already disconnected */
        }
      }
    };
  }

  /** One oscillator voice. Returns its end time. */
  tone(spec: ToneSpec): number {
    const { ctx } = this;
    const attack = spec.attack ?? 0.005;
    const hold = spec.hold ?? 0;
    const osc = ctx.createOscillator();
    osc.type = spec.type ?? 'sine';
    osc.frequency.setValueAtTime(spec.freq, spec.start);
    if (spec.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, spec.freqEnd), spec.start + (spec.glide ?? attack + hold + spec.decay));
    }
    if (spec.detune) osc.detune.value = spec.detune;

    const nodes: AudioNode[] = [osc];
    let head: AudioNode = osc;
    if (spec.lowpass) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = spec.lowpass;
      head.connect(filter);
      head = filter;
      nodes.push(filter);
    }

    let lfo: OscillatorNode | null = null;
    if (spec.tremolo) {
      const amp = ctx.createGain();
      amp.gain.value = 0.6;
      lfo = ctx.createOscillator();
      lfo.frequency.value = spec.tremolo;
      const depth = ctx.createGain();
      depth.gain.value = 0.4;
      lfo.connect(depth);
      depth.connect(amp.gain);
      head.connect(amp);
      head = amp;
      nodes.push(amp, lfo, depth);
    }

    const gain = ctx.createGain();
    const end = this.envelope(gain.gain, spec.start, attack, hold, spec.decay, spec.gain);
    head.connect(gain);
    nodes.push(gain, ...this.route(gain, spec, spec.start, end));

    osc.start(spec.start);
    osc.stop(end + 0.05);
    if (lfo) {
      lfo.start(spec.start);
      lfo.stop(end + 0.05);
    }
    this.cleanup(osc, nodes);
    return end;
  }

  /** One filtered-noise voice. Returns its end time. */
  noise(spec: NoiseSpec): number {
    const { ctx } = this;
    const attack = spec.attack ?? 0.005;
    const hold = spec.hold ?? 0;
    const buffer = spec.brown ? this.brown : this.white;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = spec.filter;
    filter.Q.value = spec.q ?? 1;
    filter.frequency.setValueAtTime(spec.freq, spec.start);

    const gain = ctx.createGain();
    const end = this.envelope(gain.gain, spec.start, attack, hold, spec.decay, spec.gain);
    if (spec.freqEnd !== undefined) filter.frequency.exponentialRampToValueAtTime(Math.max(20, spec.freqEnd), end);

    source.connect(filter);
    filter.connect(gain);
    const nodes: AudioNode[] = [source, filter, gain, ...this.route(gain, spec, spec.start, end)];
    // Random start offset so repeated bursts never sound identical (cosmetic only).
    source.start(spec.start, Math.random() * Math.max(0, buffer.duration - 0.5));
    source.stop(end + 0.05);
    this.cleanup(source, nodes);
    return end;
  }

  /** A struck bell: inharmonic sine partials with staggered decays. Returns its end time. */
  bell(freq: number, start: number, gain: number, decay: number, options: BellOptions = {}): number {
    const partials: readonly (readonly [number, number, number])[] = [
      [1, 1, 1],
      [2.76, 0.45, 0.6],
      [5.4, 0.22, 0.35],
      [8.93, 0.1, 0.2],
    ];
    let end = start;
    for (const [ratio, level, length] of partials) {
      end = Math.max(
        end,
        this.tone({
          ...options,
          type: options.type ?? 'sine',
          freq: freq * ratio,
          start,
          attack: 0.003,
          decay: decay * length,
          gain: gain * level,
        }),
      );
    }
    return end;
  }
}

type SoundFn = (kit: Kit, start: number, intensity: number, index: number) => number;

function arpeggio(kit: Kit, start: number, steps: readonly number[], spacing: number, gain: number, decay: number): number {
  let end = start;
  steps.forEach((step, n) => {
    end = Math.max(
      end,
      kit.tone({ type: 'triangle', freq: note(step), start: start + n * spacing, attack: 0.005, decay, gain, reverb: 0.4 }),
    );
  });
  return end;
}

function chordSwell(kit: Kit, start: number, freqs: readonly number[], gain: number, length: number): number {
  let end = start;
  freqs.forEach((freq, n) => {
    const spread = freqs.length > 1 ? n / (freqs.length - 1) - 0.5 : 0;
    end = Math.max(
      end,
      kit.tone({ freq, start, attack: 0.25, hold: length * 0.2, decay: length * 0.8, gain, reverb: 0.6, pan: spread * 0.6 }),
    );
  });
  return end;
}

function sparkles(kit: Kit, start: number, count: number, span: number, gain: number): number {
  let end = start;
  for (let n = 0; n < count; n++) {
    const at = start + (span * n) / count + Math.random() * 0.08;
    end = Math.max(
      end,
      kit.bell(note(6 + Math.floor(Math.random() * 6)), at, gain, 1.2, { reverb: 0.7, pan: Math.random() * 1.4 - 0.7 }),
    );
  }
  return end;
}

const SOUNDS: Record<SoundName, SoundFn> = {
  click: (k, t, v) => k.tone({ freq: 1500, freqEnd: 950, start: t, attack: 0.002, decay: 0.05, gain: 0.08 * v, lowpass: 5000 }),

  spinStart: (k, t, v) =>
    Math.max(
      k.noise({ start: t, attack: 0.06, decay: 0.38, gain: 0.11 * v, filter: 'bandpass', freq: 260, freqEnd: 2400, q: 1.4, reverb: 0.15 }),
      k.tone({ type: 'triangle', freq: 196, freqEnd: 392, start: t, attack: 0.04, decay: 0.32, gain: 0.045 * v, reverb: 0.2 }),
    ),

  reelStop: (k, t, v, i) =>
    Math.max(
      k.tone({ freq: 118 + i * 12, freqEnd: 58 + i * 6, glide: 0.1, start: t, attack: 0.003, decay: 0.13, gain: 0.24 * v, lowpass: 900 }),
      k.noise({ start: t, attack: 0.001, decay: 0.03, gain: 0.035 * v, filter: 'highpass', freq: 2600 }),
    ),

  scatterLand: (k, t, v, i) => {
    const freq = note(4 + Math.min(i, 6));
    return Math.max(
      k.bell(freq, t, 0.11 * v, 1.4, { reverb: 0.55 }),
      k.tone({ freq: freq * 2, start: t + 0.02, attack: 0.02, decay: 0.6, gain: 0.022 * v, reverb: 0.6, echo: 0.25 }),
    );
  },

  lineWin: (k, t, v, i) => {
    const step = i % 7;
    return Math.max(
      k.tone({ type: 'triangle', freq: note(step), start: t, attack: 0.005, decay: 0.45, gain: 0.075 * v, reverb: 0.35 }),
      k.tone({ type: 'triangle', freq: note(step + 2), start: t + 0.07, attack: 0.005, decay: 0.55, gain: 0.065 * v, reverb: 0.35 }),
    );
  },

  returned: (k, t, v) =>
    k.tone({ freq: 392, freqEnd: 330, glide: 0.2, start: t, attack: 0.01, decay: 0.35, gain: 0.05 * v, lowpass: 1400, reverb: 0.15 }),

  winSmall: (k, t, v) => arpeggio(k, t, [0, 2, 4], 0.085, 0.09 * v, 0.6),

  winBig: (k, t, v) =>
    Math.max(
      arpeggio(k, t, [0, 2, 4, 5, 7], 0.075, 0.09 * v, 0.8),
      chordSwell(k, t + 0.1, [261.63, 329.63, 392, 523.25], 0.04 * v, 1.8),
      k.bell(2093, t + 0.42, 0.045 * v, 1.6, { reverb: 0.7 }),
    ),

  winEpic: (k, t, v) =>
    Math.max(
      arpeggio(k, t, [0, 1, 2, 3, 4, 5, 7, 9], 0.06, 0.09 * v, 0.9),
      chordSwell(k, t + 0.1, [130.81, 261.63, 329.63, 392, 493.88, 587.33], 0.035 * v, 2.6),
      sparkles(k, t + 0.4, 7, 1.6, 0.035 * v),
    ),

  featureTrigger: (k, t, v) =>
    Math.max(
      k.tone({ freq: 55, freqEnd: 110, glide: 0.9, start: t, attack: 0.5, decay: 1.3, gain: 0.2 * v, lowpass: 600 }),
      k.noise({ start: t, attack: 0.7, decay: 0.5, gain: 0.06 * v, filter: 'bandpass', freq: 200, freqEnd: 4200, q: 1.1, reverb: 0.5 }),
      k.bell(1318.51, t + 0.75, 0.08 * v, 1.8, { reverb: 0.7 }),
      k.bell(1975.53, t + 0.9, 0.055 * v, 1.8, { reverb: 0.7, pan: 0.3 }),
    ),

  transition: (k, t, v) =>
    Math.max(
      k.noise({ start: t, attack: 0.45, decay: 0.6, gain: 0.07 * v, filter: 'lowpass', freq: 300, freqEnd: 5200, q: 0.8, reverb: 0.6 }),
      k.tone({ freq: 220, freqEnd: 660, glide: 0.9, start: t, attack: 0.3, decay: 0.7, gain: 0.04 * v, reverb: 0.6, tremolo: 5 }),
    ),

  boardReveal: (k, t, v) =>
    Math.max(
      k.tone({ freq: 660, freqEnd: 990, glide: 0.22, start: t, attack: 0.02, decay: 0.4, gain: 0.055 * v, reverb: 0.4 }),
      k.bell(1318.51, t + 0.14, 0.045 * v, 1.0, { reverb: 0.5 }),
    ),

  superposition: (k, t, v) => {
    let end = t;
    for (let n = 0; n < 5; n++) {
      end = Math.max(
        end,
        k.tone({
          freq: 740 * (1 + (n - 2) * 0.012),
          start: t + n * 0.04,
          attack: 0.25,
          hold: 0.45,
          decay: 0.5,
          gain: 0.02 * v,
          pan: (n - 2) * 0.3,
          reverb: 0.7,
          tremolo: 9 + n * 1.3,
        }),
      );
    }
    return end;
  },

  collapse: (k, t, v, i) =>
    Math.max(
      k.tone({ freq: 1700, freqEnd: 380, glide: 0.09, start: t, attack: 0.002, decay: 0.12, gain: 0.07 * v }),
      k.bell(note((i % 7) + 2), t + 0.05, 0.065 * v, 0.9, { reverb: 0.45 }),
    ),

  entangle: (k, t, v) =>
    Math.max(
      k.tone({
        freq: 320,
        freqEnd: 1500,
        glide: 0.75,
        start: t,
        attack: 0.05,
        hold: 0.55,
        decay: 0.3,
        gain: 0.065 * v,
        pan: -0.8,
        panEnd: 0.8,
        echo: 0.4,
        reverb: 0.4,
      }),
      k.bell(1567.98, t + 0.8, 0.07 * v, 1.4, { reverb: 0.6, pan: 0.8 }),
    ),

  gravityDrop: (k, t, v) =>
    Math.max(
      k.tone({ freq: 150, freqEnd: 32, glide: 1.6, start: t, attack: 0.08, hold: 0.6, decay: 1.2, gain: 0.28 * v, lowpass: 500 }),
      k.noise({ start: t, attack: 0.5, hold: 0.3, decay: 1.4, gain: 0.1 * v, filter: 'lowpass', freq: 900, freqEnd: 120, brown: true, reverb: 0.3 }),
    ),

  ringWin: (k, t, v, i) => {
    const freq = [392, 523.25, 659.25][i % 3];
    return Math.max(
      k.tone({ freq, start: t, attack: 0.01, decay: 2.2, gain: 0.075 * v, reverb: 0.5 }),
      k.tone({ freq: freq * 2.01, start: t, attack: 0.01, decay: 1.4, gain: 0.028 * v, reverb: 0.5 }),
      k.tone({ freq: freq * 3.97, start: t, attack: 0.01, decay: 0.8, gain: 0.014 * v, reverb: 0.5 }),
    );
  },

  maskCrack: (k, t, v) => {
    let end = k.tone({ freq: 95, freqEnd: 45, start: t, attack: 0.004, decay: 0.3, gain: 0.2 * v, lowpass: 400 });
    const offsets = [0, 0.07, 0.15, 0.21, 0.34, 0.46];
    offsets.forEach((offset, n) => {
      end = Math.max(
        end,
        k.noise({
          start: t + offset,
          attack: 0.001,
          decay: 0.025 + (n % 3) * 0.012,
          gain: (0.08 + (n % 2) * 0.04) * v,
          filter: 'highpass',
          freq: 1800 + n * 400,
          pan: ((n % 3) - 1) * 0.5,
        }),
      );
    });
    return Math.max(end, k.tone({ freq: 2637, start: t + 0.5, attack: 0.2, decay: 1.2, gain: 0.025 * v, reverb: 0.8, tremolo: 6 }));
  },

  clusterWin: (k, t, v, i) => {
    const step = i % 5;
    return Math.max(
      k.tone({ type: 'triangle', freq: note(step), start: t, attack: 0.01, decay: 0.8, gain: 0.05 * v, reverb: 0.4 }),
      k.tone({ type: 'triangle', freq: note(step + 2), start: t + 0.02, attack: 0.01, decay: 0.8, gain: 0.045 * v, reverb: 0.4 }),
      k.tone({ type: 'triangle', freq: note(step + 4), start: t + 0.04, attack: 0.01, decay: 0.9, gain: 0.04 * v, reverb: 0.4 }),
      k.bell(note(step + 7), t + 0.06, 0.035 * v, 1.0, { reverb: 0.5 }),
    );
  },

  zoom: (k, t, v, i) => {
    const base = 110 * Math.pow(2, Math.min(i, 8) / 4);
    return Math.max(
      k.noise({ start: t, attack: 0.25, decay: 0.45, gain: 0.07 * v, filter: 'bandpass', freq: 380, freqEnd: 3200, q: 1.8, reverb: 0.4 }),
      k.tone({ type: 'triangle', freq: base, freqEnd: base * 2, glide: 0.6, start: t, attack: 0.15, decay: 0.5, gain: 0.045 * v, reverb: 0.5 }),
    );
  },

  mirror: (k, t, v) => {
    let end = t;
    [329.63, 493.88, 659.25, 987.77].forEach((freq, n) => {
      end = Math.max(end, k.tone({ freq, start: t, attack: 0.9, decay: 0.12, gain: 0.035 * v, reverb: 0.8, pan: (n - 1.5) * 0.3 }));
    });
    return Math.max(end, k.bell(1318.51, t + 0.95, 0.07 * v, 2.0, { reverb: 0.8, echo: 0.3 }));
  },

  collision: (k, t, v) =>
    Math.max(
      k.noise({ start: t, attack: 0.5, decay: 0.5, gain: 0.05 * v, filter: 'bandpass', freq: 400, freqEnd: 2600, q: 1.2, pan: -0.6, panEnd: 0, reverb: 0.4 }),
      k.noise({ start: t, attack: 0.5, decay: 0.5, gain: 0.05 * v, filter: 'bandpass', freq: 400, freqEnd: 2600, q: 1.2, pan: 0.6, panEnd: 0, reverb: 0.4 }),
      k.tone({ freq: 80, freqEnd: 52, glide: 0.8, start: t + 0.5, attack: 0.01, decay: 0.9, gain: 0.16 * v, lowpass: 420 }),
      k.bell(987.77, t + 0.52, 0.05 * v, 1.6, { reverb: 0.7, echo: 0.25 }),
    ),

  massReading: (k, t, v, i) => {
    let end = t;
    const steps = 2 + Math.min(i, 3);
    for (let n = 0; n < steps; n++) {
      end = Math.max(end, k.tone({ type: 'triangle', freq: note(n * 2), start: t + n * 0.09, attack: 0.004, decay: 0.3, gain: 0.04 * v, reverb: 0.3 }));
    }
    return Math.max(end, k.bell(note(steps * 2 + 1), t + steps * 0.09, 0.06 * v, 1.5, { reverb: 0.6 }));
  },

  total: (k, t, v) =>
    Math.max(
      chordSwell(k, t, [261.63, 392, 659.25, 987.77, 1174.66], 0.035 * v, 2.4),
      k.bell(1046.5, t + 0.12, 0.065 * v, 2.0, { reverb: 0.6 }),
      k.bell(1567.98, t + 0.3, 0.045 * v, 2.0, { reverb: 0.6, pan: 0.3 }),
    ),
};

/* ----------------------------------------------------------------------------
 * Ambience
 * ------------------------------------------------------------------------- */

interface AmbienceEnv {
  ctx: AudioContext;
  /** The layer's output (faded in and out as a whole). */
  out: GainNode;
  reverb: AudioNode;
  white: AudioBuffer;
  brown: AudioBuffer;
  /** One-shot voices routed into this layer. */
  kit: Kit;
  /** Registers a long-running source (and helper nodes) so it is stopped with the layer. */
  keep(source: AudioScheduledSourceNode, ...nodes: AudioNode[]): void;
  /** Registers nodes that are disconnected when the layer stops. */
  track(...nodes: AudioNode[]): void;
  /** Runs `tick` now and then every `ms` until the layer stops. */
  every(ms: number, tick: () => void): void;
}

interface AmbienceLayer {
  reality: Reality;
  stop(fadeSeconds: number): void;
}

function loopNoise(env: AmbienceEnv, buffer: AudioBuffer): AudioBufferSourceNode {
  const source = env.ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start(env.ctx.currentTime, Math.random() * buffer.duration);
  return source;
}

function lfo(env: AmbienceEnv, rate: number, depth: number, target: AudioParam): void {
  const osc = env.ctx.createOscillator();
  osc.frequency.value = rate;
  const amount = env.ctx.createGain();
  amount.gain.value = depth;
  osc.connect(amount);
  amount.connect(target);
  osc.start();
  env.keep(osc, amount);
}

/** Schedules irregular events ahead of time; never bursts after the tab was throttled. */
function scheduleEvents(env: AmbienceEnv, firstDelay: number, gap: () => number, fire: (time: number) => void): void {
  let next = env.ctx.currentTime + firstDelay;
  env.every(200, () => {
    const now = env.ctx.currentTime;
    if (next < now) next = now + 0.1;
    while (next < now + 0.6) {
      fire(next);
      next += gap();
    }
  });
}

function heartbeat(kit: Kit, time: number, level: number): void {
  kit.tone({ freq: 96, freqEnd: 44, glide: 0.13, start: time, attack: 0.01, decay: 0.2, gain: 0.42 * level, lowpass: 300 });
  kit.noise({ start: time, attack: 0.004, decay: 0.06, gain: 0.05 * level, filter: 'lowpass', freq: 420, brown: true });
}

const AMBIENCES: Record<Reality, (env: AmbienceEnv) => void> = {
  /** Mind: a soft heartbeat beneath warm, low tones. */
  mind(env) {
    const { ctx } = env;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    const drone = ctx.createGain();
    drone.gain.value = 0.045;
    filter.connect(drone);
    drone.connect(env.out);
    const voices: readonly (readonly [number, OscillatorType, number, number])[] = [
      [110, 'sine', 0, 0.6],
      [164.81, 'triangle', 4, 0.3],
      [220.5, 'sine', -3, 0.25],
    ];
    for (const [freq, type, detune, level] of voices) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const gain = ctx.createGain();
      gain.gain.value = level;
      osc.connect(gain);
      gain.connect(filter);
      osc.start();
      env.keep(osc, gain);
    }
    env.track(filter, drone);
    lfo(env, 0.06, 160, filter.frequency);

    // Roughly 54 beats per minute: "lub" then a softer "dub".
    scheduleEvents(
      env,
      0.6,
      () => 1.12 + (Math.random() - 0.5) * 0.06,
      (time) => {
        heartbeat(env.kit, time, 1);
        heartbeat(env.kit, time + 0.29, 0.62);
      },
    );
  },

  /** Earth: gentle waves, wind and falling water. */
  earth(env) {
    const { ctx } = env;
    // Waves: dark noise that swells and recedes.
    const waves = loopNoise(env, env.brown);
    const waveFilter = ctx.createBiquadFilter();
    waveFilter.type = 'lowpass';
    waveFilter.frequency.value = 650;
    const waveGain = ctx.createGain();
    waveGain.gain.value = 0.2;
    waves.connect(waveFilter);
    waveFilter.connect(waveGain);
    waveGain.connect(env.out);
    env.keep(waves, waveFilter, waveGain);
    lfo(env, 0.085, 0.11, waveGain.gain);
    lfo(env, 0.051, 0.06, waveGain.gain);

    // Wind: airy band of noise that slowly moves.
    const wind = loopNoise(env, env.white);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 520;
    windFilter.Q.value = 0.9;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.03;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(env.out);
    env.keep(wind, windFilter, windGain);
    lfo(env, 0.037, 260, windFilter.frequency);
    lfo(env, 0.023, 0.012, windGain.gain);

    // Water drops.
    scheduleEvents(
      env,
      1.5,
      () => 1.6 + Math.random() * 3.2,
      (time) => {
        const freq = 650 + Math.random() * 800;
        env.kit.tone({
          freq,
          freqEnd: freq * 1.85,
          glide: 0.05,
          start: time,
          attack: 0.003,
          decay: 0.14,
          gain: 0.06,
          pan: Math.random() * 1.2 - 0.6,
          reverb: 0.5,
        });
      },
    );
  },

  /** Cosmos: slow, spacious tones and distant starlight. */
  cosmos(env) {
    const { ctx } = env;
    const voicings: readonly (readonly number[])[] = [
      [110, 164.81, 246.94, 329.63],
      [87.31, 130.81, 196, 293.66],
      [98, 146.83, 220, 329.63],
    ];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1000;
    filter.Q.value = 0.5;
    const pad = ctx.createGain();
    pad.gain.value = 0.04;
    const padSend = ctx.createGain();
    padSend.gain.value = 0.6;
    filter.connect(pad);
    pad.connect(env.out);
    pad.connect(padSend);
    padSend.connect(env.reverb);
    env.track(filter, pad, padSend);
    lfo(env, 0.045, 380, filter.frequency);

    const voices = voicings[0].map((freq) => {
      const a = ctx.createOscillator();
      a.type = 'sine';
      a.frequency.value = freq;
      const b = ctx.createOscillator();
      b.type = 'triangle';
      b.frequency.value = freq;
      b.detune.value = 7;
      const ga = ctx.createGain();
      ga.gain.value = 0.6;
      const gb = ctx.createGain();
      gb.gain.value = 0.25;
      a.connect(ga);
      b.connect(gb);
      ga.connect(filter);
      gb.connect(filter);
      a.start();
      b.start();
      env.keep(a, ga);
      env.keep(b, gb);
      return [a, b] as const;
    });

    // Drift slowly between voicings.
    let voicing = 0;
    let first = true;
    env.every(14_000, () => {
      if (first) {
        first = false;
        return;
      }
      voicing = (voicing + 1) % voicings.length;
      const now = ctx.currentTime;
      voices.forEach(([a, b], n) => {
        a.frequency.setTargetAtTime(voicings[voicing][n], now, 1.8);
        b.frequency.setTargetAtTime(voicings[voicing][n], now, 1.8);
      });
    });

    // Distant starlight.
    scheduleEvents(
      env,
      2,
      () => 1.8 + Math.random() * 2.7,
      (time) => {
        env.kit.tone({
          freq: note(4 + Math.floor(Math.random() * 7)),
          start: time,
          attack: 0.03,
          decay: 2.2,
          gain: 0.03,
          pan: Math.random() * 1.4 - 0.7,
          reverb: 0.8,
          echo: 0.35,
        });
      },
    );
  },
};

/* ----------------------------------------------------------------------------
 * Engine
 * ------------------------------------------------------------------------- */

function makeNoise(ctx: AudioContext, seconds: number, brown: boolean): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last;
    } else {
      data[i] = white;
    }
    peak = Math.max(peak, Math.abs(data[i]));
  }
  if (brown && peak > 0) for (let i = 0; i < length; i++) data[i] /= peak;
  return buffer;
}

function makeImpulse(ctx: AudioContext, seconds: number, decayPower: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decayPower);
  }
  return buffer;
}

interface Graph {
  master: GainNode;
  sfxBus: GainNode;
  ambienceBus: GainNode;
  reverb: GainNode;
  echo: GainNode;
  white: AudioBuffer;
  brown: AudioBuffer;
  kit: Kit;
}

function buildGraph(ctx: AudioContext): Graph {
  const master = ctx.createGain();
  master.gain.value = 0;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.knee.value = 12;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.25;
  master.connect(compressor);
  compressor.connect(ctx.destination);

  const sfxBus = ctx.createGain();
  sfxBus.gain.value = SFX_LEVEL;
  sfxBus.connect(master);

  const ambienceBus = ctx.createGain();
  ambienceBus.gain.value = AMBIENCE_LEVEL;
  ambienceBus.connect(master);

  const reverb = ctx.createGain();
  const convolver = ctx.createConvolver();
  convolver.buffer = makeImpulse(ctx, 3.2, 2.6);
  const reverbOut = ctx.createGain();
  reverbOut.gain.value = 0.5;
  reverb.connect(convolver);
  convolver.connect(reverbOut);
  reverbOut.connect(master);

  const echo = ctx.createGain();
  const delay = ctx.createDelay(1.5);
  delay.delayTime.value = 0.36;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.36;
  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = 2800;
  const echoOut = ctx.createGain();
  echoOut.gain.value = 0.45;
  echo.connect(delay);
  delay.connect(damp);
  damp.connect(feedback);
  feedback.connect(delay);
  damp.connect(echoOut);
  echoOut.connect(master);

  const white = makeNoise(ctx, 2, false);
  const brown = makeNoise(ctx, 4, true);
  return { master, sfxBus, ambienceBus, reverb, echo, white, brown, kit: new Kit(ctx, sfxBus, reverb, echo, white, brown) };
}

type AudioContextConstructor = new (options?: AudioContextOptions) => AudioContext;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private graph: Graph | null = null;
  private unlocked = false;
  private autoUnlockInstalled = false;
  private settings: AudioSettings = { enabled: true, volume: 0.6, ambience: true };
  private baseReality: Reality = 'cosmos';
  private realityOverride: Reality | null = null;
  private ambience: AmbienceLayer | null = null;
  private activeUntil: number[] = [];
  private readonly lastPlayed = new Map<string, number>();

  /** Unlocks audio on the first pointer, touch or key interaction. Safe to call repeatedly. */
  installAutoUnlock(): void {
    if (this.autoUnlockInstalled || typeof window === 'undefined') return;
    this.autoUnlockInstalled = true;
    const events = ['pointerdown', 'touchend', 'keydown'] as const;
    const handler = () => {
      this.unlock();
      if (this.unlocked) for (const name of events) window.removeEventListener(name, handler, true);
    };
    for (const name of events) window.addEventListener(name, handler, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.handleVisibility());
  }

  /** Creates/resumes the AudioContext. Must run inside a user-interaction handler. */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor: AudioContextConstructor | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor({ latencyHint: 'interactive' });
        this.graph = buildGraph(this.ctx);
      } catch {
        this.ctx = null;
        this.graph = null;
        return;
      }
    }
    const ctx = this.ctx;
    // iOS Safari only unlocks after a sound starts inside the gesture.
    try {
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      silent.connect(ctx.destination);
      silent.start(0);
    } catch {
      /* ignore */
    }
    const markReady = () => {
      if (ctx.state !== 'running' || this.unlocked) return;
      this.unlocked = true;
      this.applyMaster();
      this.refreshAmbience();
    };
    if (ctx.state !== 'running' && document.visibilityState === 'visible') {
      ctx.resume().then(markReady, () => undefined);
    }
    markReady();
  }

  isUnlocked(): boolean {
    return this.unlocked && this.ctx?.state === 'running';
  }

  configure(settings: AudioSettings): void {
    this.settings = { enabled: settings.enabled, volume: clamp01(settings.volume), ambience: settings.ambience };
    this.applyMaster();
    this.refreshAmbience();
  }

  /** The player's selected reality (drives the ambience). */
  setReality(reality: Reality): void {
    this.baseReality = reality;
    this.refreshAmbience();
  }

  /** Temporarily drive the ambience from a bonus scene; pass null to hand it back. */
  overrideReality(reality: Reality | null): void {
    this.realityOverride = reality;
    this.refreshAmbience();
  }

  /** Fire-and-forget. Silent until audio is unlocked, or while sound is off. */
  play(name: SoundName, options: PlayOptions = {}): void {
    const ctx = this.ctx;
    const graph = this.graph;
    if (!ctx || !graph || !this.unlocked || ctx.state !== 'running') return;
    if (!this.settings.enabled || this.settings.volume <= 0) return;
    const fn = SOUNDS[name];
    if (!fn) return;

    const index = Math.max(0, Math.floor(options.index ?? 0));
    const now = ctx.currentTime;
    const start = now + Math.max(0, options.delay ?? 0) + 0.005;
    const key = `${name}:${index}`;
    const previous = this.lastPlayed.get(key);
    if (previous !== undefined && Math.abs(start - previous) < 0.03) return;

    this.activeUntil = this.activeUntil.filter((end) => end > now);
    if (this.activeUntil.length >= MAX_EVENTS) return;
    this.lastPlayed.set(key, start);

    try {
      this.activeUntil.push(fn(graph.kit, start, clamp01(options.intensity ?? 1), index));
    } catch {
      /* a failed sound must never break the game */
    }
  }

  private applyMaster(): void {
    const ctx = this.ctx;
    const graph = this.graph;
    if (!ctx || !graph) return;
    const target = this.unlocked && this.settings.enabled ? volumeToGain(this.settings.volume) : 0;
    graph.master.gain.cancelScheduledValues(ctx.currentTime);
    graph.master.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
  }

  private handleVisibility(): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked) return;
    if (document.visibilityState === 'hidden') ctx.suspend().catch(() => undefined);
    else ctx.resume().catch(() => undefined);
  }

  private refreshAmbience(): void {
    if (!this.ctx || !this.graph) return;
    const wanted =
      this.unlocked && this.settings.enabled && this.settings.ambience && this.settings.volume > 0
        ? (this.realityOverride ?? this.baseReality)
        : null;
    if (this.ambience?.reality === wanted) return;
    if (this.ambience) {
      this.ambience.stop(AMBIENCE_FADE_OUT);
      this.ambience = null;
    }
    if (wanted) this.ambience = this.startAmbience(wanted);
  }

  private startAmbience(reality: Reality): AmbienceLayer {
    const ctx = this.ctx as AudioContext;
    const graph = this.graph as Graph;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.exponentialRampToValueAtTime(1, ctx.currentTime + AMBIENCE_FADE_IN);
    out.connect(graph.ambienceBus);

    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [out];
    const timers: number[] = [];
    const env: AmbienceEnv = {
      ctx,
      out,
      reverb: graph.reverb,
      white: graph.white,
      brown: graph.brown,
      kit: new Kit(ctx, out, graph.reverb, graph.echo, graph.white, graph.brown),
      keep(source, ...extra) {
        sources.push(source);
        nodes.push(source, ...extra);
      },
      track(...extra) {
        nodes.push(...extra);
      },
      every(ms, tick) {
        tick();
        timers.push(window.setInterval(tick, ms));
      },
    };

    try {
      AMBIENCES[reality](env);
    } catch {
      /* ambience is optional */
    }

    let stopped = false;
    return {
      reality,
      stop(fadeSeconds: number) {
        if (stopped) return;
        stopped = true;
        timers.forEach((id) => window.clearInterval(id));
        const now = ctx.currentTime;
        out.gain.cancelScheduledValues(now);
        out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), now);
        out.gain.exponentialRampToValueAtTime(0.0001, now + fadeSeconds);
        window.setTimeout(() => {
          for (const source of sources) {
            try {
              source.stop();
            } catch {
              /* never started or already stopped */
            }
          }
          for (const node of nodes) {
            try {
              node.disconnect();
            } catch {
              /* already disconnected */
            }
          }
        }, fadeSeconds * 1000 + 200);
      },
    };
  }
}

/** The single audio engine for the app. */
export const sfx = new SoundEngine();

import {
  buildSongTimeline,
  type BeatPattern,
  type ChannelKey,
  type LyricSection,
  type PlaybackMode,
  type SectionType,
} from "../types/studio";

const KEY_ROOT_HZ: Record<string, number> = {
  "C Minor": 32.7,
  "C# Minor": 34.65,
  "D Minor": 36.71,
  "Eb Minor": 38.89,
  "E Minor": 41.2,
  "F Minor": 43.65,
  "F# Minor": 46.25,
  "G Minor": 49.0,
  "Ab Minor": 51.91,
  "A Minor": 55.0,
  "Bb Minor": 58.27,
  "B Minor": 61.74,
};

function getRootFreq(musicalKey: string): number {
  const normalized = musicalKey.trim();
  if (KEY_ROOT_HZ[normalized]) return KEY_ROOT_HZ[normalized];
  for (const [k, hz] of Object.entries(KEY_ROOT_HZ)) {
    if (normalized.toLowerCase().startsWith(k.split(" ")[0].toLowerCase())) {
      return hz;
    }
  }
  return 46.25;
}

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  const k = Math.max(1, amount * 1.4);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function createNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export interface SynthState {
  pattern: BeatPattern;
  bpm: number;
  swing: number;
  musicalKey: string;
  masterVolume: number;
  vocalVolume: number;
  muted: Record<ChannelKey, boolean>;
  playbackMode: PlaybackMode;
  sections: LyricSection[];
}

export interface PlaybackProgress {
  step: number; // 0..15
  bar: number;
  totalBars: number;
  sectionIndex: number;
  currentSec: number;
  totalSec: number;
}

interface DynamicSectionMix {
  activeChannels: Record<ChannelKey, boolean>;
  filterScale: number;
  gainScale: number;
  snareBuildRoll: boolean;
  riserSweep: boolean;
}

function getSectionDynamicMix(
  sectionType: SectionType,
  barInSection: number,
  sectionBars: number
): DynamicSectionMix {
  const progress = sectionBars > 1 ? barInSection / (sectionBars - 1) : 1;

  switch (sectionType) {
    case "intro":
      return {
        activeChannels: {
          kick: barInSection >= Math.floor(sectionBars / 2),
          tamborzao: true,
          clap: false,
          hat: barInSection >= 2,
          reese: barInSection >= Math.floor(sectionBars / 2),
          stab: true,
        },
        filterScale: 0.35 + progress * 0.55,
        gainScale: 0.78 + progress * 0.18,
        snareBuildRoll: false,
        riserSweep: barInSection === sectionBars - 1,
      };

    case "hook":
      return {
        activeChannels: {
          kick: true,
          tamborzao: true,
          clap: true,
          hat: true,
          reese: true,
          stab: barInSection % 2 === 0,
        },
        filterScale: 0.92,
        gainScale: 0.94,
        snareBuildRoll: false,
        riserSweep: false,
      };

    case "verse":
      return {
        activeChannels: {
          kick: true,
          tamborzao: barInSection % 4 !== 3,
          clap: true,
          hat: true,
          reese: true,
          stab: barInSection % 4 === 0,
        },
        filterScale: 0.68,
        gainScale: 0.85,
        snareBuildRoll: false,
        riserSweep: false,
      };

    case "predrop": {
      const isLast2Bars = barInSection >= sectionBars - 2;
      return {
        activeChannels: {
          kick: !isLast2Bars,
          tamborzao: !isLast2Bars,
          clap: true,
          hat: true,
          reese: true,
          stab: true,
        },
        filterScale: 0.55 + progress * 0.85,
        gainScale: 0.86 + progress * 0.14,
        snareBuildRoll: isLast2Bars,
        riserSweep: isLast2Bars,
      };
    }

    case "drop":
      return {
        activeChannels: {
          kick: true,
          tamborzao: true,
          clap: true,
          hat: true,
          reese: true,
          stab: true,
        },
        filterScale: 1.15,
        gainScale: 1.0,
        snareBuildRoll: false,
        riserSweep: false,
      };

    case "bridge":
      return {
        activeChannels: {
          kick: false,
          tamborzao: barInSection >= sectionBars - 4,
          clap: false,
          hat: barInSection >= Math.floor(sectionBars / 2),
          reese: true,
          stab: true,
        },
        filterScale: 0.45 + progress * 0.45,
        gainScale: 0.78,
        snareBuildRoll: false,
        riserSweep: barInSection === sectionBars - 1,
      };

    case "outro":
      return {
        activeChannels: {
          kick: barInSection < Math.floor(sectionBars / 2),
          tamborzao: barInSection < sectionBars - 2,
          clap: false,
          hat: barInSection < sectionBars - 1,
          reese: true,
          stab: true,
        },
        filterScale: Math.max(0.22, 0.85 - progress * 0.65),
        gainScale: Math.max(0.32, 0.9 - progress * 0.58),
        snareBuildRoll: false,
        riserSweep: false,
      };
  }
}

function scheduleRiserHit(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
  step: number,
  barInSection: number,
  sectionBars: number
) {
  const isFinalBar = barInSection === sectionBars - 1;
  // 8th-note snare build on penultimate bar, 16th-note rapid roll on final bar
  const shouldHit = isFinalBar ? step < 14 : step % 2 === 0;
  if (!shouldHit) return;

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  const sweepProgress = (isFinalBar ? 0.5 : 0) + (step / 16) * 0.5;
  bp.frequency.setValueAtTime(900 + sweepProgress * 3200, time);
  bp.Q.setValueAtTime(1.8, time);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.18 + sweepProgress * 0.28, time);
  g.gain.exponentialRampToValueAtTime(0.001, time + 0.08);

  src.connect(bp);
  bp.connect(g);
  g.connect(destination);

  src.start(time);
  src.stop(time + 0.09);
}

function scheduleVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuffer: AudioBuffer,
  distortionCurve: Float32Array<ArrayBuffer>,
  channel: ChannelKey,
  time: number,
  step: number,
  state: SynthState,
  filterScale = 1,
  gainScale = 1
) {
  const rootHz = getRootFreq(state.musicalKey);

  if (channel === "kick") {
    const osc = ctx.createOscillator();
    const clickOsc = ctx.createOscillator();
    const gain = ctx.createGain();
    const clickGain = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.curve = distortionCurve;
    shaper.oversample = "2x";

    osc.type = "sine";
    osc.frequency.setValueAtTime(160, time);
    osc.frequency.exponentialRampToValueAtTime(52, time + 0.045);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.24);

    gain.gain.setValueAtTime(0.92 * gainScale, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.34);

    clickOsc.type = "triangle";
    clickOsc.frequency.setValueAtTime(1400, time);
    clickOsc.frequency.exponentialRampToValueAtTime(180, time + 0.015);
    clickGain.gain.setValueAtTime(0.3 * gainScale, time);
    clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.018);

    osc.connect(shaper);
    shaper.connect(gain);
    gain.connect(destination);

    clickOsc.connect(clickGain);
    clickGain.connect(destination);

    osc.start(time);
    osc.stop(time + 0.36);
    clickOsc.start(time);
    clickOsc.stop(time + 0.025);
    return;
  }

  if (channel === "tamborzao") {
    const bodyOsc = ctx.createOscillator();
    const punchOsc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.curve = distortionCurve;

    const accent = step % 4 === 3 || step % 8 === 6 ? 1.15 : 0.92;
    bodyOsc.type = "triangle";
    bodyOsc.frequency.setValueAtTime(148 * accent, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(64, time + 0.09);

    punchOsc.type = "sawtooth";
    punchOsc.frequency.setValueAtTime(295, time);
    punchOsc.frequency.exponentialRampToValueAtTime(98, time + 0.055);

    bp.type = "bandpass";
    bp.frequency.setValueAtTime(210 * Math.max(0.7, filterScale), time);
    bp.Q.setValueAtTime(2.6, time);

    gain.gain.setValueAtTime(0.68 * gainScale, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    bodyOsc.connect(shaper);
    punchOsc.connect(bp);
    bp.connect(shaper);
    shaper.connect(gain);
    gain.connect(destination);

    bodyOsc.start(time);
    bodyOsc.stop(time + 0.18);
    punchOsc.start(time);
    punchOsc.stop(time + 0.12);
    return;
  }

  if (channel === "clap") {
    const bursts = [0, 0.011, 0.022];
    bursts.forEach((offset, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1350, time + offset);
      filter.Q.setValueAtTime(1.4, time + offset);

      const g = ctx.createGain();
      const peak = (idx === 2 ? 0.5 : 0.32) * gainScale;
      const tail = idx === 2 ? 0.19 : 0.032;
      g.gain.setValueAtTime(peak, time + offset);
      g.gain.exponentialRampToValueAtTime(0.001, time + offset + tail);

      src.connect(filter);
      filter.connect(g);
      g.connect(destination);

      src.start(time + offset);
      src.stop(time + offset + tail + 0.01);
    });
    return;
  }

  if (channel === "hat") {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(6800, time);

    const g = ctx.createGain();
    const isOffbeat = step % 4 === 2;
    const duration = isOffbeat ? 0.12 : 0.048;
    const peak = (isOffbeat ? 0.26 : 0.15) * gainScale;

    g.gain.setValueAtTime(peak, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + duration);

    src.connect(hp);
    hp.connect(g);
    g.connect(destination);

    src.start(time);
    src.stop(time + duration + 0.01);
    return;
  }

  if (channel === "reese") {
    const semitone = state.pattern.bassNotes[step] ?? 0;
    const freq = rootHz * Math.pow(2, semitone / 12);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = "sawtooth";
    osc2.type = "sawtooth";
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.0085, time);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    const cutoff = Math.min(5400, Math.max(160, state.pattern.filterCutoff * filterScale));
    filter.frequency.setValueAtTime(cutoff * 1.35, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(110, cutoff * 0.45), time + 0.22);
    filter.Q.setValueAtTime(4.2, time);

    const shaper = ctx.createWaveShaper();
    shaper.curve = distortionCurve;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.36 * gainScale, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.26);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(shaper);
    shaper.connect(gain);
    gain.connect(destination);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + 0.28);
    osc2.stop(time + 0.28);
    return;
  }

  if (channel === "stab") {
    const intervals = [24, 27, 31];
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    const cutoff = Math.min(5600, Math.max(380, state.pattern.filterCutoff * 1.4 * filterScale));
    filter.frequency.setValueAtTime(cutoff, time);
    filter.frequency.exponentialRampToValueAtTime(320, time + 0.3);
    filter.Q.setValueAtTime(3.2, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.17 * gainScale, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.34);

    filter.connect(gain);
    gain.connect(destination);

    intervals.forEach((semi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 1 ? "sawtooth" : "square";
      osc.frequency.setValueAtTime(rootHz * Math.pow(2, semi / 12), time);
      osc.detune.setValueAtTime((idx - 1) * 9, time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + 0.36);
    });
  }
}

function scheduleVocalBuffer(
  ctx: BaseAudioContext,
  destination: AudioNode,
  buffer: AudioBuffer,
  startTime: number,
  maxDurationSec: number,
  vocalVolume: number,
  bpm: number
): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  // High-pass vocal cleanup + club presence + rhythmic slapback delay
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.setValueAtTime(125, startTime);

  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.setValueAtTime(2800, startTime);
  presence.gain.setValueAtTime(3.5, startTime);
  presence.Q.setValueAtTime(1.1, startTime);

  const dryGain = ctx.createGain();
  dryGain.gain.setValueAtTime(Math.max(0.001, vocalVolume * 1.15), startTime);

  const delay = ctx.createDelay(1.0);
  const dottedEighth = (60 / Math.max(80, bpm)) * 0.75;
  delay.delayTime.setValueAtTime(Math.min(0.6, dottedEighth), startTime);

  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = "bandpass";
  delayFilter.frequency.setValueAtTime(1600, startTime);

  const delayFeedback = ctx.createGain();
  delayFeedback.gain.setValueAtTime(0.28, startTime);

  const wetGain = ctx.createGain();
  wetGain.gain.setValueAtTime(vocalVolume * 0.34, startTime);

  source.connect(hp);
  hp.connect(presence);

  presence.connect(dryGain);
  dryGain.connect(destination);

  presence.connect(delay);
  delay.connect(delayFilter);
  delayFilter.connect(wetGain);
  wetGain.connect(destination);
  delayFilter.connect(delayFeedback);
  delayFeedback.connect(delay);

  const playLen = Math.min(buffer.duration, Math.max(0.5, maxDurationSec - 0.15));
  source.start(startTime, 0, playLen);
  return source;
}

export class TechnoSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private distortionCurve: Float32Array<ArrayBuffer> = makeDistortionCurve(55);

  private vocalBuffers = new Map<string, AudioBuffer>();
  private activeVocalNodes = new Set<AudioBufferSourceNode>();

  private isPlaying = false;
  private currentStep = 0;
  private currentBar = 0;
  private nextNoteTime = 0;
  private timerId: number | null = null;
  private progressListeners = new Set<(p: PlaybackProgress) => void>();

  private state: SynthState;

  constructor(initial: SynthState) {
    this.state = initial;
    this.distortionCurve = makeDistortionCurve(initial.pattern.drive);
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.state.masterVolume, this.ctx.currentTime);

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.noiseBuffer = createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public async preloadVocalStem(url: string): Promise<AudioBuffer | null> {
    if (!url) return null;
    if (this.vocalBuffers.has(url)) {
      return this.vocalBuffers.get(url) ?? null;
    }
    try {
      const ctx = this.ensureContext();
      const res = await fetch(url);
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr.slice(0));
      this.vocalBuffers.set(url, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  public updateState(next: Partial<SynthState>) {
    const prevDrive = this.state.pattern.drive;
    this.state = { ...this.state, ...next };
    if (this.state.pattern.drive !== prevDrive) {
      this.distortionCurve = makeDistortionCurve(this.state.pattern.drive);
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.state.masterVolume, this.ctx.currentTime, 0.02);
    }
  }

  public onProgress(listener: (p: PlaybackProgress) => void): () => void {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public triggerPreview(channel: ChannelKey) {
    const ctx = this.ensureContext();
    if (!this.compressor || !this.noiseBuffer) return;
    scheduleVoice(
      ctx,
      this.compressor,
      this.noiseBuffer,
      this.distortionCurve,
      channel,
      ctx.currentTime + 0.005,
      0,
      this.state
    );
  }

  public previewVocalStem(url: string) {
    const ctx = this.ensureContext();
    if (!this.compressor) return;
    const buf = this.vocalBuffers.get(url);
    if (!buf) {
      void this.preloadVocalStem(url).then((decoded) => {
        if (decoded && this.ctx && this.compressor) {
          this.stopActiveVocals();
          const node = scheduleVocalBuffer(
            this.ctx,
            this.compressor,
            decoded,
            this.ctx.currentTime + 0.02,
            decoded.duration + 0.2,
            this.state.vocalVolume,
            this.state.bpm
          );
          this.trackVocalNode(node);
        }
      });
      return;
    }
    this.stopActiveVocals();
    const node = scheduleVocalBuffer(
      ctx,
      this.compressor,
      buf,
      ctx.currentTime + 0.02,
      buf.duration + 0.2,
      this.state.vocalVolume,
      this.state.bpm
    );
    this.trackVocalNode(node);
  }

  private trackVocalNode(node: AudioBufferSourceNode) {
    this.activeVocalNodes.add(node);
    node.onended = () => {
      this.activeVocalNodes.delete(node);
    };
  }

  private stopActiveVocals() {
    this.activeVocalNodes.forEach((node) => {
      try {
        node.stop();
      } catch {
        // Already stopped
      }
    });
    this.activeVocalNodes.clear();
  }

  public seekToBar(targetBar: number) {
    const { totalBars, timeline, totalSeconds } = buildSongTimeline(
      this.state.sections,
      this.state.bpm
    );
    const clampedBar = Math.max(0, Math.min(Math.max(0, totalBars - 1), Math.floor(targetBar)));
    this.currentBar = clampedBar;
    this.currentStep = 0;
    this.stopActiveVocals();

    const activeSec = timeline.find((s) => clampedBar >= s.startBar && clampedBar < s.endBar);
    const secPerBar = (60 / Math.max(80, this.state.bpm)) * 4;
    this.progressListeners.forEach((fn) =>
      fn({
        step: this.isPlaying ? 0 : -1,
        bar: clampedBar,
        totalBars,
        sectionIndex: activeSec?.index ?? 0,
        currentSec: clampedBar * secPerBar,
        totalSec: totalSeconds,
      })
    );
  }

  public start(fromBar?: number) {
    const ctx = this.ensureContext();
    if (typeof fromBar === "number") {
      this.currentBar = Math.max(0, Math.floor(fromBar));
      this.currentStep = 0;
      this.stopActiveVocals();
    }
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.nextNoteTime = ctx.currentTime + 0.05;
    this.scheduler();
  }

  public stop(resetPosition = false) {
    this.isPlaying = false;
    this.stopActiveVocals();
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (resetPosition) {
      this.currentBar = 0;
      this.currentStep = 0;
    }
    const { totalBars, totalSeconds, timeline } = buildSongTimeline(
      this.state.sections,
      this.state.bpm
    );
    const secPerBar = (60 / Math.max(80, this.state.bpm)) * 4;
    const activeSec = timeline.find(
      (s) => this.currentBar >= s.startBar && this.currentBar < s.endBar
    );
    this.progressListeners.forEach((fn) =>
      fn({
        step: -1,
        bar: this.currentBar,
        totalBars,
        sectionIndex: activeSec?.index ?? 0,
        currentSec: this.currentBar * secPerBar,
        totalSec: totalSeconds,
      })
    );
  }

  private scheduler = () => {
    if (!this.isPlaying || !this.ctx || !this.compressor || !this.noiseBuffer) return;
    const lookaheadSec = 0.1;

    const { timeline, totalBars, totalSeconds } = buildSongTimeline(
      this.state.sections,
      this.state.bpm
    );
    const safeTotalBars = Math.max(1, totalBars);
    const secPerBar = (60 / Math.max(80, this.state.bpm)) * 4;

    while (this.nextNoteTime < this.ctx.currentTime + lookaheadSec) {
      const stepToSchedule = this.currentStep;
      const barToSchedule = this.currentBar % safeTotalBars;
      const stepTime = this.nextNoteTime;

      const isSongMode = this.state.playbackMode === "song" && timeline.length > 0;
      const timelineSec = isSongMode
        ? timeline.find((s) => barToSchedule >= s.startBar && barToSchedule < s.endBar) ??
          timeline[0]
        : null;

      const mix: DynamicSectionMix | null = timelineSec
        ? getSectionDynamicMix(
            timelineSec.sectionType,
            barToSchedule - timelineSec.startBar,
            timelineSec.barsCount
          )
        : null;

      // Trigger AI Vocal stem right at the start of each section in Full Song mode!
      if (isSongMode && timelineSec && stepToSchedule === 0 && barToSchedule === timelineSec.startBar) {
        const secData = this.state.sections[timelineSec.index];
        const vocalUrl = secData?.vocalAudioUrl;
        if (vocalUrl) {
          const buf = this.vocalBuffers.get(vocalUrl);
          if (buf && this.state.vocalVolume > 0.01) {
            const sectionDurSec = timelineSec.barsCount * secPerBar;
            const node = scheduleVocalBuffer(
              this.ctx,
              this.compressor,
              buf,
              stepTime + 0.04,
              sectionDurSec,
              this.state.vocalVolume,
              this.state.bpm
            );
            this.trackVocalNode(node);
          } else {
            void this.preloadVocalStem(vocalUrl);
          }
        }
      }

      const channels: ChannelKey[] = ["kick", "tamborzao", "clap", "hat", "reese", "stab"];
      for (const ch of channels) {
        const allowedBySection = mix ? mix.activeChannels[ch] : true;
        if (!this.state.muted[ch] && allowedBySection && this.state.pattern[ch][stepToSchedule]) {
          scheduleVoice(
            this.ctx,
            this.compressor,
            this.noiseBuffer,
            this.distortionCurve,
            ch,
            stepTime,
            stepToSchedule,
            this.state,
            mix ? mix.filterScale : 1,
            mix ? mix.gainScale : 1
          );
        }
      }

      if (mix?.snareBuildRoll && timelineSec) {
        scheduleRiserHit(
          this.ctx,
          this.compressor,
          this.noiseBuffer,
          stepTime,
          stepToSchedule,
          barToSchedule - timelineSec.startBar,
          timelineSec.barsCount
        );
      }

      const delayMs = Math.max(0, (stepTime - this.ctx.currentTime) * 1000);
      const currentSec = barToSchedule * secPerBar + (stepToSchedule / 16) * secPerBar;
      const sectionIndex = timelineSec?.index ?? 0;

      window.setTimeout(() => {
        if (this.isPlaying) {
          this.progressListeners.forEach((fn) =>
            fn({
              step: stepToSchedule,
              bar: barToSchedule,
              totalBars: safeTotalBars,
              sectionIndex,
              currentSec,
              totalSec: totalSeconds,
            })
          );
        }
      }, delayMs);

      const secondsPer16th = 60 / Math.max(80, this.state.bpm) / 4;
      const swingOffset =
        stepToSchedule % 2 === 0
          ? secondsPer16th * (1 + this.state.swing)
          : secondsPer16th * (1 - this.state.swing);
      this.nextNoteTime += swingOffset;

      this.currentStep = (this.currentStep + 1) % 16;
      if (this.currentStep === 0 && isSongMode) {
        this.currentBar = (this.currentBar + 1) % safeTotalBars;
      }
    }

    this.timerId = window.setTimeout(this.scheduler, 25);
  };

  public dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

function encodeWav(audioBuffer: AudioBuffer): Blob {
  const numChannels = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const numFrames = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(audioBuffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const clamped = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export async function renderPatternToWav(state: SynthState, bars = 8): Promise<Blob> {
  const sampleRate = 44100;
  const secondsPer16th = 60 / Math.max(80, state.bpm) / 4;
  const totalSteps = bars * 16;
  const durationSec = totalSteps * secondsPer16th + 0.6;
  const offline = new OfflineAudioContext(2, Math.ceil(sampleRate * durationSec), sampleRate);

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-12, 0);
  compressor.ratio.setValueAtTime(6, 0);

  const master = offline.createGain();
  master.gain.setValueAtTime(state.masterVolume, 0);

  compressor.connect(master);
  master.connect(offline.destination);

  const noise = createNoiseBuffer(offline);
  const curve = makeDistortionCurve(state.pattern.drive);
  const channels: ChannelKey[] = ["kick", "tamborzao", "clap", "hat", "reese", "stab"];

  let cursor = 0.02;
  for (let i = 0; i < totalSteps; i++) {
    const step = i % 16;
    for (const ch of channels) {
      if (!state.muted[ch] && state.pattern[ch][step]) {
        scheduleVoice(offline, compressor, noise, curve, ch, cursor, step, state);
      }
    }
    cursor +=
      step % 2 === 0
        ? secondsPer16th * (1 + state.swing)
        : secondsPer16th * (1 - state.swing);
  }

  const rendered = await offline.startRendering();
  return encodeWav(rendered);
}

/**
 * Renders the complete 3-4 minute evolving club arrangement (all sections + risers +
 * drops + generated English AI vocal stems) offline to a stereo WAV file.
 */
export async function renderFullSongToWav(state: SynthState): Promise<Blob> {
  // 24kHz stereo keeps full 3.5-minute WAV downloads crisp & responsive (~20MB instead of 40MB)
  const sampleRate = 24000;
  const { timeline, totalBars, totalSeconds } = buildSongTimeline(state.sections, state.bpm);
  const secPerBar = (60 / Math.max(80, state.bpm)) * 4;
  const secondsPer16th = secPerBar / 16;
  const durationSec = totalSeconds + 1.2;

  const offline = new OfflineAudioContext(2, Math.ceil(sampleRate * durationSec), sampleRate);

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-12, 0);
  compressor.ratio.setValueAtTime(6, 0);

  const master = offline.createGain();
  master.gain.setValueAtTime(state.masterVolume, 0);

  compressor.connect(master);
  master.connect(offline.destination);

  const noise = createNoiseBuffer(offline);
  const curve = makeDistortionCurve(state.pattern.drive);
  const channels: ChannelKey[] = ["kick", "tamborzao", "clap", "hat", "reese", "stab"];

  // Pre-decode any attached section vocal WAV stems into the offline context
  const decodedVocals = new Map<number, AudioBuffer>();
  await Promise.all(
    state.sections.map(async (sec, idx) => {
      if (!sec.vocalAudioUrl) return;
      try {
        const res = await fetch(sec.vocalAudioUrl);
        const arr = await res.arrayBuffer();
        const buf = await offline.decodeAudioData(arr);
        decodedVocals.set(idx, buf);
      } catch {
        // Ignore broken stem
      }
    })
  );

  let cursor = 0.04;
  for (let bar = 0; bar < totalBars; bar++) {
    const tSec =
      timeline.find((s) => bar >= s.startBar && bar < s.endBar) ?? timeline[0];
    const barInSection = tSec ? bar - tSec.startBar : 0;
    const mix = tSec
      ? getSectionDynamicMix(tSec.sectionType, barInSection, tSec.barsCount)
      : null;

    // Schedule vocal stem at section entry
    if (tSec && bar === tSec.startBar && state.vocalVolume > 0.01) {
      const vocalBuf = decodedVocals.get(tSec.index);
      if (vocalBuf) {
        scheduleVocalBuffer(
          offline,
          compressor,
          vocalBuf,
          cursor + 0.04,
          tSec.barsCount * secPerBar,
          state.vocalVolume,
          state.bpm
        );
      }
    }

    for (let step = 0; step < 16; step++) {
      for (const ch of channels) {
        const allowed = mix ? mix.activeChannels[ch] : true;
        if (!state.muted[ch] && allowed && state.pattern[ch][step]) {
          scheduleVoice(
            offline,
            compressor,
            noise,
            curve,
            ch,
            cursor,
            step,
            state,
            mix ? mix.filterScale : 1,
            mix ? mix.gainScale : 1
          );
        }
      }

      if (mix?.snareBuildRoll && tSec) {
        scheduleRiserHit(
          offline,
          compressor,
          noise,
          cursor,
          step,
          barInSection,
          tSec.barsCount
        );
      }

      cursor +=
        step % 2 === 0
          ? secondsPer16th * (1 + state.swing)
          : secondsPer16th * (1 - state.swing);
    }
  }

  const rendered = await offline.startRendering();
  return encodeWav(rendered);
}

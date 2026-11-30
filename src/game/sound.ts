// Procedural Web Audio API synthesizer for Hearthplow
// Zero external files — 100% procedural cozy winter synth & tactile audio

const PENTATONIC_HZ = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0, // G4
  440.0, // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
];

export class CozySynthAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private scrapeSource: AudioBufferSourceNode | null = null;
  private scrapeFilter: BiquadFilterNode | null = null;
  private scrapeGain: GainNode | null = null;

  private windSource: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;
  private lastSnowNoteTime = 0;
  private lastBumpTime = 0;
  private lastSaltTickTime = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        mute ? 0 : 0.42,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;
    this.unlocked = true;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.42;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Generate 2 seconds of soft pink-ish noise for snow crunch & winter breeze
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
    }
    this.noiseBuffer = buffer;

    // Continuous cozy truck engine purr (warm low-passed saw + triangle sub)
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 180;
    engineFilter.Q.value = 1.6;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0001;

    const engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 54;

    const engineSub = ctx.createOscillator();
    engineSub.type = 'triangle';
    engineSub.frequency.value = 27;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;

    engineOsc.connect(engineFilter);
    engineSub.connect(subGain);
    subGain.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);

    engineOsc.start();
    engineSub.start();

    this.engineOsc = engineOsc;
    this.engineSubOsc = engineSub;
    this.engineFilter = engineFilter;
    this.engineGain = engineGain;

    // Continuous snow scrape layer (modulated when actively plowing snow)
    const scrapeSrc = ctx.createBufferSource();
    scrapeSrc.buffer = buffer;
    scrapeSrc.loop = true;

    const scrapeFilter = ctx.createBiquadFilter();
    scrapeFilter.type = 'bandpass';
    scrapeFilter.frequency.value = 950;
    scrapeFilter.Q.value = 0.9;

    const scrapeGain = ctx.createGain();
    scrapeGain.gain.value = 0.0001;

    scrapeSrc.connect(scrapeFilter);
    scrapeFilter.connect(scrapeGain);
    scrapeGain.connect(master);
    scrapeSrc.start();

    this.scrapeSource = scrapeSrc;
    this.scrapeFilter = scrapeFilter;
    this.scrapeGain = scrapeGain;

    // Gentle alpine winter breeze bed
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.2;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.055;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();

    this.windSource = windSrc;
    this.windGain = windGain;
  }

  public updateContinuous(
    speedRatio: number,
    plowingIntensity: number,
    boosting: boolean,
    active: boolean,
  ): void {
    if (!this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineGain || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      if (this.scrapeGain) {
        this.scrapeGain.gain.setTargetAtTime(0.0001, now, 0.06);
      }
      if (this.windGain) {
        this.windGain.gain.setTargetAtTime(0.04, now, 0.2);
      }
      return;
    }

    const baseFreq = 48 + speedRatio * 56 + (boosting ? 26 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(
      160 + speedRatio * 220 + (boosting ? 280 : 0),
      now,
      0.06,
    );
    this.engineGain.gain.setTargetAtTime(
      0.065 + speedRatio * 0.065 + (boosting ? 0.05 : 0),
      now,
      0.06,
    );

    if (this.scrapeGain && this.scrapeFilter) {
      const targetScrape = Math.min(1, plowingIntensity) * (boosting ? 0.34 : 0.24);
      this.scrapeGain.gain.setTargetAtTime(Math.max(0.0001, targetScrape), now, 0.04);
      this.scrapeFilter.frequency.setTargetAtTime(
        820 + speedRatio * 640 + (boosting ? 400 : 0),
        now,
        0.05,
      );
    }

    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(0.055 + speedRatio * 0.03, now, 0.2);
    }
  }

  public playSnowClearChime(comboMultiplier: number, isDeep = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const minInterval = isDeep ? 0.045 : 0.068;
    if (now - this.lastSnowNoteTime < minInterval) return;
    this.lastSnowNoteTime = now;

    const scaleIndex = Math.min(
      PENTATONIC_HZ.length - 1,
      Math.max(0, comboMultiplier - 1 + (Math.random() > 0.65 ? 1 : 0)),
    );
    const freq = PENTATONIC_HZ[scaleIndex] * (isDeep ? 0.75 : 1);

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const overtoneGain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.008, now + 0.08);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);
    overtoneGain.gain.setValueAtTime(0.18, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(isDeep ? 0.22 : 0.14, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0008, now + (isDeep ? 0.24 : 0.16));

    osc.connect(env);
    overtone.connect(overtoneGain);
    overtoneGain.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.26);
    overtone.stop(now + 0.12);
  }

  public playDeepDriftSmash(comboMultiplier: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Warm punchy sub thump
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(145, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    thumpGain.gain.setValueAtTime(0.32, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.19);

    // Snow crunch burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1500, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + 0.18);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now, Math.random() * 0.5, 0.22);
    }

    // Sparkle fifth chime
    this.playSnowClearChime(comboMultiplier + 1, true);
  }

  public playSaltMeltPop(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastSaltTickTime < 0.14) return;
    this.lastSaltTickTime = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880 + Math.random() * 240, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.06);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playBoostIgnite(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(130.81, now);
    osc1.frequency.exponentialRampToValueAtTime(261.63, now + 0.22);
    osc2.frequency.setValueAtTime(196.0, now);
    osc2.frequency.exponentialRampToValueAtTime(392.0, now + 0.22);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(1800, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.36);
    osc2.stop(now + 0.36);
  }

  public playComboLevelUp(level: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const baseIdx = Math.min(PENTATONIC_HZ.length - 3, Math.max(0, level - 1));
    const notes = [PENTATONIC_HZ[baseIdx], PENTATONIC_HZ[baseIdx + 2]];

    notes.forEach((hz, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, start);
      env.gain.setValueAtTime(0.001, start);
      env.gain.linearRampToValueAtTime(0.2, start + 0.01);
      env.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  public playBonusArpeggio(kind: 'driveway' | 'cocoa'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes =
      kind === 'driveway'
        ? [523.25, 659.25, 783.99, 1046.5]
        : [440.0, 587.33, 783.99, 1174.66];

    notes.forEach((hz, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.065;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.2, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0008, t + 0.38);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public playBump(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBumpTime < 0.18) return;
    this.lastBumpTime = now;

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    env.gain.setValueAtTime(0.26, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playUpgradePurchase(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Crisp mechanical wrench click + warm major chord shimmer
    const click = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    click.type = 'square';
    click.frequency.setValueAtTime(920, now);
    click.frequency.exponentialRampToValueAtTime(320, now + 0.035);
    clickGain.gain.setValueAtTime(0.12, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    click.connect(clickGain);
    clickGain.connect(this.masterGain);
    click.start(now);
    click.stop(now + 0.045);

    const chord = [392.0, 493.88, 587.33, 783.99];
    chord.forEach((hz, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.04 + idx * 0.045;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.17, t + 0.01);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playShiftComplete(passed: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = passed
      ? [392.0, 523.25, 659.25, 783.99, 1046.5]
      : [392.0, 349.23, 329.63, 261.63];

    notes.forEach((hz, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.1;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = passed ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(hz, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.22, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0008, t + 0.55);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.scrapeSource?.stop();
      this.windSource?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore already stopped audio nodes
    }
    this.ctx = null;
    this.unlocked = false;
  }
}

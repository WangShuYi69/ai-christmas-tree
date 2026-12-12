// Procedural Christmas Celesta/Music-Box + Custom Audio File Engine with FFT Beat Analysis

const NOTE_FREQ = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, Bb4: 466.16, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5,
};

// Festive Holiday Medley: Jingle Bells + We Wish You a Merry Christmas
// Format: [melodyNote, durationBeats, bassNoteOrNull]
const HOLIDAY_MEDLEY = [
  // Jingle Bells Chorus
  ['E5', 1, 'C3'], ['E5', 1, null], ['E5', 2, 'G3'],
  ['E5', 1, 'C3'], ['E5', 1, null], ['E5', 2, 'G3'],
  ['E5', 1, 'C3'], ['G5', 1, null], ['C5', 1.5, 'E3'], ['D5', 0.5, null],
  ['E5', 4, 'C3'],

  ['F5', 1, 'F3'], ['F5', 1, null], ['F5', 1.5, 'C3'], ['F5', 0.5, null],
  ['F5', 1, 'C3'], ['E5', 1, null], ['E5', 1, 'G3'], ['E5', 0.5, null], ['E5', 0.5, null],
  ['E5', 1, 'D3'], ['D5', 1, null], ['D5', 1, 'G3'], ['E5', 1, null],
  ['D5', 2, 'G3'], ['G5', 2, 'G3'],

  ['E5', 1, 'C3'], ['E5', 1, null], ['E5', 2, 'G3'],
  ['E5', 1, 'C3'], ['E5', 1, null], ['E5', 2, 'G3'],
  ['E5', 1, 'C3'], ['G5', 1, null], ['C5', 1.5, 'E3'], ['D5', 0.5, null],
  ['E5', 4, 'C3'],

  ['F5', 1, 'F3'], ['F5', 1, null], ['F5', 1.5, 'C3'], ['F5', 0.5, null],
  ['F5', 1, 'C3'], ['E5', 1, null], ['E5', 1, 'G3'], ['E5', 0.5, null], ['E5', 0.5, null],
  ['G5', 1, 'G3'], ['G5', 1, null], ['F5', 1, 'G3'], ['D5', 1, null],
  ['C5', 4, 'C3'],

  // We Wish You a Merry Christmas
  ['G4', 1, 'G3'],
  ['C5', 1, 'C3'], ['C5', 0.5, null], ['D5', 0.5, null], ['C5', 0.5, null], ['B4', 0.5, null],
  ['A4', 1, 'F3'], ['A4', 1, null], ['A4', 1, 'F3'],
  ['D5', 1, 'D3'], ['D5', 0.5, null], ['E5', 0.5, null], ['D5', 0.5, null], ['C5', 0.5, null],
  ['B4', 1, 'G3'], ['G4', 1, null], ['G4', 1, 'G3'],
  ['E5', 1, 'E3'], ['E5', 0.5, null], ['F5', 0.5, null], ['E5', 0.5, null], ['D5', 0.5, null],
  ['C5', 1, 'A3'], ['A4', 1, null], ['G4', 0.5, 'G3'], ['G4', 0.5, null],
  ['A4', 1, 'F3'], ['D5', 1, 'G3'], ['B4', 1, 'G3'],
  ['C5', 3, 'C3'],
];

export class AudioEngine {
  constructor(onStateChange = null) {
    this.onStateChange = onStateChange;
    this.ctx = null;
    this.masterGain = null;
    this.analyser = null;
    this.delayNode = null;
    this.freqData = null;

    this.mode = 'synth'; // 'synth' | 'custom'
    this.isPlaying = false;
    this.isMuted = false;
    this.volume = 0.62;
    this.trackName = '内置圣诞星光八音盒';

    // Synth scheduler state
    this.stepIndex = 0;
    this.nextNoteTime = 0;
    this.schedulerId = null;
    this.beatDuration = 0.42; // ~142 BPM brisk music box feel

    // Custom audio element state
    this.audioEl = null;
    this.mediaSource = null;
    this.customObjectUrl = null;

    // Smoothed energy values for 3D scene reactivity
    this.smoothBeat = 0;
    this.smoothTreble = 0;
    this.synthPulse = 0;
    this.bars = new Float32Array(12);
  }

  ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.isMuted ? 0 : this.volume;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.78;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

    // Subtle dreamy stereo delay tail for the music box
    this.delayNode = this.ctx.createDelay(0.6);
    this.delayNode.delayTime.value = 0.28;
    const delayFeedback = this.ctx.createGain();
    delayFeedback.gain.value = 0.26;
    const delayWet = this.ctx.createGain();
    delayWet.gain.value = 0.24;

    this.delayNode.connect(delayFeedback);
    delayFeedback.connect(this.delayNode);
    this.delayNode.connect(delayWet);
    delayWet.connect(this.analyser);

    this.analyser.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
  }

  togglePlay() {
    this.ensureContext();
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
    return this.isPlaying;
  }

  play() {
    this.ensureContext();
    if (this.mode === 'custom' && this.audioEl) {
      this.audioEl.play().catch(() => {});
    } else {
      this.mode = 'synth';
      this.startSynthScheduler();
    }
    this.isPlaying = true;
    this.emitState();
  }

  pause() {
    this.isPlaying = false;
    this.stopSynthScheduler();
    if (this.audioEl) {
      this.audioEl.pause();
    }
    this.emitState();
  }

  setMuted(muted) {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.isMuted ? 0 : this.volume,
        this.ctx.currentTime,
        0.04
      );
    }
    this.emitState();
  }

  toggleMute() {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  loadCustomFile(file) {
    if (!file) return;
    this.ensureContext();
    this.stopSynthScheduler();

    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
    }
    this.customObjectUrl = URL.createObjectURL(file);

    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.loop = true;
      this.audioEl.crossOrigin = 'anonymous';
      this.mediaSource = this.ctx.createMediaElementSource(this.audioEl);
      this.mediaSource.connect(this.analyser);
    }

    this.audioEl.src = this.customObjectUrl;
    this.mode = 'custom';
    this.trackName = file.name.replace(/\.[^.]+$/, '');
    this.audioEl.play().catch(() => {});
    this.isPlaying = true;
    this.emitState();
  }

  useBuiltInTrack() {
    if (this.audioEl) {
      this.audioEl.pause();
    }
    this.mode = 'synth';
    this.trackName = '内置圣诞星光八音盒';
    if (this.isPlaying) {
      this.startSynthScheduler();
    }
    this.emitState();
  }

  startSynthScheduler() {
    this.stopSynthScheduler();
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.schedulerId = window.setInterval(() => {
      if (!this.ctx || !this.isPlaying || this.mode !== 'synth') return;
      while (this.nextNoteTime < this.ctx.currentTime + 0.16) {
        const [note, beats, bass] = HOLIDAY_MEDLEY[this.stepIndex];
        const dur = beats * this.beatDuration;
        this.scheduleBellNote(NOTE_FREQ[note], this.nextNoteTime, dur);
        if (bass) {
          this.scheduleWarmPad(NOTE_FREQ[bass], this.nextNoteTime, dur * 1.9);
          this.synthPulse = Math.min(1.0, this.synthPulse + 0.72);
        } else {
          this.synthPulse = Math.min(1.0, this.synthPulse + 0.34);
        }

        this.nextNoteTime += dur;
        this.stepIndex = (this.stepIndex + 1) % HOLIDAY_MEDLEY.length;
      }
    }, 45);
  }

  stopSynthScheduler() {
    if (this.schedulerId) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  scheduleBellNote(freq, startTime, duration) {
    if (!freq || !this.ctx) return;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.0, startTime);

    const harmonicGain = this.ctx.createGain();
    harmonicGain.gain.value = 0.16;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.24, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + Math.max(duration * 1.4, 0.55));

    osc1.connect(gain);
    osc2.connect(harmonicGain);
    harmonicGain.connect(gain);

    gain.connect(this.analyser);
    gain.connect(this.delayNode);

    osc1.start(startTime);
    osc2.start(startTime);
    const stopAt = startTime + Math.max(duration * 1.5, 0.65);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  scheduleWarmPad(freq, startTime, duration) {
    if (!freq || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.value = 520;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.16, startTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration + 0.35);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.analyser);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.4);
  }

  // Interactive celebratory SFX (soft and pleasant, respects mute)
  playChime() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, idx) => {
      this.scheduleBellNote(f, now + idx * 0.055, 0.45);
    });
  }

  playMorphWhoosh(scatter = true) {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;
    const notes = scatter
      ? [392.0, 523.25, 659.25, 880.0, 1046.5]
      : [1046.5, 880.0, 659.25, 523.25, 392.0];
    notes.forEach((f, idx) => {
      this.scheduleBellNote(f, now + idx * 0.04, 0.32);
    });
  }

  playWishArpeggio() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((f, idx) => {
      this.scheduleBellNote(f, now + idx * 0.075, 0.72);
    });
  }

  playHeartChime() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;
    const notes = [440.0, 554.37, 659.25, 880.0, 1108.73];
    notes.forEach((f, idx) => {
      this.scheduleBellNote(f, now + idx * 0.06, 0.65);
    });
  }

  playFireworkPop() {
    if (this.isMuted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Warm low thump
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.24);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);

    // Subtle sparkle crackle burst
    const bufLen = Math.floor(this.ctx.sampleRate * 0.22);
    const buffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 2.2);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.09;
    noise.connect(hp);
    hp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);
  }

  sampleMetrics(dt = 0.016) {
    this.synthPulse *= Math.pow(0.04, dt);

    if (!this.analyser || !this.isPlaying || this.isMuted) {
      this.smoothBeat *= Math.pow(0.05, dt);
      this.smoothTreble *= Math.pow(0.05, dt);
      this.bars.fill(0.06);
      return {
        beat: this.smoothBeat,
        treble: this.smoothTreble,
        bars: this.bars,
      };
    }

    this.analyser.getByteFrequencyData(this.freqData);

    let bassSum = 0;
    for (let i = 1; i <= 10; i++) bassSum += this.freqData[i];
    const bassRaw = bassSum / (10 * 255);

    let trebleSum = 0;
    for (let i = 20; i <= 56; i++) trebleSum += this.freqData[i];
    const trebleRaw = trebleSum / (37 * 255);

    const combinedBeat = Math.min(1.0, Math.max(bassRaw * 1.45, this.synthPulse * 0.85));
    this.smoothBeat += (combinedBeat - this.smoothBeat) * Math.min(1, dt * 14);
    this.smoothTreble += (trebleRaw * 1.5 - this.smoothTreble) * Math.min(1, dt * 12);

    // 12-bar spectrum for HUD equalizer
    const stride = Math.floor(64 / this.bars.length);
    for (let b = 0; b < this.bars.length; b++) {
      let avg = 0;
      for (let k = 0; k < stride; k++) {
        avg += this.freqData[b * stride + k + 1];
      }
      const val = Math.max(0.08, Math.min(1, (avg / (stride * 255)) * 1.65));
      this.bars[b] += (val - this.bars[b]) * 0.32;
    }

    return {
      beat: this.smoothBeat,
      treble: this.smoothTreble,
      bars: this.bars,
    };
  }

  emitState() {
    if (this.onStateChange) {
      this.onStateChange({
        isPlaying: this.isPlaying,
        isMuted: this.isMuted,
        mode: this.mode,
        trackName: this.trackName,
      });
    }
  }
}

// Generative score: a warm drone + pentatonic (Bhupali) pad and santoor-ish plucks,
// a two-stroke scooter putter, the sea, and the occasional distant taxi horn.
export class Soundscape {
  constructor() { this.ctx = null; this.on = false; }

  start() {
    if (this.ctx) { this.setOn(true); return; }
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    const master = (this.master = ctx.createGain());
    master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);

    // reverb
    const rev = ctx.createConvolver();
    const len = ctx.sampleRate * 3.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    rev.buffer = ir;
    const revGain = ctx.createGain(); revGain.gain.value = 0.55;
    rev.connect(revGain).connect(master);
    this.rev = rev;

    // music bus
    const music = (this.music = ctx.createGain());
    music.gain.value = 0.5;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    music.connect(lp); lp.connect(master); lp.connect(rev);
    this.musicLP = lp;

    // drone: Sa + Pa (D, A)
    const drone = ctx.createGain(); drone.gain.value = 0.05; drone.connect(music);
    for (const f of [73.42, 110, 146.83]) {
      for (const det of [-4, 4]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
        const g = ctx.createGain(); g.gain.value = f < 100 ? 0.35 : 0.18;
        const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 520;
        o.connect(f2).connect(g).connect(drone); o.start();
      }
    }
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.02;
    lfo.connect(lfoG).connect(drone.gain); lfo.start();

    // engine: low saw + square through a lowpass, amplitude-chopped for the putter
    const eng = (this.eng = ctx.createGain()); eng.gain.value = 0;
    const engLP = (this.engLP = ctx.createBiquadFilter()); engLP.type = 'lowpass'; engLP.frequency.value = 380;
    const o1 = (this.o1 = ctx.createOscillator()); o1.type = 'sawtooth'; o1.frequency.value = 42;
    const o2 = (this.o2 = ctx.createOscillator()); o2.type = 'square'; o2.frequency.value = 84;
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    const chop = ctx.createGain(); chop.gain.value = 0.6;
    const chopper = (this.chopper = ctx.createOscillator()); chopper.type = 'square'; chopper.frequency.value = 18;
    const chopAmt = ctx.createGain(); chopAmt.gain.value = 0.4;
    chopper.connect(chopAmt).connect(chop.gain);
    o1.connect(engLP); o2.connect(g2).connect(engLP);
    engLP.connect(chop).connect(eng).connect(master);
    o1.start(); o2.start(); chopper.start();

    // sea: looping noise, band-passed, slowly swelling
    const nb = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const nd = nb.getChannelData(0); let last = 0;
    for (let i = 0; i < nd.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; nd[i] = last * 3.5; }
    const noise = ctx.createBufferSource(); noise.buffer = nb; noise.loop = true;
    const seaBP = ctx.createBiquadFilter(); seaBP.type = 'lowpass'; seaBP.frequency.value = 700;
    const sea = (this.sea = ctx.createGain()); sea.gain.value = 0;
    const swell = ctx.createGain(); swell.gain.value = 0.6;
    const sLfo = ctx.createOscillator(); sLfo.frequency.value = 0.11;
    const sLfoG = ctx.createGain(); sLfoG.gain.value = 0.4;
    sLfo.connect(sLfoG).connect(swell.gain); sLfo.start();
    noise.connect(seaBP).connect(swell).connect(sea).connect(master);
    noise.start();

    // rain bed for the monsoon
    const rainSrc = ctx.createBufferSource();
    const rb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const rd = rb.getChannelData(0); for (let i = 0; i < rd.length; i++) rd[i] = Math.random() * 2 - 1;
    rainSrc.buffer = rb; rainSrc.loop = true;
    const rainHP = ctx.createBiquadFilter(); rainHP.type = 'highpass'; rainHP.frequency.value = 2500;
    const rain = (this.rain = ctx.createGain()); rain.gain.value = 0;
    rainSrc.connect(rainHP).connect(rain).connect(master); rainSrc.start();

    this.nextNote = ctx.currentTime + 1.2;
    this.nextChord = ctx.currentTime + 0.2;
    this.nextHonk = ctx.currentTime + 6;
    this.chordIdx = 0;
    this.city = 0;
    this.setOn(true);
  }

  setOn(on) {
    this.on = on;
    if (!this.ctx) return;
    if (on && this.ctx.state === 'suspended') this.ctx.resume();
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(on ? 0.85 : 0, t, on ? 0.6 : 0.2);
  }

  // Bhupali: Sa Re Ga Pa Dha  (D E F# A B)
  static scale = [146.83, 164.81, 185.0, 220.0, 246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33];
  static chords = [[0, 2, 3, 5], [1, 3, 4, 6], [4, 5, 7, 8], [2, 3, 5, 7]];

  pad(freqs, t, dur) {
    const ctx = this.ctx;
    for (const f of freqs) {
      for (const det of [-6, 5]) {
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.035, t + 2.2);
        g.gain.linearRampToValueAtTime(0.025, t + dur - 1.5);
        g.gain.linearRampToValueAtTime(0, t + dur + 1.5);
        o.connect(g).connect(this.music);
        o.start(t); o.stop(t + dur + 1.6);
      }
    }
  }

  pluck(f, t, vel = 1) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09 * vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 1.8);
    for (const [mul, amp, type] of [[1, 1, 'sine'], [2, 0.35, 'triangle'], [3.01, 0.12, 'sine']]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * mul;
      const a = ctx.createGain(); a.gain.value = amp;
      o.connect(a).connect(g); o.start(t); o.stop(t + 1.9);
    }
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = Math.random() * 1.2 - 0.6; g.connect(pan).connect(this.music); }
    else g.connect(this.music);
  }

  honk(t, near = false) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const v = near ? 0.16 : 0.035;
    for (let k = 0; k < (near ? 2 : 1 + Math.floor(Math.random() * 2)); k++) {
      const t0 = t + k * 0.22;
      for (const f of near ? [392, 494] : [330 + Math.random() * 120, 415 + Math.random() * 90]) {
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
        const e = ctx.createGain();
        e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(v, t0 + 0.01);
        e.gain.setValueAtTime(v, t0 + 0.14); e.gain.linearRampToValueAtTime(0, t0 + 0.18);
        o.connect(e).connect(g); o.start(t0); o.stop(t0 + 0.2);
      }
    }
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = near ? 3000 : 1400;
    g.connect(lp).connect(this.master); lp.connect(this.rev);
  }

  horn() { if (this.ctx && this.on) this.honk(this.ctx.currentTime, true); }

  // speed: units/s, sea/city/rain/night: 0..1
  update(speed, sea, city, rain, night) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const sp = Math.min(1, Math.abs(speed) / 34);
    this.eng.gain.setTargetAtTime(0.05 + sp * 0.16, t, 0.15);
    this.o1.frequency.setTargetAtTime(38 + sp * 60, t, 0.2);
    this.o2.frequency.setTargetAtTime(76 + sp * 120, t, 0.2);
    this.chopper.frequency.setTargetAtTime(14 + sp * 30, t, 0.2);
    this.engLP.frequency.setTargetAtTime(300 + sp * 700, t, 0.2);
    this.sea.gain.setTargetAtTime(0.05 + sea * 0.22, t, 0.5);
    this.rain.gain.setTargetAtTime(rain * 0.07, t, 0.6);
    this.musicLP.frequency.setTargetAtTime(1500 + (1 - night) * 1600, t, 1);
    this.city = city;

    if (t > this.nextChord) {
      const ch = Soundscape.chords[this.chordIdx++ % Soundscape.chords.length];
      this.pad(ch.map((i) => Soundscape.scale[i] / 2), this.nextChord, 7.5);
      this.nextChord += 8;
    }
    if (t > this.nextNote) {
      const sc = Soundscape.scale;
      const n = 1 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) this.pluck(sc[3 + Math.floor(Math.random() * (sc.length - 3))], this.nextNote + k * 0.18, 0.6 + Math.random() * 0.4);
      this.nextNote += 1.1 + Math.random() * 2.2;
    }
    if (t > this.nextHonk) {
      if (city > 0.2) this.honk(t);
      this.nextHonk = t + 4 + Math.random() * 9;
    }
  }
}

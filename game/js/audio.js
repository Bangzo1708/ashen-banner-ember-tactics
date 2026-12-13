/*
 * audio.js — procedural WebAudio sound, no audio files.
 *
 * Every sound is a few oscillators and a noise burst shaped by gain
 * envelopes: UI clicks, marching steps, sword slashes, bow shots, heal
 * chimes, and a little fanfare for victory. The context is created on
 * the first user interaction (browser autoplay rules), and M or the
 * speaker button mutes everything.
 */
(function (AB) {
  "use strict";

  AB.audio = {
    ctx: null,
    muted: false,

    /* Create/resume the context; call from any user gesture. */
    unlock: function unlock() {
      if (!this.ctx) {
        const Factory = window.AudioContext || window.webkitAudioContext;
        if (!Factory) return;
        this.ctx = new Factory();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") this.ctx.resume();
    },

    toggleMute: function toggleMute() {
      this.muted = !this.muted;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
      return this.muted;
    },

    /* One enveloped oscillator note. */
    tone: function tone(freq, duration, type, volume, slideTo, delay) {
      if (!this.ctx || this.muted) return;
      const start = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), start + duration);
      }
      gain.gain.setValueAtTime(volume || 0.2, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    },

    /* Filtered noise burst — slashes, impacts, marching dust. */
    noise: function noise(duration, volume, filterFreq, delay) {
      if (!this.ctx || this.muted) return;
      const start = this.ctx.currentTime + (delay || 0);
      const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = filterFreq || 1200;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume || 0.2, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      source.start(start);
    },

    playClick: function playClick() {
      this.tone(660, 0.07, "triangle", 0.14, 520);
    },

    playSelect: function playSelect() {
      this.tone(523, 0.09, "triangle", 0.16);
      this.tone(784, 0.12, "triangle", 0.14, null, 0.06);
    },

    playStep: function playStep() {
      this.noise(0.07, 0.07, 420);
    },

    playSlash: function playSlash(heavy) {
      this.noise(heavy ? 0.28 : 0.18, heavy ? 0.34 : 0.24, heavy ? 900 : 1900);
      this.tone(heavy ? 140 : 220, 0.16, "sawtooth", 0.1, 60);
    },

    playBow: function playBow() {
      this.noise(0.14, 0.16, 2600);
      this.tone(880, 0.16, "sine", 0.08, 340);
    },

    playMagic: function playMagic() {
      this.tone(392, 0.3, "sine", 0.16, 1175);
      this.tone(587, 0.34, "triangle", 0.12, 1568, 0.07);
      this.noise(0.3, 0.1, 3200, 0.05);
    },

    playHeal: function playHeal() {
      [523, 659, 784, 1047].forEach((freq, i) => {
        this.tone(freq, 0.32, "sine", 0.13, null, i * 0.09);
      });
    },

    playHurt: function playHurt() {
      this.tone(196, 0.18, "square", 0.09, 110);
    },

    playDeath: function playDeath() {
      this.tone(330, 0.55, "triangle", 0.18, 65);
      this.noise(0.45, 0.14, 500);
    },

    playLevelUp: function playLevelUp() {
      [440, 554, 659, 880].forEach((freq, i) => {
        this.tone(freq, 0.3, "triangle", 0.16, null, i * 0.1);
      });
    },

    /* Low buzz for an invalid order (no skill target, blocked tile). */
    playDeny: function playDeny() {
      this.tone(160, 0.16, "square", 0.08, 120);
      this.tone(150, 0.18, "square", 0.07, 105, 0.11);
    },

    playTurn: function playTurn() {
      this.tone(440, 0.1, "triangle", 0.1);
      this.tone(440, 0.1, "triangle", 0.08, null, 0.13);
    },

    playVictory: function playVictory() {
      [523, 523, 523, 659, 784, 1047].forEach((freq, i) => {
        this.tone(freq, i === 5 ? 0.85 : 0.24, "triangle", 0.2, null, i * 0.17);
      });
      this.noise(0.7, 0.05, 5000, 0.8);
    },

    playDefeat: function playDefeat() {
      [392, 370, 349, 262].forEach((freq, i) => {
        this.tone(freq, 0.5, "triangle", 0.18, null, i * 0.3);
      });
    },

    /* Skill sound by kind, so combat.js stays declarative. */
    playSkill: function playSkill(kind) {
      if (kind === "heal") this.playHeal();
      else if (kind === "volley") this.playBow();
      else if (kind === "nova" || kind === "pyre") this.playMagic();
      else if (kind === "rally") this.playLevelUp();
      else this.playSlash(true);
    },
  };
})(window.AB = window.AB || {});

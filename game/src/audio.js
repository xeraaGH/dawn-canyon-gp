// Dawn Canyon GP — audio.js
// One job: sound with no files. A WebAudio engine hum that follows speed,
// a skid hiss, and the countdown beeps. Silent until the first keypress.

export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let skid = null;
  let skidGain = null;
  let started = false;

  function ensure() {
    if (started) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();

      // Skid: looped noise through a bandpass, quiet until a slide.
      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skid = ctx.createBufferSource();
      skid.buffer = buf;
      skid.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skid.connect(bp);
      bp.connect(skidGain);
      skidGain.connect(ctx.destination);
      skid.start();
      started = true;
    } catch {
      // No audio device, no problem: the game plays silent.
    }
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    setEngine(speed, maxSpeed, racing) {
      if (!started) return;
      const t = Math.max(0, Math.min(1, speed / maxSpeed));
      engine.frequency.setTargetAtTime(55 + t * 165, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(racing ? 0.035 + t * 0.03 : 0, ctx.currentTime, 0.1);
    },
    setSkid(on) {
      if (!started) return;
      skidGain.gain.setTargetAtTime(on ? 0.05 : 0, ctx.currentTime, 0.05);
    },
    beep(final) {
      if (!started) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = final ? 880 : 440;
      g.gain.setValueAtTime(0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (final ? 0.5 : 0.18));
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.55);
    },
  };
}

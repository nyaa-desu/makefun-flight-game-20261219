// All sound is synthesised with WebAudio — no files, no network.
// A puttering radial engine whose pitch follows the throttle, wind
// over the wings, a chime for rings, a thump for parcels, and a
// little dawn jingle when the round is flown clean.

export function createAudio() {
  let ctx = null, master = null, engine = null, engineGain = null;
  let windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, putter via LFO.
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 62;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 31;
    const putter = ctx.createOscillator(); putter.frequency.value = 11;
    const putterGain = ctx.createGain(); putterGain.gain.value = 0.35;
    putter.connect(putterGain); putterGain.connect(engineGain.gain);
    o1.connect(lp); o2.connect(lp); lp.connect(engineGain); engineGain.connect(master);
    o1.start(); o2.start(); putter.start();
    engine = { o1, o2, putter };

    // Wind: filtered noise, louder with speed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(bp); bp.connect(windGain); windGain.connect(master);
    noise.start();
    return true;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  return {
    unlock: ensure,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.8;
      return muted;
    },
    // Per-frame: engine pitch + wind follow the plane.
    update(throttle, speed, flying) {
      if (!ctx || !engine) return;
      const t = ctx.currentTime;
      const base = 46 + throttle * 74;
      engine.o1.frequency.setTargetAtTime(base, t, 0.08);
      engine.o2.frequency.setTargetAtTime(base / 2, t, 0.08);
      engine.putter.frequency.setTargetAtTime(8 + throttle * 9, t, 0.1);
      engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.12);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.11, speed / 620) : 0, t, 0.2);
    },
    ring() { tone(1318, 0.5, 'sine', 0.16); tone(1975, 0.7, 'sine', 0.1, 0.07); },
    delivered() { tone(880, 0.35, 'triangle', 0.16); tone(1174, 0.5, 'triangle', 0.14, 0.1); },
    thump() { tone(96, 0.28, 'sine', 0.3, 0, 48); },
    drop() { tone(620, 0.5, 'sine', 0.07, 0, 240); },
    stall() { tone(740, 0.16, 'square', 0.045); },
    crash() { tone(70, 0.8, 'sawtooth', 0.28, 0, 34); tone(180, 0.5, 'square', 0.12, 0.02, 60); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, 'triangle', 0.15, i * 0.13)); },
    lose() { [392, 349, 311].forEach((f, i) => tone(f, 0.5, 'triangle', 0.13, i * 0.16)); },
  };
}

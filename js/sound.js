// Night Raid: every sound made in code with Web Audio (no sound files).
var Sound = (function () {
  let ctx = null;
  let master = null;
  let muted = false;

  // Browsers only allow sound after a click, so the Start button calls this
  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }

  function setMuted(m) {
    muted = m;
    if (master) master.gain.value = m ? 0 : 0.5;
  }

  // A burst of noise through a filter: shots, scuffles, barks
  function noiseBurst(dur, freq, q, vol, type, when) {
    const t = ctx.currentTime + (when || 0);
    const len = Math.ceil(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type || "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t);
  }

  // A plain tone that slides from one pitch to another
  function tone(freq, to, dur, vol, wave, when) {
    const t = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator();
    o.type = wave || "sine";
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  const sounds = {
    // a quick scuffle of cloth and boots, then the blow
    knife: () => { noiseBurst(0.35, 900, 0.8, 0.35, "bandpass"); noiseBurst(0.12, 3000, 2, 0.4, "highpass", 0.2); noiseBurst(0.2, 300, 1, 0.5, "lowpass", 0.28); },
    // a body hitting the ground
    thud: () => { noiseBurst(0.25, 180, 0.7, 0.8, "lowpass"); tone(90, 40, 0.3, 0.45, "sine"); },
    // a stone leaving the hand
    whoosh: () => { noiseBurst(0.3, 1400, 1.5, 0.25, "bandpass"); },
    welrod: () => { noiseBurst(0.18, 220, 1, 0.6, "lowpass"); tone(120, 60, 0.12, 0.3, "sine"); },
    delisle: () => { noiseBurst(0.15, 260, 1, 0.5, "lowpass"); noiseBurst(0.05, 2500, 4, 0.12, "bandpass", 0.12); },
    sten: () => { for (let i = 0; i < 4; i++) noiseBurst(0.08, 300, 1, 0.45, "lowpass", i * 0.09); },
    rifle: () => { noiseBurst(0.6, 1200, 0.5, 0.9, "lowpass"); tone(90, 40, 0.3, 0.5, "triangle"); },
    shout: () => { tone(320, 260, 0.22, 0.25, "sawtooth"); tone(420, 300, 0.3, 0.22, "sawtooth", 0.22); },
    bark: () => { [0, 0.22].forEach(w => { noiseBurst(0.12, 900, 3, 0.5, "bandpass", w); tone(500, 280, 0.12, 0.2, "square", w); }); },
    alarm: () => { for (let i = 0; i < 10; i++) { tone(1320, 1300, 0.18, 0.18, "sine", i * 0.2); tone(1980, 1960, 0.12, 0.08, "sine", i * 0.2); } },
    suspicious: () => tone(440, 660, 0.25, 0.12, "triangle"),
    papers: () => { noiseBurst(0.3, 4000, 1, 0.15, "highpass"); tone(200, 180, 0.1, 0.1, "square", 0.25); },
    charge: () => { tone(1500, 1500, 0.05, 0.12, "square"); tone(1500, 1500, 0.05, 0.12, "square", 0.15); },
    miss: () => tone(300, 150, 0.2, 0.12, "triangle"),
    boom: () => { noiseBurst(1.8, 200, 0.4, 1, "lowpass"); tone(60, 25, 1.5, 0.6, "sine"); },
    dead: () => tone(200, 80, 0.5, 0.15, "triangle"),
    // the stone lands and bounces twice, matching what you see
    stone: () => { [0, 0.25, 0.4].forEach((w, i) => { noiseBurst(0.07, 2400 - i * 300, 5, 0.7 - i * 0.2, "bandpass", w); tone(1100 - i * 150, 700, 0.06, 0.12 - i * 0.03, "triangle", w); }); },
    glass: () => { for (let i = 0; i < 6; i++) tone(2400 + Math.random() * 2400, 1800, 0.12, 0.08, "triangle", i * 0.03); noiseBurst(0.25, 5000, 1, 0.2, "highpass"); },
    watch: () => tone(330, 330, 0.08, 0.08, "square")
  };

  function play(name) {
    if (!ctx || muted || !sounds[name]) return;
    if (ctx.state === "suspended") ctx.resume();
    try { sounds[name](); } catch (e) { /* sound is a nicety */ }
  }

  return { init, play, setMuted, isMuted: () => muted };
})();

// Night Raid: the sounds. Real rifle recordings for the guards' Kar98ks (js/sound-files.js, CC0, borrowed from
// Hedgerow); everything else made in code with Web Audio. The guards' voices ("Huh?", "Achtung!") use the browser's
// own speech, in a German voice where the computer has one.
var Sound = (function () {
  let ctx = null;
  let master = null;
  let muted = false;
  const recorded = {};      // name -> decoded takes, filled in as they decode

  // Browsers only allow sound after a click, so the Start button calls this
  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    // everything through a compressor, so a rifle can be loud without cracking up
    const squeeze = ctx.createDynamicsCompressor();
    squeeze.threshold.value = -18;
    squeeze.knee.value = 12;
    squeeze.ratio.value = 6;
    squeeze.attack.value = 0.003;
    squeeze.release.value = 0.25;
    squeeze.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(squeeze);
    // a little room: a short echo off the huts, so shots don't sound dry
    const delay = ctx.createDelay();
    const feedback = ctx.createGain();
    const wet = ctx.createGain();
    delay.delayTime.value = 0.09;
    feedback.gain.value = 0.28;
    wet.gain.value = 0.2;
    master.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(squeeze);
    // the recordings, decoded in the background
    loadRecordings();
    // the voices list fills in a moment after the page loads
    pickVoice();
  }

  // Each recording is built into the page as text; turn each take into sound
  function loadRecordings() {
    if (typeof SoundFiles === "undefined") return;
    Object.keys(SoundFiles).forEach(name => {
      recorded[name] = [];
      SoundFiles[name].forEach(text => {
        const bytes = Uint8Array.from(atob(text), ch => ch.charCodeAt(0));
        ctx.decodeAudioData(bytes.buffer, buf => recorded[name].push(buf), () => { /* the made-up sound plays instead */ });
      });
    });
  }

  // One take of a recording, picked at random; false if none has decoded yet
  function playRecording(name, volume, rate) {
    const takes = recorded[name];
    if (!takes || !takes.length) return false;
    const src = ctx.createBufferSource();
    src.buffer = takes[Math.floor(Math.random() * takes.length)];
    src.playbackRate.value = rate || 1;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(master);
    src.start();
    return true;
  }

  function setMuted(m) {
    muted = m;
    if (master) master.gain.value = m ? 0 : 0.6;
    if (m && window.speechSynthesis) window.speechSynthesis.cancel();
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
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.003);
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

  // A loud rifle shot made in code, for before the recordings have decoded: the crack, the bark, the thump, the echo
  function madeShot() {
    noiseBurst(0.02, 4500, 0.5, 0.9, "highpass");
    noiseBurst(0.09, 1150, 0.9, 0.7, "bandpass");
    tone(170, 60, 0.12, 0.5, "sine");
    noiseBurst(0.5, 700, 0.4, 0.15, "lowpass", 0.02);
  }

  // A silenced shot at "when" seconds from now: a muffled thump of gas, then the clack of the action
  function silenced(size, when) {
    noiseBurst(0.07, 380, 0.8, 0.55 * size, "lowpass", when);
    tone(140, 70, 0.07, 0.25 * size, "sine", when);
    noiseBurst(0.02, 2600, 3, 0.25 * size, "bandpass", when + 0.02);
  }

  // Working a bolt: two metal clacks
  function bolt(when) {
    noiseBurst(0.025, 2900, 4, 0.3, "bandpass", when);
    noiseBurst(0.03, 2300, 4, 0.3, "bandpass", when + 0.18);
  }

  // A little wobble, so no two footsteps sound the same
  const vary = (x, by) => x * (1 - by + Math.random() * by * 2);

  const sounds = {
    // our men's footsteps, one a square as he goes (Steve, v26): you hear how loud each pace is
    // crawl: quiet, a soft rustle of cloth through the grass
    stepCrawl: () => {
      noiseBurst(vary(0.22, 0.2), vary(1600, 0.25), 0.6, vary(0.05, 0.2), "bandpass");
      noiseBurst(vary(0.16, 0.2), vary(900, 0.25), 0.8, vary(0.035, 0.2), "bandpass", 0.1);
    },
    // sneak: medium, a soft footfall and a light crunch
    stepSneak: () => {
      noiseBurst(vary(0.08, 0.2), vary(420, 0.2), 1, vary(0.2, 0.15), "lowpass");
      noiseBurst(vary(0.05, 0.2), vary(2400, 0.25), 1.2, vary(0.06, 0.2), "bandpass", 0.01);
    },
    // run: loud, two boots a square, a thump and a crunch of gravel each
    stepRun: () => {
      [0, 0.11].forEach(when => {
        noiseBurst(vary(0.09, 0.15), vary(320, 0.2), 0.9, vary(0.5, 0.1), "lowpass", when);
        tone(vary(120, 0.1), 55, 0.08, vary(0.28, 0.1), "sine", when);
        noiseBurst(vary(0.07, 0.2), vary(3000, 0.2), 1.1, vary(0.2, 0.15), "bandpass", when + 0.01);
      });
    },
    // picking a man or a guard: Hedgerow's pick-up sound (Steve, v22); a little click until it has decoded
    select: () => { if (!playRecording("select", 0.8, 1)) tone(700, 900, 0.05, 0.15, "triangle"); },
    // a quick scuffle of cloth and boots, then the blow
    knife: () => { noiseBurst(0.35, 900, 0.8, 0.35, "bandpass"); noiseBurst(0.12, 3000, 2, 0.4, "highpass", 0.2); noiseBurst(0.2, 300, 1, 0.5, "lowpass", 0.28); },
    // a body hitting the ground
    thud: () => { noiseBurst(0.25, 180, 0.7, 0.8, "lowpass"); tone(90, 40, 0.3, 0.45, "sine"); },
    // a stone leaving the hand
    whoosh: () => { noiseBurst(0.3, 1400, 1.5, 0.25, "bandpass"); },
    // the Welrod: a single muffled thump; it's a bolt action, so a slow clack after
    welrod: () => { silenced(1, 0); bolt(0.45); },
    // the De Lisle: a quieter thump, then the bolt worked
    delisle: () => { silenced(0.8, 0); bolt(0.5); },
    // the silenced Sten: a quick run of thumps and the rattle of its bolt
    sten: () => { for (let i = 0; i < 4; i++) silenced(0.8, i * 0.09); },
    // a guard's Kar98k: a real recording, then his bolt worked
    rifle: () => { if (!playRecording("rifle", 0.9, 0.95 + Math.random() * 0.1)) madeShot(); bolt(0.7); },
    bark: () => { [0, 0.22].forEach(w => { noiseBurst(0.12, 900, 3, 0.5, "bandpass", w); tone(500, 280, 0.12, 0.2, "square", w); }); },
    // the camp siren: a hand-cranked wail rising and falling twice
    alarm: () => siren(),
    papers: () => { noiseBurst(0.3, 4000, 1, 0.15, "highpass"); tone(200, 180, 0.1, 0.1, "square", 0.25); },
    charge: () => { tone(1500, 1500, 0.05, 0.12, "square"); tone(1500, 1500, 0.05, 0.12, "square", 0.15); },
    // a miss: the round zipping off a stone or a post
    miss: () => { tone(3200, 900, 0.35, 0.09, "sine", 0.05); noiseBurst(0.04, 3000, 2, 0.2, "bandpass", 0.05); },
    boom: () => { noiseBurst(1.8, 200, 0.4, 1, "lowpass"); tone(60, 25, 1.5, 0.6, "sine"); },
    // the stone lands and bounces twice, matching what you see
    stone: () => { [0, 0.25, 0.4].forEach((w, i) => { noiseBurst(0.07, 2400 - i * 300, 5, 0.7 - i * 0.2, "bandpass", w); tone(1100 - i * 150, 700, 0.06, 0.12 - i * 0.03, "triangle", w); }); },
    glass: () => { for (let i = 0; i < 6; i++) tone(2400 + Math.random() * 2400, 1800, 0.12, 0.08, "triangle", i * 0.03); noiseBurst(0.25, 5000, 1, 0.2, "highpass"); },
    // overwatch: he works his bolt and settles in
    watch: () => bolt(0),
    // a door creaking open (v32): a slow, wavering squeak and a soft knock
    door: () => { tone(420, 640, 0.35, 0.08, "sawtooth"); tone(380, 300, 0.25, 0.05, "sawtooth", 0.3); noiseBurst(0.08, 300, 1, 0.3, "lowpass", 0.55); }
  };

  // The siren: a low wail climbing, holding and falling, twice over
  function siren() {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 1400;
    const g = ctx.createGain();
    // the pitch: up, hold, down, twice
    o.frequency.setValueAtTime(180, t);
    o.frequency.linearRampToValueAtTime(620, t + 1.2);
    o.frequency.linearRampToValueAtTime(600, t + 1.8);
    o.frequency.linearRampToValueAtTime(260, t + 2.6);
    o.frequency.linearRampToValueAtTime(620, t + 3.6);
    o.frequency.linearRampToValueAtTime(600, t + 4.2);
    o.frequency.linearRampToValueAtTime(150, t + 5.4);
    // the loudness: swelling in, dying away at the end
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.6);
    g.gain.setValueAtTime(0.18, t + 4.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 5.4);
    o.connect(f).connect(g).connect(master);
    o.start(t);
    o.stop(t + 5.5);
  }

  function play(name) {
    if (!ctx || muted || !sounds[name]) return;
    if (ctx.state === "suspended") ctx.resume();
    try { sounds[name](); } catch (e) { /* sound is a nicety */ }
  }

  // =====================================================================
  // The guards' voices
  // =====================================================================
  let voice = null;
  // A German voice if the computer has one (a man's if it can), else whatever it has
  function pickVoice() {
    const speech = window.speechSynthesis;
    if (!speech) return;
    const choose = () => {
      const all = speech.getVoices();
      const german = all.filter(v => /^de/i.test(v.lang));
      const man = german.find(v => /stefan|conrad|male|mann/i.test(v.name));
      voice = man || german[0] || null;
    };
    choose();
    speech.addEventListener("voiceschanged", choose);
  }

  // How each kind of line is said
  const DELIVERY = {
    wonder: { rate: 0.9, pitch: 0.7, volume: 0.8 },   // "Huh?": low and puzzled
    shout: { rate: 1.15, pitch: 0.6, volume: 1 }      // "Achtung!": sharp and loud
  };

  // A guard says something out loud; a shout cuts in over a puzzled mutter
  function say(text, how) {
    const speech = window.speechSynthesis;
    if (!speech || muted || !ctx) return;
    const d = DELIVERY[how] || DELIVERY.wonder;
    // no pile-up of voices: a shout goes straight in, a mutter waits only if nothing else is queued
    if (how === "shout") speech.cancel();
    else if (speech.pending) return;
    const line = new SpeechSynthesisUtterance(text);
    if (voice) { line.voice = voice; line.lang = voice.lang; } else line.lang = "de-DE";
    line.rate = d.rate;
    line.pitch = d.pitch;
    line.volume = d.volume;
    try { speech.speak(line); } catch (e) { /* speech is a nicety */ }
  }

  return { init, play, say, setMuted, isMuted: () => muted };
})();

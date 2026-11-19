/* 바람골 농장 — 소리: WebAudio 합성 효과음과 배경음악 (모두 직접 만든 곡) */
'use strict';

const AUDIO = (() => {
  let ctx = null, master, sfxBus, musicBus;
  let muted = false;
  let musicVol = 0.5, sfxVol = 0.8;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = sfxVol; sfxBus.connect(master);
      musicBus = ctx.createGain(); musicBus.gain.value = musicVol * 0.5; musicBus.connect(master);
      setInterval(schedule, 30);
      if (songKey) { const k = songKey; songKey = undefined; playMusic(k, transpose); }
    } catch (e) { ctx = null; }
  }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function tone(f, dur, o = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + (o.when || 0);
    const osc = ctx.createOscillator(); osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    const g = ctx.createGain();
    const v = o.vol == null ? 0.15 : o.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = osc;
    if (o.lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; node.connect(fl); node = fl; }
    node.connect(g); g.connect(o.dest || sfxBus);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  let noiseBuf = null;
  function noise(dur, o = {}) {
    if (!ctx) return;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime + (o.when || 0);
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = o.type || 'lowpass'; fl.Q.value = o.q || 1;
    fl.frequency.setValueAtTime(o.f || 1000, t);
    if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const g = ctx.createGain(); const v = o.vol == null ? 0.2 : o.vol;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(o.dest || sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  const SFX = {
    blip: () => tone(700 + Math.random() * 120, 0.035, { vol: 0.035, type: 'square', lp: 2400 }),
    cursor: () => tone(1100, 0.04, { vol: 0.06, type: 'square', lp: 3000 }),
    select: () => { tone(660, 0.06, { vol: 0.08 }); tone(990, 0.1, { vol: 0.08, when: 0.06 }); },
    cancel: () => { tone(520, 0.06, { vol: 0.07 }); tone(350, 0.1, { vol: 0.07, when: 0.06 }); },
    open: () => { [523, 659, 784].forEach((f, i) => tone(f, 0.08, { vol: 0.07, type: 'triangle', when: i * 0.05 })); },
    close: () => { [784, 659, 523].forEach((f, i) => tone(f, 0.08, { vol: 0.06, type: 'triangle', when: i * 0.04 })); },
    swing: () => noise(0.16, { type: 'bandpass', f: 1600, to: 380, q: 2, vol: 0.18 }),
    dig: () => { noise(0.14, { f: 700, to: 200, vol: 0.32 }); tone(140, 0.12, { type: 'sine', to: 60, vol: 0.25 }); },
    water: () => noise(0.4, { type: 'highpass', f: 1800, vol: 0.12, attack: 0.05 }),
    fill: () => { noise(0.5, { type: 'bandpass', f: 500, to: 1400, q: 1.5, vol: 0.18, attack: 0.05 }); },
    chop: () => { tone(200, 0.09, { type: 'square', to: 90, vol: 0.14, lp: 900 }); noise(0.06, { f: 2500, vol: 0.15 }); },
    fall: () => { noise(0.6, { f: 600, to: 120, vol: 0.3 }); tone(90, 0.5, { type: 'sine', to: 40, vol: 0.3, when: 0.2 }); },
    pick: () => { tone(1900, 0.06, { type: 'triangle', vol: 0.12 }); tone(950, 0.05, { type: 'square', vol: 0.05, lp: 2000 }); noise(0.05, { f: 4000, type: 'highpass', vol: 0.08 }); },
    crumble: () => noise(0.35, { f: 900, to: 150, vol: 0.3 }),
    clang: () => { tone(1400, 0.25, { type: 'triangle', vol: 0.1 }); tone(1870, 0.2, { type: 'sine', vol: 0.06 }); },
    hit: () => { tone(240, 0.1, { type: 'sine', to: 100, vol: 0.3 }); noise(0.08, { f: 1800, vol: 0.16 }); },
    pickup: () => { tone(880, 0.05, { type: 'sine', vol: 0.12 }); tone(1320, 0.08, { type: 'sine', vol: 0.12, when: 0.05 }); },
    coin: () => { tone(1320, 0.05, { vol: 0.07 }); tone(1760, 0.14, { vol: 0.07, when: 0.05 }); },
    hurt: () => tone(320, 0.22, { type: 'sawtooth', to: 140, vol: 0.12, lp: 1500 }),
    boing: () => tone(180, 0.14, { type: 'sine', to: 420, vol: 0.12 }),
    splat: () => { noise(0.2, { f: 1200, to: 200, vol: 0.25 }); tone(420, 0.2, { type: 'sine', to: 70, vol: 0.2 }); },
    splash: () => noise(0.35, { f: 3200, to: 400, vol: 0.25 }),
    bite: () => { tone(1046, 0.06, { vol: 0.1 }); tone(1046, 0.08, { vol: 0.1, when: 0.09 }); },
    reel: () => noise(0.03, { type: 'highpass', f: 3000, vol: 0.06 }),
    roll: () => noise(0.25, { f: 400, to: 900, vol: 0.12 }),
    error: () => tone(115, 0.16, { type: 'square', vol: 0.08, lp: 800 }),
    thunk: () => { tone(110, 0.15, { type: 'sine', to: 70, vol: 0.3 }); noise(0.1, { f: 500, vol: 0.15 }); },
    eat: () => { for (let i = 0; i < 3; i++) noise(0.06, { f: 1500, vol: 0.12, when: i * 0.12 }); },
    harvest: () => { tone(600, 0.06, { type: 'triangle', vol: 0.12 }); tone(900, 0.1, { type: 'triangle', vol: 0.12, when: 0.06 }); },
    fanfare: () => {
      [72, 76, 79, 84].forEach((m, i) => tone(mtof(m), 0.12, { type: 'triangle', vol: 0.14, when: i * 0.1 }));
      [72, 76, 79, 84].forEach((m) => tone(mtof(m), 0.9, { type: 'square', vol: 0.035, when: 0.42, lp: 1800, attack: 0.02 }));
      tone(mtof(60), 0.9, { type: 'triangle', vol: 0.14, when: 0.42 });
    },
    jingle: () => { [79, 84, 88].forEach((m, i) => tone(mtof(m), 0.12, { type: 'triangle', vol: 0.12, when: i * 0.08 })); },
    sleep: () => { [79, 76, 72, 67, 64].forEach((m, i) => tone(mtof(m), 0.5, { type: 'sine', vol: 0.12, when: i * 0.3, attack: 0.04 })); },
    bell: (base = 392) => {
      [[1, 0.2, 3], [2.0, 0.08, 2.2], [2.76, 0.07, 1.6], [5.4, 0.04, 0.9], [0.5, 0.1, 3.5]].forEach(([k, v, d]) => tone(base * k, d, { type: 'sine', vol: v, attack: 0.003 }));
    },
    ding: () => tone(1568, 0.5, { type: 'sine', vol: 0.08 }),
  };

  // ---------- 배경음악 시퀀서 ----------
  // 선율: [미디 음높이(0 = 쉼), 8분음표 길이]
  const SONGS = {
    day: {
      bpm: 100, lead: 'ocarina',
      mel: [[72, 2], [69, 1], [72, 1], [77, 3], [76, 1], [74, 2], [72, 2], [69, 4], [70, 2], [69, 1], [67, 1], [69, 2], [72, 2], [67, 6], [0, 2],
            [72, 2], [69, 1], [72, 1], [77, 3], [79, 1], [81, 2], [79, 1], [77, 1], [74, 4], [76, 2], [74, 1], [72, 1], [70, 2], [67, 2], [65, 6], [0, 2]],
      bars: [[41, [53, 57, 60]], [46, [58, 62, 65]], [43, [55, 58, 62]], [48, [55, 60, 64]], [41, [53, 57, 60]], [50, [57, 62, 65]], [48, [55, 60, 64]], [41, [53, 57, 60]]],
      shaker: true,
    },
    night: {
      bpm: 70, lead: 'ocarina',
      mel: [[69, 4], [74, 2], [76, 2], [77, 4], [76, 2], [72, 2], [74, 6], [0, 2], [69, 2], [67, 2], [65, 2], [64, 2],
            [65, 4], [69, 2], [72, 2], [70, 4], [69, 2], [67, 2], [69, 8], [0, 8]],
      bars: [[38, [57, 62, 65]], [41, [57, 60, 65]], [46, [58, 62, 65]], [45, [57, 61, 64]], [41, [57, 60, 65]], [43, [55, 58, 62]], [45, [57, 61, 64]], [38, [57, 62, 65]]],
      shaker: false, crickets: true,
    },
    winter: {
      bpm: 84, lead: 'bell',
      mel: [[81, 2], [79, 2], [76, 4], [74, 2], [76, 2], [72, 4], [69, 2], [72, 2], [74, 2], [76, 2], [74, 8],
            [81, 2], [79, 2], [76, 4], [74, 2], [76, 2], [79, 4], [77, 2], [76, 2], [74, 2], [71, 2], [72, 8]],
      bars: [[45, [57, 60, 64]], [41, [57, 60, 65]], [43, [55, 59, 62]], [43, [55, 59, 62]], [45, [57, 60, 64]], [40, [55, 60, 64]], [41, [57, 60, 65]], [48, [55, 60, 64]]],
      shaker: false,
    },
    title: {
      bpm: 76, lead: 'ocarina',
      mel: [[65, 2], [72, 2], [70, 2], [69, 2], [67, 4], [65, 2], [67, 2], [69, 6], [72, 2], [74, 4], [72, 2], [70, 2],
            [69, 2], [70, 2], [72, 4], [77, 2], [76, 2], [74, 2], [72, 2], [74, 4], [70, 4], [72, 8], [0, 8]],
      bars: [[41, [53, 57, 60]], [43, [55, 58, 62]], [45, [57, 60, 64]], [46, [58, 62, 65]], [41, [57, 60, 65]], [50, [57, 62, 65]], [46, [58, 62, 65]], [48, [55, 60, 64]]],
      shaker: false,
    },
  };
  let song = null, songKey = null, step = 0, nextT = 0, melIdx = 0, melLeft = 0, transpose = 0, fadeGain = null;

  function playMusic(key, tr = 0) {
    if (key === songKey && tr === transpose && (fadeGain || !key || !ctx)) return;
    songKey = key; transpose = tr;
    if (!ctx) return;
    if (fadeGain) { const old = fadeGain; old.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3); setTimeout(() => old.disconnect(), 2000); }
    fadeGain = null;
    song = key ? SONGS[key] : null;
    if (!song) return;
    fadeGain = ctx.createGain(); fadeGain.gain.value = 0.0001; fadeGain.gain.setTargetAtTime(1, ctx.currentTime + 0.4, 0.5);
    fadeGain.connect(musicBus);
    step = 0; melIdx = 0; melLeft = 0; nextT = ctx.currentTime + 0.5;
  }

  function lead(m, t, dur, kind) {
    const f = mtof(m + transpose);
    const g = ctx.createGain(); g.connect(fadeGain);
    if (kind === 'bell') {
      [[1, 0.16], [2, 0.05], [3.01, 0.025]].forEach(([k, v]) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * k;
        const gg = ctx.createGain(); gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(v, t + 0.01); gg.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.6);
        o.connect(gg); gg.connect(fadeGain); o.start(t); o.stop(t + dur + 0.7);
      });
      return;
    }
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2;
    const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(0.35, dur * 0.6));
    lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    const g2 = ctx.createGain(); g2.gain.value = 0.18; o2.connect(g2); g2.connect(g);
    o.connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.04);
    g.gain.setValueAtTime(0.2, t + Math.max(0.05, dur - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
    [o, o2, lfo].forEach((x) => { x.start(t); x.stop(t + dur + 0.2); });
  }
  function pluck(m, t, v = 0.06, type = 'triangle', d = 0.5) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(m + transpose);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(fadeGain); o.start(t); o.stop(t + d + 0.05);
  }

  function schedule() {
    if (!ctx || !song || !fadeGain) return;
    const e8 = 60 / song.bpm / 2;
    while (nextT < ctx.currentTime + 0.2) {
      const t = nextT;
      const bar = Math.floor(step / 8) % song.bars.length, inBar = step % 8;
      const [bass, chord] = song.bars[bar];
      if (inBar === 0 || inBar === 4) pluck(bass, t, 0.13, 'triangle', e8 * 3.5);
      if (inBar % 2 === 1 || song.bpm < 80) {
        const n = chord[(step >> (song.bpm < 80 ? 0 : 1)) % 3] + 12;
        pluck(n, t, song.bpm < 80 ? 0.03 : 0.035, 'triangle', e8 * 2);
      }
      if (song.shaker && inBar % 2 === 1) {
        const s = ctx.createBufferSource(); if (!noiseBuf) noise(0.01, { vol: 0.0001 });
        if (noiseBuf) {
          s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
          const g = ctx.createGain(); g.gain.setValueAtTime(0.02, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
          s.connect(f); f.connect(g); g.connect(fadeGain); s.start(t, Math.random()); s.stop(t + 0.06);
        }
      }
      if (melLeft <= 0) {
        const [m, len] = song.mel[melIdx % song.mel.length];
        melIdx++; melLeft = len;
        if (m) lead(m, t, len * e8 * 0.95, song.lead);
      }
      melLeft--;
      step++; nextT += e8;
    }
  }

  // 빗소리, 귀뚜라미 같은 환경음
  let ambNode = null, ambKind = null;
  function ambience(kind) {
    if (!ctx || kind === ambKind) return;
    ambKind = kind;
    if (ambNode) { const n = ambNode; n.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4); setTimeout(() => { try { n.src.stop(); } catch (e) { /* 이미 멈춤 */ } }, 2000); ambNode = null; }
    if (!kind) return;
    if (!noiseBuf) noise(0.01, { vol: 0.0001 });
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain(); g.gain.value = 0.0001;
    if (kind === 'rain') { f.type = 'lowpass'; f.frequency.value = 1800; g.gain.setTargetAtTime(0.12, ctx.currentTime, 0.8); }
    else { f.type = 'bandpass'; f.frequency.value = 4800; f.Q.value = 30; g.gain.setTargetAtTime(0.05, ctx.currentTime, 0.8);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 7; const lg = ctx.createGain(); lg.gain.value = 0.04; lfo.connect(lg); lg.connect(g.gain); lfo.start(); }
    src.connect(f); f.connect(g); g.connect(master); src.start();
    ambNode = { src, g };
  }

  return {
    init, sfx: (n, a) => { if (ctx && SFX[n]) SFX[n](a); }, playMusic, ambience,
    setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.05); },
    get muted() { return muted; },
    setMusicVol(v) { musicVol = v; if (musicBus) musicBus.gain.value = v * 0.5; },
    get musicVol() { return musicVol; },
  };
})();

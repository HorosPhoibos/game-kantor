/* ARCADE KANTOR — bagian yang dipakai semua game:
   suara (bus, gema, musik buatan sendiri), pengaturan, level karier, misi harian, piala, menu jeda, getaran.
   Muat file ini SEBELUM skrip game. Semua musik dibuat oleh kode di sini, tidak ada file audio. */
"use strict";
(function () {
  const KA = (window.KA = {});
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ============================================================
  //  SIMPANAN: satu data berversi + cadangan, supaya progres tidak hilang kalau datanya rusak
  // ============================================================
  const VERSION = 1, KEY = "ka_save";
  const fresh = () => ({ v: VERSION, xp: 0, me: null, stats: {}, ach: {}, daily: null, seen: {}, set: { music: 0.6, sfx: 0.9, shake: 1, haptic: true, flash: true, gfx: "auto" } });
  const readKey = (k) => { try { const d = JSON.parse(localStorage.getItem(k)); return d && typeof d === "object" && d.v >= 1 ? d : null; } catch (e) { return null; } };
  const num = (v, d) => (typeof v === "number" && isFinite(v) ? v : d);
  function load() {
    const d = readKey(KEY) || readKey(KEY + "_bak"), f = fresh();
    if (!d) return f;
    const obj = (o) => (o && typeof o === "object" ? o : {});
    const s = Object.assign(f, d, { set: Object.assign(f.set, obj(d.set)), stats: obj(d.stats), ach: obj(d.ach), seen: obj(d.seen) });
    s.xp = Math.max(0, num(s.xp, 0));
    ["music", "sfx", "shake"].forEach((k) => (s.set[k] = clamp(num(s.set[k], 0.7), 0, 1)));
    return s;
  }
  let save = load();
  KA.save = () => save;
  const persist = () => { try { const old = localStorage.getItem(KEY); if (old) localStorage.setItem(KEY + "_bak", old); localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* mode privat: main tanpa simpan */ } };
  KA.persist = persist;
  // halaman lain (tab lain) bisa mengubah data: baca ulang sebelum menulis
  addEventListener("storage", (e) => { if (e.key === KEY) { save = load(); } });

  // ============================================================
  //  SUARA: semua efek lama otomatis lewat sini (volume, gema, pembatas)
  // ============================================================
  const RealAC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, sfxBus, musBus, duck, revIn, limiter;
  function makeCtx() {
    if (ctx || !RealAC) return ctx;
    ctx = new RealAC();
    const out = ctx.destination;
    limiter = ctx.createDynamicsCompressor(); limiter.threshold.value = -9; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.2;
    limiter.connect(out);
    sfxBus = ctx.createGain(); musBus = ctx.createGain(); duck = ctx.createGain();
    sfxBus.connect(limiter); musBus.connect(duck); duck.connect(limiter);
    // gema ruangan pendek supaya suara tidak terdengar kering
    const rev = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 0.9), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    rev.buffer = ir; revIn = ctx.createGain(); revIn.gain.value = 0.16; sfxBus.connect(revIn); revIn.connect(rev); rev.connect(limiter);
    // kode game memanggil "connect(a.destination)": belokkan ke jalur efek
    try { Object.defineProperty(ctx, "destination", { configurable: true, get: () => sfxBus }); } catch (e) { /* tetap bunyi, hanya tanpa pengatur volume */ }
    applyVol();
    return ctx;
  }
  if (RealAC) { const Shared = function () { return makeCtx(); }; window.AudioContext = Shared; window.webkitAudioContext = Shared; }
  function applyVol() {
    if (!ctx) return;
    const t = ctx.currentTime;
    sfxBus.gain.setTargetAtTime(save.set.sfx * save.set.sfx * 1.5, t, 0.03);
    musBus.gain.setTargetAtTime(save.set.music * save.set.music * 0.85, t, 0.05);
  }
  const unlock = () => { const a = makeCtx(); if (a && a.state !== "running") a.resume().catch(() => {}); if (wantSong && !playing) startSong(wantSong); };
  ["pointerdown", "touchend", "keydown"].forEach((ev) => addEventListener(ev, unlock, { passive: true, capture: true }));
  document.addEventListener("visibilitychange", () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });

  let nbuf = null;
  const noiseBuf = () => { if (!nbuf) { nbuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return nbuf; };
  function tone(dest, t, f, dur, type, vol, o = {}) {
    const os = ctx.createOscillator(), g = ctx.createGain();
    os.type = type; os.frequency.setValueAtTime(f, t);
    if (o.to) os.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + (o.slide || dur));
    if (o.det) os.detune.value = o.det;
    const at = o.at || 0.005;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + at);
    if (o.hold) g.gain.setValueAtTime(vol, t + Math.max(at, dur * o.hold));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let last = os;
    if (o.lp) { const f2 = ctx.createBiquadFilter(); f2.type = "lowpass"; f2.frequency.setValueAtTime(o.lp, t); if (o.lpTo) f2.frequency.exponentialRampToValueAtTime(o.lpTo, t + dur); f2.Q.value = o.q || 1; os.connect(f2); last = f2; }
    last.connect(g); g.connect(dest); os.start(t); os.stop(t + dur + 0.03);
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = f * 0.008; l.connect(lg); lg.connect(os.frequency); l.start(t + 0.1); l.stop(t + dur); }
  }
  function hiss(dest, t, dur, vol, type, freq, q = 0.8) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  // efek bersama. v = kekuatan 0..1.5
  const fx = {
    tap: (d, t) => { tone(d, t, 520, 0.06, "triangle", 0.16, { to: 820 }); },
    back: (d, t) => { tone(d, t, 620, 0.07, "triangle", 0.14, { to: 380 }); },
    good: (d, t) => { [660, 880, 1320].forEach((f, i) => tone(d, t + i * 0.06, f, 0.22, "triangle", 0.13)); },
    level: (d, t) => { [392, 523, 659, 784, 1047].forEach((f, i) => { tone(d, t + i * 0.09, f, 0.5, "triangle", 0.16); tone(d, t + i * 0.09, f * 2, 0.3, "sine", 0.06); }); },
    trophy: (d, t) => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(d, t + i * 0.07, f, 0.7, "sine", 0.14)); hiss(d, t + 0.3, 0.6, 0.03, "highpass", 6000); },
    thud: (d, t, v) => { tone(d, t, 150, 0.22, "sine", 0.5 * v, { to: 42 }); hiss(d, t, 0.09, 0.3 * v, "lowpass", 900); },
    slap: (d, t, v) => { hiss(d, t, 0.07, 0.5 * v, "bandpass", 1500 + Math.random() * 700, 0.7); tone(d, t, 190, 0.12, "sine", 0.35 * v, { to: 60 }); },
    whoosh: (d, t, v) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf(); f.type = "bandpass"; f.Q.value = 1.4; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2200, t + 0.14); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 * v, t + 0.07); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); s.connect(f); f.connect(g); g.connect(d); s.start(t, Math.random()); s.stop(t + 0.25); },
    crowd: (d, t, v) => { [500, 900, 1500].forEach((f, i) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf(); s.loop = true; b.type = "bandpass"; b.frequency.value = f; b.Q.value = 1.2; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11 * v / (i + 1), t + 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9); s.connect(b); b.connect(g); g.connect(d); s.start(t, Math.random()); s.stop(t + 2); }); },
    swish: (d, t) => { hiss(d, t, 0.28, 0.22, "highpass", 3800); hiss(d, t + 0.03, 0.2, 0.15, "bandpass", 1700); },
    perfect: (d, t) => { [1047, 1568, 2093].forEach((f, i) => tone(d, t + i * 0.045, f, 0.35, "sine", 0.12)); },
    buzzer: (d, t) => { tone(d, t, 150, 0.9, "sawtooth", 0.16, { hold: 0.8, lp: 1400 }); tone(d, t, 226, 0.9, "square", 0.07, { hold: 0.8, lp: 1400 }); },
    horn: (d, t) => { [392, 494].forEach((f) => tone(d, t, f, 0.34, "sawtooth", 0.1, { hold: 0.8, lp: 1800 })); },
    cash: (d, t) => { [1320, 1760].forEach((f, i) => tone(d, t + i * 0.07, f, 0.28, "square", 0.05, { lp: 5000 })); hiss(d, t, 0.06, 0.12, "highpass", 5000); },
    meow: (d, t) => { tone(d, t, 560, 0.42, "sawtooth", 0.11, { to: 860, slide: 0.16, lp: 2200, vib: 1 }); },
    fail: (d, t) => { [330, 277, 220].forEach((f, i) => tone(d, t + i * 0.14, f, 0.3, "triangle", 0.13)); },
    purr: (d, t) => { for (let i = 0; i < 14; i++) hiss(d, t + i * 0.045, 0.035, 0.12, "lowpass", 240); },
  };
  KA.fx = (name, v = 1) => { if (save.set.sfx <= 0 || !fx[name]) return; const a = makeCtx(); if (!a || a.state !== "running") return; fx[name](sfxBus, a.currentTime + 0.001, v); };

  // ============================================================
  //  MUSIK: penyusun nada 16 langkah per ketukan bar. Lagu-lagunya asli, ditulis untuk game ini.
  //  chords: akar (semitone dari nada dasar) + jenis; pola 1 bar = 16 langkah
  // ============================================================
  const CH = { m: [0, 3, 7, 10], M: [0, 4, 7, 11], d: [0, 4, 7, 10], s: [0, 5, 7, 10], x: [0, 7, 12, 19] };
  const P = (s) => [...s.replace(/ /g, "")];
  const SONGS = {
    // meja kerja malam hari: santai
    lobi: { bpm: 82, root: 50, swing: 0.16, chords: [[0, "M"], [-3, "m"], [2, "m"], [-5, "d"]], kick: P("x..x ..x. x... ..x."), snare: P(".... x... .... x..o"), hat: P("x.xx x.xx x.xx x.x."), bass: P("0... ..0. 7... ..5."), keys: P("x... .... ..x. ...."), lead: [[0, 9, 4], [6, 7, 2], [8, 4, 4], [16, 2, 3], [22, 4, 2], [24, 7, 6], [34, 11, 4], [40, 9, 4], [50, 7, 3], [56, 4, 6]], voice: "ep" },
    // jalanan: rasa koplo, kendang ramai
    antar: { bpm: 138, root: 45, chords: [[0, "m"], [5, "m"], [-2, "d"], [3, "M"]], kick: P("x... ..x. x... ..x."), kendang: P("t.dt .tD. t.dt .tDD"), hat: P("..x. ..x. ..x. ..x."), bass: P("0.0. 7.0. 0.7. 12.7."), keys: P("..x. ..x. ..x. ..xx"), lead: [[0, 12, 2], [2, 15, 2], [4, 14, 2], [6, 12, 4], [12, 10, 2], [14, 12, 2], [16, 17, 4], [22, 15, 2], [24, 14, 2], [26, 12, 4], [32, 10, 2], [34, 14, 2], [36, 17, 4], [42, 15, 2], [44, 14, 4], [48, 15, 2], [50, 19, 4], [56, 15, 2], [58, 14, 2], [60, 12, 4]], voice: "suling" },
    // adu jotos: cepat dan galak
    tarung: { bpm: 152, root: 40, chords: [[0, "x"], [0, "x"], [3, "x"], [-2, "x"]], kick: P("x.x. ..x. x.x. ..x."), snare: P(".... x... .... x.x."), hat: P("x.x. x.x. x.x. x.xx"), bass: P("0.00 0.00 0.00 3.50"), keys: P("x..x ..x. x..x ...."), lead: [[0, 12, 2], [3, 12, 1], [6, 15, 2], [8, 17, 4], [14, 15, 2], [16, 12, 6], [32, 19, 2], [35, 17, 1], [38, 15, 2], [40, 17, 4], [46, 12, 2], [48, 10, 2], [52, 12, 8]], voice: "gitar" },
    // lapangan kompleks: hip-hop
    basket: { bpm: 94, root: 43, swing: 0.2, chords: [[0, "m"], [0, "m"], [-4, "M"], [-2, "d"]], kick: P("x..x ..x. ..x. .x.."), snare: P(".... x... .... x..."), hat: P("x.xx x.x. xxxx x.xo"), bass: P("0..0 ..0. ..3. .5.."), keys: P("..x. .... ..x. ...."), lead: [[0, 15, 1], [2, 12, 1], [4, 10, 2], [10, 12, 4], [16, 15, 1], [18, 17, 1], [20, 15, 4], [32, 19, 3], [38, 17, 2], [42, 15, 3], [48, 14, 2], [52, 10, 6]], voice: "ep" },
    // klub tenis: bossa ringan
    tenis: { bpm: 124, root: 48, chords: [[0, "M"], [-3, "d"], [2, "m"], [-5, "d"]], kick: P("x..x x..x x..x x..x"), rim: P("x..x ..x. ..x. x..."), hat: P("x.x. x.x. x.x. x.x."), bass: P("0..7 ..0. 0..7 ..7."), keys: P("x..x ..x. .x.. x..."), lead: [[0, 11, 3], [4, 12, 2], [6, 11, 2], [8, 7, 6], [18, 9, 2], [20, 13, 4], [26, 12, 4], [32, 14, 3], [36, 12, 2], [38, 9, 6], [50, 11, 2], [52, 14, 2], [54, 17, 4], [60, 16, 3]], voice: "suling" },
    // mesin hoki: disko
    // balap mini 4WD: cepat, synth naik-turun
    balap: { bpm: 156, root: 45, chords: [[0, "m"], [-4, "M"], [-2, "M"], [-5, "m"]], kick: P("x... x... x... x..."), snare: P(".... x... .... x..o"), hat: P("..x. ..x. ..x. ..x."), bass: P("0.12. 0.12. 0.12. 0.12."), keys: P("x.x. ..x. x.x. ..x."), lead: [[0, 12, 2], [2, 15, 2], [4, 19, 2], [6, 17, 2], [8, 15, 4], [12, 14, 2], [14, 15, 2], [16, 17, 4], [20, 12, 4], [32, 19, 2], [34, 20, 2], [36, 22, 4], [40, 20, 2], [42, 19, 2], [44, 17, 4], [48, 15, 2], [50, 17, 2], [52, 19, 8]], voice: "gitar" },
    hoki: { bpm: 118, root: 45, chords: [[0, "m"], [-4, "M"], [3, "M"], [-2, "d"]], kick: P("x... x... x... x..."), snare: P(".... x... .... x..."), hat: P("..x. ..x. ..x. ..xx"), bass: P("0.12. 0.12. 0.12. 0.12."), keys: P(".x.. ..x. .x.. ..x."), lead: [[0, 12, 2], [4, 15, 2], [8, 19, 4], [14, 17, 2], [16, 15, 6], [32, 19, 2], [36, 22, 2], [40, 19, 4], [48, 17, 2], [52, 14, 6]], voice: "ep" },
  };
  // pola bass dengan angka dua digit: dipecah manual
  const bassPat = (arr) => { const out = []; for (let i = 0; i < arr.length; i++) { if (arr[i] === "1" && arr[i + 1] === "2") { out.push(12); i++; } else out.push(arr[i] === "." ? null : +arr[i]); } while (out.length < 16) out.push(null); return out.slice(0, 16); };
  Object.values(SONGS).forEach((s) => (s.bassP = bassPat(s.bass)));
  const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
  let wantSong = null, playing = null, timer = null, intensity = 0.4, heat = 0.4, songGain = null;
  function voice(kind, d, t, n, dur, v) {
    const f = hz(n);
    if (kind === "suling") { tone(d, t, f, dur, "sine", 0.16 * v, { at: 0.04, hold: 0.7, vib: 1 }); tone(d, t, f * 2, dur, "sine", 0.03 * v, { at: 0.05, hold: 0.6 }); hiss(d, t, 0.06, 0.02 * v, "bandpass", f * 2, 2); }
    else if (kind === "gitar") { [0, 7, -9].forEach((det, i) => tone(d, t, f * (i === 2 ? 0.5 : 1), dur, "sawtooth", 0.065 * v, { det, hold: 0.6, lp: 2400, lpTo: 900, q: 2 })); }
    else { tone(d, t, f, dur * 1.6, "sine", 0.15 * v); tone(d, t, f * 2, dur * 0.7, "triangle", 0.05 * v); tone(d, t, f * 7, 0.06, "sine", 0.03 * v); }
  }
  function step(song, i, t, sl) {
    const d = songGain, bar = Math.floor(i / 16), s = i % 16, ch = song.chords[bar % song.chords.length], h = heat;
    const root = song.root + ch[0], vel = s % 4 === 0 ? 1 : 0.75 + Math.random() * 0.15, sec = Math.floor(bar / 4) % 4;
    if (song.kick[s] === "x" && (h > 0.12 || s === 0)) tone(d, t, 135, 0.2, "sine", 0.5, { to: 44, slide: 0.09 });
    if (song.snare && song.snare[s] !== "." && h > 0.2) { const v = song.snare[s] === "o" ? 0.4 : 1; hiss(d, t, 0.16, 0.2 * v, "bandpass", 1900, 0.5); tone(d, t, 200, 0.1, "triangle", 0.16 * v, { to: 130 }); }
    if (song.rim && song.rim[s] === "x") { tone(d, t, 1650, 0.035, "triangle", 0.09); }
    if (song.kendang) { const k = song.kendang[s]; if (k === "t") { hiss(d, t, 0.05, 0.16, "bandpass", 2600, 2); tone(d, t, 420, 0.05, "sine", 0.12); } else if (k === "d") tone(d, t, 210, 0.16, "sine", 0.3, { to: 130 }); else if (k === "D") tone(d, t, 110, 0.24, "sine", 0.4, { to: 190, slide: 0.14 }); }
    if (song.hat[s] !== "." && h > 0.3) hiss(d, t, song.hat[s] === "o" ? 0.2 : 0.04, 0.055 * vel, "highpass", 7500);
    const b = song.bassP[s];
    if (b != null) { tone(d, t, hz(root - 12 + b), sl * 1.9, "sawtooth", 0.19 * vel, { lp: 480 + h * 500, lpTo: 180, q: 3 }); tone(d, t, hz(root - 12 + b), sl * 1.7, "sine", 0.17 * vel); }
    if (song.keys[s] === "x" && h > 0.15) CH[ch[1]].forEach((n, k) => tone(d, t + k * 0.006, hz(root + 12 + n), song.voice === "gitar" ? 0.16 : 0.45, song.voice === "gitar" ? "sawtooth" : "triangle", (song.voice === "gitar" ? 0.028 : 0.05) * vel, { lp: 1500 + h * 1500 }));
    // melodi bernapas: muncul di 2 dari 4 bagian, atau terus kalau suasana panas
    if (sec === 1 || sec === 2 || h > 0.75) song.lead.forEach(([at, n, l]) => { if (at === i % 64) voice(song.voice, d, t, song.root + 12 + n, sl * l, 0.6 + h * 0.4); });
  }
  function startSong(name) {
    if (!ctx || ctx.state !== "running") return;
    stopSong(0.25);
    const song = SONGS[name]; if (!song) return;
    const sl = 60 / song.bpm / 4, g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 0.6); g.connect(musBus);
    songGain = g; playing = name;
    let i = 0, next = ctx.currentTime + 0.08;
    timer = setInterval(() => {
      if (!ctx || ctx.state !== "running") return;
      if (next < ctx.currentTime - 0.3) next = ctx.currentTime + 0.05;       // habis di-suspend: jangan kejar tertinggal
      heat += (intensity - heat) * 0.08;
      while (next < ctx.currentTime + 0.18) { if (save.set.music > 0) step(song, i, next + (i % 2 ? sl * (song.swing || 0) : 0), sl); next += sl; i++; }
    }, 45);
  }
  function stopSong(fade = 0.5) {
    clearInterval(timer); timer = null; playing = null;
    if (songGain && ctx) { const g = songGain; g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0.0001, ctx.currentTime, fade / 3); setTimeout(() => g.disconnect(), fade * 1000 + 400); songGain = null; }
  }
  KA.music = (name, heatTo) => { if (heatTo != null) intensity = heatTo; if (name === wantSong && playing) return; wantSong = name; if (!name) stopSong(); else if (ctx && ctx.state === "running") startSong(name); };
  KA.heat = (v) => { intensity = clamp(v, 0, 1); };
  // turunkan musik sebentar waktu momen besar
  KA.duck = (sec = 0.8, to = 0.25) => { if (!ctx) return; const t = ctx.currentTime; duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(to, t, 0.03); duck.gain.setTargetAtTime(1, t + sec, 0.25); };

  // ============================================================
  //  GETAR & GUNCANGAN. (iPhone tidak mengizinkan web menggetarkan HP; di sana otomatis dilewati)
  // ============================================================
  KA.buzz = (ms) => { if (save.set.haptic && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* abaikan */ } };
  KA.shake = () => save.set.shake;
  KA.reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // guncangan halus: jumlah gelombang, bukan acak tiap frame
  KA.shakeXY = (trauma, t) => { const s = trauma * trauma * save.set.shake * (KA.reduced() ? 0.2 : 1); return [s * (Math.sin(t * 51) + Math.sin(t * 83 + 1)) * 0.5, s * (Math.sin(t * 69 + 2) + Math.sin(t * 43)) * 0.5]; };

  // ============================================================
  //  KARIER: XP, pangkat, misi harian, piala
  // ============================================================
  const RANKS = ["Anak Magang", "Staf Baru", "Staf Tetap", "Staf Senior", "Koordinator", "Supervisor", "Asisten Manajer", "Manajer", "Manajer Senior", "Kepala Cabang", "Wakil Direktur", "Direktur", "Komisaris", "Legenda Kantor"];
  const need = (lv) => 120 + lv * 80;                                        // XP dari level lv ke lv+1
  KA.level = () => { let lv = 0, x = save.xp; while (x >= need(lv)) { x -= need(lv); lv++; } return { lv: lv + 1, into: x, need: need(lv), rank: RANKS[Math.min(RANKS.length - 1, Math.floor(lv / 2))] }; };
  const ACH = {
    antar1: ["📦", "Paket Pertama", "Selesaikan satu pengiriman", "antar_kirim", 1],
    antar50: ["🚚", "Raja Jalanan", "Selesaikan 50 pengiriman", "antar_kirim", 50],
    antarhari: ["📅", "Lembur Terus", "Capai Hari 5 di Antar Rakit", "antar_hari", 5],
    mulus: ["🥚", "Sehalus Telur", "Selesaikan shift tanpa menabrak", "antar_mulus", 1],
    brawl1: ["🥊", "Jotosan Pertama", "Menang sekali di Office Brawl", "brawl_menang", 1],
    parry: ["🛡️", "Refleks Kucing", "Tangkis Pas 10 kali", "brawl_parry", 10],
    juara: ["👑", "Juara Kantor", "Tamatkan Turnamen Office Brawl", "brawl_juara", 1],
    raksasa: ["🗿", "Menumbangkan Bos Besar", "Kalahkan lawan rahasia di Turnamen", "brawl_bos", 1],
    basket1: ["🏀", "Anak Lapangan", "Menang main sendiri di Basket Kantor", "basket_menang", 1],
    basketp: ["🎯", "Tangan Emas", "Cetak 25 tembakan sempurna", "basket_sempurna", 25],
    dunk: ["💥", "Ring Bergetar", "Lakukan 10 dunk", "basket_dunk", 10],
    api: ["🔥", "Kebakaran", "Timmu membara di Basket Kantor", "basket_api", 1],
    tenis1: ["🎾", "Masuk Klub", "Menang main sendiri di Tenis Kantor", "tenis_menang", 1],
    ace: ["🚀", "Servis Roket", "Cetak 5 ace", "tenis_ace", 5],
    reli: ["♾️", "Tidak Mau Kalah", "Reli 12 pukulan", "tenis_reli", 12],
    sorak: ["📣", "Ketua Suporter", "Sorak 50 kali di Ring Kantor", "ring_sorak", 50],
    taruhan: ["🔮", "Cenayang", "Tebak pemenang dengan benar 5 kali", "tebak", 5],
    hoki1: ["🎰", "Hoki Besar", "Menang 20× taruhan sekali putar", "hoki_besar", 1],
    semua: ["🧭", "Keliling Meja", "Mainkan keenam game", "game_beda", 6],
    kucing: ["🐈", "Teman Meong", "Elus kucing kantor sampai senang", "kucing", 1],
    misi10: ["🗓️", "Karyawan Teladan", "Selesaikan 10 misi harian", "misi", 10],
  };
  KA.ACH = ACH;
  const MISSIONS = [
    ["antar_kirim", 5, "Antar 5 pesanan", "antar.html"], ["antar_kilat", 2, "Antar 2 Order Kilat", "antar.html"], ["antar_bagus", 4, "4 pesanan bintang 3", "antar.html"],
    ["brawl_menang", 2, "Menang 2× di Office Brawl", "brawl.html"], ["brawl_combo", 3, "Bikin 3 kombo 5+ pukulan", "brawl.html"], ["brawl_parry", 4, "Tangkis Pas 4 kali", "brawl.html"],
    ["basket_poin", 15, "Cetak 15 poin di basket", "basket.html"], ["basket_sempurna", 5, "5 tembakan sempurna", "basket.html"], ["basket_curi", 2, "Rebut bola 2 kali", "basket.html"],
    ["tenis_poin", 10, "Rebut 10 poin di tenis", "tenis.html"], ["tenis_pas", 12, "12 pukulan pas waktu", "tenis.html"],
    ["ring_sorak", 10, "Sorak 10 kali di Ring", "ring.html"], ["ring_nonton", 2, "Tonton 2 pertandingan Ring", "ring.html"], ["hoki_putar", 20, "Putar Hoki 20 kali", "hoki.html"],
  ];
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
  function daily() {
    if (!save.daily || save.daily.day !== today() || !Array.isArray(save.daily.list)) {
      let h = 7; for (const c of today()) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
      const r = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
      const pool = MISSIONS.slice(), list = [], used = new Set();
      while (list.length < 3 && pool.length) { const m = pool.splice(Math.floor(r() * pool.length), 1)[0]; if (used.has(m[3])) continue; used.add(m[3]); list.push({ k: m[0], n: m[1], p: 0, done: false }); }
      save.daily = { day: today(), list }; persist();
    }
    return save.daily;
  }
  KA.daily = () => daily().list.map((m) => { const d = MISSIONS.find((x) => x[0] === m.k) || [m.k, m.n, m.k, "index.html"]; return Object.assign({}, m, { text: d[2], url: d[3] }); });
  KA.xp = (n, why) => {
    n = Math.max(0, Math.round(n)); if (!n) return;
    const a = KA.level(); save.xp += n; persist(); const b = KA.level();
    if (b.lv > a.lv) KA.toast("⬆️", `Naik ke Level ${b.lv}!`, b.rank !== a.rank ? `Pangkat baru: ${b.rank}` : b.rank, "level");
    else if (why) KA.toast("✨", `+${n} XP`, why);
    KA.onXP && KA.onXP();
  };
  // catat kejadian. mode "max" = simpan angka tertinggi, bukan dijumlah
  KA.event = (k, n = 1, mode) => {
    save.stats[k] = mode === "max" ? Math.max(save.stats[k] || 0, n) : (save.stats[k] || 0) + n;
    const gain = [];
    daily().list.forEach((m) => { if (m.k === k && !m.done) { m.p = Math.min(m.n, m.p + n); if (m.p >= m.n) { m.done = true; gain.push(m); } } });
    const won = Object.keys(ACH).filter((id) => !save.ach[id] && ACH[id][3] === k && save.stats[k] >= ACH[id][4]);
    won.forEach((id) => (save.ach[id] = Date.now()));
    persist();
    gain.forEach((m) => { const d = MISSIONS.find((x) => x[0] === m.k); KA.toast("✅", "Misi harian selesai!", d[2] + " · +80 XP", "good"); KA.xp(80); KA.event("misi"); });
    won.forEach((id) => { KA.toast(ACH[id][0], "Piala baru: " + ACH[id][1], ACH[id][2] + " · +50 XP", "trophy"); KA.xp(50); });
  };
  KA.visit = (g) => { const s = save.seen; if (!s[g]) { s[g] = 1; persist(); KA.event("game_beda", Object.keys(s).filter((k) => ["ring", "antar", "brawl", "basket", "tenis", "hoki", "tamiya"].includes(k)).length, "max"); } };
  KA.once = (k) => { if (save.seen["tip_" + k]) return false; save.seen["tip_" + k] = 1; persist(); return true; };

  // ============================================================
  //  TAMPILAN BERSAMA: pemberitahuan, pengaturan, menu jeda, tutorial, efek layar
  // ============================================================
  const css = document.createElement("style");
  css.textContent = `
  .ka-toasts{position:fixed;z-index:120;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:8px;pointer-events:none;width:min(360px,calc(100vw - 24px))}
  .ka-toast{display:flex;gap:12px;align-items:center;background:#231a14;color:#fff4e2;border-radius:16px;padding:10px 16px 10px 12px;box-shadow:0 10px 30px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.14);font:600 14px/1.25 Fredoka,system-ui,sans-serif;animation:ka-in .4s cubic-bezier(.2,1.3,.4,1)}
  .ka-toast.out{transition:.3s;opacity:0;transform:translateY(-16px)}
  .ka-toast b{display:block;font-size:16px}.ka-toast span{font-size:28px;line-height:1}.ka-toast small{opacity:.8;font-size:13px}
  @keyframes ka-in{from{opacity:0;transform:translateY(-24px) scale(.92)}}
  .ka-sheet{position:fixed;inset:0;z-index:110;display:grid;place-items:center;background:rgba(18,12,8,.66);padding:max(14px,env(safe-area-inset-top)) 14px max(14px,env(safe-area-inset-bottom));overflow:auto;touch-action:pan-y;font-family:Fredoka,system-ui,sans-serif;user-select:none;-webkit-user-select:none}
  .ka-panel{width:min(400px,100%);background:#fffaf1;color:#2a1d14;border-radius:24px;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,.5),inset 0 -4px 0 rgba(0,0,0,.08);animation:ka-in .3s cubic-bezier(.2,1.2,.4,1)}
  .ka-panel h3{margin:0 0 14px;font-size:26px;line-height:1.1}
  .ka-panel p{margin:0 0 12px;font-size:16px;line-height:1.4;font-weight:500}
  .ka-row{display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:46px;font-size:16px;font-weight:600}
  .ka-row input[type=range]{flex:0 0 52%;height:32px;accent-color:#d9532c}
  .ka-row input[type=checkbox]{width:26px;height:26px;accent-color:#d9532c}
  .ka-row select{font:inherit;padding:8px 10px;border-radius:10px;border:2px solid #d8c7b0;background:#fff;color:inherit}
  .ka-b{display:block;width:100%;min-height:52px;margin-top:10px;border:0;border-radius:16px;font:700 18px Fredoka,system-ui,sans-serif;background:#efe2cf;color:#2a1d14;box-shadow:0 4px 0 #cdb898;cursor:pointer;touch-action:manipulation}
  .ka-b.main{background:#d9532c;color:#fff;box-shadow:0 4px 0 #9d3415}.ka-b:active{transform:translateY(3px);box-shadow:0 1px 0 #9d8a6a}
  .ka-b:focus-visible,.ka-gear:focus-visible{outline:4px solid #2f7fe0;outline-offset:2px}
  .ka-gear{position:fixed;z-index:31;top:max(10px,env(safe-area-inset-top));right:10px;width:46px;height:46px;border:0;border-radius:14px;background:#fffaf1;color:#2a1d14;box-shadow:0 4px 12px rgba(0,0,0,.3);display:grid;place-items:center;cursor:pointer;padding:0}
  .ka-tip{display:grid;gap:10px;margin:0 0 6px;padding:0;list-style:none}.ka-tip li{display:flex;gap:12px;align-items:center;font-size:16px;font-weight:500;line-height:1.3}.ka-tip i{flex:0 0 44px;height:44px;border-radius:12px;background:#f3d9a0;display:grid;place-items:center;font-style:normal;font-size:24px}
  .ka-vig{position:fixed;inset:0;z-index:1;pointer-events:none;background:radial-gradient(120% 95% at 50% 46%,transparent 58%,rgba(24,12,4,.42))}
  .ka-tilt{position:fixed;left:0;right:0;height:15%;z-index:1;pointer-events:none;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
  .ka-tilt.t{top:0;-webkit-mask:linear-gradient(#000 35%,transparent);mask:linear-gradient(#000 35%,transparent)}
  .ka-tilt.b{bottom:0;-webkit-mask:linear-gradient(transparent,#000 65%);mask:linear-gradient(transparent,#000 65%)}
  .ka-fade{position:fixed;inset:0;z-index:200;background:#1a110b;pointer-events:none;transition:opacity .35s}
  .ka-stick{position:fixed;z-index:7;width:132px;height:132px;margin:-66px 0 0 -66px;border-radius:50%;background:rgba(20,12,6,.28);border:3px solid rgba(255,255,255,.4);pointer-events:none;transition:opacity .15s}
  .ka-stick i{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px;border-radius:50%;background:rgba(255,250,241,.92);box-shadow:0 4px 12px rgba(0,0,0,.4)}
  @media (prefers-reduced-motion:reduce){.ka-toast,.ka-panel{animation:none}}`;
  document.head.appendChild(css);
  const toasts = document.createElement("div"); toasts.className = "ka-toasts"; toasts.setAttribute("role", "status");
  const queue = []; let showing = 0;
  function pump() {
    if (showing >= 2 || !queue.length) return;
    const q = queue.shift(), d = document.createElement("div"); d.className = "ka-toast";
    const ic = document.createElement("span"), tx = document.createElement("div"), b = document.createElement("b"), s = document.createElement("small");
    ic.textContent = q.ic; b.textContent = q.title; s.textContent = q.sub || ""; tx.append(b, s); d.append(ic, tx); toasts.appendChild(d); showing++;
    if (q.snd) { KA.fx(q.snd); if (q.snd !== "good") KA.duck(1.2, 0.4); }
    setTimeout(() => { d.classList.add("out"); setTimeout(() => { d.remove(); showing--; pump(); }, 320); }, 2600);
  }
  KA.toast = (ic, title, sub, snd) => { queue.push({ ic, title, sub, snd }); pump(); };

  let sheet = null, sheetClose = null, lastFocus = null;
  KA.sheetOpen = () => !!sheet;
  KA.closeSheet = () => { if (!sheet) return; sheet.remove(); sheet = null; const c = sheetClose; sheetClose = null; if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); if (c) c(); };
  function openSheet(build, onClose) {
    if (sheet) { sheet.remove(); sheet = null; } else lastFocus = document.activeElement;
    sheet = document.createElement("div"); sheet.className = "ka-sheet"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true");
    const p = document.createElement("div"); p.className = "ka-panel"; sheet.appendChild(p); build(p); sheetClose = onClose || null;
    document.body.appendChild(sheet); const f = p.querySelector(".ka-b.main, button, input"); if (f) f.focus({ preventScroll: true });
  }
  const btn = (p, label, fn, main) => { const b = document.createElement("button"); b.className = "ka-b" + (main ? " main" : ""); b.textContent = label; b.onclick = () => { KA.fx("tap"); fn(); }; p.appendChild(b); return b; };
  // saat lembar terbuka, tombol game di belakangnya tidak ikut jalan
  addEventListener("keydown", (e) => {
    if (!sheet) return;
    if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); e.stopImmediatePropagation(); KA.closeSheet(); return; }
    if (e.code === "Tab") { const f = [...sheet.querySelectorAll("button,input,select")], i = f.indexOf(document.activeElement); e.preventDefault(); if (f.length) f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
    e.stopImmediatePropagation();
  }, true);
  KA.settings = (back) => openSheet((p) => {
    p.innerHTML = `<h3>Pengaturan</h3>
      <label class="ka-row">Musik<input type="range" min="0" max="100" data-k="music"></label>
      <label class="ka-row">Efek suara<input type="range" min="0" max="100" data-k="sfx"></label>
      <label class="ka-row">Guncangan kamera<input type="range" min="0" max="100" data-k="shake"></label>
      ${navigator.vibrate ? '<label class="ka-row">Getar HP<input type="checkbox" data-k="haptic"></label>' : ""}
      <label class="ka-row">Kilatan layar<input type="checkbox" data-k="flash"></label>
      <label class="ka-row">Grafik<select data-k="gfx"><option value="auto">Otomatis</option><option value="tinggi">Bagus</option><option value="hemat">Ringan</option></select></label>`;
    p.querySelectorAll("[data-k]").forEach((el) => {
      const k = el.dataset.k, v = save.set[k];
      if (el.type === "range") { el.value = Math.round(v * 100); el.oninput = () => { save.set[k] = el.value / 100; applyVol(); }; el.onchange = () => { persist(); if (k === "sfx") KA.fx("good"); }; }
      else if (el.type === "checkbox") { el.checked = v; el.onchange = () => { save.set[k] = el.checked; persist(); KA.buzz(30); }; }
      else { el.value = v; el.onchange = () => { save.set[k] = el.value; persist(); KA.onGfx && KA.onGfx(); if (!p.querySelector(".ka-note")) { const n = document.createElement("p"); n.className = "ka-note"; n.textContent = "Grafik berubah penuh setelah game dibuka ulang."; el.parentElement.after(n); } }; }
    });
    btn(p, back ? "Kembali" : "Selesai", () => (back ? back() : KA.closeSheet()), true);
  }, back ? sheetClose : null);
  /* menu jeda yang sama untuk semua game.
     o: { resume(), quit(), restart() }  (restart boleh kosong) */
  KA.pause = (o) => {
    let act = "resume";
    const view = () => openSheet((p) => {
      p.innerHTML = "<h3>Jeda dulu, ngopi ☕</h3>";
      btn(p, "Lanjut main", () => KA.closeSheet(), true);
      if (o.restart) btn(p, "Ulang dari awal", () => { act = "restart"; KA.closeSheet(); });
      btn(p, "Pengaturan", () => { const keep = sheetClose; KA.settings(() => { sheetClose = null; view(); }); sheetClose = keep; });
      btn(p, "Keluar ke menu", () => { act = "quit"; KA.closeSheet(); });
    }, () => { (o[act] || o.resume)(); });
    view(); KA.heat(0.1);
  };
  KA.tutorial = (key, title, rows, go, force) => {
    if (!force && !KA.once(key)) { go(); return; }
    openSheet((p) => { const h = document.createElement("h3"); h.textContent = title; const ul = document.createElement("ul"); ul.className = "ka-tip"; rows.forEach(([ic, t]) => { const li = document.createElement("li"), i = document.createElement("i"), s = document.createElement("span"); i.textContent = ic; s.textContent = t; li.append(i, s); ul.appendChild(li); }); p.append(h, ul); btn(p, "Siap, mulai!", () => KA.closeSheet(), true); }, go);
  };
  KA.gear = () => { const b = document.createElement("button"); b.className = "ka-gear"; b.setAttribute("aria-label", "Pengaturan"); b.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>'; b.onclick = () => { KA.fx("tap"); KA.settings(); }; document.body.appendChild(b); return b; };
  // lapisan lensa: tepi gelap + kabur atas-bawah supaya terasa seperti foto miniatur
  KA.lens = (tilt = true) => { const hemat = KA.lowGfx(); const v = document.createElement("div"); v.className = "ka-vig"; document.body.appendChild(v); if (tilt && !hemat) ["t", "b"].forEach((c) => { const d = document.createElement("div"); d.className = "ka-tilt " + c; document.body.appendChild(d); }); };
  KA.lowGfx = () => save.set.gfx === "hemat" || (save.set.gfx === "auto" && (navigator.deviceMemory || 8) <= 2);
  // pindah halaman dengan layar gelap sebentar
  const fade = document.createElement("div"); fade.className = "ka-fade";
  KA.go = (url) => { fade.style.opacity = 1; stopSong(0.3); setTimeout(() => (location.href = url), 340); };
  addEventListener("pageshow", () => { fade.style.opacity = 0; });

  // ---------- tuas sentuh di layar: KA.stick(areaEl) -> { x, y, on } (x kanan, y bawah, -1..1) ----------
  KA.stick = (area, opt = {}) => {
    const st = { x: 0, y: 0, on: false, enabled: true }, el = document.createElement("div"); el.className = "ka-stick"; el.innerHTML = "<i></i>"; el.style.opacity = 0; document.body.appendChild(el);
    let id = null, ox = 0, oy = 0; const R = 50, knob = el.firstChild;
    const end = () => { id = null; st.x = st.y = 0; st.on = false; el.style.opacity = 0; };
    area.addEventListener("pointerdown", (e) => {
      if (!st.enabled || id !== null || (e.pointerType === "mouse" && !opt.mouse)) return;
      if (e.clientX > innerWidth * (opt.zone || 0.6)) return;
      id = e.pointerId; ox = e.clientX; oy = e.clientY; el.style.left = ox + "px"; el.style.top = oy + "px"; el.style.opacity = 1; knob.style.transform = ""; st.on = true; e.stopPropagation();
    }, true);
    addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      st.x = dx / R; st.y = dy / R; if (Math.hypot(st.x, st.y) < 0.14) st.x = st.y = 0;
      knob.style.transform = `translate(${dx}px,${dy}px)`;
    });
    ["pointerup", "pointercancel"].forEach((ev) => addEventListener(ev, (e) => { if (e.pointerId === id) end(); }));
    addEventListener("blur", end); st.reset = end;
    return st;
  };

  // ---------- muat gambar dengan coba ulang (jaringan putus sebentar jangan bikin orang hilang) ----------
  KA.image = (src, tries = 4) => new Promise((res) => {
    const go = (n) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => (n > 1 ? setTimeout(() => go(n - 1), 250 * (tries - n + 1)) : res(null)); i.src = src + (n < tries ? "?r=" + n : ""); };
    go(tries);
  });

  KA.big = () => { try { return sessionStorage.getItem("ka_big") === "1"; } catch (e) { return false; } };
  KA.setBig = (v) => { try { sessionStorage.setItem("ka_big", v ? "1" : "0"); } catch (e) { /* abaikan */ } };

  const boot = () => { document.body.append(toasts, fade); requestAnimationFrame(() => (fade.style.opacity = 0)); setTimeout(() => (fade.style.opacity = 0), 400); };
  if (document.body) boot(); else addEventListener("DOMContentLoaded", boot);
  // iPhone: cegah cubit-zoom halaman & ketuk dua kali saat main
  addEventListener("gesturestart", (e) => e.preventDefault());
  KA._debug = () => ({ state: ctx && ctx.state, playing, heat });
})();

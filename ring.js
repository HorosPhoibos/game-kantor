/* RING KANTOR v3 — gulat kantor di panggung acara di tengah aula kantor. Tampilan, figur, dan fisika ada di real3d.js; model di models.js.
   Duel 1 lawan 1 atau Tawuran 3–8 orang di 5 arena. Petinju bisa memukul, membanting, suplex,
   melempar lawan keluar arena, menghantam pakai barang kantor, lompat dari tumpukan kardus,
   dan memakai jurus khas masing-masing (window.RING di characters.js).
   Penonton bertaruh pakai Poin Kantor (bukan uang). Bisa juga naik ring dan main sendiri. */
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  const err = (m) => { $("err").textContent = m; $("err").hidden = false; };
  if (!window.THREE) { err("Three.js gagal dimuat. Cek internet lalu refresh."); return; }
  if (!window.KA || !window.Real || !window.KA_MODELS) { err("Ada file game yang gagal dimuat. Refresh halaman ini ya."); return; }
  let CREW = window.CREW || [];
  const RINGSIG = window.RING || {}, GAYA = window.GAYA || {}, NOGY = {};

  // ================= util =================
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrapA = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => arr.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const wpick = (w) => { let s = 0; for (const k in w) s += w[k]; let r = Math.random() * s; for (const k in w) { r -= w[k]; if (r <= 0) return k; } return Object.keys(w)[0]; };
  const fmt = (n) => Math.round(n).toLocaleString("id-ID");
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* abaikan */ } },
  };
  const byId = (id) => CREW.find((c) => c.id === id);
  const hex = (n) => "#" + n.toString(16).padStart(6, "0");

  // ================= suara =================
  let actx = null, soundOn = store.get("rk_sound", true), noiseBuf = null;
  // browser (terutama HP) baru mengizinkan suara setelah layar disentuh: buka suara di sentuhan pertama
  const unlockAudio = () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) { /* abaikan */ } };
  addEventListener("pointerdown", unlockAudio, { passive: true }); addEventListener("keydown", unlockAudio); addEventListener("touchend", unlockAudio, { passive: true });
  // suara pukulan: dentuman rendah + tamparan (noise)
  function punchFx(power) {
    if (!soundOn) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const a = actx, t = a.currentTime;
      const o = a.createOscillator(), g = a.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(170 + 50 * power, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      g.gain.setValueAtTime(Math.min(0.5, 0.22 * power), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.22);
      const len = Math.floor(a.sampleRate * 0.08), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g2 = a.createGain();
      s.buffer = buf; f.type = "highpass"; f.frequency.value = 900 + 600 * power; g2.gain.value = Math.min(0.6, 0.25 * power);
      s.connect(f); f.connect(g2); g2.connect(a.destination); s.start(t);
    } catch (e) { /* abaikan */ }
  }
  function ac() {
    if (!soundOn) return null;
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); return actx; } catch (e) { return null; }
  }
  function beep(freq, dur = 0.1, type = "square", vol = 0.06, slide = 0, delay = 0) {
    const a = ac(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(vol = 0.05, dur = 1.2, freq = 900, q = 0.6) {
    const a = ac(); if (!a) return;
    if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    s.buffer = noiseBuf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(t); s.stop(t + dur + 0.05);
  }
  const sfx = {
    bell: () => { beep(1250, 0.7, "triangle", 0.08); beep(1870, 0.5, "sine", 0.04); },
    bell3: () => { [0, 0.25, 0.5].forEach((d) => beep(1250, 0.4, "triangle", 0.07, 0, d)); },
    jab: () => punchFx(0.7),
    heavy: () => { punchFx(1.4); beep(70, 0.2, "square", 0.05, -20); },
    slam: () => { punchFx(2); beep(60, 0.45, "sawtooth", 0.1, -25); noise(0.08, 0.5, 300, 0.8); },
    crash: () => { noise(0.1, 0.45, 2600, 0.5); beep(180, 0.2, "square", 0.05, -100); },
    splash: () => { noise(0.12, 0.9, 700, 0.4); },
    meow: () => { beep(700, 0.25, "sawtooth", 0.05, 500); beep(1100, 0.3, "triangle", 0.04, -400, 0.2); },
    special: () => { [520, 660, 880, 1100].forEach((f, i) => beep(f, 0.09, "triangle", 0.06, 0, i * 0.055)); },
    block: () => beep(700, 0.04, "square", 0.035),
    whiff: () => beep(500, 0.06, "triangle", 0.02, -300),
    count: () => beep(880, 0.08, "square", 0.04),
    coin: () => { beep(880, 0.08, "triangle", 0.06); beep(1320, 0.12, "triangle", 0.06, 0, 0.07); },
    click: () => { if (soundOn) KA.fx("tap"); },
    crowd: (v = 0.06, d = 1.2) => noise(v, d, 900, 0.6),
    whoosh: (v = 1) => { if (soundOn) KA.fx("whoosh", v); },
    jatuh: (k, v) => { const g = Math.min(1, v / 8); noise(0.14 * g, 0.12, k === "galon" ? 420 : k === "keyboard" ? 2200 : 900, 0.8); beep(k === "palu" || k === "apar" || k === "kursi" ? 420 : 150, 0.12, "triangle", 0.12 * g, -60); },
    cengkeram: () => noise(0.09, 0.09, 700, 1.2),
    tali: () => { beep(95, 0.35, "triangle", 0.14, 30); beep(190, 0.2, "sine", 0.05, 40); },
    gedebuk: (v) => { if (soundOn) KA.fx("thud", v); noise(0.06 * v, 0.2, 380, 0.8); },
    parry: () => { beep(1500, 0.28, "triangle", 0.12, 500); beep(2300, 0.4, "sine", 0.08); noise(0.12, 0.07, 4200, 1); },
    // bunyi barang sesuai bahannya
    hantam: (k, habis) => {
      const n = habis ? 1 : 0.6, klik = (c, sp, fq, v) => { for (let i = 0; i < c; i++) noiseAt(i * sp * Math.random() * 2, v * rand(0.4, 1), rand(0.015, 0.04), fq * rand(0.7, 1.4), 3); };
      if (soundOn) KA.fx("slap", 1.1);
      if (k === "tuts") { noise(0.2, 0.12, 1400, 0.9); klik(habis ? 34 : 16, 0.028, 2600, 0.2); }
      else if (k === "kaca") { noise(0.22, 0.25, 5200, 0.6); for (let i = 0; i < 10; i++) beep(rand(2200, 5200), rand(0.08, 0.3), "sine", 0.035 * n, 0, 0.02 + Math.random() * 0.4); klik(14, 0.04, 5200, 0.12); }
      else if (k === "besi") { [310, 470, 803, 1240].forEach((f, i) => beep(f * rand(0.97, 1.03), 0.5 - i * 0.08, "triangle", 0.11 / (i + 1))); noise(0.16, 0.12, 2400, 0.7); if (habis) klik(16, 0.05, 1800, 0.16); }
      else if (k === "kayu") { beep(240, 0.14, "triangle", 0.22, -90); noise(0.2, 0.1, 900, 1.2); if (habis) klik(12, 0.02, 1100, 0.25); }
      else if (k === "air") { beep(130, 0.3, "sine", 0.3, 90); noise(0.2, 0.7, 850, 0.4); noiseAt(0.1, 0.12, 0.7, 2600, 0.5); }
      else if (k === "setrum") { for (let i = 0; i < 9; i++) beep(rand(90, 170), 0.05, "sawtooth", 0.13, 0, i * 0.06); klik(18, 0.04, 6000, 0.2); }
      else if (k === "kardus") { noise(0.26, 0.18, 420, 0.8); noiseAt(0.06, 0.1, 0.25, 1600, 0.7); }
      else if (k === "bola") { beep(150, 0.22, "sine", 0.35, 160); noise(0.15, 0.06, 1200, 1); }
      else { noise(0.2, 0.18, 1000, 0.7); beep(170, 0.16, "square", 0.06, -70); klik(habis ? 22 : 8, 0.035, 1500, 0.16); }
    },
  };
  function noiseAt(delay, vol, dur, freq, q) { const a = ac(); if (!a || !noiseBuf) return; const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + delay; s.buffer = noiseBuf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(a.destination); s.start(t, Math.random()); s.stop(t + dur + 0.02); }

  // ================= petinju =================
  function statsOf(c) {
    let h = 2166136261;
    for (const ch of c.id + "ring") { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    const r = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return 4 + (Math.abs(h) % 6); };
    const s = { power: r(), speed: r(), chin: r(), stamina: r() }, G = GAYA[c.id];
    if (G && G.st) { [s.power, s.speed, s.chin, s.stamina] = G.st; s.rating = s.power + s.speed + s.chin + s.stamina; return s; }
    if (c.id === "josh") Object.assign(s, { power: 9, speed: 9, chin: 8, stamina: 8 });
    if (c.id === "dani") Object.assign(s, { power: 9, speed: 7, chin: 9, stamina: 8 });   // tukang paling jago
    if (c.id === "wawan") Object.assign(s, { chin: 9 });                                  // kebal
    if (c.id === "paktas") Object.assign(s, { speed: 4, chin: 8 });                       // paling senior
    if (c.id === "irul") Object.assign(s, { power: Math.max(s.power, 8) });               // mantan jagoan tawuran
    s.rating = s.power + s.speed + s.chin + s.stamina;
    return s;
  }
  const sigOf = (c) => RINGSIG[c.id] || { sig: "weapon", obj: "monitor", name: "Monitor Melayang" };
  const PLANS = {
    auto: { label: "🤖 Otomatis", rate: 0.55, dist: 1.9 },
    serang: { label: "🔥 Serang Terus", rate: 0.78, dist: 1.6 },
    balas: { label: "🎯 Tunggu & Balas", rate: 0.35, dist: 2.3 },
    badan: { label: "🫃 Incar Badan", rate: 0.62, dist: 1.7 },
    bertahan: { label: "🛡️ Bertahan", rate: 0.3, dist: 2.4 },
  };
  const MOVES = {
    jab:   { wind: 0.12, act: 0.08, rec: 0.16, dmg: 3, cost: 2, range: 2.4, target: "head", arm: 0, name: "jab" },
    cross: { wind: 0.2,  act: 0.08, rec: 0.28, dmg: 6, cost: 4, range: 2.4, target: "head", arm: 1, name: "straight" },
    hook:  { wind: 0.26, act: 0.1,  rec: 0.34, dmg: 8, cost: 6, range: 1.9, target: "head", arm: 0, name: "hook", arc: 1 },
    upper: { wind: 0.3,  act: 0.1,  rec: 0.38, dmg: 10, cost: 7, range: 1.6, target: "head", arm: 1, name: "uppercut", up: 1 },
    kick:  { wind: 0.24, act: 0.12, rec: 0.34, dmg: 7, cost: 6, range: 2.5, target: "body", leg: 1, name: "tendangan", sdmg: 5, push: 0.5 },
    spin:  { wind: 0.32, act: 0.13, rec: 0.42, dmg: 11, cost: 8, range: 2.4, target: "head", leg: 1, name: "tendangan putar", arc: 1 },
    body:  { wind: 0.22, act: 0.1,  rec: 0.3,  dmg: 4, cost: 4, range: 2.0, target: "body", arm: 1, name: "pukulan badan", sdmg: 9 },
    // jurus gaya bertarung
    knee:  { wind: 0.2,  act: 0.1,  rec: 0.3,  dmg: 8, cost: 6, range: 1.7, target: "body", leg: 1, knee: 1, name: "lutut", sdmg: 10 },
    elbow: { wind: 0.16, act: 0.08, rec: 0.26, dmg: 8, cost: 5, range: 1.6, target: "head", arm: 0, elbow: 1, arc: 1, name: "sikut" },
    sweep: { wind: 0.24, act: 0.12, rec: 0.36, dmg: 5, cost: 6, range: 2.3, target: "body", leg: 1, low: 1, arc: 1, name: "sapuan kaki", sdmg: 4 },
    high:  { wind: 0.3,  act: 0.12, rec: 0.4,  dmg: 11, cost: 8, range: 2.6, target: "head", leg: 1, high: 1, name: "tendangan tinggi", push: 0.4 },
    chain: { wind: 0.05, act: 0.05, rec: 0.07, dmg: 3, cost: 1.5, range: 2.2, target: "head", arm: 0, chain: 1, name: "pukulan beruntun" },
    chainR: { wind: 0.05, act: 0.05, rec: 0.07, dmg: 3, cost: 1.5, range: 2.2, target: "head", arm: 1, chain: 1, name: "pukulan beruntun" },
    palm:  { wind: 0.2,  act: 0.1,  rec: 0.3,  dmg: 5, cost: 4, range: 2.3, target: "body", arm: 1, palm: 1, name: "dorongan telapak", sdmg: 6, push: 1.3 },
  };
  const TEAM = [0x3a7bff, 0xff4a5a, 0x22c27a, 0xffcf3f, 0xa45cff, 0xff9f1c, 0x2ad1d1, 0xff6fb5];
  const PROPS = {
    cpu:       { name: "CPU", dmg: 16, color: 0x222228 },
    monitor:   { name: "monitor", dmg: 15, color: 0x1d2a44 },
    printer:   { name: "printer", dmg: 18, color: 0xe9e9ee },
    kursi:     { name: "kursi kantor", dmg: 17, color: 0x2b2b33 },
    galon:     { name: "galon", dmg: 14, color: 0x5ab3ff },
    keyboard:  { name: "keyboard", dmg: 10, color: 0x3a3a44 },
    palu:      { name: "palu tukang", dmg: 20, color: 0x8b5a3c },
    kentongan: { name: "pentungan ronda", dmg: 16, color: 0x8b5a3c },
    raket:     { name: "raket nyamuk", dmg: 11, color: 0xffc928 },
    apar:      { name: "tabung APAR", dmg: 16, color: 0xcf1f1f },
    stempel:   { name: "stempel ACC", dmg: 18, color: 0xd62828 },
    sapu:      { name: "sapu ijuk", dmg: 9, color: 0x2f8f5b },
    payung:    { name: "payung", dmg: 8, color: 0x2c3b8f },
    tong:      { name: "tong sampah", dmg: 17, color: 0xc3c8ce },
    papan:     { name: "papan tulis", dmg: 13, color: 0xf6f7f2 },
    kipas:     { name: "kipas angin", dmg: 15, color: 0xf2f2ee },
  };

  // ================= panggung (real3d.js) =================
  const canvas = $("game"), V3 = THREE.Vector3, Q4 = THREE.Quaternion, ID = Real.ID;
  let st;
  try { st = Real.init(canvas, { fov: 30, area: 10.5, exposure: 0.92, env: 0.5, sun: [9, 24, 11] }); }
  catch (e) { err("Browser ini belum mendukung grafik 3D (WebGL)."); return; }
  const { scene, camera, renderer } = st, world = new THREE.Group(); scene.add(world);
  st.sun.intensity = 1.6;
  const B = Real.rbox, grp = (...k) => { const g = new THREE.Group(); k.forEach((x) => g.add(x)); return g; };
  const put = (m, x = 0, y = 0, z = 0, ry = 0, s) => { m.position.set(x, y, z); m.rotation.y = ry; if (s) m.scale.setScalar(s); return m; };
  const FONT = "Bungee, Fredoka, system-ui, sans-serif";
  const texC = new Map();
  function textSprite(text, color, size = 2) {
    const k = text + color;
    if (!texC.has(k)) {
      if (texC.size > 160) { texC.forEach((t) => t.dispose()); texC.clear(); }
      texC.set(k, Real.canvasTex(512, 160, (g) => {
        let s = 92; g.font = `${s}px ${FONT}`; while (g.measureText(text).width > 460 && s > 24) { s -= 4; g.font = `${s}px ${FONT}`; }
        g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = s * 0.24; g.strokeStyle = "#20150e"; g.strokeText(text, 256, 84); g.fillStyle = color; g.fillText(text, 256, 84);
      }));
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texC.get(k), transparent: true, depthTest: false, toneMapped: false }));
    s.scale.set(size, size * 0.3125, 1); s.renderOrder = 20; return s;
  }
  const sign = (text, bg, fg, w, h, o = {}) => {
    const t = Real.canvasTex(1024, Math.round(1024 * h / w), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.lineWidth = H * 0.04; g.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H - H * 0.14); let s = H * 0.5; g.font = `${s}px ${FONT}`; while (g.measureText(text).width > W * 0.86) { s *= 0.94; g.font = `${s}px ${FONT}`; } g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = fg; g.fillText(text, W / 2, H * 0.53); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), Real.texMat(t, { roughness: 0.6, side: o.one ? THREE.FrontSide : THREE.DoubleSide })); m.castShadow = !o.one; m.receiveShadow = true; return m;
  };

  // ================= aula kantor (skala orang) di sekeliling panggung ring =================
  // Panggung acara di tengah lantai kantor; di sekitarnya karyawan tetap kerja, OB lewat bawa kopi, jam dinding jalan.
  const anims = [], DESK = -1.3;
  let layar, office = null;
  function buildDesk() {
    const F = DESK, R2 = 58, HW = 26, hall = new THREE.Group(); scene.add(hall);
    scene.background = new THREE.Color(0xd9d5ce); scene.fog = new THREE.Fog(0xd9d5ce, 75, 190);
    const tex = (w, h, draw, rep) => { const t = Real.canvasTex(w, h, draw, rep ? { rep } : undefined); return t; };
    // lantai karpet kotak-kotak
    const carpet = tex(512, 512, (g, W) => { g.fillStyle = "#5d6470"; g.fillRect(0, 0, W, W); for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? "rgba(30,34,42,.18)" : "rgba(160,168,180,.12)"; g.fillRect(Math.random() * W, Math.random() * W, 2, 2); } g.strokeStyle = "rgba(20,22,28,.35)"; g.lineWidth = 3; g.strokeRect(0, 0, W, W); g.fillStyle = "rgba(255,255,255,.04)"; g.fillRect(0, 0, W / 2, W / 2); g.fillRect(W / 2, W / 2, W / 2, W / 2); }, 30);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2 * R2, 2 * R2), Real.texMat(carpet, { roughness: 0.95 })); fl.rotation.x = -Math.PI / 2; fl.position.y = F; fl.receiveShadow = true; hall.add(fl);
    // dinding: cat + jendela kaca dengan pemandangan kota siang
    const wallT = tex(2048, 512, (g, W, H) => {
      g.fillStyle = "#e9e4da"; g.fillRect(0, 0, W, H); g.fillStyle = "#cfc6b6"; g.fillRect(0, H - 40, W, 40);
      const y0 = 70, y1 = 330, sky = g.createLinearGradient(0, y0, 0, y1); sky.addColorStop(0, "#8fc1ea"); sky.addColorStop(1, "#d8ecf8"); g.fillStyle = sky; g.fillRect(0, y0, W, y1 - y0);
      for (let k = 0; k < 60; k++) { const bw = 30 + Math.random() * 70, bh = 60 + Math.random() * 190, x = Math.random() * W; g.fillStyle = ["#7f8d9c", "#94a3b1", "#6c7a89", "#a9b5c0"][k % 4]; g.fillRect(x, y1 - bh, bw, bh); g.fillStyle = "rgba(255,255,230,.35)"; for (let yy = y1 - bh + 8; yy < y1 - 6; yy += 12) for (let xx = x + 5; xx < x + bw - 6; xx += 10) if (Math.random() < 0.6) g.fillRect(xx, yy, 5, 6); }
      g.fillStyle = "#3d4148"; for (let x = 0; x <= W; x += 128) g.fillRect(x - 5, y0 - 6, 10, y1 - y0 + 12); g.fillRect(0, y0 - 8, W, 10); g.fillRect(0, y1, W, 10);
      g.fillStyle = "rgba(255,255,255,.55)"; for (let x = 0; x < W; x += 128) for (let yy = y0; yy < y0 + 60; yy += 7) g.fillRect(x + 6, yy, 116, 3);   // tirai setengah turun
    });
    const wm = new THREE.MeshBasicMaterial({ map: wallT, toneMapped: false, color: 0xe8e8e8 });
    [[0, -R2, 0], [-R2, 0, Math.PI / 2], [0, R2, Math.PI], [R2, 0, -Math.PI / 2]].forEach(([x, z, ry]) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(2 * R2, HW), wm); w.position.set(x, F + HW / 2, z); w.rotation.y = ry; hall.add(w); });
    // plafon dengan lampu panel
    const ceil = tex(512, 512, (g, W) => { g.fillStyle = "#f2f0ea"; g.fillRect(0, 0, W, W); g.strokeStyle = "#c9c4b9"; g.lineWidth = 3; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 128, 0); g.lineTo(k * 128, W); g.moveTo(0, k * 128); g.lineTo(W, k * 128); g.stroke(); } g.fillStyle = "#fffdf4"; g.shadowColor = "#fff"; g.shadowBlur = 16; g.fillRect(140, 150, 104, 60); g.fillRect(396, 406, 104, 60); }, 10);
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(2 * R2, 2 * R2), new THREE.MeshBasicMaterial({ map: ceil, toneMapped: false })); cl.rotation.x = Math.PI / 2; cl.position.y = F + HW; hall.add(cl);
    // meja kerja + monitor + kursi; sebagian ada orangnya
    const deskG = new THREE.Group(); hall.add(deskG); const seatsW = [];
    const desk = (x, z, ry) => {
      const d = put(new THREE.Group(), x, F, z, ry); deskG.add(d); const h = 1.2;
      d.add(B(3.0, 0.1, 1.5, 0xd9c8aa, 0, h - 0.05, 0, { t: 2, r: 0.5, b: 0.02 }), B(0.08, 1.15, 1.3, 0x3a3d45, -1.4, 0.58, 0, { m: 0.6, r: 0.4 }), B(0.08, 1.15, 1.3, 0x3a3d45, 1.4, 0.58, 0, { m: 0.6, r: 0.4 }), B(2.8, 0.6, 0.05, 0x4a5060, 0, 0.8, -0.6, { r: 0.7 }), B(3.0, 0.9, 0.06, 0x8d97a6, 0, h + 0.45, -0.75, { t: 1, r: 0.9 }));
      // monitor model asli; keyboard & kursi versi kotak sederhana (meja latar banyak, biar HP tetap lancar)
      const ch = put(new THREE.Group(), rand(-0.2, 0.2), 0, 1.45, rand(-0.3, 0.3)); ch.add(B(0.95, 0.14, 0.9, 0x2d3444, 0, 0.82, 0, { r: 0.8 }), B(0.9, 1.0, 0.12, 0x2d3444, 0, 1.4, 0.45, { r: 0.8 }), B(0.1, 0.7, 0.1, 0x8a8f99, 0, 0.42, 0, { m: 0.7 }), B(0.9, 0.08, 0.12, 0x23262e, 0, 0.06, 0), B(0.12, 0.08, 0.9, 0x23262e, 0, 0.06, 0));
      d.add(put(Real.model("monitor"), -0.3, h, -0.35, 0, 0.95), B(0.9, 0.05, 0.3, 0x2a2c33, -0.3, h + 0.03, 0.15, { r: 0.6 }), B(0.12, 0.04, 0.18, 0x2a2c33, 0.35, h + 0.02, 0.15), ch);
      if (Math.random() < 0.2) d.add(B(0.16, 0.2, 0.16, pick([0xf4f1ea, 0xc8463b, 0x3d6fb6]), 0.95, h + 0.1, 0));
      seatsW.push({ x: x + Math.sin(ry) * 1.25, z: z + Math.cos(ry) * 1.25, face: ry + Math.PI });
    };
    const rowX = (x0, x1, z, ry) => { for (let x = x0; x <= x1; x += 3.2) desk(x, z, ry); };
    const lo = KA.lowGfx();
    for (const z of lo ? [-26] : [-26, -36]) { rowX(-34, -14, z, 0); rowX(-34, -14, z - 3.2, Math.PI); rowX(10, 34, z, 0); rowX(10, 34, z - 3.2, Math.PI); }
    for (const x of lo ? [-26] : [-26, -36]) for (let z = -8; z <= 26; z += 3.2) { desk(x, z, Math.PI / 2); desk(x - 3.2, z, -Math.PI / 2); }
    // pantri, printer, tanaman, papan tulis, jam
    const P2 = (n, x, z, ry, sc) => hall.add(put(Real.model(n), x, F, z, ry || 0, sc));
    hall.add(B(6, 1.2, 1.4, 0xb9ad9a, 40, F + 0.6, -52, { t: 2 })); P2("galon", 37, -52, 0); hall.add(put(Real.model("galon"), 42, F + 1.2, -52, 0));
    P2("printer", 4, -50, 0); P2("printer", -48, 14, Math.PI / 2); P2("papan", -52, -14, Math.PI / 2); P2("apar", -55, 22, Math.PI / 2); P2("kipas", -8, -48, 0.4);
    for (const [x, z] of [[-50, -50], [50, -50], [-50, 40], [-12, -52], [24, -54], [-53, -30]]) P2("palem", x, z, rand(0, 6), 0.5);
    for (const [x, z] of [[-20, -22], [24, -22], [-22, 18]]) P2("tong", x, z, 0);
    const banner = sign("TURNAMEN RING KANTOR · RAPAT AKBAR", "#a3271c", "#fff3da", 26, 2.2, { one: 1 }); banner.position.set(-6, F + HW - 4, -R2 + 0.3); hall.add(banner);
    const ck = document.createElement("canvas"); ck.width = ck.height = 256; const ckt = new THREE.CanvasTexture(ck); ckt.encoding = THREE.sRGBEncoding;
    const clock = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40), new THREE.MeshBasicMaterial({ map: ckt, toneMapped: false })); clock.position.set(-R2 + 0.3, F + 16, 6); clock.rotation.y = Math.PI / 2; hall.add(clock);
    let lastS = -1; anims.push(() => { const d = new Date(), sec = d.getSeconds(); if (sec === lastS) return; lastS = sec; const g = ck.getContext("2d"); g.fillStyle = "#fff"; g.beginPath(); g.arc(128, 128, 124, 0, TAU); g.fill(); g.lineWidth = 10; g.strokeStyle = "#2b2b30"; g.stroke(); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; g.fillStyle = "#2b2b30"; g.fillRect(128 + Math.sin(a) * 100 - 3, 128 - Math.cos(a) * 100 - 8, 6, 16); }
      const hand = (a, L, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = "round"; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * L, 128 - Math.cos(a) * L); g.stroke(); };
      hand((d.getHours() % 12 + d.getMinutes() / 60) / 12 * TAU, 58, 9, "#2b2b30"); hand(d.getMinutes() / 60 * TAU, 86, 6, "#2b2b30"); hand(sec / 60 * TAU, 92, 2, "#c9302c"); ckt.needsUpdate = true; });
    // layar besar (papan skor) di atas rangka
    const q = Math.PI / 4, cv = document.createElement("canvas"); cv.width = 1024; cv.height = 592; const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding;
    const sg = put(new THREE.Group(), -27, F, -27, q); hall.add(sg);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.28 * 18, 0.74 * 18), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: 0xd8d8d8 })); p.position.set(0, 13.5, 0.2); sg.add(p);
    sg.add(B(1.28 * 18 + 0.8, 0.74 * 18 + 0.8, 0.4, 0x15161a, 0, 13.5, -0.05, { r: 0.6 }), B(0.6, 22, 0.6, 0x55595f, -12.2, 11, 0, { m: 0.8, r: 0.4 }), B(0.6, 22, 0.6, 0x55595f, 12.2, 11, 0, { m: 0.8, r: 0.4 }));
    layar = { cv, t, g: cv.getContext("2d"), last: 9, key: "" };
    // panggung acara (alas ring)
    const blob = Real.canvasTex(128, 128, (g) => { const a = g.createRadialGradient(64, 64, 10, 64, 64, 64); a.addColorStop(0, "rgba(10,10,14,.55)"); a.addColorStop(1, "rgba(10,10,14,0)"); g.fillStyle = a; g.fillRect(0, 0, 128, 128); });
    const sh2 = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })); sh2.rotation.x = -Math.PI / 2; sh2.position.y = F + 0.02; hall.add(sh2);
    world.add(B(30.6, 1.3, 30.6, 0x2b2e36, 0, DESK + 0.65 - 0.02, 0, { t: 1, r: 0.7, b: 0.1 }));
    const plate = sign("RING KANTOR", "#b58a3c", "#2b1d0c", 7, 0.8, { one: 1 }); plate.position.set(0, DESK + 0.62, 15.32); world.add(plate); const p2 = plate.clone(); p2.position.set(15.32, DESK + 0.62, 0); p2.rotation.y = Math.PI / 2; world.add(p2);
    // karyawan: sebagian kerja di meja, OB keliling bawa nampan, orang lalu-lalang
    const pool = shuffle(CREW.slice()), ppl = [];
    shuffle(seatsW).slice(0, KA.lowGfx() ? 14 : 30).forEach((w, i) => ppl.push({ c: pool[i % pool.length], x: w.x, y: F - 0.62, z: w.z, face: w.face, kind: "kerja" }));
    const loop = (r, sp, o, sx = 1) => (t2) => { const a = t2 * sp / r + o; return { x: Math.cos(a) * r * sx, z: Math.sin(a) * r, a: Math.atan2(-Math.sin(a) * sx * Math.sign(sp), Math.cos(a) * Math.sign(sp)) }; };
    const line = (x0, z0, x1, z1, sp, o) => (t2) => { const L = Math.hypot(x1 - x0, z1 - z0), u = ((t2 * sp + o) % (2 * L)) / L, k = u < 1 ? u : 2 - u; return { x: x0 + (x1 - x0) * k, z: z0 + (z1 - z0) * k, a: Math.atan2((x1 - x0) * (u < 1 ? 1 : -1), (z1 - z0) * (u < 1 ? 1 : -1)) }; };
    ppl.push({ c: pool[1], x: 0, y: F, z: 0, face: 0, walk: loop(19.5, 1.3, 0), tray: true }, { c: pool[2], x: 0, y: F, z: 0, face: 0, walk: line(-44, -46, 44, -46, 1.6, 10) }, { c: pool[3], x: 0, y: F, z: 0, face: 0, walk: line(-46, 40, -46, -44, 1.4, 30) }, { c: pool[4], x: 0, y: F, z: 0, face: 0, walk: loop(20.5, -1.1, 2.5) });
    // nampan kopi OB
    const tray = grp(B(0.7, 0.05, 0.5, 0x9aa0a8, 0, 0, 0, { m: 0.7, r: 0.3 }), put(Real.model("mug"), -0.15, 0.03, 0, 0, 0.035), put(Real.model("mug"), 0.17, 0.03, 0.05, 1, 0.035)); scene.add(tray);
    anims.push((dt, t0) => { if (!office) { office = new Real.Crowd(scene); office.set(ppl); } office.update(t0, 0, 0, 0); const o = office.p.find((x) => x.tray); if (o) { const a = o.face; tray.position.set(o.x + Math.sin(a) * 0.75 + Math.cos(a) * 0.42, o.y + 1.95, o.z + Math.cos(a) * 0.75 - Math.sin(a) * 0.42); tray.rotation.y = a; } });
    Real.bake(hall); hall.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; } });   // semua meja/kursi/monitor jadi beberapa gambar saja (HP tetap lancar)
    // debu melayang di cahaya lampu
    const n = 60, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) pos.set([rand(-14, 14), rand(1, 14), rand(-14, 14)], i * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); const dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, transparent: true, opacity: 0.35, depthWrite: false })); scene.add(dust); anims.push((dt, t0) => { dust.rotation.y = t0 * 0.02; dust.position.y = Math.sin(t0 * 0.2) * 0.6; });
  }
  // layar monitor raksasa = papan skor
  function drawLayar(dt) {
    const L2 = layar; L2.last += dt; if (L2.last < 0.22) return; L2.last = 0;
    const g = L2.g, W = 1024, H = 592, f = S.f, on = f.length && S.phase !== "done", big = S.bigT > 0 ? S.bigText : "";
    if (S.hackT > 0) { S.hackT -= 0.22; L2.key = ""; g.fillStyle = "#020a04"; g.fillRect(0, 0, W, H); g.font = `22px monospace`; g.textAlign = "left"; for (let i = 0; i < 24; i++) { g.fillStyle = Math.random() < 0.15 ? "#ff4a5a" : "#3cff7a"; g.fillText(Array.from({ length: 70 }, () => "01アカサ<>{}#$"[(Math.random() * 13) | 0]).join(""), 10, 14 + i * 25); } g.textAlign = "center"; g.fillStyle = "#3cff7a"; g.font = `150px ${FONT}`; g.fillText("HACKED", W / 2 + rand(-12, 12), H / 2); L2.t.needsUpdate = true; return; }
    const key = on ? f.map((x) => Math.round(x.hp) + x.state).join() + Math.ceil(S.clock) + big + S.round : "menu" + Math.floor(time * 2) % 2; if (key === L2.key) return; L2.key = key;
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, on ? "#142a5e" : "#3a1410"); bg.addColorStop(1, on ? "#5e1420" : "#c9432a"); g.fillStyle = bg; g.fillRect(0, 0, W, H); g.textAlign = "center"; g.textBaseline = "middle";
    const face = (c, x, y, w) => { const i = Real.faceImg[c.id]; if (i) g.drawImage(i, x - w / 2, y - w * 0.62, w, w * 1.25); };
    if (!on) { g.fillStyle = "#ffcf3f"; g.font = `150px ${FONT}`; g.fillText("RING", W / 2, 190); g.fillText("KANTOR", W / 2, 340); g.fillStyle = "#fff"; g.font = `40px ${FONT}`; if (Math.floor(time * 2) % 2) g.fillText("SIAP-SIAP LEMBUR!", W / 2, 480); }
    else if (big) { g.fillStyle = "#ffcf3f"; let s = 190; g.font = `${s}px ${FONT}`; while (g.measureText(big).width > W * 0.9) { s -= 8; g.font = `${s}px ${FONT}`; } g.fillText(big, W / 2, H / 2); }
    else if (f.length === 2) {
      f.forEach((x, i) => { const cx = i ? W * 0.77 : W * 0.23; face(x.c, cx, 215, 260); g.fillStyle = "#fff"; g.font = `52px ${FONT}`; g.fillText(x.c.name.toUpperCase(), cx, 430, 400); g.fillStyle = "#0006"; g.fillRect(cx - 200, 480, 400, 44); g.fillStyle = x.hp > 50 ? "#5cf08a" : x.hp > 25 ? "#ffcf3f" : "#ff4a5a"; g.fillRect(cx - 200, 480, 4 * x.hp, 44); });
      g.fillStyle = "#ffcf3f"; g.font = `90px ${FONT}`; g.fillText("VS", W / 2, 230); g.fillStyle = "#fff"; g.font = `54px ${FONT}`; g.fillText(String(Math.max(0, Math.ceil(S.clock))), W / 2, 340);
    } else { const n = f.length; f.forEach((x, i) => { const cx = W * (i % 4 + 0.5) / Math.min(4, n), cy = n > 4 ? (i < 4 ? 150 : 430) : 290; g.globalAlpha = isUp(x) ? 1 : 0.25; face(x.c, cx, cy, 170); g.fillStyle = "#0006"; g.fillRect(cx - 80, cy + 112, 160, 18); g.fillStyle = hex(x.color); g.fillRect(cx - 80, cy + 112, 1.6 * x.hp, 18); g.globalAlpha = 1; }); }
    L2.t.needsUpdate = true;
  }

  // ================= arena =================
  const ARENAS = {
    ring:   { name: "Ring Atap Gudang", ic: "🥊", desc: "Ring tinju klasik", half: 4.3, fy: 1.2, edge: "ropes", props: ["keyboard", "kursi", "monitor", "raket", "sapu", "payung"], seatD: 7.8, out: 5.45 },
    gudang: { name: "Gudang Barang Masuk", ic: "🏭", desc: "Tumpukan CPU & printer", half: 7, fy: 0.35, edge: "walls", props: ["cpu", "printer", "monitor", "keyboard", "apar", "kursi", "tong", "kipas"], seatD: 10.4 },
    kolam:  { name: "Rakit di Kolam", ic: "🏊", desc: "Terlempar = kecebur!", half: 5.4, fy: 0.75, edge: "water", props: ["galon", "kursi", "keyboard", "raket", "payung", "kipas"], seatD: 10.8 },
    warung: { name: "Warung Heri", ic: "🍌", desc: "Galon, kursi, gorengan", half: 6, fy: 0.35, edge: "walls", props: ["galon", "kursi", "galon", "keyboard", "raket", "sapu", "tong"], seatD: 9.6 },
    parkir: { name: "Parkiran Ruko", ic: "🚚", desc: "Lompat dari atap mobil box", half: 7, fy: 0.35, edge: "walls", props: ["cpu", "galon", "kursi", "apar", "keyboard", "payung", "tong"], seatD: 10.4 },
    kantor: { name: "Lantai Open Space", ic: "🏢", desc: "Arena paling luas, tembok & kaca", half: 10, fy: 0.35, edge: "walls", props: ["papan", "kipas", "kursi", "monitor", "keyboard", "tong", "galon", "printer", "apar", "sapu", "payung", "cpu"], seatD: 13 },
  };
  let arenaGroup = null, A = ARENAS.ring, seats = [], spots = [], ropes = [];
  const arenaAnims = [];
  const ground = (x, z) => { if (A.tops) for (const t of A.tops) if (x > t.x0 && x < t.x1 && z > t.z0 && z < t.z1) return t.h; const e = A.out || A.half + 0.5; return Math.abs(x) < e && Math.abs(z) < e ? A.fy : A.edge === "water" ? -0.4 : Math.abs(x) < 15 && Math.abs(z) < 15 ? 0 : DESK; };
  // tali ring yang melar kalau ditabrak
  function makeRope(side, h, color) {
    const N = 25, K = 8, L = 5.1, pos = new Float32Array((N) * K * 3), idx = [];
    for (let i = 0; i < N - 1; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + (k + 1) % K; idx.push(a, a + K, b, b, a + K, b + K); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(N * K * 3), 3)); g.setIndex(idx); Real.paint(g, color, { r: 0.45, t: 1 });
    const m = new THREE.Mesh(g, Real.SOLID); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.live = true;
    const r = { m, side, u: 0, x: 0, v: 0, t: 1, hold: 0 };
    r.draw = () => {
      for (let i = 0; i < N; i++) {
        const s = -L + (2 * L * i) / (N - 1), e = 1 - Math.pow(s / L, 2), b = Math.exp(-Math.pow((s - r.u) / 1.5, 2)), out = L + r.x * (0.75 * b + 0.25) * Math.min(1, e * 3), y = A.fy + h - 0.035 * e - Math.abs(r.x) * 0.06 * e;
        for (let k = 0; k < K; k++) { const a = (k / K) * TAU, c = Math.cos(a), n = Math.sin(a), o = (i * K + k) * 3; const px = out + c * 0.06, py = y + n * 0.06; if (side[0]) { pos[o] = side[0] * px; pos[o + 1] = py; pos[o + 2] = s; } else { pos[o] = s; pos[o + 1] = py; pos[o + 2] = side[1] * px; } }
      }
      g.attributes.position.needsUpdate = true; g.computeVertexNormals();
    };
    r.draw(); return r;
  }
  const hitRope = (x, z, amt, y) => { ropes.forEach((r) => { const on = r.side[0] ? Math.sign(x) === r.side[0] && Math.abs(x) > 4.2 : Math.sign(z) === r.side[1] && Math.abs(z) > 4.2; if (on) { r.u = r.side[0] ? z : x; r.x = Math.max(r.x, amt * 0.4); r.v += amt * 6; } }); };
  function buildArena(id) {
    if (arenaGroup) world.remove(arenaGroup);
    arenaAnims.length = 0; ropes = [];
    A = ARENAS[id]; A.id = id; if (id !== "kantor") A.tops = A.obst = A.glass = A.lift = A.solids = null;
    const g = new THREE.Group(); arenaGroup = g; world.add(g); seats = []; spots = [];
    const H = A.half, N = (n, x, y, z, ry, t, s) => { const m = put(Real.model(n, t), x, y, z, ry || 0, s); g.add(m); return m; };
    const floorTex = (draw, rep, size, rough = 0.8, y = A.fy) => { const t = Real.canvasTex(1024, 1024, draw, { rep }); const f = new THREE.Mesh(new THREE.PlaneGeometry(size, size), Real.texMat(t, { roughness: rough })); f.rotation.x = -Math.PI / 2; f.position.y = y + 0.012; f.receiveShadow = true; g.add(f); return f; };
    const speck = (x, W, n, cs, a = 0.1, r = 2) => { for (let i = 0; i < n; i++) { x.globalAlpha = Math.random() * a; x.fillStyle = pick(cs); x.beginPath(); x.arc(Math.random() * W, Math.random() * W, Math.random() * r + 0.5, 0, TAU); x.fill(); } x.globalAlpha = 1; };
    // lantai dasar (beton kantor)
    floorTex((x, W) => { x.fillStyle = id === "kolam" ? "#cbb994" : "#8f8a84"; x.fillRect(0, 0, W, W); speck(x, W, 5000, ["#6d6862", "#b5afa7", "#5a544e"], 0.25, 2.5); x.strokeStyle = "rgba(40,34,30,.35)"; x.lineWidth = 4; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 256, 0); x.lineTo(i * 256, W); x.moveTo(0, i * 256); x.lineTo(W, i * 256); x.stroke(); } }, 2, 30, 0.7, 0);
    if (id === "ring") {
      g.add(B(11.2, A.fy, 11.2, 0x1b1d26, 0, A.fy / 2 - 0.01, 0, { t: 1, r: 0.85, b: 0.12 }));
      const skirt = (txt, bg) => Real.texMat(Real.canvasTex(1024, 112, (x, W, h) => { x.fillStyle = bg; x.fillRect(0, 0, W, h); for (let i = 0; i < 64; i++) { x.fillStyle = `rgba(${i % 2 ? "0,0,0" : "255,255,255"},.06)`; x.fillRect(i * 16, 0, 9, h); } x.font = `60px ${FONT}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#fff3da"; x.fillText(txt, W / 2, h / 2 + 4); }), { roughness: 0.85 });
      [[0, 5.62, 0, "★ RING KANTOR ★ LEMBUR SAMPAI JATUH ★", "#a3271c"], [5.62, 0, Math.PI / 2, "★ PULANG JAM 5 ★ KO JAM 4 ★", "#1d3f94"]].forEach(([x, z, ry, t, c]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(11, A.fy - 0.12), skirt(t, c)); m.position.set(x, A.fy / 2 - 0.03, z); m.rotation.y = ry; m.receiveShadow = true; g.add(m); });
      floorTex((x, W) => {
        x.fillStyle = "#dcd3c0"; x.fillRect(0, 0, W, W); speck(x, W, 9000, ["#b9ad95", "#fff8e8", "#8d7f68"], 0.22, 2);
        x.strokeStyle = "#a3271c"; x.lineWidth = 26; x.strokeRect(46, 46, W - 92, W - 92); x.strokeStyle = "#1d3f94"; x.lineWidth = 9; x.strokeRect(80, 80, W - 160, W - 160);
        x.save(); x.translate(W / 2, W / 2); x.rotate(Math.PI / 4); x.textAlign = "center"; x.textBaseline = "middle"; x.globalAlpha = 0.85; x.fillStyle = "#a3271c"; x.beginPath(); x.arc(0, 0, 215, 0, TAU); x.fill(); x.fillStyle = "#dcd3c0"; x.beginPath(); x.arc(0, 0, 192, 0, TAU); x.fill(); x.fillStyle = "#a3271c"; x.font = `84px ${FONT}`; x.fillText("RING", 0, -44); x.fillStyle = "#1d3f94"; x.font = `62px ${FONT}`; x.fillText("KANTOR", 0, 42); x.restore();
        for (let i = 0; i < 26; i++) { x.globalAlpha = 0.07; x.strokeStyle = "#3a2c1c"; x.lineWidth = rand(4, 14); x.beginPath(); const a = rand(0, W), b = rand(0, W); x.moveTo(a, b); x.quadraticCurveTo(a + rand(-90, 90), b + rand(-90, 90), a + rand(-160, 160), b + rand(-160, 160)); x.stroke(); }
      }, 1, 10.9, 0.9);
      [[-1, -1, 0x2456c9], [1, 1, 0xc9302c], [1, -1, 0xe9e6df], [-1, 1, 0xe9e6df]].forEach(([sx, sz, c]) => {
        const ry = sx < 0 ? (sz < 0 ? 0 : Math.PI / 2) : sz < 0 ? -Math.PI / 2 : Math.PI; N("tiang", sx * 5.3, A.fy - 0.02, sz * 5.3, ry, { tint: c === 0xe9e6df ? 0x8f949c : c });
        [0.75, 1.45, 2.15].forEach((h) => { const p = N("bantalan", sx * 5.02, A.fy + h, sz * 5.02, Math.PI / 4 * (sx * sz > 0 ? 1 : -1), { tint: c }, 1.05); p.rotation.y = Math.atan2(-sx, -sz); });
        spots.push({ x: sx * 4.6, z: sz * 4.6, h: 2.2, name: "tiang ring" });
      });
      [[0.75, 0xc9302c], [1.45, 0xeeeae0], [2.15, 0x2456c9]].forEach(([h, c]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach((s) => { const r = makeRope(s, h, c); ropes.push(r); g.add(r.m); }));
      arenaAnims.push((dt) => ropes.forEach((r) => { if (Math.abs(r.x) + Math.abs(r.v) < 0.004) return; const n = 2; for (let i = 0; i < n; i++) { r.v += (-420 * r.x - 9 * r.v) * dt / n; r.x = clamp(r.x + r.v * dt / n, -0.5, 1.1); } r.draw(); }));
      N("bangku", -6.6, 0, -6.6, 0, { tint: 0x2456c9 }); N("bangku", 6.7, 0, 6.7, 0, { tint: 0xc9302c }); g.add(B(2.4, 1.3, 1.0, 0x6b4024, 7.4, 0.65, -0.5, { t: 2 })); N("bel", 7.4, 1.3, -0.1, Math.PI / 2); N("laptop", 7.3, 1.3, -1.1, Math.PI / 2, null, 0.7);
      g.add(B(1.3, 0.4, 1.4, 0x3a3d45, 4.2, 0.2, 6.5, { r: 0.4, m: 0.6, t: 4 }), B(1.3, 0.8, 0.7, 0x3a3d45, 4.2, 0.4, 6.1, { r: 0.4, m: 0.6, t: 4 }));
    } else if (id === "gudang") {
      g.add(B(2 * H + 1, A.fy, 2 * H + 1, 0x77726a, 0, A.fy / 2 - 0.01, 0, { b: 0.06, r: 0.8 }));
      floorTex((x, W) => { x.fillStyle = "#a8a39a"; x.fillRect(0, 0, W, W); speck(x, W, 9000, ["#7d786f", "#c9c4ba", "#5f5a52"], 0.22, 3); x.strokeStyle = "#e0a81c"; x.lineWidth = 16; x.strokeRect(60, 60, W - 120, W - 120); for (let i = 0; i < 20; i++) { x.globalAlpha = 0.1; x.strokeStyle = "#1a1a1a"; x.lineWidth = 12; x.beginPath(); const a = rand(0, W), b = rand(0, W); x.moveTo(a, b); x.bezierCurveTo(a + 100, b + rand(-60, 60), a + 180, b, a + rand(140, 330), b + rand(-90, 90)); x.stroke(); } }, 1, 2 * H + 0.9, 0.55);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => { const x = sx * (H - 0.6), z = sz * (H - 0.6); N("tumpuk", x, A.fy, z, rand(-0.2, 0.2)); spots.push({ x, z, h: 1.6, name: "tumpukan kardus" }); });
      N("rak", 0, A.fy, -(H + 1.5), 0); const s1 = sign("BARANG MASUK", "#f2c230", "#1d1a14", 5, 1.1); s1.position.set(0, A.fy + 5.4, -(H + 1.5)); g.add(s1);
      N("forklift", H + 2.4, 0, 2, -Math.PI / 2); N("kerucut", H + 1, 0, -2.4); N("kardus", H + 2, 0, -4.4, 0.3, null, 1.3);
    } else if (id === "kolam") {
      const wt = Real.canvasTex(512, 512, (x, W) => { x.fillStyle = "#1f8fc4"; x.fillRect(0, 0, W, W); x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 3; for (let i = 0; i < 70; i++) { x.globalAlpha = rand(0.1, 0.6); x.beginPath(); const a = rand(0, W), b = rand(0, W); x.ellipse(a, b, rand(14, 60), rand(8, 30), rand(0, 3), 0, TAU); x.stroke(); } }, { rep: 4 });
      const water = new THREE.Mesh(new THREE.PlaneGeometry(22, 22, 40, 40), new THREE.MeshStandardMaterial({ map: wt, color: 0x9fdcf2, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.94, envMapIntensity: 1.3 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.32; water.receiveShadow = true; g.add(water);
      const wp = water.geometry.attributes.position; arenaAnims.push((dt, t) => { for (let i = 0; i < wp.count; i++) { const x = wp.getX(i), y = wp.getY(i); wp.setZ(i, Math.sin(x * 1.1 + t * 1.5) * 0.05 + Math.sin(y * 1.5 + t * 1.1) * 0.05); } wp.needsUpdate = true; water.geometry.computeVertexNormals(); wt.offset.set(Math.sin(t * 0.1) * 0.1, t * 0.012); });
      [[0, 11.5, 24, 1], [0, -11.5, 24, 1], [11.5, 0, 1, 22], [-11.5, 0, 1, 22]].forEach(([x, z, w, d]) => g.add(B(w, 0.6, d, 0xe8e2d4, x, 0.3, z, { r: 0.5, b: 0.12 })));
      const raft = new THREE.Group(), n = 9, wPl = (2 * H + 0.9) / n; for (let i = 0; i < n; i++) raft.add(B(2 * H + 0.9, 0.3, wPl - 0.05, i % 2 ? 0xa06a3c : 0xb57c48, 0, A.fy - 0.15, -H - 0.45 + (i + 0.5) * wPl, { t: 2, b: 0.05 })); [-1, 1].forEach((s) => { for (let k = 0; k < 4; k++) { const b = Real.cyl(0.4, 2.2, 0x2f6fc4, s * (H - 1), 0.28, -4 + k * 2.6, { r: 0.35 }); b.rotation.x = Math.PI / 2; raft.add(b); } }); g.add(raft);
      const duck = N("bebek", 7.6, 0.1, 6, 0); duck.userData.live = true; arenaAnims.push((dt, t) => { duck.position.y = 0.05 + Math.sin(t * 2) * 0.08; duck.rotation.set(Math.sin(t * 1.4) * 0.06, t * 0.3, 0); });
      spots.push({ x: -(H - 0.5), z: -(H - 0.5), h: 1.45, name: "krat galon" }); N("krat", -(H - 0.5), A.fy, -(H - 0.5), 0.1); N("palem", 13, 0, -12.6, 0.6); N("palem", -12.9, 0, 13, 2.1, null, 0.9);
    } else if (id === "warung") {
      g.add(B(2 * H + 1, A.fy, 2 * H + 1, 0x8f7050, 0, A.fy / 2 - 0.01, 0, { b: 0.06 }));
      floorTex((x, W) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? "#c99f6c" : "#b3572f"; x.fillRect(i * 128, j * 128, 128, 128); x.strokeStyle = "rgba(60,30,14,.55)"; x.lineWidth = 5; x.strokeRect(i * 128, j * 128, 128, 128); x.fillStyle = "rgba(255,235,200,.12)"; x.beginPath(); x.arc(i * 128 + 64, j * 128 + 64, 34, 0, TAU); x.fill(); } speck(x, W, 7000, ["#4a2a14", "#e8c79a"], 0.2, 2.5); }, 1, 2 * H + 0.9, 0.5);
      N("warung", 0, 0, -(H + 1.9), 0); const s1 = sign("WARUNG HERI", "#f2c230", "#8f1f16", 5.4, 1.2); s1.position.set(0, 5.1, -(H + 0.6)); g.add(s1);
      [[-(H - 1.2), H - 1.2], [H - 1.2, -(H - 1.4)]].forEach(([x, z]) => { N("meja", x, A.fy, z, 0.1); spots.push({ x, z, h: 1.25, name: "meja warung" }); });
      for (let k = 0; k < 4; k++) N("galon", H + 1.5, 0, -3 + k * 1.1, k); N("kursi", H + 2.4, 0, 3, -1.2);
    } else if (id === "kantor") {
      A.tops = []; A.obst = []; A.glass = []; A.wallsV = []; A.lift = null;
      g.add(B(2 * H + 1, A.fy, 2 * H + 1, 0x4c5260, 0, A.fy / 2 - 0.01, 0, { b: 0.06 }));
      floorTex((x, W) => { x.fillStyle = "#6f7787"; x.fillRect(0, 0, W, W); for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) { x.fillStyle = (i + j) % 2 ? "#6a7282" : "#737b8b"; x.fillRect(i * 102.4, j * 102.4, 102.4, 102.4); for (let k = 0; k < 14; k++) { x.fillStyle = "rgba(255,255,255,.04)"; (i + j) % 2 ? x.fillRect(i * 102.4 + k * 7.3, j * 102.4, 3, 102.4) : x.fillRect(i * 102.4, j * 102.4 + k * 7.3, 102.4, 3); } } speck(x, W, 9000, ["#59606e", "#8d95a4"], 0.25, 1.6); x.fillStyle = "rgba(240,200,60,.55)"; x.fillRect(0, 498, W, 28); }, 1, 2 * H + 0.9, 0.95);
      const WC = 0xe9e4da, e = H + 3.6, w2 = H + 0.65;
      // lantai ruangan di luar arena + tembok jauh (−z, −x) dengan jendela, poster, lift
      g.add(B(2 * e, 0.06, 2 * e, 0x555c6a, -1.4, 0.03, -1.4, { r: 0.95, t: 1 }));
      g.add(B(2 * e + 0.4, 4.6, 0.3, WC, -1.4 + 0.2, 2.3, -e, { r: 0.85, b: 0.03 }), B(0.3, 4.6, 2 * e + 0.4, WC, -e, 2.3, -1.4 + 0.2, { r: 0.85, b: 0.03 }), B(2 * e, 0.22, 0.34, 0x3a3d45, -1.4, 0.11, -e + 0.02, { r: 0.6 }), B(0.34, 0.22, 2 * e, 0x3a3d45, -e + 0.02, 0.11, -1.4, { r: 0.6 }));
      for (let k = -2; k <= 2; k++) { const z = k * 4.2; g.add(B(0.12, 2.3, 2.8, 0x1c2a3c, -e + 0.18, 2.6, z, { r: 0.05, m: 0.3 }), B(0.16, 0.1, 3.0, 0x9aa0a8, -e + 0.2, 1.42, z, { m: 0.8, r: 0.3 }), B(0.16, 0.1, 3.0, 0x9aa0a8, -e + 0.2, 3.78, z, { m: 0.8, r: 0.3 }), B(0.16, 2.4, 0.1, 0x9aa0a8, -e + 0.2, 2.6, z, { m: 0.8, r: 0.3 })); }
      [["DILARANG TARUNG DI KANTOR", "#fff6df", "#a3271c", -7.5, 6, 1.1], ["TARGET Q4: MENANG", "#bfe3ff", "#1d3f94", -1.2, 4.2, 1.0], ["RAPAT JAM 9 (WAJIB)", "#ffe9a8", "#3a2c1c", 9.0, 4.2, 0.9]].forEach(([t, bg, fg, x, w, h]) => { const m = sign(t, bg, fg, w, h); m.position.set(x, 3.2, -e + 0.17); g.add(m); });
      const LX = 3.4; g.add(B(2.8, 3.3, 0.2, 0x8b9098, LX, 1.65, -e + 0.2, { m: 0.9, r: 0.3 }), B(2.3, 2.9, 0.1, 0x161a20, LX, 1.45, -e + 0.25, { r: 0.6 }));
      const dL = B(1.12, 2.86, 0.08, 0xb9bec6, LX - 0.57, 1.45, -e + 0.33, { m: 0.95, r: 0.22 }), dR = B(1.12, 2.86, 0.08, 0xb9bec6, LX + 0.57, 1.45, -e + 0.33, { m: 0.95, r: 0.22 }); dL.userData.live = dR.userData.live = true; g.add(dL, dR);
      const ls = sign("LIFT ▲ 7", "#17181c", "#ff8a3a", 1.4, 0.4); ls.position.set(LX, 3.45, -e + 0.32); g.add(ls); A.lift = { x: LX, z: -e + 0.6, dL, dR, open: 0, want: 0 };
      arenaAnims.push((dt) => { const L3 = A.lift; if (!L3) return; L3.open += clamp(L3.want - L3.open, -dt * 1.4, dt * 1.4); dL.position.x = LX - 0.57 - L3.open * 1.05; dR.position.x = LX + 0.57 + L3.open * 1.05; });
      // tembok sekat depan (+x, +z): tempat badan dihantam
      [[1, 0], [0, 1]].forEach(([sx, sz]) => { g.add(B(sx ? 0.3 : 2 * H + 1.6, 1.75, sz ? 0.3 : 2 * H + 1.6, 0xd9d4ca, sx ? w2 + 0.15 : 0, A.fy + 0.875, sz ? w2 + 0.15 : 0, { r: 0.8, b: 0.03 }), B(sx ? 0.4 : 2 * H + 1.7, 0.08, sz ? 0.4 : 2 * H + 1.7, 0x8b9098, sx ? w2 + 0.15 : 0, A.fy + 1.79, sz ? w2 + 0.15 : 0, { m: 0.7, r: 0.3 }), B(sx ? 0.32 : 2 * H + 1.6, 0.18, sz ? 0.32 : 2 * H + 1.6, 0x3a3d45, sx ? w2 + 0.14 : 0, A.fy + 0.09, sz ? w2 + 0.14 : 0, { r: 0.6 })); });
      // pagar kaca belakang (−x, −z) — bisa pecah, penonton di baliknya
      for (let k = 0; k < 8; k++) [[-1, 0], [0, -1]].forEach(([sx, sz]) => { const o = -H + 1.25 + k * 2.5, x = sx ? -(H + 0.45) : o, z = sz ? -(H + 0.45) : o, w = sx ? 0.06 : 2.44, d = sx ? 2.44 : 0.06; const pane = new THREE.Mesh(Real.paint(new THREE.BoxGeometry(w, 1.25, d), 0xd6eef6, { r: 0.04 }), Real.GLASS); pane.position.set(x, A.fy + 0.68, z); pane.userData.live = true; g.add(pane); g.add(B(sx ? 0.1 : 2.5, 0.08, sz ? 0.1 : 2.5, 0xc4c8cf, x, A.fy + 1.34, z, { m: 0.9, r: 0.25 }), B(0.08, 1.34, 0.08, 0xc4c8cf, x + (sx ? 0 : 1.25), A.fy + 0.67, z + (sz ? 0 : 1.25), { m: 0.9, r: 0.25 })); A.glass.push({ m: pane, x0: sx ? x : o - 1.25, x1: sx ? x : o + 1.25, z0: sz ? z : o - 1.25, z1: sz ? z : o + 1.25, edge: 1, broken: 0 }); });
      // sekat kaca kubikel di tengah — badan yang terlempar bisa menembusnya
      [[-4.6, -0.6, 1.6, 1.6], [3.8, 3.8, -5.4, -1.8]].forEach(([x0, x1, z0, z1]) => { const ax = z0 === z1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L3 = ax ? x1 - x0 : z1 - z0; const pane = new THREE.Mesh(Real.paint(new THREE.BoxGeometry(ax ? L3 : 0.05, 1.9, ax ? 0.05 : L3), 0xd6eef6, { r: 0.04 }), Real.GLASS); pane.position.set(cx, A.fy + 1.08, cz); pane.userData.live = true; g.add(pane); const fr = B(ax ? L3 + 0.1 : 0.12, 0.12, ax ? 0.12 : L3 + 0.1, 0x9aa0a8, cx, A.fy + 0.08, cz, { m: 0.8, r: 0.3 }), top = B(ax ? L3 + 0.1 : 0.1, 0.07, ax ? 0.1 : L3 + 0.1, 0x9aa0a8, cx, A.fy + 2.05, cz, { m: 0.8, r: 0.3 }); top.userData.live = true; g.add(fr, top); [0, 1].forEach((k) => g.add(B(0.1, 2.05, 0.1, 0x9aa0a8, ax ? (k ? x1 : x0) : cx, A.fy + 1.02, ax ? cz : (k ? z1 : z0), { m: 0.8, r: 0.3 }))); A.glass.push({ m: pane, top, x0, x1, z0, z1, broken: 0 }); });
      // meja kerja: pijakan untuk loncat, juga tempat badan mendarat
      [[-6.6, -6.4, 0.2], [6.2, 6.4, -0.1], [-6.6, 5.8, 0.1]].forEach(([x, z, ry]) => {
        const h = A.fy + 1.2; g.add(B(3.0, 0.1, 1.5, 0xd9c8aa, x, h - 0.05, z, { t: 2, r: 0.5, b: 0.02 }), B(0.08, 1.15, 1.3, 0x3a3d45, x - 1.4, A.fy + 0.58, z, { m: 0.6, r: 0.4 }), B(0.08, 1.15, 1.3, 0x3a3d45, x + 1.4, A.fy + 0.58, z, { m: 0.6, r: 0.4 }), B(2.8, 0.5, 0.05, 0x4a5060, x, A.fy + 0.85, z - 0.6, { r: 0.7 }));
        N("monitor", x - 0.6, h, z - 0.3, 0.1, null, 0.95); N("mug", x + 0.9, h, z, 0, null, 0.06); N("kursi", x + 0.4, A.fy, z + 1.5, Math.PI + 0.3);
        A.tops.push({ x0: x - 1.5, x1: x + 1.5, z0: z - 0.75, z1: z + 0.75, h }); A.obst.push({ x0: x - 1.6, x1: x + 1.6, z0: z - 0.85, z1: z + 0.85 }); spots.push({ x, z, h: 1.2, name: "meja kerja" });
      });
      g.add(B(0.6, 1.0, 0.6, 0x3a3d45, -e + 0.8, A.fy + 0.5, 8.4, { r: 0.5 })); N("galon", -e + 0.8, A.fy + 1.0, 8.4, 0); N("rak", -e + 1.2, A.fy, -3.4, Math.PI / 2, null, 0.8); N("palem", 9.0, A.fy, -9.0, 0.4, null, 0.42); N("palem", -9.1, A.fy, -9.2, 1.4, null, 0.42);
    } else {
      g.add(B(2 * H + 1, A.fy, 2 * H + 1, 0x5f5e5c, 0, A.fy / 2 - 0.01, 0, { b: 0.06 }));
      floorTex((x, W) => { x.fillStyle = "#6f6e6b"; x.fillRect(0, 0, W, W); speck(x, W, 16000, ["#4a4947", "#8f8e8a", "#3a3937"], 0.35, 2.4); x.fillStyle = "#e9e6dd"; for (let k = 0; k < 6; k++) x.fillRect(90 + k * 168, 70, 12, 270); x.fillRect(90, 60, 852, 12); x.font = `90px ${FONT}`; x.globalAlpha = 0.8; x.fillText("P", 480, 620); }, 1, 2 * H + 0.9, 0.9);
      N("truk", -(H - 1.6), A.fy, -(H - 2.9), 0);
      { const tx = -(H - 1.6), tz = -(H - 2.9), r = { x0: tx - 1.5, x1: tx + 1.5, z0: tz - 3.15, z1: tz + 3.25 }; A.obst = [Object.assign({ pad: 0.38 }, r)]; A.solids = [Object.assign({ h: A.fy + 3.45 }, r)]; A.tops = [Object.assign({ h: A.fy + 3.45 }, r)]; } /* mobil box padat: tidak bisa ditembus */ spots.push({ x: -(H - 1.6), z: -(H - 1.9), h: 3.45, name: "atap mobil box" }); N("mobil", H + 2.6, 0, 3, 0, { tint: 0x8c1f1a }); N("mobil", -2.2, 0, -(H + 2.4), Math.PI / 2, { tint: 0x9aa3ad }); for (let k = 0; k < 3; k++) N("kerucut", H - 0.3, A.fy, -2.4 + k * 1.6);
    }
    const D = A.seatD;
    [[0, -1], [-1, 0]].forEach(([sx, sz]) => {
      if (id === "gudang" && sx === 0 || id === "warung" && sx === 0 || id === "kantor") return;
      for (let row = 0; row < 3; row++) {
        const d = D + row * 1.7, h = 0.4 + row * 0.8, al = sx === 0, len = 2 * D - 1; if (d > 14.6) continue;
        g.add(B(al ? len : 1.62, 0.16, al ? 1.62 : len, 0x8a5a34, sx * d, h - 0.08, sz * d, { t: 2, b: 0.04 })); for (let k = -2; k <= 2; k++) g.add(B(al ? 0.12 : 1.4, h - 0.16, al ? 1.4 : 0.12, 0x3a3d45, sx * d + (al ? k * len / 4.2 : 0), (h - 0.16) / 2, sz * d + (al ? 0 : k * len / 4.2), { r: 0.5, b: 0.02 }));
        const n = Math.floor(len / 1.25); for (let k = 0; k < n; k++) { const o = -len / 2 + 0.7 + k * 1.25 + rand(-0.1, 0.1); seats.push({ x: sx * d + (al ? o : rand(-0.1, 0.1)), y: h, z: sz * d + (al ? rand(-0.1, 0.1) : o), face: Math.atan2(-sx, -sz) }); }
      }
    });
    if (id === "kantor") [[-1, 0], [0, -1]].forEach(([sx, sz]) => { for (let r = 0; r < 2; r++) for (let k = 0; k < 12; k++) { const o = -H + 0.6 + k * 1.7 + r * 0.85, d = -(H + 1.4 + r * 1.15); if (sz && Math.abs(o - 3.4) < 1.6) continue; seats.push({ x: sx ? d : o, y: r * 0.4, z: sz ? d : o, face: sx ? Math.PI / 2 : 0 }); } g.add(B(sx ? 1.2 : 2 * H, 0.4, sz ? 1.2 : 2 * H, 0x3a3d45, sx ? -(H + 2.55) : 0, 0.2, sz ? -(H + 2.55) : 0, { r: 0.6 })); });
    if (id === "gudang" || id === "warung" || id === "parkir") for (let k = 0; k < 7; k++) seats.push({ x: -H + 1.5 + k * 2, y: 0, z: -(H + 1.6 + (k % 2) * 0.6), face: 0, front: 1 });
    Real.bake(g);
    // papan tulisan penonton
    ["GAS TERUS!", "PULANG JAM 5!", "JANGAN MUKA!", "BOS DATANG!", "HANTAM PRINTER!"].forEach((t, i) => { const s = seats.filter((q) => !q.front)[(i * 11 + 4) % Math.max(1, seats.length)]; if (!s) return; const m = sign(t, ["#fff6df", "#ffd23f", "#f7b5c6", "#bfe3ff", "#d8f2c0"][i], "#8f1f16", 1.7, 0.62); const p = grp(m, Real.cyl(0.025, 1.1, 0x9a6236, 0, -0.75, -0.02, { t: 2 })); p.position.set(s.x, s.y + 3.75, s.z); p.rotation.y = s.face; g.add(p); arenaAnims.push((dt, tt) => { p.rotation.z = Math.sin(tt * (3 + S.hype * 5) + i) * 0.13; p.position.y = s.y + 3.75 + Math.abs(Math.sin(tt * 6 + i)) * S.hype * 0.4; }); });
  }

  // ================= barang =================
  /* cara pegang. q/off: memutar model supaya sumbu +Y = ujung pemukul & titik 0 = genggaman.
     style: pentung (diayun dua tangan), berat (diangkat di atas kepala). hp: tahan berapa kali hantam */
  const WEAP = {
    keyboard:  { style: "pentung", rot: [0, 0, Math.PI / 2], off: [0.05, 0.66, 0], g: [[0, -0.02, 0.03], [0, 0.2, 0.03]], len: 1.45, hp: 2, snd: "tuts" },
    monitor:   { style: "pentung", rot: [0, 0, 0], off: [0, -0.1, 0.09], g: [[0, 0.02, 0], [0, 0.26, 0]], len: 1.15, hp: 2, snd: "kaca" },
    kursi:     { style: "pentung", rot: [Math.PI, 0, 0], off: [0, 1.35, -0.4], g: [[-0.36, 0.02, 0], [0.36, 0.02, 0]], len: 1.3, hp: 3, snd: "besi" },
    palu:      { style: "pentung", rot: [0, 0, 0], off: [0, -0.15, 0], g: [[0, 0, 0], [0, 0.42, 0]], len: 1.35, hp: 3, snd: "besi" },
    kentongan: { style: "pentung", rot: [0, 0, 0], off: [0, -0.12, 0], g: [[0, 0, 0], [0, 0.26, 0]], len: 1.35, hp: 3, snd: "kayu" },
    stempel:   { style: "pentung", rot: [Math.PI, 0, 0], off: [0, 1.25, 0], g: [[0, 0.02, 0], [0, 0.3, 0]], len: 1.2, hp: 3, snd: "kayu" },
    apar:      { style: "pentung", rot: [Math.PI, 0, 0], off: [0, 1.22, 0], g: [[0, 0.02, 0], [0, 0.3, 0.05]], len: 1.2, hp: 3, snd: "besi" },
    raket:     { style: "satu", rot: [0, 0, 0], off: [0, -0.2, 0], g: [null, [0, 0, 0]], len: 1.2, hp: 3, snd: "setrum" },
    cpu:       { style: "berat", rot: [0, 0, 0], off: [0, -0.56, 0], g: [[-0.33, 0, 0.05], [0.33, 0, 0.05]], len: 0.6, hp: 2, snd: "besi" },
    printer:   { style: "berat", rot: [0, 0, 0], off: [0, -0.32, 0], g: [[-0.6, -0.05, 0.05], [0.6, -0.05, 0.05]], len: 0.5, hp: 2, snd: "plastik" },
    galon:     { style: "berat", rot: [0, 0, 0], off: [0, -0.6, 0], g: [[-0.44, 0, 0], [0.44, 0, 0]], len: 0.6, hp: 2, snd: "air" },
    sapu:      { style: "pentung", rot: [0, 0, 0], off: [0, -0.12, 0], g: [[0, 0, 0], [0, 0.45, 0]], len: 2.0, hp: 3, snd: "kayu" },
    payung:    { style: "satu", rot: [0, 0, 0], off: [0, -0.18, 0], g: [null, [0, 0, 0]], len: 1.3, hp: 2, snd: "plastik" },
    tong:      { style: "berat", rot: [0, 0, 0], off: [0, -0.5, 0], g: [[-0.43, 0.28, 0], [0.43, 0.28, 0]], len: 0.6, hp: 2, snd: "besi" },
    papan:     { style: "pentung", rot: [0, 0, 0], off: [0, -0.06, 0], g: [[-0.32, 0, 0.03], [0.32, 0, 0.03]], len: 1.0, hp: 2, snd: "plastik" },
    kipas:     { style: "pentung", rot: [0, 0, 0], off: [0, -0.42, 0], g: [[0, 0, 0], [0, 0.3, 0]], len: 1.6, hp: 2, snd: "besi" },
  };
  const RUSAK = { keyboard: "keyboard2", monitor: "monitor2", cpu: "cpu2", printer: "printer2", galon: "galon2" };
  Object.values(WEAP).forEach((w) => { w.M = new THREE.Matrix4().compose(new V3(...w.off), new Q4().setFromEuler(new THREE.Euler(...w.rot)), new V3(1, 1, 1)); w.MI = w.M.clone().invert(); });
  let bodies, bits, crowd;
  const propMesh = (k) => Real.model(k);
  function spawnProp(kind, x, z, fromSky) {
    const mesh = propMesh(kind); mesh.position.set(x, A.fy + (fromSky ? 11 : 0.02), z); mesh.rotation.y = rand(0, TAU);
    const p = { kind, mesh, x, z, holder: null, claim: null, alive: true, hp: WEAP[kind].hp, body: null };
    p.body = bodies.add(mesh, { v: new V3(0, fromSky ? -2 : 0, 0), w: fromSky ? new V3(rand(-4, 4), rand(-4, 4), rand(-4, 4)) : null, mass: 3 }); p.body.prop = p; S.props.push(p); return p;
  }
  const J = (name, x, y, z, v, o = {}) => { const m = Real.model(name, o.tint, o.s); m.position.set(x, y, z); m.quaternion.setFromEuler(new THREE.Euler(rand(-3, 3), rand(-3, 3), rand(-3, 3))); if (o.q) m.quaternion.copy(o.q); bodies.add(m, { v: v.clone().add(new V3(rand(-1.6, 1.6), rand(0.5, 3), rand(-1.6, 1.6))), w: new V3(rand(-9, 9), rand(-9, 9), rand(-9, 9)), life: o.life || 9, junk: 1 }); };
  // serpihan tiap kena hantam. v = arah lempar; hancur = barang habis
  function debris(kind, P, v, hancur) {
    const { x, y, z } = P, n = hancur ? 1 : 0.4, c = (k) => Math.round(k * n);
    const F = (t, k, o) => bits.put(t, x, y, z, c(k), Object.assign({ dir: v, push: 1, r: 0.25, speed: 3.2 }, o));
    if (kind === "keyboard") { F("tuts", 64, { r: 0.4, ry: 0.2, speed: 3.6, up: 1.5, life: 9, color: ["#f3f1ea", "#f3f1ea", "#9aa0aa", "#ff6a55"] }); if (hancur) { J("kb_l", x, y, z, v); J("kb_r", x, y, z, v); } }
    else if (kind === "monitor") { F("kaca", 60, { speed: 3.6, life: 6, size: 1.1 }); F("percik", 22, { speed: 5, life: 0.5 }); if (hancur) { J("monitor2", x, y, z, v); F("serpih", 16, { color: "#22242a", life: 7 }); } }
    else if (kind === "printer") { F("kertas", 34, { speed: 3.2, up: 2.4, life: 9 }); F("serpih", 22, { color: ["#eef0f2", "#c9ccd2"], life: 7 }); F("debu", 10, { color: "#2a2a30", size: 1.6, life: 1.1, speed: 1.6 }); if (hancur) { J("printer2", x, y, z, v); J("lid", x, y, z, v); J("toner", x, y, z, v); } }
    else if (kind === "cpu") { F("percik", 36, { speed: 6, life: 0.6 }); F("serpih", 20, { color: ["#1f7a4a", "#22242a", "#d8a93a"], life: 7 }); if (hancur) { J("cpu2", x, y, z, v); J("panel", x, y, z, v); J("fan_pc", x, y, z, v); J("ram", x, y, z, v); J("ram", x, y, z, v); } }
    else if (kind === "kursi") { F("serpih", 18, { color: ["#2f3d58", "#22242a"], life: 7 }); F("percik", 10, { speed: 4, life: 0.35 }); if (hancur) { J("kursi_kaki", x, y, z, v); J("kursi_duduk", x, y, z, v); J("kursi_sandar", x, y, z, v); } }
    else if (kind === "galon") { F("air", 120, { speed: 4.6, up: 1.5, size: 1.5, life: 2, r: 0.35 }); if (hancur) J("galon2", x, y, z, v); }
    else if (kind === "raket") { F("percik", 44, { speed: 5, life: 0.5, color: "#9fd8ff" }); if (hancur) J("raket", x, y, z, v); }
    else if (kind === "apar") { F("debu", 40, { color: "#ffffff", size: 3, life: 1.6, speed: 3 }); if (hancur) J("apar", x, y, z, v, { life: 6 }); }
    else if (kind === "sapu") { F("serpih", 30, { color: ["#3a2a1c", "#5a4026"], size: 0.7, len: 3, life: 7 }); if (hancur) J("gagang", x, y, z, v); }
    else if (kind === "payung") { F("serpih", 16, { color: ["#2c3b8f", "#c4c8cf"], life: 6 }); if (hancur) J("payung", x, y, z, v, { life: 5 }); }
    else if (kind === "tong") { F("kertas", 26, { speed: 3, up: 2.4, life: 8 }); F("serpih", 30, { color: ["#f2d23a", "#8a5a22", "#e8e2d4", "#2f8f5b", "#c9ccd2"], life: 7, size: 1.1 }); F("debu", 8, { color: "#7a6a50", size: 1.6, life: 1 }); if (hancur) J("tong", x, y, z, v, { life: 6 }); }
    else if (kind === "papan") { F("serpih", 24, { color: ["#f7f8f4", "#aeb4bb"], life: 7, size: 1.2 }); F("kertas", 6, { up: 2, life: 6 }); }
    else if (kind === "kipas") { F("serpih", 22, { color: ["#6fb4e8", "#f2f2ee", "#dfe2e6"], life: 7, size: 1 }); F("percik", 18, { speed: 4.5, life: 0.4 }); if (hancur) J("kipas", x, y, z, v, { life: 6 }); }
    else if (kind === "kardus") { F("serpih", 26, { color: ["#c2905a", "#a67544"], size: 1.5, life: 7 }); F("kertas", 8, { up: 2, life: 7 }); }
    else if (kind === "gorengan") F("serpih", 26, { color: ["#d98c2b", "#c97a1f", "#f0c060"], life: 6, size: 1.2 });
    else if (kind === "laptop") { F("tuts", 18, { color: "#33363e", life: 7, size: 0.8 }); F("kaca", 18, { life: 5 }); F("percik", 24, { color: "#7dffb0", speed: 5, life: 0.6 }); }
    else if (kind === "tas") F("kertas", 24, { speed: 3, up: 2.2, life: 9 });
    else if (kind === "sp") F("kertas", 14, { speed: 3, up: 2, life: 8 });
    else { F("serpih", 26, { color: ["#9a6236", "#c08a50", "#6b4024"], life: 7, len: 2.4 }); if (hancur && (kind === "palu")) { J("gagang", x, y, z, v); } else if (hancur) J(kind, x, y, z, v, { life: 5 }); }
  }
  // ================= bekas di lantai =================
  const decals = [], decGeo = new THREE.PlaneGeometry(2, 2), decMat = { darah: Real.splatTex().map((t) => new THREE.MeshStandardMaterial({ color: 0x4a0408, alphaMap: t, transparent: true, opacity: 0.92, roughness: 0.12, metalness: 0.05, depthWrite: false })), air: new THREE.MeshStandardMaterial({ color: 0x9fc4d8, transparent: true, opacity: 0.3, roughness: 0.03, depthWrite: false }) };
  Object.values(decMat).forEach((m) => { m.polygonOffset = true; m.polygonOffsetFactor = -2; });
  const decCirc = new THREE.CircleGeometry(1, 18);
  function decal(kind, x, z, s) { if (kind === "darah" && !S.blood || ground(x, z) !== A.fy) return; const m = new THREE.Mesh(kind === "darah" ? decGeo : decCirc, kind === "darah" ? pick(decMat.darah) : decMat[kind]); m.rotation.x = -Math.PI / 2; m.rotation.z = rand(0, 6); m.scale.set(s * (kind === "darah" ? 1.6 : 1), s * rand(0.6, 1) * (kind === "darah" ? 1.6 : 1), 1); m.position.set(x, A.fy + 0.02 + (decals.length % 20) * 0.0006, z); m.receiveShadow = true; world.add(m); decals.push(m); if (decals.length > 70) world.remove(decals.shift()); }
  function bleed(f, n) { if (!S.blood) return; const h = f.m.pts[ID.HD]; bits.put("darah", h.x, h.y - 0.1, h.z, Math.round(Math.min(22, n * 1.3)), { speed: 2.4, up: 0.8, size: 1, life: 2, r: 0.12 }); woundUp(f); }
  function woundUp(f) { if (!S.blood) return; const lv = f.hp < 20 ? 4 : f.hp < 40 ? 3 : f.hp < 60 ? 2 : f.hp < 82 ? 1 : 0; if (lv > (f.wlv || 0)) { f.wlv = lv; Real.wound(f.c, lv, f.wside || (f.wside = Math.random() < 0.5 ? -1 : 1)); } }

  // ================= keadaan =================
  const S = {
    phase: "menu", mode: "duel", speed: 1, rounds: store.get("rk_rounds", 3), level: store.get("rk_level", 1),
    blood: store.get("rk_blood", true), cine: store.get("rk_cine", true), events: store.get("rk_events", true),
    f: [], ref: null, refC: null, props: [], projs: [], round: 1, clock: 60, restT: 0, timers: [], fx: [],
    cards: [[0, 0], [0, 0], [0, 0]], bets: [], hype: 0, lastFeed: -9, result: null, tour: null, ladder: null, paused: false, elim: [], me: null, cheerT: 0, bigT: 0, bigText: "",
    yaw: Math.PI / 4, pitch: 0.42, zoom: 1, dist: 46, near: true, run: 0, gt: 0, trauma: 0, slowT: 0, slowK: 0.3, stopT: 0, cineT: 0, cineX: 0, cineZ: 0, cineY: 0, cineYaw: 0, propT: 6, ragAcc: 0, dragT: 9, intro: 0,
  };
  const ROUND_LEN = 60, FFA_LEN = 150;
  const ffa = () => S.mode === "ffa";
  const later = (sec, fn) => S.timers.push({ t: sec, fn, run: S.run });
  const wallet = () => store.get("rk_wallet", {});
  const getPts = (id) => { const w = wallet(); return w[id] == null ? 1000 : w[id]; };
  const setPts = (id, v) => { const w = wallet(); w[id] = Math.max(0, Math.round(v)); store.set("rk_wallet", w); };
  function oddsFor(list) {
    const ws = list.map((c) => Math.exp(statsOf(c).rating / 3.4)), tot = ws.reduce((a, b) => a + b, 0);
    return ws.map((w) => Math.round(clamp(0.93 / (w / tot), 1.1, 25) * 20) / 20);
  }
  function makeFighter(c, i) {
    const stt = statsOf(c), color = TEAM[i % TEAM.length], m = Real.person(c, { team: color, glove: color, shoe: 0x1d1f26, pants: 0x2c3a55 });
    const tag = textSprite(c.name, hex(color), 1.45); world.add(tag);
    const stars = new THREE.Group(); for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(Real.paint(new THREE.OctahedronGeometry(0.09), 0xffcf3f, { e: 1.2, t: 0 }), Real.SOLID); s.position.set(Math.cos(k / 5 * TAU) * 0.6, 0, Math.sin(k / 5 * TAU) * 0.6); stars.add(s); } stars.visible = false; world.add(stars); world.add(m.g);
    // benjol & plester muncul kalau babak belur
    const lc = new THREE.Color(m.tint.skin).lerp(new THREE.Color(0xb8564e), 0.18).getHex(), lump = new THREE.Mesh(Real.paint(new THREE.SphereGeometry(0.075, 16, 12), lc, { t: 6, r: 0.3 }), Real.SOLID); lump.position.set(0.17, 0.44, 0.24); lump.scale.y = 0.8; lump.visible = false; lump.castShadow = true;
    const tape = grp(B(0.26, 0.07, 0.02, 0xe8c9a0, 0, 0, 0, { t: 1, b: 0.01 }), B(0.08, 0.072, 0.024, 0xf6e7cf, 0, 0, 0, { t: 1, b: 0.01 })); tape.position.set(-0.27, -0.1, 0.415); tape.rotation.set(0, -0.55, 0.5); tape.visible = false; m.head.add(lump, tape);
    return {
      c, st: stt, i, color, m, tag, stars, lump, tape, sig: sigOf(c), gy: GAYA[c.id] || {}, combo: 0, sigCharge: rand(0, 30), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, hp: 100, sta: 100, plan: "auto",
      state: "free", t: 0, act: null, think: rand(0.3, 0.8), react: 0, reactKind: "", target: null, prop: null, grab: null, spot: null, stunT: 0,
      kdRound: 0, kdTotal: 0, landed: 0, thrown: 0, roundDmg: 0, roundLand: 0, downT: 0, count: 0, counting: false, circle: rand(-1, 1), elimT: 0, gone: false, airDmg: 0, by: null,
      lx: 0, lz: 0, vf: 0, vs: 0, ph: 0, inj: { head: 0, body: 0, leg: [0, 0], arm: [0, 0] }, holdT: 0, holdK: "", injT: rand(3, 6), human: false, guard: false, guardT: 9, chain: 0, chainT: 9, mash: 0, hurt: 0, hpV: 100, pm: new THREE.Matrix4(),
    };
  }
  const isUp = (f) => !f.gone && f.state !== "ko";
  const canBeHit = (f) => ["free", "punch", "swing", "hurl", "fetch", "lift", "climbTo", "stun", "dodong", "dengar", "nasihat", "hack", "tapa", "elus", "thr"].includes(f.state);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const other = (f) => S.f.find((o) => o !== f);
  function chooseTarget(f) {
    const es = S.f.filter((o) => o !== f && isUp(o) && !["air", "swim"].includes(o.state));
    if (!es.length) return null;
    if (!ffa()) return es[0];
    if (f.human) { const sc = (o) => dist(f, o) + (o === f.target ? -0.8 : 0) + (o.state === "down" ? 2.5 : 0); return es.reduce((a, b) => (sc(b) < sc(a) ? b : a)); }
    if (f.target && es.includes(f.target) && Math.random() > 0.12) return f.target;
    const busy = (o) => S.f.filter((x) => x !== f && x.target === o && isUp(x)).length;
    const score = (o) => dist(f, o) + busy(o) * 4 + (Math.random() < 0.3 ? -o.hp * 0.03 : 0) + rand(0, 2);
    return es.reduce((a, b) => (score(b) < score(a) ? b : a));
  }

  // ================= komentator & efek =================
  function feed(text, big) {
    const el = $("feed"); [...el.children].forEach((c) => c.classList.add("old"));
    const d = document.createElement("div"); if (big) d.className = "big"; d.textContent = text; el.appendChild(d);
    while (el.children.length > 2) el.firstChild.remove();
    S.lastFeed = S.gt;
  }
  const L = {
    jab: ["{a} jab cepat ke muka {b}.", "Jab {a} masuk lagi."],
    straight: ["Straight kanan {a} kena!", "{a} lepas pukulan lurus, masuk!"],
    hook: ["HOOK KERAS dari {a}! {b} goyang!", "Hook {a} mendarat di pipi {b}!"],
    uppercut: ["UPPERCUT! Dagu {b} terangkat!", "{a} selipkan uppercut, ngeri!"],
    "pukulan badan": ["{a} hajar perut {b}.", "Pukulan badan dari {a}, {b} meringis."],
    tendangan: ["{a} tendang perut {b}, mundur jauh!", "Tendangan lurus {a}! {b} terdorong!"],
    "tendangan putar": ["TENDANGAN PUTAR {a}! Kepala {b} muter!", "{a} sapu kepala {b} pakai kaki!"],
    lutut: ["{a} pegang kepala {b}, lalu LUTUT ke perut! Muay Thai!", "Lutut {a} masuk ke ulu hati {b}!"],
    sikut: ["SIKUT {a} mendarat di pelipis {b}!", "{a} masuk dekat, lalu sikut! Ngeri!"],
    "sapuan kaki": ["{a} sapu kaki {b}! Silat!", "Kaki {b} disapu {a}, goyang!"],
    "tendangan tinggi": ["TENDANGAN TINGGI {a}! Kena kepala {b}!", "{a} angkat kaki setinggi kepala, PLAK!"],
    "pukulan beruntun": ["{a} pukul beruntun, cepat banget!", "Tak-tak-tak! Tangan {a} tidak berhenti."],
    "dorongan telapak": ["{a} dorong {b} pakai telapak, terpental!", "Telapak {a} mendorong {b} jauh!"],
    block: ["{b} tangkis dengan rapi.", "Pertahanan {b} rapat."],
    dodge: ["{b} menghindar, lincah juga!", "Meleset! {b} geser kepala."],
    counter: ["Serangan balik {b}!", "{b} langsung balas!"],
    slam: ["{a} angkat {b} tinggi-tinggi lalu BANTING!", "BANTINGAN KERAS! {b} remuk!"],
    suplex: ["SUPLEX! {a} lempar {b} lewat kepala!", "{a} kayang sambil bawa {b}!"],
    throw: ["{a} putar {b} kayak kipas angin, LEPAS!", "{b} DILEMPAR jauh oleh {a}!"],
    prop: ["{a} HANTAM {b} PAKAI {p}!", "{p} mendarat di kepala {b}! Ulah {a}!"],
    hurl: ["{a} LEMPAR {p} ke {b}!", "Awas, {p} terbang dari {a}!"],
    dive: ["{a} lompat dari {s}!", "{a} terjun dari {s}! {b} awas!"],
    pickup: ["{a} ambil {p}! Bahaya nih!", "{a} angkat {p}, penonton teriak!"],
    tired: ["{a} mulai ngos-ngosan…", "Napas {a} sudah berat."],
  };
  const say = (k, a, b, extra = {}) => pick(L[k]).replace(/\{a\}/g, a.c.name).replace(/\{b\}/g, b ? b.c.name : "").replace(/\{p\}/g, extra.p || "").replace(/\{s\}/g, extra.s || "");
  function announce(html, sec = 1.2) {
    document.querySelectorAll(".announce").forEach((e) => e.remove());
    const el = document.createElement("div"); el.className = "announce"; el.innerHTML = html; document.body.appendChild(el);
    S.bigText = el.textContent.replace(/\s+/g, " ").slice(0, 26); S.bigT = sec; setTimeout(() => el.remove(), sec * 1000);
  }
  function popText(x, y, z, text, color, size = 2.2) { const s = textSprite(text, color, size); s.position.set(x, y, z); world.add(s); S.fx.push({ o: s, t: 0, dur: 0.85, s: size }); }
  let flashT = 0;
  function flash(p = 0.4) { if (window.KA && (!KA.save().set.flash || KA.reduced())) return; const n = performance.now(); if (n - flashT < 400) return; flashT = n; const f = $("flash"); f.style.opacity = p; f.classList.add("on"); requestAnimationFrame(() => requestAnimationFrame(() => { f.classList.remove("on"); f.style.opacity = ""; })); }
  const shake = (v) => { S.trauma = Math.min(1, Math.max(S.trauma, v)); };
  const stop = (t) => { S.stopT = Math.max(S.stopT, t); };
  // momen besar: kamera mendekat dari samping, gerak lambat
  function cine(x, z, label, by, y = 1.8) {
    S.hype = 1; crowdRoar(1.2);
    if (label) popText(x, A.fy + 5.2, z, label, "#ffcf3f", 3);
    if (by && !by.human && S.me && S.me !== S.f.find((f) => f.x === x && f.z === z)) return;    // saat main sendiri, kamera tidak lari ke orang lain
    if (!S.cine) return;
    S.cineT = 1.25; S.cineX = x; S.cineZ = z; S.cineY = y; S.slowT = 0.5; S.slowK = 0.28;
    if (by) { const a = Math.atan2(x - by.x, z - by.z), o = [a + Math.PI / 2, a - Math.PI / 2].map((v) => S.yaw + wrapA(v - S.yaw)); S.cineYaw = Math.abs(o[0] - S.yaw) < Math.abs(o[1] - S.yaw) ? o[0] : o[1]; S.cineYaw = S.yaw + clamp(S.cineYaw - S.yaw, -0.9, 0.9); } else S.cineYaw = S.yaw;
  }
  const crowdRoar = (v) => { if (soundOn) KA.fx("crowd", v); };

  // ================= kerusakan =================
  const dirTo = (a, b) => { const d = new V3(b.x - a.x, 0, b.z - a.z); if (d.lengthSq() < 1e-4) d.set(Math.sin(a.a), 0, Math.cos(a.a)); return d.normalize(); };
  // badan lepas kendali lalu jatuh. dir = arah dorongan
  function fall(o, dir, power, up = 2, o2 = {}) {
    dropProp(o); o.act = null; const v = dir.clone().multiplyScalar(power); v.y = up;
    const ax = new V3(dir.z, 0, -dir.x); Real.ragOn(o.m, v, ax, o2.spin == null ? power * 0.38 : o2.spin);
    if (o2.head) Real.kick(o.m, ID.HD, dir.clone().multiplyScalar(o2.head).setY(o2.headUp || 0));
  }
  function down(o, sec) { if (!isUp(o) || o.state === "down" && o.counting) return; o.state = "down"; o.downT = sec; o.y = 0; if (o.human) o.mash = 0; }
  function damage(o, dmg, by, opt = {}) {
    if (!isUp(o) || o.state === "swim") return;
    if (!ffa() && opt.big) dmg *= 0.55;
    dmg *= (o.gy || NOGY).tahan || 1;
    if (by && by.c.id === "irul" && ffa()) dmg *= 1.25;
    if (o.kebalT > 0 || o.c.id === "wawan" && Math.random() < 0.18) { dmg *= o.kebalT > 0 ? 0.1 : 0.3; popText(o.x, A.fy + 4.6, o.z, "KEBAL!", "#ffd84a", 2); if (o.kebalT <= 0 && S.gt - (o.kbT || -9) > 6) { o.kbT = S.gt; feed(`${o.c.name} kebal! Jarum suntik saja tidak tembus, apalagi ini.`, true); } }
    if (S.me) { if (o.human) dmg *= [0.5, 0.72, 0.95][S.level]; else if (by === S.me) dmg *= [1.15, 0.95, 0.85][S.level]; }
    o.hp -= dmg; o.hurt = 1; S.hype = Math.min(1, S.hype + dmg / 18);
    o.sigCharge = Math.min(100, o.sigCharge + dmg * 2);
    if (by) { by.dmgOut = (by.dmgOut || 0) + dmg; by.roundDmg += dmg; by.roundLand++; by.landed++; by.sigCharge = Math.min(100, by.sigCharge + dmg * 3.5); }
    if (dmg >= 5) bleed(o, dmg * (opt.big ? 1.3 : 0.8));
    if (opt.big) shake(0.75);
    if (o.human || by && by.human) KA.buzz(opt.big ? 45 : 14);
    o.lump.visible = o.inj.head > 14 || o.hp < 45; { const k = clamp(0.6 + o.inj.head / 40, 0.6, 1.3); o.lump.scale.set(k, k * 0.8, k); } o.tape.visible = o.hp < 32;
    if (o.hp <= 0) { o.hp = 0; if (by) by.kdN = (by.kdN || 0) + 1; if (ffa()) eliminate(o, by, opt.reason || "TUMBANG", opt.dir); else knockdown(o, by, opt.dir); }
  }
  function release(f) { const p = f.prop; f.prop = null; p.holder = null; p.claim = null; return p; }
  function loose(p, v, w) { p.body = bodies.add(p.mesh, { v, w, mass: 3, life: p.sig ? 5 : 1e9, junk: p.sig }); p.body.prop = p; if (p.sig) { p.alive = false; S.props = S.props.filter((q) => q !== p); } else if (!S.props.includes(p)) S.props.push(p); }
  function dropProp(f) { if (!f.prop) return; const p = release(f); loose(p, new V3(rand(-1.5, 1.5), 2, rand(-1.5, 1.5)), new V3(rand(-5, 5), rand(-5, 5), rand(-5, 5))); }
  function hancur(p) { p.alive = false; if (p.holder) release(p.holder); if (p.body) bodies.remove(p.body); if (p.mesh.parent) p.mesh.parent.remove(p.mesh); S.props = S.props.filter((q) => q !== p); }
  // barang kena benda/orang: rusak bertahap
  function wear(p, P, v) {
    p.hp -= p.holder && p.holder.c.id === "dani" && Math.random() < 0.6 ? 0 : 1; const habis = p.hp <= 0; debris(p.kind, P, v, habis); sfx.hantam(WEAP[p.kind] ? WEAP[p.kind].snd : "kayu", habis);
    if (p.kind === "galon" && P) for (let i = 0; i < 3; i++) decal("air", P.x + rand(-1, 1), P.z + rand(-1, 1), rand(0.4, 1));
    if (habis) { hancur(p); return true; }
    if (RUSAK[p.kind] && !p.rusak) { p.rusak = true; const m = Real.model(RUSAK[p.kind]); m.position.copy(p.mesh.position); m.quaternion.copy(p.mesh.quaternion); if (p.mesh.parent) { p.mesh.parent.add(m); p.mesh.parent.remove(p.mesh); } p.mesh = m; }
    return false;
  }
  function knockdown(f, by, dir) {
    if (f.grab) releaseGrab(f);
    const d = dir || (by ? dirTo(by, f) : new V3(0, 0, 1)); if (!f.m.rag) fall(f, d, 3.4, 2.6, { head: 3 }); dropProp(f);
    f.state = "down"; f.counting = true; f.act = null; f.kdRound++; f.kdTotal++; f.count = 0; f.downT = 0; f.y = 0; f.mash = 0;
    shake(0.8); crowdRoar(1.4); KA.duck(1.2, 0.2); announce(`<small>${f.c.name}</small>JATUH!`, 1.2);
    feed(`${f.c.name} JATUH! Wasit ${S.refC.name} mulai menghitung!`, true);
    if (f.kdRound >= 3) { f.count = 10; S.phase = "end"; later(1.2, () => endFight(by || other(f), "TKO", `${f.c.name} jatuh 3 kali dalam satu ronde`)); }
  }
  function releaseGrab(f) {
    const g = f.grab; f.grab = null;
    if (g && g.o && g.o.state === "grabbed") { g.o.state = "down"; g.o.downT = 0.8; g.o.y = 0; if (!g.o.m.rag) Real.ragOn(g.o.m); g.o.m.pins.length = 0; }
    if (g && g.coil) g.coil.forEach((m) => world.remove(m));
  }
  function eliminate(f, by, reason, dir) {
    if (f.state === "ko") return;
    if (f.grab) releaseGrab(f); const d = dir || (by ? dirTo(by, f) : new V3(0, 0, 1)); dropProp(f); if (!f.m.rag) fall(f, d, 4.2, 3.2, { head: 3 });
    f.state = "ko"; f.elimT = 0; f.act = null; f.y = 0; S.elim.push(f);
    announce(`<small>${f.c.name}</small>${reason}!`, 1.3); if (f.human) { KA.fx("fail"); later(1.4, () => feed("Kamu tumbang! Tonton sisanya, atau percepat dengan 4×.", true)); }
    feed(`${f.c.name} ${reason.toLowerCase()}${by ? ` oleh ${by.c.name}` : ""}! Sisa ${S.f.filter(isUp).length} orang.`, true);
    cine(f.x, f.z, reason, by);
    const left = S.f.filter(isUp);
    if (left.length <= 1 && S.phase === "fight") { S.phase = "end"; later(2.2, () => endFight(left[0] || by, "Tawuran", left[0] ? "Orang terakhir yang masih berdiri" : "")); }
  }
  function outOfArena(f) {
    if (A.edge === "water") {
      sfx.splash(); bits.put("air", f.x, 0.5, f.z, 110, { speed: 4.5, up: 2.2, size: 1.8, life: 2, r: 0.5 }); f.m.g.visible = false; f.m.rag = false;
      if (ffa()) { eliminate(f, f.by, "KECEBUR"); f.gone = true; }
      else { f.state = "swim"; f.t = 0; feed(`${f.c.name} KECEBUR ke kolam! 💦`, true); cine(f.x, f.z, "BYURR!"); f.hp = Math.max(1, f.hp - 8); }
    } else { sfx.slam(); dust(f.x, f.z, 14); eliminate(f, f.by, "TERLEMPAR KELUAR"); }
  }
  const dust = (x, z, n = 10, y) => bits.put("debu", x, (y == null ? ground(x, z) : y) + 0.1, z, n, { speed: 2.4, up: 0.3, r: 0.5, ry: 0.05, life: 0.9, size: 1.7 });

  // ================= kecerdasan =================
  const planOf = (f) => {
    if (ffa()) return "auto";
    if (f.plan !== "auto") return f.c.id === "monang" && f.flip ? ({ serang: "bertahan", bertahan: "serang", balas: "serang", badan: "balas" }[f.plan] || f.plan) : f.plan;
    const o = other(f);
    if (f.sta < 30) return "bertahan";
    if (o && f.hp < o.hp - 25) return "serang";
    if (o && o.sta < 35) return "serang";
    return f.st.speed >= 7 ? "balas" : "auto";
  };
  // jurus sesuai gaya orangnya (yang jarak dekat saja kalau 'dekat')
  function styleMove(f, def, dekat) {
    const j = (f.gy || NOGY).jurus; if (!j) return pick(def);
    const w = {}; for (const k in j) if (MOVES[k] && (!dekat || MOVES[k].wind <= 0.24)) w[k] = j[k];
    return Object.keys(w).length ? wpick(w) : pick(def);
  }
  function startPunch(f, k) {
    const mv = MOVES[k], slow = f.sta < 30 ? 1.35 : 1;
    f.act = { k, mv, t: 0, wind: mv.wind * slow * (1.25 - f.st.speed * 0.04) * (f.human ? 0.8 : S.me ? [1.5, 1.25, 1.05][S.level] : 1), resolved: false };
    f.state = "punch"; f.thrown++; f.sta = Math.max(0, f.sta - mv.cost * (1.2 - f.st.stamina * 0.04) * (f.human ? 0.75 : 1));
  }
  const nearProp = (f, r) => { const free = S.props.filter((p) => !p.holder && p.body && p.body.v.lengthSq() < 4 && ground(p.x, p.z) === A.fy); if (!free.length) return null; const p = free.reduce((a, b) => (Math.hypot(b.x - f.x, b.z - f.z) < Math.hypot(a.x - f.x, a.z - f.z) ? b : a)); return Math.hypot(p.x - f.x, p.z - f.z) < r ? p : null; };
  const startSwing = (f) => { f.state = "swing"; f.t = 0; f.swung = false; f.side = -(f.side || 1); };
  const startHurl = (f) => { f.state = "hurl"; f.t = 0; f.swung = false; };
  // Monang: disuruh apa, malah apa
  function dodong(f) {
    const opts = ["dadah", "joget", "bengong", "kesandung"]; if (f.prop) opts.push("buang"); const k = pick(opts), N = f.c.name;
    if (k === "kesandung") { fall(f, new V3(Math.sin(f.a), 0, Math.cos(f.a)), 1.6, 0.6, { head: 1 }); down(f, 1.0); f.hp = Math.max(1, f.hp - 2); popText(f.x, A.fy + 4.2, f.z, "GUBRAK!", "#ffd84a", 2); feed(pick([`${N} kesandung tali sepatunya sendiri. 🤦`, `${N} mau maju malah jatuh sendiri.`]), true); crowdRoar(0.7); return; }
    if (k === "buang") { const p = release(f); loose(p, new V3(-Math.sin(f.a) * 3, 6, -Math.cos(f.a) * 3), new V3(6, 2, 4)); feed(`${N} malah lempar ${PROPS[p.kind].name} ke belakang. Buat apa, Nang?`, true); popText(f.x, A.fy + 4.2, f.z, "LHO?", "#ffd84a", 2); return; }
    f.state = "dodong"; f.dk = k; f.t = 0; f.dkT = k === "joget" ? 2.2 : 1.7; f.act = null;
    feed(k === "dadah" ? pick([`${N} disuruh mukul malah dadah ke penonton. 👋`, `${N} sibuk dadah ke kamera. Lawannya di situ, Nang!`]) : k === "joget" ? pick([`${N} malah joget. Lagi tanding, Nang!`, `Musik belum nyala, ${N} sudah joget duluan. 💃`]) : pick([`${N} bengong lihat lampu. Tadi disuruh apa ya?`, `${N} garuk kepala. Lupa lagi ngapain.`]), true);
    popText(f.x, A.fy + 4.4, f.z, k === "dadah" ? "HALO!" : k === "joget" ? "♪ ♫" : "HAH?", "#ffd84a", 2);
  }
  function kebiasaan(f) {
    const N = f.c.name, k = { topik: "chat", hery: "pusing", paktas: "pegal" }[f.c.id]; f.state = "dodong"; f.dk = k; f.t = 0; f.act = null; f.dkT = k === "chat" ? 1.8 : 1.5;
    feed(k === "chat" ? pick([`${N} berhenti sebentar... balas chat cewek dulu. 📱`, `${N} malah senyum-senyum lihat HP.`]) : k === "pusing" ? pick([`${N} pegang kepala. Tensinya naik, pusing.`, `${N} pusing darah tinggi, istirahat sebentar.`]) : pick([`${N} pegang pinggang. Maklum paling senior.`, `${N}: "Aduh, encok..."`]), false);
    popText(f.x, A.fy + 4.4, f.z, k === "chat" ? "📱" : k === "pusing" ? "PUSING..." : "ENCOK!", "#ffd84a", 1.8);
  }
  function decide(f) {
    const QK = { monang: 0.12, topik: 0.045, hery: 0.045, paktas: 0.04 }[f.c.id];
    if (QK && !f.human && S.phase === "fight" && !f.prop && Math.random() < QK) { if (f.c.id === "monang") dodong(f); else kebiasaan(f); return; }
    f.target = chooseTarget(f);
    const o = f.target; if (!o) return;
    const d = dist(f, o), plan = planOf(f), P = PLANS[plan];
    f.think = rand(0.22, 0.55) * (1.3 - f.st.speed * 0.05) * (f.sta < 30 ? 1.4 : 1) * (S.me && o === S.me ? [2.1, 1.35, 0.9][S.level] : 1);
    if (o.state === "down" && !ffa()) return;
    if (f.sigCharge >= 100 && trySignature(f, o, d)) return;
    if (f.prop) { if (d < 2.7 && canBeHit(o)) startSwing(f); else if (d > 3 && d < 8 && canBeHit(o) && Math.random() < 0.3) startHurl(f); return; }
    if (Math.random() < 0.2) { const p = nearProp(f, 5.5); if (p && !p.claim) { p.claim = f; f.state = "fetch"; f.wantProp = p; f.t = 0; return; } }
    if (spots.length && f.sta > 40 && Math.random() < 0.035) {
      const s = spots.reduce((a, b) => (Math.hypot(b.x - f.x, b.z - f.z) < Math.hypot(a.x - f.x, a.z - f.z) ? b : a));
      if (Math.hypot(s.x - f.x, s.z - f.z) < 7 && Math.hypot(s.x - o.x, s.z - o.z) < 7) { f.state = "climbTo"; f.spot = s; f.t = 0; return; }
    }
    if (d > 2.6 || f.sta < 8) return;
    const gy = f.gy || NOGY;
    if (d < 1.8 && canBeHit(o) && f.sta > 20 && Math.random() < (ffa() ? 0.32 : 0.22) * (gy.grab || 1)) {
      const ok = Math.random() < clamp(0.5 + (f.st.power - o.st.speed) * 0.05 + (o.sta < 30 ? 0.15 : 0) - (o.human && o.guard ? 0.1 : 0), 0.2, 0.85);
      if (ok) { startGrab(f, o); return; }
      feed(`${o.c.name} lepas dari pegangan ${f.c.name}!`); return;
    }
    if (Math.random() > P.rate * (gy.rate || 1)) return;
    const w = Object.assign({ jab: 4, cross: 3, hook: 2, upper: 1, body: 2, kick: 1.6, spin: 0.9 }, gy.jurus ? Object.fromEntries(["jab", "cross", "hook", "upper", "body", "kick", "spin"].map((k) => [k, 0])) : {}, gy.jurus || {});
    if (!gy.jurus) {
      if (plan === "serang") { w.hook = 3.5; w.upper = 2; w.spin = 1.6; }
      if (plan === "badan") { w.body = 7; w.hook = 1; w.kick = 3; }
      if (plan === "balas") { w.cross = 5; w.jab = 2; }
    } else { // gaya sendiri tetap dipakai, rencana pojok cuma menggeser sedikit
      const mul = { serang: { hook: 1.6, upper: 1.6, spin: 1.5, high: 1.4, elbow: 1.4 }, badan: { body: 2.5, kick: 1.6, knee: 1.8, palm: 1.3 }, balas: { cross: 1.6, jab: 1.4, chain: 1.3, palm: 1.4 } }[plan] || {};
      for (const k in mul) if (w[k]) w[k] *= mul[k];
    }
    const sc = (k, m) => { if (w[k]) w[k] *= m; };
    if (d > 2.0) { sc("hook", 0.15); sc("upper", 0); sc("elbow", 0); sc("knee", 0); sc("kick", 1.8); sc("high", 1.4); sc("palm", 1.3); }
    if (d < 1.6) { sc("jab", 0.4); sc("upper", 2); sc("body", 1.5); sc("knee", 1.6); sc("elbow", 1.5); sc("kick", 0.2); sc("high", 0.3); sc("spin", 0.4); }
    if (!Object.values(w).some((v) => v > 0)) w.jab = 1;
    f.combo = 0; startPunch(f, wpick(w));
  }
  function startGrab(f, o) {
    dropProp(o); dropProp(f);
    const nearEdge = Math.max(Math.abs(o.x), Math.abs(o.z)) > A.half - 2, canOut = A.edge === "water" || (ffa() && A.edge === "ropes");
    const bw = Object.assign({}, (f.gy || NOGY).banting || { slam: 3, suplex: 2.6, throw: 2.4 }); if (canOut && nearEdge) bw.throw = (bw.throw || 0) + 4;
    const kind = wpick(bw);
    if (kind === "kunci") { f.state = "grab"; f.t = 0; f.grab = { o, kind: "choke", kunci: true, done: false, coil: null, tick: 0, hit: [] }; o.state = "grabbed"; o.act = null; o.by = f; f.sta = Math.max(0, f.sta - 8); Real.ragOn(o.m); sfx.cengkeram(); return; }
    f.state = "grab"; f.t = 0; f.grab = { o, kind, done: false, a0: f.a, hit: [] };
    o.state = "grabbed"; o.act = null; o.by = f; f.sta = Math.max(0, f.sta - 10); Real.ragOn(o.m); sfx.cengkeram();
  }
  // ---------- jurus khas ----------
  function trySignature(f, o, d) {
    const s = f.sig;
    if (s.sig === "weapon") {
      if (f.prop) return false;
      const k = WEAP[s.obj] ? s.obj : "monitor", mesh = propMesh(k); world.add(mesh); f.prop = { kind: k, mesh, holder: f, alive: true, sig: true, hp: 2, x: 0, z: 0 }; f.pm.makeTranslation(f.x, A.fy + 7, f.z); f.grabT = 0;
    } else if (s.sig === "throw" || s.sig === "cat") {
      if (d > 9 || !canBeHit(o)) return false;
      f.state = "lob"; f.t = 0; f.swung = false; f.lobMesh = Real.model(s.sig === "cat" ? "kucing" : s.obj); world.add(f.lobMesh); if (s.sig === "cat") sfx.meow();
    } else if (s.sig === "choke") {
      if (d > 1.9 || !canBeHit(o)) return false;
      dropProp(o); dropProp(f); const c = s.obj === "mouse" ? 0x1d1d24 : 0x2a7de1, mt = (r, h) => new THREE.Mesh(Real.paint(h ? new THREE.CylinderGeometry(r, r, 1, 8) : new THREE.TorusGeometry(0.2, r, 8, 20), c, { r: 0.5 }), Real.SOLID);
      const coil = [mt(0.032), mt(0.032), mt(0.032), mt(0.03, 1), mt(0.03, 1)]; coil.forEach((m) => { m.castShadow = true; world.add(m); });
      f.state = "grab"; f.t = 0; f.grab = { o, kind: "choke", done: false, coil, tick: 0, hit: [] }; o.state = "grabbed"; o.act = null;
    } else if (s.sig === "ram") { // kendaraan: Sidik nyetir, Sharil mundurin mobil box, Ardi gowes
      if (d > 12 || !canBeHit(o) || S.ride) return false;
      dropProp(f); if (f.grab) releaseGrab(f); const mesh = Real.model(s.obj, { tint: s.tint != null ? s.tint : 0xdfe3e8 }); world.add(mesh);
      const dir = dirTo(f, o), rev = s.obj === "truk", bike = s.obj === "sepeda", sp = bike ? 9 : rev ? 7.5 : 12, L = bike ? 1.1 : rev ? 3.1 : 2.3;
      const inR = A.half - (bike ? 0.6 : L * 0.55), x0 = clamp(f.x - dir.x * (bike ? 0 : L * 0.7), -inR, inR), z0 = clamp(f.z - dir.z * (bike ? 0 : L * 0.7), -inR, inR);   // mobil muncul di dalam ring, tidak menembus tali
      S.ride = { f, o, mesh, dir, x: x0, z: z0, v: 0, sp, rev, bike, L, t: 0, hit: [], out: 0, kind: s.obj, beep: 0 }; f.state = "ram"; f.t = 0;
      mesh.position.set(x0, A.fy - (bike ? 0 : 0.0), z0); mesh.rotation.y = Math.atan2(dir.x, dir.z) + (rev ? Math.PI : 0); mesh.scale.setScalar(bike ? 1.15 : 0.92);
      if (!bike) { f.m.g.visible = false; dust(f.x, f.z, 16); }
      if (s.obj === "mobil") KA.fx("horn"); else if (bike) for (let i = 0; i < 4; i++) beep(i % 2 ? 2500 : 2900, 0.07, "sine", 0.12, 0, i * 0.09);
    } else if (s.sig === "tikus") { // Lana kurir: hilang lewat jalan tikus, muncul di belakang lawan
      if (d > 14 || !canBeHit(o)) return false;
      dropProp(f); f.state = "tikus"; f.t = 0; f.tk = { o, done: 0 }; dust(f.x, f.z, 18);
      beep(110, 0.9, "sawtooth", 0.08, 260); beep(55, 0.9, "square", 0.04, 120);
    } else if (s.sig === "kebal") {
      if (f.kebalT > 0) return false; f.kebalT = 5; f.state = "tapa"; f.t = 0; dropProp(f); beep(60, 1.4, "sine", 0.3, 30); beep(240, 1.2, "triangle", 0.06, 120);
      feed(`${f.c.name} pasang ilmu tenaga dalam. Sekarang badannya kebal!`, true);
    } else if (s.sig === "nasihat") {
      if (d > 7 || !canBeHit(o)) return false; dropProp(f); f.state = "nasihat"; f.t = 0; f.nsh = o; o.state = "dengar"; o.t = 0; o.act = null; dropProp(o); if (o.grab) releaseGrab(o);
      const L2 = pick(["Hidup itu kayak printer: kadang macet, tapi jangan dibanting.", "Sabar. Yang menang itu yang paling tenang.", "Minum air putih, kurangi gorengan.", "Jangan kerja sambil marah, nanti tensi naik."]); feed(`${f.c.name}: "${L2}"`, true); later(0.5, () => popText(o.x, A.fy + 4.6, o.z, "IYA, PAK...", "#bfe0ff", 1.8));
    } else if (s.sig === "hack") {
      if (d > 14 || !canBeHit(o)) return false; dropProp(f); f.state = "hack"; f.t = 0; f.hk = o; f.lobMesh = null; const lp2 = Real.model("laptop"); world.add(lp2); f.hkMesh = lp2;
      for (let i = 0; i < 14; i++) beep(rand(700, 1700), 0.03, "square", 0.05, 0, i * 0.07);
    } else if (s.sig === "time") {
      if (d > 11 || !canBeHit(o) || S.zw) return false;
      dropProp(f); S.zw = { by: f, o, t: 0, hits: 0, sto: 0 }; f.state = "zw"; f.t = 0; f.act = null;
      S.f.forEach((x) => { if (x !== f && isUp(x) && !x.m.rag && !["down", "ram", "tikus", "swim", "air", "grab", "grabbed"].includes(x.state) && x.m.g.visible) { if (x.grab) releaseGrab(x); x.frozen = x.state; x.state = "frozen"; x.act = null; } });
      document.body.classList.add("beku"); const r = document.createElement("div"); r.className = "zw-ring"; document.body.appendChild(r); setTimeout(() => r.remove(), 1200);
      for (let i = 0; i < 9; i++) beep(i % 2 ? 1250 : 1650, 0.04, "square", 0.07, 0, 0.3 + i * 0.22); beep(70, 1.2, "sine", 0.3, -40);
    } else return false;
    f.sigCharge = 0; f.sigN = (f.sigN || 0) + 1; sfx.special(); KA.duck(0.9, 0.3);
    announce(`<small>⭐ ${f.c.name}</small>${s.name}!`, 1.3); feed(`⭐ ${f.c.name} keluarkan jurus: ${s.name}!`, true); popText(f.x, A.fy + 4.8, f.z, "JURUS!", hex(f.color), 2.8);
    return true;
  }
  // benda terbang: jalur lengkung + putaran
  function launch(f, o, mesh, kind, o2) { const p = mesh.position.clone(), d = dist(f, o); S.projs.push(Object.assign({ owner: f, target: o, mesh, p0: p, t: 0, T: clamp(d * 0.085 + 0.22, 0.34, 0.95), kind, ax: new V3(rand(-0.4, 0.4), rand(-0.4, 0.4), 0).add(new V3(Math.cos(f.a), 0, -Math.sin(f.a)).multiplyScalar(1.2)).normalize(), w: o2.cat ? 0 : rand(13, 19) }, o2)); sfx.whoosh(1.2); }
  function stepProjs(dt) {
    S.projs = S.projs.filter((p) => {
      p.t += dt; const o = p.target, k = clamp(p.t / p.T, 0, 1), h = o.m.pts[ID.HD], m = p.mesh, old = m.position.clone();
      m.position.set(lerp(p.p0.x, h.x, k), lerp(p.p0.y, h.y - 0.25, k) + Math.sin(Math.PI * k) * (p.cat ? 1.5 : 0.35 + p.T * 0.9), lerp(p.p0.z, h.z, k));
      if (p.cat) { m.rotation.set(-0.5 + k, Math.atan2(h.x - p.p0.x, h.z - p.p0.z), 0); } else m.quaternion.premultiply(new Q4().setFromAxisAngle(p.ax, p.w * dt));
      if (k < 0.93) return true;
      const v = m.position.clone().sub(old).divideScalar(Math.max(dt, 1e-3)); v.clampLength(0, 14); const f = p.owner, dir = dirTo({ x: p.p0.x, z: p.p0.z, a: f.a }, o), P = m.position.clone();
      let miss = !isUp(o) || !canBeHit(o); const tangkis = !miss && o.guard && o.human;
      if (!miss && !tangkis && !o.human && Math.random() < 0.06 + o.st.speed * 0.018) { miss = true; o.react = 0.35; o.reactKind = "dodge"; }
      if (miss || tangkis) {
        popText(o.x, A.fy + 4.2, o.z, tangkis ? "DITANGKIS!" : "MELESET!", tangkis ? "#8fd0ff" : "#f4ead8"); if (tangkis) { sfx.block(); v.multiplyScalar(-0.35); v.y = 4; KA.event("brawl_parry", 0); }
        if (p.prop) { p.prop.mesh = m; loose(p.prop, v, p.ax.clone().multiplyScalar(p.w * 0.5)); } else { bodies.add(m, { v, w: p.ax.clone().multiplyScalar(6), life: p.cat ? 1.6 : 6, junk: 1 }); } return false;
      }
      o.react = o.react0 = 0.4; o.reactKind = "head";
      if (p.prop) { p.prop.mesh = m; const pr = p.prop; pr.holder = null; stop(0.09); Real.jolt(o.m, dir, 1.4); feed(say("prop", f, o, { p: PROPS[pr.kind].name.toUpperCase() }), true); const dead = wear(pr, P, dir.clone().multiplyScalar(3)); if (!dead) loose(pr, dir.clone().multiplyScalar(-2.5).setY(4), new V3(rand(-8, 8), rand(-8, 8), rand(-8, 8))); cine(o.x, o.z, pick(["KENA TELAK!", "PLETAK!", "BRUAK!"]), f, 2.4); fall(o, dir, 4.6, 2.8, { head: 5 }); down(o, 1.2); damage(o, PROPS[pr.kind].dmg * 0.85 * (0.8 + f.st.power * 0.04), f, { big: true, dir }); return false; }
      if (p.cat) { sfx.meow(); bits.put("serpih", P.x, P.y, P.z, 14, { color: ["#e0862f", "#f6e6cf"], size: 0.5, speed: 2.4, life: 2 }); cine(o.x, o.z, "CAKAR KUCING!", f, 2.6); feed(`Kucing ${f.c.name} loncat ke muka ${o.c.name}! 🐈`, true); Real.jolt(o.m, dir, 1.2); damage(o, 12, f, { big: true, dir }); if (isUp(o) && o.state !== "down") { o.state = "stun"; o.stunT = 1.6; o.t = 0; o.cat = { m, t: 1.5 }; } else bodies.add(m, { v: new V3(2, 4, 2), life: 1.5, junk: 1 }); KA.event("kucing", 1); return false; }
      if (p.light) { o.react = o.react0 = 0.3; o.reactKind = "head"; Real.jolt(o.m, dir, 0.6); damage(o, 4, f, { dir }); sfx.hantam("plastik", false); bits.put("serpih", P.x, P.y, P.z, 8, { color: ["#c98a3a", "#8a5a22"], size: 0.4, speed: 2, life: 2 }); popText(o.x + rand(-0.6, 0.6), A.fy + 4 + rand(0, 0.8), o.z, pick(["PANAS!", "ADUH!", "HOT!"]), "#ffb04a", 1.6); bodies.add(m, { v: dir.clone().multiplyScalar(-2).setY(3), w: new V3(6, 3, 2), life: 2.5, junk: 1 }); return false; }
      stop(0.1); sfx.heavy(); sfx.hantam({ laptop: "kaca", tas: "plastik", kardus: "kardus", gorengan: "plastik", bola: "bola", sp: "kardus" }[p.kind] || "kayu", true); cine(o.x, o.z, p.stun ? "PUSING!" : "KENA!", f, 2.4); feed(`${p.name} dari ${f.c.name} mendarat di ${o.c.name}!`, true); debris(p.kind, P, dir.clone().multiplyScalar(-1.5), true);
      if (p.kind === "bola" || p.kind === "tas" || p.kind === "laptop") bodies.add(m, { v: dir.clone().multiplyScalar(-4).setY(5), w: new V3(8, 4, 2), life: 6, junk: 1, e: p.kind === "bola" ? 0.75 : 0.3 }); else world.remove(m);
      Real.jolt(o.m, dir, 1.5); if (!p.stun) { fall(o, dir, 4.8, 3, { head: 5 }); down(o, 1.2); } damage(o, p.stun ? 8 : 13, f, { big: true, dir });
      if (p.stun && isUp(o) && o.state !== "down") { o.state = "stun"; o.stunT = 2; o.t = 0; }
      return false;
    });
  }

  // ================= pukulan biasa =================
  function resolve(f) {
    const o = f.target, mv = f.act.mv; f.act.hit = false;
    if (!o || !canBeHit(o)) { sfx.whiff(); return; }
    const d = dist(f, o), ang = wrapA(Math.atan2(o.x - f.x, o.z - f.z) - f.a);
    if (d > mv.range + 0.35 || Math.abs(ang) > 0.9) { sfx.whiff(); return; }
    const oplan = planOf(o), busy = o.state !== "free", dir = dirTo(f, o);
    let dodge = busy ? 0 : 0.04 + o.st.speed * 0.022 + (oplan === "balas" ? 0.08 : 0), block = busy ? 0 : 0.14 + (oplan === "bertahan" ? 0.28 : 0) + (o.sta > 50 ? 0.05 : 0);
    if (mv.target === "body") block *= 0.5;
    if (!busy) { dodge += (o.gy || NOGY).elak || 0; block = Math.max(0, block + ((o.gy || NOGY).tangkis || 0)); }
    if (mv.low) { dodge *= 0.6; block *= 0.3; }
    if (ffa()) { dodge *= 0.7; block *= 0.6; }
    if (f.human) { dodge *= [0.35, 0.85, 1.15][S.level]; block *= [0.45, 0.95, 1.3][S.level]; }
    if (o.human) {
      dodge = 0; block = o.guard ? 1 : 0;
      if (o.guard && o.guardT < 0.2) {     // tangkis tepat waktu
        stop(0.1); sfx.parry(); popText(o.x, A.fy + 4.6, o.z, "TANGKIS PAS!", "#8fe0ff", 3); if (S.cine) S.slowT = 0.45; S.slowK = 0.35; bits.put("percik", (f.x + o.x) / 2, A.fy + 2.6, (f.z + o.z) / 2, 26, { speed: 5, life: 0.4, color: "#9fe0ff" }); f.state = "stun"; f.stunT = 1.1; f.act = null; f.t = 0; o.sigCharge = Math.min(100, o.sigCharge + 18); o.sta = Math.min(100, o.sta + 15); KA.event("brawl_parry", 1); KA.buzz(30); return;
      }
    }
    const r = Math.random();
    if (r < dodge) {
      o.react = 0.3; o.reactKind = "dodge"; o.dodgeS = Math.random() < 0.5 ? -1 : 1; sfx.whiff();
      if (S.gt - S.lastFeed > 2.5 && Math.random() < 0.4) feed(say("dodge", f, o));
      if ((o.gy || NOGY).balik && !o.human && o.state === "free" && o.sta > 10 && Math.random() < 0.7) { o.target = f; if ((o.gy || NOGY).balik === "throw" && dist(f, o) < 2.2 && f.state !== "grabbed") { feed(pick([`${o.c.name} pakai tenaga ${f.c.name} sendiri buat membanting balik! Aikido!`, `${o.c.name} belokkan serangan ${f.c.name}, lalu LEMPAR!`]), true); f.act = null; startGrab(o, f); } else { o.combo = 0; startPunch(o, "palm"); if (Math.random() < 0.5) feed(`${o.c.name} geser pelan... lalu dorong balik. Tai Chi!`); } return; }
      if (oplan === "balas" && Math.random() < 0.6 && o.state === "free" && o.sta > 10) { o.target = f; o.combo = 0; startPunch(o, styleMove(o, ["cross", "hook"])); if (Math.random() < 0.5) feed(say("counter", f, o)); }
      return;
    }
    if (r < dodge + block) {
      o.react = 0.2; o.reactKind = "block"; o.sta = Math.max(0, o.sta - (o.human ? 6 : 1.5)); o.inj.arm[mv.arm === 0 ? 1 : 0] += 2 + mv.dmg * 0.45; f.act.hit = true; sfx.block(); Real.jolt(o.m, dir, 0.3); if (o.human && o.sta <= 0) { o.guard = false; o.state = "stun"; o.stunT = 0.9; popText(o.x, A.fy + 4.4, o.z, "JEBOL!", "#ff6a55"); }
      if (S.gt - S.lastFeed > 3 && Math.random() < 0.25) feed(say("block", f, o)); return;
    }
    let dmg = 0.7 * mv.dmg * (0.7 + f.st.power * 0.06) * (f.sta < 30 ? 0.7 : 1) * (1.15 - o.st.chin * 0.03) * rand(0.85, 1.15);
    if (busy) dmg *= 1.25;
    dmg *= (f.gy || NOGY).dmg || 1; if ((f.gy || NOGY).ngawur) { const k = Math.random(); dmg *= k < 0.3 ? 0.35 : k > 0.85 ? 2 : 1; if (k > 0.85 && S.gt - S.lastFeed > 1.5) feed(`${f.c.name} asal pukul... eh KENA TELAK! 😳`, true); }
    if (mv.target === "body") { o.sta = Math.max(0, o.sta - mv.sdmg); dmg *= 0.6; }
    if (mv.arm != null && f.inj.arm[mv.arm] > 12) dmg *= 0.8;                       // tangan sakit: pukulan lemah
    if (mv.low || (mv.leg != null && !mv.high && mv.target === "body" && Math.random() < 0.5)) o.inj.leg[Math.random() < 0.5 ? 0 : 1] += dmg * 1.6;
    else if (mv.target === "body") o.inj.body += dmg; else o.inj.head += dmg;
    f.act.hit = true; o.react = o.react0 = 0.3; o.reactKind = mv.target === "body" ? "body" : "head";
    const push = 0.22 + dmg * 0.03 + (mv.push || 0); o.x += dir.x * push; o.z += dir.z * push;
    const side = mv.arm === 0 || mv.leg === 0 ? 1 : -1, big = dmg >= 5.5, P = f.m.pts[mv.leg != null ? (mv.leg ? ID.FR : ID.FL) : mv.arm ? ID.AR : ID.AL];
    Real.jolt(o.m, dir, (mv.target === "body" ? -0.3 : 0.55) + dmg * 0.07, mv.up ? 1 : 0, mv.arc ? side * 1.2 : 0); stop(big ? 0.075 : 0.035); shake(big ? 0.42 : 0.18);
    bits.put("darah", P.x, P.y, P.z, 0, {}); bits.put("konfeti", P.x, P.y, P.z, big ? 7 : 3, { color: ["#ffffff", "#ffe9a8"], speed: 2.4, size: 0.5, life: 0.35 });
    if (big) { sfx.heavy(); S.hype = Math.max(S.hype, 0.5); popText(o.x + rand(-0.4, 0.4), A.fy + 4.4, o.z, pick(["BAK!", "DUG!", "PLAK!", "JEDER!"]), "#ffcf3f"); } else sfx.jab();
    if (big || S.gt - S.lastFeed > 2.2) feed(say(mv.name, f, o), big);
    const rob = isUp(o) && (mv.low ? o.state !== "grabbed" && Math.random() < 0.5 : big && (mv.arc || mv.up || mv.push) && Math.random() < (f.human ? (f.act.fin ? 0.75 : 0.2) : 0.17));
    damage(o, dmg, f, { dir });
    if (rob && isUp(o) && o.state !== "down" && mv.low) { fall(o, dir, 1.2, 2.6, { head: -4 }); down(o, 0.8); popText(o.x, A.fy + 4.2, o.z, "DISAPU!", "#ffcf3f", 2); }
    else if (rob && isUp(o) && o.state !== "down") { fall(o, dir, 3 + dmg * 0.18, mv.up ? 4.4 : 2, { head: 3.5 }); down(o, 0.9); sfx.slam(); if (f.human) cine(o.x, o.z, "ROBOH!", f); }
    else if (!ffa() && isUp(o) && o.state !== "down" && mv.target === "head" && dmg >= 5 && o.hp < 22 && Math.random() < 0.18 * (dmg / 5)) knockdown(o, f, dir);
  }

  // ================= gerak tiap petarung =================
  const limit = () => A.half - (A.edge === "water" ? 0.5 : 0.2);
  function walkToward(f, tx, tz, want, spd, dt, strafe) {
    const d = Math.hypot(tx - f.x, tz - f.z) || 0.01, ang = Math.atan2(tx - f.x, tz - f.z), fwd = clamp((d - want) * 2, -1, 1);
    if (strafe) { f.circle += rand(-0.6, 0.6) * dt; f.circle = clamp(f.circle, -1, 1); }
    const c = strafe ? f.circle * 0.45 : 0;
    let mx = (Math.sin(ang) * fwd + Math.cos(ang) * c) * spd, mz = (Math.cos(ang) * fwd - Math.sin(ang) * c) * spd;
    if (S.slipT > 0) { const k = Math.min(1, dt * 1.8); f.svx = lerp(f.svx || 0, mx, k); f.svz = lerp(f.svz || 0, mz, k); mx = f.svx; mz = f.svz; if (Math.hypot(mx, mz) > 1.3 && Math.random() < dt * 0.3 && ["free", "fetch", "thr"].includes(f.state) && !f.m.rag) { const dir = new V3(mx, 0, mz).normalize(); fall(f, dir, 2.2, 0.9, { head: -3 }); down(f, 0.9); dropProp(f); f.svx = f.svz = 0; popText(f.x, A.fy + 4, f.z, "KEPELESET!", "#8fd0ff", 2); feed(`${f.c.name} kepeleset di lantai basah! 💦`, false); return d; } } else f.svx = f.svz = 0;
    f.x += mx * dt; f.z += mz * dt;
    f.a += clamp(wrapA(ang - f.a), -12 * dt, 12 * dt); const lim = limit(); f.x = clamp(f.x, -lim, lim); f.z = clamp(f.z, -lim, lim); return d;
  }
  const speedOf = (f) => (1.5 + f.st.speed * 0.2) * (f.sta < 30 ? 0.7 : 1) * (1 - Math.min(0.32, Math.max(f.inj.leg[0], f.inj.leg[1]) * 0.012));
  const take = (f, p) => { (f.propN || (f.propN = {}))[p.kind] = (f.propN[p.kind] || 0) + 1; p.holder = f; p.claim = null; f.prop = p; f.wantProp = null; bodies.remove(p.body); p.body = null; world.add(p.mesh); p.mesh.updateMatrixWorld(true); f.pm.copy(p.mesh.matrixWorld).multiply(WEAP[p.kind].MI); f.grabT = 0; sfx.cengkeram(); feed(say("pickup", f, null, { p: PROPS[p.kind].name })); };
  // -------- dikendalikan pemain --------
  const inp = { x: 0, z: 0, q: null, guard: false };
  const press = (k) => { const f = S.me; if (!f) return; if (f.state === "down") { f.mash++; KA.buzz(8); return; } if (f.state === "grabbed") f.mash++; inp.q = { k, t: 0.28 }; };
  function stepHuman(f, dt) {
    f.target = chooseTarget(f); const o = f.target; f.chainT += dt;
    const g = inp.guard && f.sta > 2 && !f.prop; if (g && !f.guard) f.guardT = 0; f.guard = g; f.guardT += dt;
    const spd = speedOf(f) * (g ? 0.45 : 1.45) * (f.prop && WEAP[f.prop.kind].style === "berat" ? 0.8 : 1), lim = limit();
    f.x = clamp(f.x + inp.x * spd * dt, -lim, lim); f.z = clamp(f.z + inp.z * spd * dt, -lim, lim);
    const mv = Math.hypot(inp.x, inp.z), d = o ? dist(f, o) : 99; let want = f.a;
    if (o && (d < 4.5 || mv < 0.2)) want = Math.atan2(o.x - f.x, o.z - f.z); else if (mv > 0.2) want = Math.atan2(inp.x, inp.z);
    f.a += clamp(wrapA(want - f.a), -11 * dt, 11 * dt);
    if (!inp.q) return; const k = inp.q.k; inp.q = null;
    if (k === "jurus") { if (f.sigCharge >= 100 && o && !trySignature(f, o, d)) popText(f.x, A.fy + 4.4, f.z, "DEKATI DULU!", "#f4ead8"); return; }
    if (k === "banting") { if (f.prop) { if (o) startHurl(f); return; } if (o && d < 2.1 && canBeHit(o) && f.sta > 12) { startGrab(f, o); return; } f.act = null; f.state = "reach"; f.t = 0; return; }
    if (k === "aksi") { if (f.prop) { startSwing(f); return; } const p = nearProp(f, 2.3); if (p) { p.claim = f; f.state = "fetch"; f.wantProp = p; f.t = 0; return; } const sp = spots.find((s) => Math.hypot(s.x - f.x, s.z - f.z) < 1.7); if (sp && d < 7.5 && d > 2.4) { f.state = "climbTo"; f.spot = sp; f.t = 0; return; } startPunch(f, f.chain >= 2 && f.chainT < 0.7 ? "spin" : "kick"); f.act.fin = f.act.k === "spin"; f.chain = 0; return; }
    if (f.prop) { startSwing(f); return; }
    f.chain = f.chainT < 0.65 ? (f.chain + 1) % 4 : 0; f.chainT = 0; startPunch(f, ["jab", "cross", "hook", "upper"][f.chain]); f.act.fin = f.chain === 3;
  }
  const SWT = { pentung: [0.44, 0.1], satu: [0.3, 0.09], berat: [0.58, 0.13] };
  function stepFighter(f, dt) {
    if (f.gone) return;
    f.t += dt; if (f.react > 0) f.react -= dt; if (!f.m.g.visible && !["ram", "tikus", "swim", "ko"].includes(f.state)) f.m.g.visible = true; if (f.state !== "stun") f.stunAcc = 0; if (f.stunImm > 0) { f.stunImm -= dt; if (f.state === "stun" && f.t < 0.05) { f.state = "free"; f.stunT = 0; } } if (f.kebalT > 0) { f.kebalT -= dt; if (Math.random() < dt * 14) { const b = f.m.pts[(Math.random() * 13) | 0]; bits.put("percik", b.x, b.y, b.z, 1, { speed: 0.8, life: 0.5, color: "#ffd84a" }); } } if (inp.q && f.human && (inp.q.t -= dt) < 0) inp.q = null;
    if (f.state === "ko") { f.elimT += dt; if (f.elimT > 3) f.gone = true; return; }
    if (f.state !== "punch" && f.state !== "grab") f.sta = Math.min(100, f.sta + (2.5 + f.st.stamina * 0.45) * (f.human ? (f.guard ? 0.3 : 2.4) : 1) * dt);
    const fight = S.phase === "fight"; if (f.state !== "free") f.guard = f.human && f.guard && f.state === "free";
    switch (f.state) {
      case "free": {
        if (!fight) break;
        f.sigCharge = Math.min(100, f.sigCharge + dt * 2.5);
        if (f.human) { stepHuman(f, dt); break; }
        const o = f.target && isUp(f.target) ? f.target : chooseTarget(f); f.target = o;
        if (o) { let want = f.prop ? 1.9 : PLANS[planOf(f)].dist; if (!ffa() && o.state === "down") want = 5; walkToward(f, o.x, o.z, want, speedOf(f) * (f.prop ? 0.95 : 1), dt, true); }
        f.think -= dt; if (f.think <= 0) decide(f);
        if (f.sta < 25 && Math.random() < dt * 0.05 && S.gt - S.lastFeed > 4) feed(say("tired", f));
        break;
      }
      case "reach": if (f.t > 0.4) f.state = "free"; break;
      case "punch": {
        const a = f.act; if (!a) { f.state = "free"; break; } a.t += dt;
        if (f.target) walkToward(f, f.target.x, f.target.z, 1.6, speedOf(f) * (f.human ? 0.9 : 0.3), dt, false);
        if (!a.resolved && a.t >= a.wind) { a.resolved = true; resolve(f); }
        if (f.state === "punch" && a.t >= a.wind + a.mv.act + a.mv.rec * (f.human && inp.q ? 0.45 : 1)) {
          f.state = "free"; f.act = null; const o2 = f.target, cb = (f.gy || NOGY).combo || 0, maxC = a.mv.chain ? 6 : 3;
          if (!f.human && cb && o2 && canBeHit(o2) && f.sta > 15 && f.combo < maxC && dist(f, o2) < 2.3 && Math.random() < cb) { f.combo++; const nx = a.mv.chain ? (a.k === "chain" ? "chainR" : "chain") : styleMove(f, ["jab", "cross"], true); startPunch(f, nx); if (f.combo === 3 && S.gt - S.lastFeed > 1.5) feed(a.mv.chain ? `${f.c.name} pukulan beruntun Wing Chun! Tak-tak-tak-tak! 👊👊👊` : `Combo ${f.c.name}! ${f.combo + 1} pukulan masuk beruntun!`, true); }
        }
        break;
      }
      case "stun": f.stunAcc = (f.stunAcc || 0) + dt; if (f.stunAcc > 3.2) f.stunT = Math.min(f.stunT, 0.15); f.stunT -= dt; if (f.stunT <= 0) { f.state = "free"; f.think = 0.3; f.stunAcc = 0; f.stunImm = 1.2; } break;
      case "fetch": {
        const p = f.wantProp;
        if (!p || !p.alive || p.holder || !p.body) { f.state = "free"; if (p && p.claim === f) p.claim = null; break; }
        const d = walkToward(f, p.x, p.z, 0.6, speedOf(f) * 1.25, dt, false);
        if (d < 0.95) { f.state = "lift"; f.t = 0; } else if (f.t > 4) { f.state = "free"; p.claim = null; }
        break;
      }
      case "lift": { // jongkok, raih, angkat
        const p = f.wantProp; if (p && f.t >= 0.2) { if (p.alive && !p.holder && p.body) take(f, p); else f.wantProp = null; } if (f.t > 0.5) { f.state = "free"; f.think = 0.25; } break;
      }
      case "swing": {
        const o = f.target, p = f.prop; if (!p) { f.state = "free"; break; }
        const W = WEAP[p.kind], [tw, ts] = SWT[W.style]; if (o && f.t < tw) walkToward(f, o.x, o.z, 1.75, speedOf(f) * 0.6, dt, false);
        if (f.t >= tw && !f.wh) { f.wh = 1; sfx.whoosh(W.style === "berat" ? 1.4 : 1); }
        if (f.t >= tw + ts * 0.8 && !f.swung) {
          f.swung = true; f.wh = 0;
          if (o && canBeHit(o) && dist(f, o) < 3 && !(o.human && o.guard && o.guardT < 0.25)) {
            const dir = dirTo(f, o), h = o.m.pts[ID.HD], P = new V3(h.x - dir.x * 0.4, h.y, h.z - dir.z * 0.4), dmg = PROPS[p.kind].dmg * (0.8 + f.st.power * 0.04) * 0.85, nm = PROPS[p.kind].name.toUpperCase(), tangkis = o.human && o.guard;
            feed(say("prop", f, o, { p: nm }), true); stop(W.style === "berat" ? 0.14 : 0.11); Real.jolt(o.m, dir, 1.6, 0, W.style === "berat" ? 0 : 0.8); sfx.heavy(); flash(0.28);
            const side = new V3(Math.cos(f.a), 0.6, -Math.sin(f.a)).multiplyScalar(rand(-1.5, 1.5)).addScaledVector(dir, 2.4); const zap = p.kind === "raket", spray = p.kind === "apar"; wear(p, P, side);
            cine(o.x, o.z, zap ? "KESETRUM!" : pick([`PAKAI ${nm}!`, "PRAAAK!", "BLETAK!"]), f, 2.6);
            if (zap) { damage(o, dmg * (tangkis ? 0.4 : 1), f, { big: true, dir }); if (isUp(o) && o.state !== "down") { o.state = "stun"; o.stunT = 1.8; o.zap = 1.1; o.t = 0; } }
            else { if (!tangkis) { fall(o, dir, W.style === "berat" ? 2.6 : 4.4, W.style === "berat" ? 0.4 : 2.6, { head: 6, headUp: W.style === "berat" ? -5 : 1 }); down(o, 1.15); } damage(o, dmg * (tangkis ? 0.4 : 1), f, { big: true, dir }); if (spray) for (let i = 0; i < 12; i++) later(i * 0.04, () => bits.put("debu", P.x, P.y, P.z, 5, { color: "#ffffff", size: 3, life: 1.4, speed: 3 })); }
            if (f.human) KA.event("brawl_combo", 0);
          } else { if (o && o.human && o.guard && dist(f, o) < 3) { sfx.parry(); popText(o.x, A.fy + 4.6, o.z, "TANGKIS PAS!", "#8fe0ff", 3); if (S.cine) S.slowT = 0.4; S.slowK = 0.35; KA.event("brawl_parry", 1); dropProp(f); f.state = "stun"; f.stunT = 1.2; f.t = 0; break; } sfx.whiff(); if (W.style === "berat" && f.prop) { const X = f.x + Math.sin(f.a) * 1.5, Z = f.z + Math.cos(f.a) * 1.5; shake(0.35); sfx.slam(); dust(X, Z, 8); } }
        }
        if (f.t >= tw + ts + 0.42) { f.state = "free"; f.swung = false; f.think = 0.35; }
        break;
      }
      case "hurl": {
        const o = f.target; if (o) f.a += clamp(wrapA(Math.atan2(o.x - f.x, o.z - f.z) - f.a), -10 * dt, 10 * dt); if (!f.prop && !f.swung) { f.state = "free"; break; }
        if (f.t >= 0.46 && !f.swung) { f.swung = true; if (o) { const p = release(f); if (p.sig) p.hp = 1; feed(say("hurl", f, o, { p: PROPS[p.kind].name }), true); launch(f, o, p.mesh, p.kind, { prop: p }); } }
        if (f.t >= 0.85) { f.state = "free"; f.swung = false; } break;
      }
      case "lob": {
        const o = f.target; if (o) f.a += clamp(wrapA(Math.atan2(o.x - f.x, o.z - f.z) - f.a), -10 * dt, 10 * dt);
        if (f.t >= 0.5 && !f.swung) { f.swung = true; const s = f.sig; if (o) { launch(f, o, f.lobMesh, s.sig === "cat" ? "kucing" : s.obj, { cat: s.sig === "cat", stun: !!s.stun, name: s.name, light: s.rain ? 1 : 0 }); if (s.kick) { sfx.heavy(); stop(0.06); } if (s.rain) for (let i = 1; i < s.rain; i++) later(i * 0.11, () => { if (!isUp(o)) return; const m = Real.model(s.obj); m.position.copy(f.m.pts[ID.AR]); world.add(m); launch(f, o, m, s.obj, { name: s.name, light: i < s.rain - 1 ? 1 : 0 }); }); } else world.remove(f.lobMesh); f.lobMesh = null; }
        if (f.t >= 0.95) { f.state = "free"; f.swung = false; } break;
      }
      case "climbTo": { const s = f.spot, d = walkToward(f, s.x, s.z, 0, speedOf(f) * 1.2, dt, false); if (d < 0.5) { f.state = "perch"; f.t = 0; f.x = s.x; f.z = s.z; dropProp(f); } else if (f.t > 4) f.state = "free"; break; }
      case "perch": {
        const s = f.spot, k = clamp(f.t / 0.5, 0, 1); f.y = s.h * (k * k * (3 - 2 * k)); const o = chooseTarget(f); f.target = o; if (o) f.a = Math.atan2(o.x - f.x, o.z - f.z);
        if (f.t >= 1.05) {
          f.state = "air"; f.airDmg = 0; sfx.whoosh(1.3); if (!o) { f.vx = f.vz = 0; f.vy = 2; f.diving = false; break; }
          const T = 0.78; f.vx = (o.x - f.x) / T; f.vz = (o.z - f.z) / T; f.vy = -s.h / T + 0.5 * 22 * T; f.diving = true; f.diveTarget = o; if (S.cine) S.slowT = 0.5; S.slowK = 0.45; S.hype = 1; feed(say("dive", f, o, { s: s.name }), true);
        }
        break;
      }
      case "grabbed": if (f.human && f.by && f.by.grab && f.mash > 5 && f.by.t < 0.6 && f.by.grab.kind !== "choke") { const b = f.by; f.mash = 0; b.grab = null; b.state = "stun"; b.stunT = 0.6; f.state = "down"; f.downT = 0.25; f.m.pins.length = 0; popText(f.x, A.fy + 4.4, f.z, "LEPAS!", "#8fe0ff", 2.8); } break;
      case "grab": stepGrab(f, dt); break;
      case "frozen": break;
      case "kerja": if (!S.ev || (S.ev.k !== "bos" && S.ev.k !== "ultah")) { f.state = "free"; } break;
      case "elus": { const E = S.ev; if (!E || E.k !== "kucing") { f.state = "free"; break; } const d2 = walkToward(f, E.x, E.z, 0.9, speedOf(f), dt, false); if (d2 < 1.2 && !f.petT) f.petT = 0.001; if (f.petT) { f.petT += dt; if (f.petT > 1.6) { f.petT = 0; f.state = "free"; f.hp = Math.min(100, f.hp + 5); popText(f.x, A.fy + 4.2, f.z, "PUS PUS~ ❤", "#ff9ec0", 2); feed(`${f.c.name} berhenti tarung buat ngelus kucing. Damai sejenak. 🐈`, false); KA.event("kucing", 1); sfx.meow(); } } if (f.t > 7) { f.state = "free"; f.petT = 0; } break; }
      case "thr": { const e2 = f.envT; if (!e2 || e2.taken || !S.ev || (S.ev.k !== "thr" && S.ev.k !== "gorengan") || f.t > 5) { f.state = "free"; break; } walkToward(f, e2.b.p.x, e2.b.p.z, 0.3, speedOf(f) * 1.35, dt, false); break; }
      case "tapa": if (f.t > 0.9) { f.state = "free"; f.think = 0.2; } break;
      case "nasihat": { const o = f.nsh; if (o) f.a += clamp(wrapA(Math.atan2(o.x - f.x, o.z - f.z) - f.a), -6 * dt, 6 * dt); if (f.t > 2.6) { f.state = "free"; f.think = 0.2; if (o && o.state === "dengar") { o.state = "stun"; o.stunT = 0.8; o.t = 0; o.sta = Math.max(0, o.sta - 40); o.sigCharge = Math.max(0, o.sigCharge - 50); popText(o.x, A.fy + 4.4, o.z, "TERHARU...", "#bfe0ff", 1.8); } } break; }
      case "dengar": if (f.t > 3) { f.state = "free"; } break;
      case "hack": { const o = f.hk; if (f.t > 1.1 && !f.hkDone) { f.hkDone = 1; S.hackT = 2.6; sfx.hantam("setrum", true); if (o && canBeHit(o)) { damage(o, 9, f, { dir: dirTo(f, o) }); if (isUp(o) && o.state !== "down") { o.state = "stun"; o.stunT = 2.2; o.zap = 1.2; o.t = 0; } popText(o.x, A.fy + 4.6, o.z, "ERROR 404!", "#5cf08a", 2.4); cine(o.x, o.z, "KE-HACK!", f, 2.2); feed(`${f.c.name} nge-hack sistem ${o.c.name}. Badannya ikut nge-lag!`, true); } }
        if (f.t > 1.6) { f.state = "free"; f.hkDone = 0; if (f.hkMesh) { bodies.add(f.hkMesh, { v: new V3(0, 2, 0), life: 1.2, junk: 1 }); f.hkMesh = null; } } break; }
      case "dodong": if (f.t > f.dkT || !fight) { f.state = "free"; f.think = 0.2; } break;
      case "ram": {
        const R = S.ride; if (!R) { f.state = "free"; f.m.g.visible = true; break; } R.t += dt;
        if (R.t > 0.35 && !R.stopT) {
          // ujung depan mobil tidak boleh lewat tali: ngerem sebelum tepi
          const fx = R.x + R.dir.x * R.L * 0.62, fz = R.z + R.dir.z * R.L * 0.62, room = (A.half - 0.35) - Math.max(Math.abs(fx), Math.abs(fz)) - ((A.solids || []).some((r) => fx > r.x0 - 0.3 && fx < r.x1 + 0.3 && fz > r.z0 - 0.3 && fz < r.z1 + 0.3) ? 9 : 0);
          R.v = Math.min(R.sp, R.v + R.sp * 2.4 * dt, Math.max(0, room) * 7);
          if (isUp(R.o) && !R.hit.length) { const want = Math.atan2(R.o.x - R.x, R.o.z - R.z), cur = Math.atan2(R.dir.x, R.dir.z), na = cur + clamp(wrapA(want - cur), -1.6 * dt, 1.6 * dt); R.dir.set(Math.sin(na), 0, Math.cos(na)); }
          R.x += R.dir.x * R.v * dt; R.z += R.dir.z * R.v * dt; R.mesh.position.set(R.x, A.fy + (R.bike ? 0 : Math.abs(Math.sin(R.t * 30)) * 0.03 * Math.min(1, R.v / 4)), R.z); R.mesh.rotation.z = R.bike ? 0 : Math.sin(R.t * 23) * 0.006 * R.v; R.mesh.rotation.y = Math.atan2(R.dir.x, R.dir.z) + (R.rev ? Math.PI : 0);
          if (R.rev && (R.beep -= dt) < 0) { R.beep = 0.3; beep(1180, 0.15, "square", 0.08); popText(R.x, A.fy + 4.4, R.z, "TIT!", "#ffd84a", 1.4); }
          if (!R.bike && Math.random() < dt * 20) bits.put("debu", R.x - R.dir.x * R.L, A.fy + 0.3, R.z - R.dir.z * R.L, 2, { speed: 1, life: 0.6, size: 1.2, color: "#9a9590" });
          const nx = R.x + R.dir.x * R.L * 0.8, nz = R.z + R.dir.z * R.L * 0.8;
          S.f.forEach((x) => { if (x === f || R.hit.includes(x) || !isUp(x) || x.state === "ram" || x.state === "tikus" || x.state === "frozen" || !x.m.g.visible) return; if (Math.hypot(x.x - nx, x.z - nz) < (R.bike ? 1.3 : 1.7) || Math.hypot(x.x - R.x, x.z - R.z) < (R.bike ? 1.0 : 1.5)) {
            R.hit.push(x); const dir = R.dir.clone(); dir.x += rand(-0.25, 0.25); dir.normalize(); if (x.grab) releaseGrab(x); dropProp(x);
            stop(0.16); shake(1); flash(0.45); sfx.heavy(); sfx.crash(); crowdRoar(1.6); if (R.kind === "mobil") KA.fx("horn");
            fall(x, dir, R.bike ? 6 : 8.5, R.bike ? 3.4 : 4.6, { head: 7, headUp: 3 }); down(x, 1.4); damage(x, R.bike ? 16 : R.rev ? 22 : 20, f, { big: true, dir });
            bits.put("serpih", x.x, A.fy + 1.5, x.z, 16, { color: ["#cfd5dc", "#33363c"], speed: 3, life: 3 }); cine(x.x, x.z, R.bike ? "KRING! BRUK!" : R.rev ? "TIT TIT... BRAK!" : "DITABRAK!", f, 2.0);
            feed(R.bike ? `${f.c.name} gowes kencang dan menyeruduk ${x.c.name}! 🚲` : R.rev ? `Mobil box ${f.c.name} mundur pelan... dan ${x.c.name} tidak sempat kabur! 🚚` : `${f.c.name} masuk ring nyetir mobil dan menabrak ${x.c.name}! 🚗`, true);
          } });
          if (R.hit.length && R.t > 0.35) R.out += R.v * dt; if (R.out > 2.2 || R.t > 3.2 || room < 0.08) { R.stopT = 0.001; R.v = 0; if (room < 0.08 && !R.bike) { shake(0.35); sfx.hantam("kardus", false); } else sfx.whiff(); }
          // orang yang tidak ditabrak (sedang diam/beku) didorong minggir, bukan ditembus
          const px = -R.dir.z, pz = R.dir.x; S.f.forEach((x) => { if (x === f || R.hit.includes(x) || !x.m.g.visible || x.m.rag) return; const rx = x.x - R.x, rz = x.z - R.z, al = rx * R.dir.x + rz * R.dir.z, la = rx * px + rz * pz, W2 = R.bike ? 0.7 : 1.15; if (Math.abs(al) < R.L * 0.75 && Math.abs(la) < W2) { const k = Math.min(W2 - Math.abs(la), 6 * dt + 0.02) * (la < 0 ? -1 : 1); x.x = clamp(x.x + px * k, -limit(), limit()); x.z = clamp(x.z + pz * k, -limit(), limit()); } });
        }
        if (R.bike) { f.x = R.x; f.z = R.z; f.a = Math.atan2(R.dir.x, R.dir.z); f.ph += R.v * dt * 1.6; }
        if (R.stopT) { R.stopT += dt; if (R.stopT > 0.35 && !R.bike && !f.m.g.visible) { const sx = Math.cos(f.a) * 1.6; f.x = clamp(R.x + Math.cos(Math.atan2(R.dir.x, R.dir.z)) * 1.7, -limit(), limit()); f.z = clamp(R.z - Math.sin(Math.atan2(R.dir.x, R.dir.z)) * 1.7, -limit(), limit()); f.m.g.visible = true; dust(f.x, f.z, 10); } if (R.stopT > (R.bike ? 0.5 : 1.3)) endRide(); }
        break;
      }
      case "tikus": {
        const T2 = f.tk, o = T2 && T2.o; if (!o) { f.state = "free"; f.m.g.visible = true; break; }
        if (f.t > 0.22 && f.m.g.visible && !T2.done) { f.m.g.visible = false; dust(f.x, f.z, 20); popText(f.x, A.fy + 4.4, f.z, "WUSSS!", "#ffd84a", 2); feed(`${f.c.name} hilang lewat jalan tikus. Kurir mah hafal semua jalan! 🛵`, true); }
        if (f.t > 1.05 && !T2.done) { T2.done = 1; const b = o.a + Math.PI; f.x = clamp(o.x + Math.sin(b) * 1.5, -limit(), limit()); f.z = clamp(o.z + Math.cos(b) * 1.5, -limit(), limit()); f.a = Math.atan2(o.x - f.x, o.z - f.z); f.m.g.visible = true; dust(f.x, f.z, 20); beep(900, 0.12, "triangle", 0.12, 400); popText(f.x, A.fy + 4.4, f.z, "PAKET!", "#ffd84a", 2.2);
          if (isUp(o) && canBeHit(o)) { f.state = "lob"; f.t = 0.3; f.swung = false; f.lobMesh = Real.model("kardus"); world.add(f.lobMesh); if (o.state === "free" || o.state === "punch") { o.state = "stun"; o.stunT = 0.6; o.t = 0; } } else f.state = "free"; }
        break;
      }
      case "zw": {
        const Z = S.zw, o = Z && Z.o; if (!Z) { f.state = "free"; break; } Z.t += dt;
        if (f.t > 0.55 && f.t < 2.45 && isUp(o)) {
          const d2 = walkToward(f, o.x, o.z, 1.45, 11, dt, false);
          if (d2 < 1.9) { if (!f.act || f.act.t > 0.2) { const k = ["jab", "cross", "hook", "upper", "kick", "spin"][Z.hits % 6]; f.act = { k, mv: MOVES[k], t: 0, wind: 0.05, resolved: true }; Z.hits++; Z.sto += k === "spin" ? 6 : 3.5; const h = o.m.pts[ID.HD]; bits.put("percik", h.x, h.y, h.z, 6, { speed: 3, life: 0.35, color: "#cfe8ff" }); popText(o.x + rand(-0.8, 0.8), A.fy + 3.6 + rand(0, 1.2), o.z, pick(["TIK!", "TAK!", "DUG!", "BUK!"]), "#bfe0ff", 1.5); sfx.jab(); } f.act.t += dt; }
        }
        if (f.t >= 2.6) {
          f.state = "free"; f.act = null; f.think = 0.4; S.zw = null; document.body.classList.remove("beku");
          S.f.forEach((x) => { if (x.state === "frozen") { x.state = "free"; x.frozen = null; x.think = 0.3; } });
          announce("WAKTU JALAN LAGI!", 1.1);
          if (o && isUp(o)) { const dir = dirTo(f, o); stop(0.18); shake(1); flash(0.5); sfx.heavy(); sfx.heavy(); crowdRoar(1.6); fall(o, dir, 7, 3.2, { head: 8, headUp: 2 }); down(o, 1.4); damage(o, Math.min(34, Z.sto), f, { big: true, dir }); feed(`⏱️ ${Z.hits} pukulan masuk sekaligus! ${o.c.name} terpental!`, true); cine(o.x, o.z, Z.hits + " HIT!", f, 2.2); }
        }
        break;
      }
      case "air": stepAir(f, dt); break;
      case "down": {
        f.y = 0; if (f.counting) { updateCount(f, dt); break; }
        f.downT -= dt * (f.human ? 1 + f.mash * 0.25 : 1);
        if (f.downT <= 0 && f.hp > 0 && f.m.still > 0.05 || f.downT < -1.2) getUp(f, 0.5);
        break;
      }
      case "swim": if (f.t > 1.8) { f.m.g.visible = true; const lim = A.half - 0.6; f.x = clamp(f.x, -lim, lim); f.z = clamp(f.z, -lim, lim); f.y = 0; f.state = "free"; f.m.rag = false; feed(`${f.c.name} naik lagi ke rakit, basah kuyup! 😂`); for (let i = 0; i < 3; i++) decal("air", f.x + rand(-0.5, 0.5), f.z + rand(-0.5, 0.5), 0.6); } break;
      default: break;
    }
  }
  function getUp(f, think) { f.state = "free"; f.counting = false; f.think = think; f.mash = 0; f.m.pose.py = -0.72; f.m.pose.pp = 0.5; f.m.pv = {}; { const P = f.m.pts, I = Real.ID, dx = P[I.HD].x - (P[I.HL].x + P[I.HR].x) / 2, dz = P[I.HD].z - (P[I.HL].z + P[I.HR].z) / 2; if (dx * dx + dz * dz > 0.04) f.a = Math.atan2(dx, dz); } Real.ragOff(f.m, 0.9); f.lx = f.x; f.lz = f.z; }
  // pasang badan lawan pada posisi tertentu: c tengah badan, U arah kepala, F arah muka
  function pinTorso(o, c, U, F, w) {
    const R = new V3().crossVectors(U, F), D = Real.DIM, P = [[ID.HL, -D.hx, -0.52], [ID.HR, D.hx, -0.52], [ID.SL, -D.sx, 0.52], [ID.SR, D.sx, 0.52]];
    o.m.pins = P.map(([i, x, y]) => ({ i, w, t: c.clone().addScaledVector(R, x).addScaledVector(U, y) })); o.x = c.x; o.z = c.z;
  }
  const loc = (f, x, y, z) => { const s = Math.sin(f.a), c = Math.cos(f.a); return new V3(f.x + x * c + z * s, A.fy + y, f.z - x * s + z * c); };
  const dirL = (f, x, y, z) => { const s = Math.sin(f.a), c = Math.cos(f.a); return new V3(x * c + z * s, y, -x * s + z * c); };
  const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  function landed(f, o, dmg, label, dir) {
    o.m.pins.length = 0; const lim = A.half; { const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz); if (d < 1.2) { const ux = d > 0.05 ? dx / d : Math.sin(f.a), uz = d > 0.05 ? dz / d : Math.cos(f.a), sh = 1.2 - d; o.x += ux * sh; o.z += uz * sh; for (const P of o.m.pts) { P.x += ux * sh; P.z += uz * sh; } } } o.x = clamp(o.x, -lim, lim); o.z = clamp(o.z, -lim, lim); sfx.slam(); dust(o.x, o.z, 16); shake(0.95); stop(0.1); cine(o.x, o.z, label, f, 1); o.state = "down"; o.downT = 1.4; o.y = 0; f.grab = null;
    for (let i = 0; i < 13; i++) { const p = o.m.pts[i], q = o.m.prev[i]; q.lerp(p, 0.7); q.y = p.y + 0.02; }
    S.f.forEach((x) => { if (x !== f && x !== o && x.state === "free" && dist(x, o) < 2) Real.jolt(x.m, dirTo(o, x), 0.5); }); damage(o, dmg * (0.8 + f.st.power * 0.04), f, { big: true, dir });
  }
  function stepGrab(f, dt) {
    const G = f.grab, o = G && G.o;
    if (!o || !isUp(o) || o.state !== "grabbed") { if (G) releaseGrab(f); f.state = f.state === "grab" ? (f.t > 0.9 || !G ? "free" : "free") : f.state; return; }
    const t = f.t, w = clamp(t / 0.22, 0.08, 0.95);
    if (G.kind === "slam") {
      const up = ease((t - 0.2) / 0.42), dn = ease((t - 1.0) / 0.15), y = lerp(lerp(2.0, 3.85, up), 0.4, dn), z = lerp(lerp(0.85, 0.4, up), 1.45, dn), k = ease((t - 0.18) / 0.4);
      const U = dirL(f, k, 1 - k + 0.001, 0).normalize(), F = dirL(f, 0, k, -(1 - k) - 0.001).normalize(); F.addScaledVector(U, -F.dot(U)).normalize(); pinTorso(o, loc(f, 0, y, z), U, F, w); G.c = [y, z, up, dn];
      if (t > 0.6 && !G.said) { G.said = 1; S.hype = 1; crowdRoar(1); }
      if (t >= 1.15) { feed(say("slam", f, o), true); landed(f, o, 13, "BANTING!", dirL(f, 0, 0, 1)); f.t = 0; f.state = "reach"; f.think = 0.4; }
    } else if (G.kind === "suplex") {
      const th = -2.75 * Math.pow(clamp((t - 0.25) / 0.6, 0, 1), 1.5), c = Math.cos(th), s = Math.sin(th), R = (y, z) => [y * c - z * s, y * s + z * c], pv = [0.95, -0.15], [cy, cz] = R(0.75, 1.15), U = R(1, 0), F = R(0, -1);
      pinTorso(o, loc(f, 0, Math.max(0.35, pv[0] + cy), pv[1] + cz), dirL(f, 0, U[0], U[1]), dirL(f, 0, F[0], F[1]), w); G.th = th;
      if (t >= 0.85) { feed(say("suplex", f, o), true); landed(f, o, 15, "SUPLEX!", dirL(f, 0, 0, -1)); Real.ragOn(f.m, dirL(f, 0, -1.2, 1.4)); f.state = "down"; f.downT = 0.45; }
    } else if (G.kind === "choke") {
      const c = loc(f, 0, 0, 0.95); o.x = lerp(o.x, c.x, Math.min(1, dt * 12)); o.z = lerp(o.z, c.z, Math.min(1, dt * 12)); o.a = f.a + Math.PI; G.tick += dt;
      if (G.tick >= 0.3) { G.tick = 0; damage(o, G.kunci ? 4 : 2.6, f, {}); Real.jolt(o.m, dirL(f, rand(-1, 1), 0, 0.5), 0.5); }
      if (t > 0.05 && !G.said) { G.said = true; if (G.kunci) { cine(o.x, o.z, "KUNCI!", f, 2.2); feed(pick([`${f.c.name} kunci leher ${o.c.name} dari belakang, jiu-jitsu! 😵`, `KUNCIAN ${f.c.name.toUpperCase()}! ${o.c.name} tepuk-tepuk minta ampun!`]), true); } else { cine(o.x, o.z, "DILILIT!", f, 2.2); feed(`${f.c.name} lilit leher ${o.c.name} pakai ${f.sig.obj === "mouse" ? "kabel mouse" : "kabel LAN"}! 😵`, true); } }
      if (f.state === "grab" && f.grab && t >= (G.kunci ? 2.2 : 1.8)) { if (G.coil) G.coil.forEach((m) => world.remove(m)); G.coil = null; if (G.kunci) o.sta = Math.max(0, o.sta - 30); const d = dirL(f, 0, 0, 1); f.grab = null; o.state = "down"; o.downT = 0.8; fall(o, d, 2.2, 0.5); f.state = "free"; f.think = 0.4; }
    } else { // putar lalu lempar
      if (G.end == null) { const lim = A.half, e = A.edge === "water" || ffa() && A.edge === "ropes" ? (Math.abs(f.x) > Math.abs(f.z) ? Math.atan2(Math.sign(f.x), 0) : Math.atan2(0, Math.sign(f.z) || 1)) : Math.atan2(-f.x + rand(-2, 2), -f.z + rand(-2, 2)); G.a0 = f.a; G.end = TAU * 2 + ((wrapA(e - f.a) + TAU) % TAU); }
      const k = clamp((t - 0.35) / 1.05, 0, 1); f.a = G.a0 + G.end * k * k; const sp = k, r = lerp(0.95, 1.75, ease(t / 0.8)), y = lerp(0.9, 1.75, ease(t / 0.6));
      const U = dirL(f, 0, lerp(0.5, 0.12, sp), 1).normalize(), F = dirL(f, 0, 1, -0.1); F.addScaledVector(U, -F.dot(U)).normalize(); pinTorso(o, loc(f, 0, y, r), U, F, w); o.m.pins.push({ i: ID.FL, w, t: loc(f, -0.12, 1.55, 0.72) }, { i: ID.FR, w, t: loc(f, 0.12, 1.55, 0.72) });
      if (k > 0.35) S.f.forEach((x) => { if (x !== f && x !== o && canBeHit(x) && dist(x, o) < 1.3 && !G.hit.includes(x)) { G.hit.push(x); const d = dirTo(f, x); sfx.heavy(); stop(0.05); fall(x, d, 4, 2.4); down(x, 1); damage(x, 7, f, { dir: d }); feed(`${x.c.name} kesabet badan ${o.c.name}!`, true); } });
      if (k > 0.2 && !G.wh) { G.wh = 1; later(0.2, () => sfx.whoosh(1)); later(0.45, () => sfx.whoosh(1.2)); }
      if (k >= 1) {
        const pw = 8.5 + f.st.power * 0.6, d = dirL(f, 0, 0, 1); o.m.pins.length = 0; o.state = "air"; o.vx = d.x * pw; o.vz = d.z * pw; o.vy = 5.5; o.y = 1.3; o.airDmg = 9 * (0.8 + f.st.power * 0.04); o.by = f; o.diving = false; f.grab = null; Real.ragOn(o.m, new V3(o.vx, o.vy, o.vz), new V3(d.z, 0, -d.x), 5); o.m.pts.forEach((p, i) => o.m.prev[i].copy(p).addScaledVector(new V3(o.vx, o.vy, o.vz), -1 / 60));
        feed(say("throw", f, o), true); sfx.whoosh(1.5); S.hype = 1; f.state = "reach"; f.t = 0; f.think = 0.5;
      }
    }
  }
  function stepAir(f, dt) {
    f.vy -= 22 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt;
    const H = A.half, canFlyOut = A.edge === "water" || (A.edge === "ropes" && ffa() && f.y > 1.0);
    if (!canFlyOut) ["x", "z"].forEach((k) => { if (Math.abs(f[k]) > H) { const v = "v" + k; if (A.edge === "ropes" && Math.abs(f[v]) > 2) { hitRope(f.x, f.z, 1); sfx.tali(); } f[k] = Math.sign(f[k]) * H; f[v] *= -0.5; if (f.m.rag) f.m.pts.forEach((p, i) => { f.m.prev[i][k] = p[k] + (p[k] - f.m.prev[i][k]) * 0.5; }); } });
    const nowOut = Math.abs(f.x) > H + 0.3 || Math.abs(f.z) > H + 0.3, gr = nowOut ? (A.edge === "water" ? 0.25 - A.fy : -A.fy) : 0;
    if (f.y > gr) return;
    f.y = 0;
    if (nowOut && canFlyOut) { f.x = clamp(f.x, -H - 2.2, H + 2.2); f.z = clamp(f.z, -H - 2.2, H + 2.2); outOfArena(f); return; }
    f.x = clamp(f.x, -H, H); f.z = clamp(f.z, -H, H);
    if (f.diving) {
      const o = f.diveTarget, d = new V3(f.vx, 0, f.vz).normalize(); f.diving = false; Real.ragOn(f.m, new V3(f.vx * 0.3, 0, f.vz * 0.3));
      if (o && canBeHit(o) && dist(f, o) < 1.9) { sfx.slam(); stop(0.13); dust(o.x, o.z, 16); shake(1); cine(o.x, o.z, "GEPENG!", f, 1.2); fall(o, d, 2, 0.2, { headUp: -3, head: 1 }); down(o, 1.5); damage(o, 18 * (0.8 + f.st.power * 0.04), f, { big: true, dir: d }); if (isUp(f)) { f.state = "down"; f.downT = 0.6; } }
      else { popText(f.x, A.fy + 3.6, f.z, "MELESET!", "#f4ead8"); sfx.slam(); dust(f.x, f.z, 10); if (isUp(f)) { f.state = "down"; f.downT = 1.1; } damage(f, 5, null); }
      return;
    }
    sfx.slam(); dust(f.x, f.z, 12); shake(0.6); if (isUp(f)) { f.state = "down"; f.downT = 1.2; }
    if (f.airDmg) { const dmg = f.airDmg; f.airDmg = 0; cine(f.x, f.z, "GEDEBUK!", f.by, 1); damage(f, dmg, f.by, { big: true }); }
  }
  function updateCount(f, dt) {
    f.downT += dt; if (f.count >= 10 || S.phase !== "fight") return;
    const bangun = () => { f.hp = Math.max(f.hp, 14 + f.st.chin * 2.5); getUp(f, 0.8); feed(`${f.c.name} bangun lagi! Penonton bergemuruh!`, true); crowdRoar(1.4); };
    if (f.human && f.mash >= 8 + f.kdTotal * 5 && f.count >= 2) { bangun(); return; }
    if (f.downT >= 1) {
      f.downT = 0; f.count++; sfx.count(); announce(`<small>${f.human ? "KETUK TERUS BIAR BANGUN!" : "WASIT MENGHITUNG"}</small>${f.count}`, 0.9);
      if (!f.human && f.count >= 3 && f.count < 10) { const p = clamp((f.st.chin * 0.07 + f.sta / 250) * (1 - 0.22 * (f.kdTotal - 1)), 0.05, 0.85) * (f.count >= 6 ? 1.2 : 0.6); if (Math.random() < p) { bangun(); return; } }
      if (f.count >= 10) { const w = other(f); announce("K.O.!", 2); feed(`K.O.! ${w.c.name} MENANG!`, true); crowdRoar(1.5); cine(f.x, f.z, "", w, 0.8); S.phase = "end"; later(1.6, () => endFight(w, "KO", `KO di ronde ${S.round}`)); }
    }
  }
  function separate() {
    const solid = S.f.filter((f) => !f.gone && ["free", "punch", "swing", "hurl", "lob", "fetch", "lift", "climbTo", "down", "stun", "reach"].includes(f.state));
    for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i], b = solid[j], d = dist(a, b), minD = ffa() && a.target !== b && b.target !== a ? 1.8 : 1.15;
      if (d < minD && d > 0.001) { const k = (minD - d) / 2, ux = (b.x - a.x) / d, uz = (b.z - a.z) / d; if (a.state !== "down") { a.x -= ux * k; a.z -= uz * k; } if (b.state !== "down") { b.x += ux * k; b.z += uz * k; } }
    }
    if (A.obst || A.glass) {
      const R2 = 0.42, rects = (A.obst || []).concat((A.glass || []).filter((g2) => !g2.broken && !g2.edge).map((g2) => ({ x0: g2.x0 - 0.12, x1: g2.x1 + 0.12, z0: g2.z0 - 0.12, z1: g2.z1 + 0.12 })));
      S.f.forEach((f) => { if (f.gone || f.m.rag || ["climbTo", "perch", "air", "ram", "tikus", "swim", "ko", "grabbed"].includes(f.state)) return; for (const r of rects) { const R3 = R2 + (r.pad || 0), x0 = r.x0 - R3, x1 = r.x1 + R3, z0 = r.z0 - R3, z1 = r.z1 + R3; if (f.x <= x0 || f.x >= x1 || f.z <= z0 || f.z >= z1) continue; const dl = f.x - x0, dr = x1 - f.x, dn = f.z - z0, df = z1 - f.z, m = Math.min(dl, dr, dn, df), t = f.target; if (m === dl) f.x = x0; else if (m === dr) f.x = x1; else if (m === dn) f.z = z0; else f.z = z1; if (t) { if (m === dl || m === dr) f.z += Math.sign(t.z - f.z || 1) * 0.04; else f.x += Math.sign(t.x - f.x || 1) * 0.04; } } });
    }
  }
  // ---------- tembok & kaca ----------
  let crackTex = null;
  const crackMat = () => { if (!crackTex) crackTex = Real.canvasTex(256, 256, (x, W) => { x.clearRect(0, 0, W, W); x.strokeStyle = "rgba(40,34,30,.85)"; x.lineCap = "round"; const br = (px, py, a, l, w) => { if (l < 8 || w < 0.6) return; const nx = px + Math.cos(a) * l, ny = py + Math.sin(a) * l; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); br(nx, ny, a + rand(-0.5, 0.5), l * 0.72, w * 0.75); if (Math.random() < 0.55) br(nx, ny, a + rand(-1.2, 1.2), l * 0.5, w * 0.6); }; for (let k = 0; k < 9; k++) br(128, 128, k / 9 * TAU + rand(-0.2, 0.2), rand(26, 44), 4); x.fillStyle = "rgba(60,50,40,.35)"; x.beginPath(); x.arc(128, 128, 18, 0, TAU); x.fill(); }); const m = new THREE.MeshStandardMaterial({ map: crackTex, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }); return m; };
  const fOf = (Bd) => S.f.find((f) => f.m === Bd);
  function wallSlam(Bd, p, ax, sg, sp) {
    const f = fOf(Bd); if (!f || S.gt - (Bd.slamT || -9) < 0.8) return; Bd.slamT = S.gt;
    const hard = sp > 8.5, dir = ax === "x" ? new V3(-sg, 0, 0) : new V3(0, 0, -sg);
    stop(hard ? 0.12 : 0.07); shake(hard ? 1 : 0.6); sfx.slam(); sfx.gedebuk(1.4); sfx.hantam("kayu", hard); bits.put("debu", p.x, p.y, p.z, 18, { speed: 2, life: 1.2, size: 2, color: "#d9d2c4" }); bits.put("serpih", p.x, p.y, p.z, hard ? 16 : 6, { color: ["#e9e4da", "#c9c2b4"], life: 5, dir, push: 1 });
    const wallX = A.id === "kantor" && sg > 0; if (wallX) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), crackMat()); const w = A.half + 0.49; if (ax === "x") { m.position.set(w, clamp(p.y, A.fy + 0.8, A.fy + 1.05), p.z); m.rotation.y = -Math.PI / 2; } else { m.position.set(p.x, clamp(p.y, A.fy + 0.8, A.fy + 1.05), w); m.rotation.y = Math.PI; } m.rotation.z = rand(0, 6); world.add(m); decals.push(m); }
    popText(p.x, p.y + 1.6, p.z, hard ? "DIHANTAM KE TEMBOK!" : "DUAK!", "#ffd84a", hard ? 2.4 : 1.8); if (hard) { cine(p.x, p.z, "", f.by || null, 2); feed(pick([`${f.c.name} dihantam ke tembok! Temboknya sampai retak!`, `BRAK! ${f.c.name} nempel di tembok.`, `Tembok kantor jadi saksi: ${f.c.name} remuk!`]), true); }
    damage(f, hard ? 7 : 3, f.by && f.by !== f ? f.by : null, { dir });
  }
  function breakGlass(G, p, v, Bd) {
    if (G.broken) return; G.broken = 1; if (G.m.parent) G.m.parent.remove(G.m); const f = Bd ? fOf(Bd) : null;
    const cx = (G.x0 + G.x1) / 2, cz = (G.z0 + G.z1) / 2, L3 = Math.max(G.x1 - G.x0, G.z1 - G.z0), d2 = v.clone().setY(0).normalize();
    for (let k = 0; k < 5; k++) bits.put("kaca", lerp(G.x0, G.x1, k / 4), A.fy + rand(0.3, G.edge ? 1.2 : 1.9), lerp(G.z0, G.z1, k / 4), 34, { dir: d2, push: 1.4, speed: 4, up: 1.4, life: 8, size: 1.2 });
    sfx.hantam("kaca", true); stop(0.12); shake(0.9); flash(0.3); popText(p.x, A.fy + 3.8, p.z, "PRANG!!", "#bfe0ff", 2.6); crowdRoar(1.5);
    if (f) { cine(p.x, p.z, "", f.by || null, 2); feed(G.edge ? `${f.c.name} menabrak pagar kaca sampai pecah! 🪟` : `${f.c.name} TEMBUS kaca kubikel! Kantor makin berantakan. 🪟`, true); damage(f, 6, f.by && f.by !== f ? f.by : null, { dir: d2 }); KA.event("kaca", 1); }
  }
  // batas arena untuk badan yang jatuh
  const ragWall = (p, i, Bd) => {
    if (Bd.out) return;
    if (A.solids) for (const r of A.solids) { if (p.y > r.h - 0.2 || p.x <= r.x0 || p.x >= r.x1 || p.z <= r.z0 || p.z >= r.z1) continue; const q = Bd.prev[i], d = [[p.x - r.x0, "x", r.x0], [r.x1 - p.x, "x", r.x1], [p.z - r.z0, "z", r.z0], [r.z1 - p.z, "z", r.z1]].sort((a, b) => a[0] - b[0])[0]; const sp = Math.abs(p[d[1]] - q[d[1]]) * 60; p[d[1]] = d[2] + (d[2] === r.x0 || d[2] === r.z0 ? -0.01 : 0.01); q[d[1]] = lerp(q[d[1]], p[d[1]], 0.6); if (sp > 6 && i === ID.HD) { shake(0.25); sfx.hantam("kardus", false); } }
    if (A.glass) { const q = Bd.prev[i]; for (const G of A.glass) { if (G.broken || G.edge || p.y > A.fy + 2.05) continue; const ax = G.z0 === G.z1, c = ax ? G.z0 : G.x0, a0 = ax ? q.z : q.x, a1 = ax ? p.z : p.x, u = ax ? p.x : p.z, u0 = ax ? G.x0 : G.z0, u1 = ax ? G.x1 : G.z1; if (u < u0 - 0.05 || u > u1 + 0.05) continue; const s0 = a0 - c, s1 = a1 - c; if (s0 * s1 < 0 || Math.abs(s1) < 0.1 && Math.abs(s0) >= Math.abs(s1)) { const sp = Math.abs(a1 - a0) * 60; if (sp > 5.5 && i !== ID.FL && i !== ID.FR) breakGlass(G, p, new V3(p.x - q.x, 0, p.z - q.z), Bd); else { const sd = Math.sign(s0) || 1; if (ax) p.z = c + sd * 0.1; else p.x = c + sd * 0.1; } } } } const e = A.edge === "ropes" ? 4.95 : A.edge === "walls" ? A.half + 0.35 : 99, top = A.edge === "ropes" ? 2.4 : 9;
    if (p.y > A.fy + top) return;
    if (A.edge === "walls" && (Math.abs(p.x) > e || Math.abs(p.z) > e) && [ID.SL, ID.SR, ID.HL, ID.HR, ID.HD].includes(i)) { const q = Bd.prev[i], ax = Math.abs(p.x) > e ? "x" : "z", sg = Math.sign(p[ax]), sp = (Math.abs(p[ax]) - Math.abs(q[ax])) * 60; if (sp > 5.5) { if (A.glass && sg < 0) { const u = ax === "x" ? p.z : p.x, G = A.glass.find((g2) => g2.edge && !g2.broken && (ax === "x" ? g2.x0 === g2.x1 && u >= g2.z0 && u <= g2.z1 : g2.z0 === g2.z1 && u >= g2.x0 && u <= g2.x1)); if (G) breakGlass(G, p, new V3(p.x - q.x, 0, p.z - q.z), Bd); else wallSlam(Bd, p, ax, sg, sp); } else wallSlam(Bd, p, ax, sg, sp); } }
    if (Math.abs(p.x) > e) { if (A.edge === "ropes") hitRope(p.x, p.z, Math.min(0.5, (Math.abs(p.x) - e) * 4)); p.x = Math.sign(p.x) * e; } if (Math.abs(p.z) > e) { if (A.edge === "ropes") hitRope(p.x, p.z, Math.min(0.5, (Math.abs(p.z) - e) * 4)); p.z = Math.sign(p.z) * e; }
  };
  function stepRag(dt) {
    S.ragAcc = Math.min(S.ragAcc + dt, 0.1);
    while (S.ragAcc >= 1 / 60) {
      S.ragAcc -= 1 / 60;
      S.f.forEach((f) => {
        const m = f.m; if (!m.rag || !m.g.visible) return; m.out = f.state === "air" && (A.edge === "water" || ffa() && A.edge === "ropes") || m.out && ground(f.x, f.z) !== A.fy;
        if (m.still > 1.2 && (f.state === "ko" || f.gone)) return;
        Real.ragStep(m, ground, ragWall, f.state === "grabbed" ? 12 : 21);
        if (f.zap > 0) { f.zap -= 1 / 60; m.prev.forEach((q) => q.add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.02))); }
        const c = m.pts[ID.HL].clone().add(m.pts[ID.HR]).add(m.pts[ID.SL]).add(m.pts[ID.SR]).multiplyScalar(0.25);
        if (f.state === "air") { const dx = (f.x - c.x) * 0.12, dy = (A.fy + f.y + 1 - c.y) * 0.08, dz = (f.z - c.z) * 0.12; m.pts.forEach((p, i) => { p.x += dx; p.y += dy; p.z += dz; m.prev[i].x += dx; m.prev[i].y += dy; m.prev[i].z += dz; }); }
        else if (f.state === "down" || f.state === "ko") { const lim = f.state === "ko" ? 14 : limit(); f.x = clamp(c.x, -lim, lim); f.z = clamp(c.z, -lim, lim); if (m.flop > 4.5 && S.gt - (f.flopT || -9) > 0.35) { f.flopT = S.gt; sfx.gedebuk(Math.min(1.4, m.flop / 7)); dust(c.x, c.z, 5); shake(Math.min(0.5, m.flop * 0.05)); } m.flop = 0; }
      });
    }
  }
  function stepProps(dt) {
    bodies.step(dt); S.props.forEach((p) => { if (p.body) { p.x = p.body.p.x; p.z = p.body.p.z; if (p.body.p.y < A.fy - 0.5 && A.edge === "water") { bits.put("air", p.x, 0.4, p.z, 30, { speed: 3, up: 1.6 }); hancur(p); } } });
    S.propT -= dt;
    if (S.propT <= 0 && S.phase === "fight") { S.propT = rand(7, 12); if (S.props.length < A.props.length) { const kind = pick(A.props); spawnProp(kind, rand(-A.half + 1, A.half - 1), rand(-A.half + 1, A.half - 1), true); feed(`Penonton lempar ${PROPS[kind].name} ke arena! 😱`); } }
  }
  function simStep(dt) {
    S.gt += dt;
    if (S.phase === "fight") {
      if (S.zw && (S.zw.by.state !== "zw" || (S.zw.lt = (S.zw.lt || 0) + dt) > 3.4)) { const by = S.zw.by; S.zw = null; document.body.classList.remove("beku"); S.f.forEach((x) => { if (x.state === "frozen") { x.state = "free"; x.think = 0.3; } }); if (by.state === "zw") { by.state = "free"; by.act = null; } }
      if (S.ride && (S.ride.f.state !== "ram" || S.ride.t > 5)) endRide();
      if (!S.zw && !(S.ev && (S.ev.k === "bos" || S.ev.k === "ultah"))) S.clock -= dt; stepEvent(dt); if (S.slipT > 0) S.slipT -= dt; S.f.forEach((f) => stepFighter(f, dt)); separate(); stepProps(dt); stepProjs(dt);
      if (S.clock <= 0 && S.phase === "fight") {
        if (ffa()) { const left = S.f.filter(isUp); S.phase = "end"; announce("WAKTU HABIS!", 1.4); const w = left.reduce((a, b) => (b.hp > a.hp ? b : a), left[0]); later(1.6, () => endFight(w, "Tawuran", "Nyawa paling banyak waktu habis")); }
        else if (!S.f.some((f) => f.state === "down" && f.counting)) endRound();
      }
    } else if (S.phase === "rest") {
      S.restT -= dt; S.f.forEach((f) => { const cx = f.i ? 3.6 : -3.6; f.x += clamp(cx - f.x, -2.4 * dt, 2.4 * dt); f.z += clamp(cx - f.z, -2.4 * dt, 2.4 * dt); f.a += clamp(wrapA(Math.atan2(-f.x, -f.z) - f.a), -4 * dt, 4 * dt); }); stepProps(dt);
      const el = $("rest-t"); if (el) el.textContent = Math.ceil(Math.max(0, S.restT)) + " dtk"; if (S.restT <= 0) startRound();
    } else if (S.phase === "end" || S.phase === "over") { S.f.forEach((f) => { if (["air", "ko", "grab", "down", "stun", "swim", "swing", "punch", "reach", "lift", "hurl", "lob", "zw", "ram", "tikus", "hack", "nasihat", "dengar", "tapa", "dodong", "kerja", "elus", "thr"].includes(f.state)) stepFighter(f, dt); }); stepProjs(dt); stepProps(dt); }
    else stepProps(dt);
    if (S.ride && S.phase !== "fight") endRide(); stepRag(dt); S.hype = Math.max(0, S.hype - dt * 0.4);
    if (S.ref) {
      const up = S.f.filter((f) => !f.gone), mx = up.reduce((s, f) => s + f.x, 0) / Math.max(1, up.length), mz = up.reduce((s, f) => s + f.z, 0) / Math.max(1, up.length), R = S.ref, dn = S.f.find((f) => f.state === "down" && f.counting);
      let tx, tz; if (dn) { const cy = S.camYaw ?? S.yaw; tx = clamp(dn.x - Math.sin(cy) * 1.1 + Math.cos(cy) * 0.9, -A.half, A.half); tz = clamp(dn.z - Math.cos(cy) * 1.1 - Math.sin(cy) * 0.9, -A.half, A.half); } else { const cy = S.camYaw ?? S.yaw, sd = R.side || (R.side = 1); let ox = -Math.sin(cy) * 2.4 + Math.cos(cy) * 2.0 * sd, oz = -Math.cos(cy) * 2.4 - Math.sin(cy) * 2.0 * sd; tx = clamp(mx + ox, -A.half + 0.4, A.half - 0.4); tz = clamp(mz + oz, -A.half + 0.4, A.half - 0.4); if (Math.hypot(tx - mx, tz - mz) < 1.6) { R.side = -sd; tx = clamp(mx - Math.sin(cy) * 2.4 - Math.cos(cy) * 2.0 * sd, -A.half + 0.4, A.half - 0.4); tz = clamp(mz - Math.cos(cy) * 2.4 + Math.sin(cy) * 2.0 * sd, -A.half + 0.4, A.half - 0.4); } }
      const dx = tx - R.x, dz = tz - R.z, d = Math.hypot(dx, dz), v = Math.min(d, (d > 0.25 ? 2.6 : 0) * dt); if (d > 0.01) { R.x += dx / d * v; R.z += dz / d * v; } R.a += clamp(wrapA(Math.atan2((dn ? dn.x : mx) - R.x, (dn ? dn.z : mz) - R.z) - R.a), -5 * dt, 5 * dt); R.cnt = dn ? dn.count : 0;
    }
  }

  // ================= kejadian tak terduga di tengah tarung =================
  const EVN = { bos: "Bos datang", alarm: "Alarm kebakaran", gelap: "Mati lampu", paket: "Paket nyasar", kucing: "Kucing kantor", thr: "THR cair", ngepel: "OB ngepel", gorengan: "Gorengan datang", wifi: "WiFi mati", printer: "Printer ngamuk", ultah: "Ulang tahun" };
  let lamps = null, warnRing = null;
  function evInit() {
    lamps = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xfff1d6, 0, 14, 1.6); scene.add(l); return l; });
    warnRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 32), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.8, depthWrite: false })); warnRing.rotation.x = -Math.PI / 2; scene.add(warnRing);
  }
  const busy = () => S.zw || S.ride || S.f.some((f) => f.state === "grab" || f.state === "ram" || f.state === "tikus");
  function startEvent(force) {
    const up = S.f.filter(isUp); if (!up.length) return; const ks = Object.keys(EVN).filter((k) => k !== S.lastEv && !(k === "gelap" && KA.reduced())); const k = force || pick(ks); S.lastEv = k;
    const E = { k, t: 0 }; S.ev = E; KA.duck(0.6, 0.5);
    if (k === "bos") {
      const c = S.bossC || pick(CREW); const m = Real.person(c, { shirt: 0x2b2f3a, team: 0x2b2f3a, pants: 0x23262e, shoe: 0x0e0e10 }); world.add(m.g);
      const st0 = A.lift ? { x: A.lift.x, z: A.lift.z - 0.6 } : { x: -(A.half + 1.6), z: rand(-2, 2) }, inx = A.lift ? 0 : 1, inz = A.lift ? 1 : 0;
      E.b = { m, x: st0.x, z: st0.z, lx: st0.x, lz: st0.z, y: 0, a: Math.atan2(inx, inz), vf: 0, vs: 0, ph: 0, i: 7, sta: 100, state: "ref", react: 0, cnt: 0, sx: st0.x, sz: st0.z, ix: inx, iz: inz };
      E.tag = textSprite("BOS", "#ff5a4a", 1.1); world.add(E.tag); if (A.lift) { A.lift.want = 1; beep(1320, 0.4, "sine", 0.12); }
      announce("<small>Ssst!</small>BOS DATANG!", 1.3); feed(`BOS DATANG! Semua pura-pura kerja... 🤫`, true); S.hype = 0;
      S.f.forEach((f) => { if (!isUp(f) || f.m.rag || ["down", "swim", "air", "perch", "grabbed"].includes(f.state)) return; if (f.grab) releaseGrab(f); dropProp(f); f.state = "kerja"; f.t = rand(0, 0.5); f.act = null; f.lobMesh && (world.remove(f.lobMesh), f.lobMesh = null); });
    } else if (k === "alarm") { E.dur = 7; S.slipT = 10; if (KA.save().set.flash && !KA.reduced()) document.body.classList.add("alarm"); announce("<small>Alarm kebakaran!</small>SPRINKLER NYALA!", 1.3); feed("Alarm kebakaran bunyi! Sprinkler nyala, lantai jadi licin! 🚿", true); }
    else if (k === "gelap") { E.dur = 6; E.save = [st.sun.intensity, st.hemi.intensity, st.rim.intensity, renderer.toneMappingExposure]; E.env0 = Real.SOLID.envMapIntensity; beep(80, 0.5, "square", 0.15, -40); announce("MATI LAMPU!", 1.1); feed("Mati lampu! Penonton nyalakan senter HP... tarung jalan terus! 🔦", true); }
    else if (k === "paket") { E.n = 0; E.next = 0; feed("Kurir salah alamat! Ada paket jatuh dari atas! 📦", true); popText(0, A.fy + 6, 0, "AWAS ATAS!", "#ff5a4a", 3); }
    else if (k === "kucing") { const z0 = rand(-A.half * 0.5, A.half * 0.5), side = Math.random() < 0.5 ? 1 : -1; E.c = Real.model("kucing"); E.c.scale.setScalar(1.35); world.add(E.c); E.x = -side * (A.half + 0.6); E.z = z0; E.dx = side; E.dz = rand(-0.2, 0.2); E.pet = 0; sfx.meow(); feed("Kucing kantor nyelonong masuk arena! 🐈", true); popText(E.x, A.fy + 2.5, E.z, "MEONG~", "#ffd84a", 2); }
    else if (k === "ngepel") { E.dur = 9; S.slipT = 9; E.cones = [];
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + rand(0, 1), r = A.half * 0.75, c = Real.model("kerucut"); c.position.set(Math.cos(a) * r, A.fy, Math.sin(a) * r); world.add(c); E.cones.push(c); const sg = sign("LANTAI BASAH", "#ffd84a", "#2b1d0c", 1.3, 0.3, { one: 1 }); sg.position.set(0, 1.25, 0); sg.rotation.y = rand(0, 6); c.add(sg); }
      for (let i = 0; i < 9; i++) decal("air", rand(-A.half + 1, A.half - 1), rand(-A.half + 1, A.half - 1), rand(0.9, 1.6)); beep(520, 0.25, "sine", 0.05);
      announce("<small>Permisi, mas...</small>OB NGEPEL!", 1.2); feed("OB ngepel di tengah tarung. Lantai basah, awas kepleset! 🧹", true); }
    else if (k === "gorengan") { E.env = []; announce("<small>Dari pantri</small>GORENGAN DATANG!", 1.2); feed("OB bawa gorengan anget! Rebutan bakwan! 🍤", true);
      for (let i = 0; i < 4; i++) { const g2 = Real.model("gorengan"); g2.traverse((o) => (o.castShadow = true)); g2.position.set(rand(-A.half + 1, A.half - 1), A.fy + 7 + i, rand(-A.half + 1, A.half - 1)); world.add(g2); const bd = bodies.add(g2, { v: new V3(0, -1, 0), w: new V3(rand(-3, 3), rand(-3, 3), rand(-3, 3)), life: 14, junk: 1, mass: 0.3 }); E.env.push({ m: g2, b: bd, taken: 0 }); } }
    else if (k === "wifi") { E.dur = 3.5; announce("<small>Router mati</small>WIFI PUTUS!", 1.2); feed("WiFi kantor putus! Semua kesal, emosinya dilampiaskan di ring. 📶❌", true); beep(220, 0.35, "sawtooth", 0.06); beep(165, 0.45, "sawtooth", 0.06, 0, 0.3);
      S.f.forEach((f) => { if (!isUp(f)) return; f.sigCharge = Math.min(100, (f.sigCharge || 0) + 30); f.sta = Math.min(100, f.sta + 20); popText(f.x, A.fy + 4.3, f.z, pick(["KESAL!", "ARGH!", "LOADING..."]), "#ff5a4a", 1.8); }); S.hype = Math.min(1, S.hype + 0.4); }
    else if (k === "printer") { E.dur = 5; E.side = Math.random() < 0.5 ? 1 : -1; E.z0 = rand(-A.half * 0.4, A.half * 0.4); E.hit = 0; announce("<small>Kertas macet</small>PRINTER NGAMUK!", 1.2); feed("Printer ngamuk, kertas beterbangan ke ring! 🖨️", true); }
    else if (k === "ultah") { E.dur = 4.5; const f0 = pick(up); E.who = f0; announce(`<small>Ssst, ada kue!</small>HAPPY BIRTHDAY ${f0.c.name.toUpperCase()}!`, 1.4); feed(`Ternyata hari ini ${f0.c.name} ulang tahun! Tarung berhenti, semua nyanyi. 🎂`, true); KA.fx("cash");
      [0, 0.22, 0.44, 0.8, 1.05, 1.3].forEach((d, i) => beep([523, 523, 587, 523, 698, 659][i], 0.3, "triangle", 0.06, 0, d));
      E.cake = grp(B(0.7, 0.32, 0.7, 0xf4e6cf, 0, 0.16, 0, { r: 0.8 }), B(0.72, 0.06, 0.72, 0xd6457a, 0, 0.33, 0, { r: 0.6 }), B(0.04, 0.18, 0.04, 0x6fb7ff, 0, 0.45, 0), B(0.05, 0.07, 0.05, 0xffc44a, 0, 0.58, 0, { e: 1 })); E.cake.position.set(f0.x, A.fy + 2.2, f0.z); world.add(E.cake);
      S.f.forEach((f) => { if (!isUp(f) || f.m.rag || ["down", "swim", "air", "perch", "grabbed"].includes(f.state)) return; if (f.grab) releaseGrab(f); dropProp(f); f.state = "kerja"; f.t = rand(0, 0.3); f.act = null; f.a = Math.atan2(f0.x - f.x, f0.z - f.z) || f.a; }); }
    else if (k === "thr") { E.env = []; announce("<small>Pengumuman HRD</small>THR CAIR!", 1.3); feed("THR cair! Amplop berjatuhan, rebutan! 💸", true); KA.fx("cash"); for (let i = 0; i < 5; i++) { const g2 = grp(B(0.62, 0.05, 0.36, 0xc9282e, 0, 0, 0, { r: 0.5, b: 0.01 }), B(0.2, 0.06, 0.37, 0xe8c25a, 0, 0, 0, { m: 0.8, r: 0.3, b: 0.01 })); g2.traverse((o) => (o.castShadow = true)); g2.position.set(rand(-A.half + 1, A.half - 1), A.fy + 8 + i, rand(-A.half + 1, A.half - 1)); world.add(g2); const bd = bodies.add(g2, { v: new V3(0, -1, 0), w: new V3(rand(-3, 3), rand(-3, 3), rand(-3, 3)), life: 14, junk: 1, mass: 0.3 }); E.env.push({ m: g2, b: bd, taken: 0 }); } }
  }
  function endEvent() {
    const E = S.ev; if (!E) return; S.ev = null; S.evT = rand(16, 26);
    if (E.k === "bos") { if (E.b) world.remove(E.b.m.g); if (E.tag) world.remove(E.tag); if (A.lift) A.lift.want = 0; S.f.forEach((f) => { if (f.state === "kerja") { f.state = "free"; f.think = rand(0.1, 0.5); } }); }
    if (E.k === "alarm") document.body.classList.remove("alarm");
    if (E.k === "gelap" && E.save) { [st.sun.intensity, st.hemi.intensity, st.rim.intensity, renderer.toneMappingExposure] = E.save; Real.SOLID.envMapIntensity = E.env0; lamps.forEach((l) => (l.intensity = 0)); }
    if (E.k === "paket") warnRing.visible = false;
    if (E.k === "kucing" && E.c) { world.remove(E.c); S.f.forEach((f) => { if (f.state === "elus") { f.state = "free"; } }); }
    if (E.k === "ngepel" && E.cones) E.cones.forEach((c) => world.remove(c));
    if (E.k === "ultah") { if (E.cake) world.remove(E.cake); S.f.forEach((f) => { if (f.state === "kerja") { f.state = "free"; f.think = rand(0.1, 0.4); } }); }
    if (E.k === "gorengan") { E.env.forEach((e2) => { if (!e2.taken) { bodies.remove(e2.b); world.remove(e2.m); } }); S.f.forEach((f) => { if (f.state === "thr") f.state = "free"; }); }
    if (E.k === "thr") { E.env.forEach((e2) => { if (!e2.taken) { bodies.remove(e2.b); world.remove(e2.m); } }); S.f.forEach((f) => { if (f.state === "thr") f.state = "free"; }); }
  }
  function stepEvent(dt) {
    const E = S.ev; if (!E) { S.evT = (S.evT == null ? rand(14, 22) : S.evT) - dt; if (S.evT <= 0 && !busy() && S.events) startEvent(); return; } E.t += dt;
    if (E.k === "bos") {
      const b = E.b, k = E.t < 1.6 ? E.t / 1.6 : E.t < 4.6 ? 1 : 1 - (E.t - 4.6) / 1.6, dist2 = A.lift ? 3.9 : 2.2; if (E.t < 4.8 && S.cine) { S.cineT = 0.3; S.cineX = b.x; S.cineZ = b.z + (A.lift ? 2 : 0); S.cineY = 1.8; S.cineYaw = S.yaw; } b.x = b.sx + b.ix * dist2 * back(k); b.z = b.sz + b.iz * dist2 * back(k); b.y = ground(b.x, b.z) - A.fy; if (E.t > 4.6) b.a = Math.atan2(-b.ix, -b.iz); else b.a = Math.atan2(b.ix, b.iz) + (E.t > 1.6 ? Math.sin((E.t - 1.6) * 2) * 0.9 : 0);
      animate(b, dt, time, true); const hd = b.m.pts[ID.HD]; E.tag.position.set(hd.x, hd.y + 0.95, hd.z);
      if (E.t > 2.2 && !E.said) { E.said = 1; feed(pick([`Bos: "Semua aman ya? Bagus, bagus."`, `Bos: "Kok kursinya pada rusak?"`, `Bos: "Lanjutkan kerjanya!"`]), false); }
      if (E.t > 6.0) { endEvent(); announce("LANJUT HAJAR!", 1.0); feed("Bos pergi... LANJUT HAJAR! 🔔", true); crowdRoar(1.6); S.hype = 1; }
    } else if (E.k === "alarm") {
      if (E.t < E.dur) { for (let i = 0; i < 3; i++) bits.put("air", rand(-A.half, A.half), A.fy + 7, rand(-A.half, A.half), 2, { speed: 0.4, up: -2, life: 1.2, size: 0.8 }); if ((E.beep = (E.beep || 0) - dt) < 0) { E.beep = 0.5; beep(E.hi ? 960 : 760, 0.42, "square", 0.06); E.hi = !E.hi; } if (Math.random() < dt * 2) decal("air", rand(-A.half + 1, A.half - 1), rand(-A.half + 1, A.half - 1), rand(0.6, 1.4)); }
      else endEvent();
    } else if (E.k === "gelap") {
      const k = E.t < 0.3 ? E.t / 0.3 : E.t > E.dur - 0.4 ? (E.dur - E.t) / 0.4 : 1, [s0, h0, r0, x0] = E.save; st.sun.intensity = lerp(s0, 0.02, k); st.hemi.intensity = lerp(h0, h0 * 0.06, k); st.rim.intensity = lerp(r0, r0 * 0.05, k); renderer.toneMappingExposure = lerp(x0, x0 * 0.62, k); Real.SOLID.envMapIntensity = lerp(E.env0, 0.04, k);
      const up = S.f.filter(isUp); lamps.forEach((l, i) => { const f = up[i % Math.max(1, up.length)]; if (!f) { l.intensity = 0; return; } l.position.set(f.x + Math.sin(time * 1.3 + i) * 2, A.fy + 5.5, f.z + Math.cos(time * 1.1 + i) * 2); l.intensity = k * (5 + Math.sin(time * 17 + i * 3) * 0.5); });
      if (Math.random() < dt * 6 && seats.length) { const q = pick(seats); bits.put("percik", q.x, q.y + 2.2, q.z, 2, { speed: 0.3, life: 0.5, color: "#ffffff" }); }
      if (E.t > E.dur) { endEvent(); feed("Lampu nyala lagi. Semua kaget lihat kekacauannya.", false); }
    } else if (E.k === "paket") {
      if (!E.box && E.n < 3) { E.next -= dt; if (E.next <= 0) { const up = S.f.filter((f) => isUp(f) && f.m.g.visible); const f = pick(up); if (!f) { endEvent(); return; } E.tx = f.x; E.tz = f.z; E.w = 0; warnRing.visible = true; warnRing.position.set(E.tx, ground(E.tx, E.tz) + 0.03, E.tz); E.box = { y: A.fy + 12, v: 0, drop: 0 }; } }
      if (E.box) { const bx = E.box; bx.drop += dt; const sc = 0.8 + Math.sin(bx.drop * 18) * 0.12; warnRing.scale.set(sc, sc, sc); if (bx.drop < 0.35) { const f = S.f.find((x) => Math.hypot(x.x - E.tx, x.z - E.tz) < 0.5); if (f) { E.tx = f.x; E.tz = f.z; warnRing.position.set(E.tx, ground(E.tx, E.tz) + 0.03, E.tz); } }
        if (bx.drop > 1.1) { if (!bx.m) { bx.m = Real.model("kardus"); bx.m.scale.setScalar(1.25); world.add(bx.m); } bx.v += 30 * dt; bx.y -= bx.v * dt; bx.m.position.set(E.tx, bx.y, E.tz); bx.m.rotation.y += dt * 3;
          const gy = ground(E.tx, E.tz); if (bx.y <= gy + 0.05) { warnRing.visible = false; sfx.hantam("kardus", true); dust(E.tx, E.tz, 18); shake(0.5); debris("kardus", new V3(E.tx, gy + 0.4, E.tz), new V3(0, 2, 0), true); let hit = 0;
            S.f.forEach((f) => { if (!isUp(f) || !f.m.g.visible || Math.hypot(f.x - E.tx, f.z - E.tz) > 1.25 || ["ram", "tikus", "swim"].includes(f.state)) return; hit = 1; const dir = new V3(rand(-1, 1), 0, rand(-1, 1)).normalize(); if (f.grab) releaseGrab(f); dropProp(f); fall(f, dir, 2.5, 0.5, { head: -4 }); down(f, 1.2); damage(f, 11, null, { big: true, dir }); popText(f.x, A.fy + 4.4, f.z, "PAKET NYASAR!", "#ffd84a", 2.4); feed(`Paket jatuh tepat di kepala ${f.c.name}! COD-nya belum dibayar. 📦`, true); });
            if (!hit) popText(E.tx, A.fy + 3.2, E.tz, "MELESET!", "#f4ead8", 1.8); bodies.add(bx.m, { v: new V3(rand(-2, 2), 4, rand(-2, 2)), w: new V3(rand(-6, 6), rand(-6, 6), rand(-6, 6)), life: 4, junk: 1 }); E.box = null; E.n++; E.next = 0.9; } } }
      if (E.n >= 3 && !E.box) endEvent();
    } else if (E.k === "kucing") {
      const c = E.c, petted = S.f.some((f) => f.state === "elus" && f.t > 0.4); if (!petted) { E.x += E.dx * 1.6 * dt; E.z += E.dz * 1.6 * dt; } c.position.set(E.x, ground(E.x, E.z) + Math.abs(Math.sin(E.t * 9)) * (petted ? 0 : 0.05), E.z); c.rotation.set(0, Math.atan2(E.dx, E.dz), 0);
      if (!E.asked && Math.abs(E.x) < A.half - 1) { E.asked = 1; const cand = S.f.filter((f) => isUp(f) && !f.human && ["free", "punch", "fetch", "reach", "stun"].includes(f.state) && !f.m.rag).sort((a, b) => Math.hypot(a.x - E.x, a.z - E.z) - Math.hypot(b.x - E.x, b.z - E.z)).slice(0, 2); cand.forEach((f, i) => { if (i && Math.random() < 0.5) return; if (S.cine) { S.cineT = 1.6; S.cineX = E.x; S.cineZ = E.z; S.cineY = 1; S.cineYaw = S.yaw; } f.state = "elus"; f.t = 0; f.act = null; dropProp(f); }); }
      if (Math.abs(E.x) > A.half + 1.2 || E.t > 16) endEvent();
    } else if (E.k === "ngepel") {
      if (E.t > E.dur) { endEvent(); feed("Lantai sudah kering. Aman lagi.", false); }
    } else if (E.k === "wifi") {
      if (E.t > E.dur) { endEvent(); feed("WiFi nyambung lagi... tapi emosinya masih kebawa. 😤", false); }
    } else if (E.k === "printer") {
      const x0 = E.side * (A.half + 0.5); for (let i = 0; i < 2; i++) bits.put("kertas", x0, A.fy + 1.6, E.z0 + rand(-1, 1), 2, { speed: 1.5, up: 1, life: 2.2, color: ["#ffffff", "#f1efe6"] });
      if ((E.beep = (E.beep || 0) - dt) < 0) { E.beep = 0.18; beep(rand(300, 420), 0.08, "square", 0.03); }
      if (!E.hit && E.t > 1.5) { const f = S.f.filter((x) => isUp(x) && x.m.g.visible && !x.m.rag && !["ram", "tikus", "swim", "down"].includes(x.state)).sort((a, b) => Math.abs(a.x - x0) - Math.abs(b.x - x0))[0]; if (f) { E.hit = 1; damage(f, 5, null, { dir: new V3(-E.side, 0, 0) }); f.state = "stun"; f.stunT = 0.9; popText(f.x, A.fy + 4.3, f.z, "KENA RIM KERTAS!", "#f4ead8", 2); feed(`Satu rim kertas melayang ke muka ${f.c.name}! 📄`, true); sfx.hantam("kardus", false); } }
      if (E.t > E.dur) endEvent();
    } else if (E.k === "ultah") {
      if (E.cake) E.cake.rotation.y += dt; if (Math.random() < dt * 8) bits.put("kertas", rand(-A.half, A.half), A.fy + 7, rand(-A.half, A.half), 2, { speed: 0.5, up: -0.5, life: 4, color: ["#ff5a7a", "#ffd84a", "#5cc0ff", "#7cf08a"] });
      if (E.t > E.dur) { const w = E.who; endEvent(); if (w && isUp(w)) { w.hp = Math.min(100, w.hp + 10); w.sigCharge = Math.min(100, (w.sigCharge || 0) + 40); popText(w.x, A.fy + 4.4, w.z, "+KADO!", "#5cf08a", 2); } announce("TIUP LILIN... HAJAR!", 1.0); feed("Selesai nyanyi, langsung lanjut gelut! 🔔", true); crowdRoar(1.4); S.hype = 1; }
    } else if (E.k === "gorengan") {
      E.env.forEach((e2) => { if (e2.taken || !e2.b || e2.b.p.y > A.fy + 1.2) return; const f = S.f.find((x) => isUp(x) && x.m.g.visible && !x.m.rag && Math.hypot(x.x - e2.b.p.x, x.z - e2.b.p.z) < 0.85); if (f) { e2.taken = 1; bodies.remove(e2.b); world.remove(e2.m); f.hp = Math.min(100, f.hp + 5); f.sta = Math.min(100, f.sta + 30); popText(f.x, A.fy + 4.4, f.z, "+BAKWAN!", "#ffd84a", 2); feed(`${f.c.name} nyomot gorengan. Kriuk! 🍤`, false); if (f.state === "thr") f.state = "free"; } });
      S.f.forEach((f) => { if (f.human || !isUp(f) || f.state !== "free" || f.prop || Math.random() > dt * 1.5) return; const e2 = E.env.filter((x) => !x.taken && x.b.p.y < A.fy + 1.2).sort((a, b) => Math.hypot(a.b.p.x - f.x, a.b.p.z - f.z) - Math.hypot(b.b.p.x - f.x, b.b.p.z - f.z))[0]; if (e2) { f.state = "thr"; f.t = 0; f.envT = e2; } });
      if (E.env.every((x) => x.taken) || E.t > 12) endEvent();
    } else if (E.k === "thr") {
      if (E.t < 2.5) bits.put("kertas", rand(-A.half, A.half), A.fy + 8, rand(-A.half, A.half), 3, { speed: 0.6, up: -0.5, life: 5, color: ["#3aa564", "#5cc07e", "#e8c25a"] });
      E.env.forEach((e2) => { if (e2.taken || !e2.b || e2.b.p.y > A.fy + 1.2) return; const f = S.f.find((x) => isUp(x) && x.m.g.visible && !x.m.rag && Math.hypot(x.x - e2.b.p.x, x.z - e2.b.p.z) < 0.85); if (f) { e2.taken = 1; bodies.remove(e2.b); world.remove(e2.m); f.hp = Math.min(100, f.hp + 8); f.sta = Math.min(100, f.sta + 40); f.sigCharge = Math.min(100, f.sigCharge + 25); KA.fx("cash"); popText(f.x, A.fy + 4.4, f.z, "+THR!", "#5cf08a", 2.2); feed(`${f.c.name} dapat amplop THR! Langsung semangat. 💸`, false); if (f.state === "thr") f.state = "free"; } });
      S.f.forEach((f) => { if (f.human || !isUp(f) || f.state !== "free" || f.prop || Math.random() > dt * 1.5) return; const e2 = E.env.filter((x) => !x.taken && x.b.p.y < A.fy + 1.2).sort((a, b) => Math.hypot(a.b.p.x - f.x, a.b.p.z - f.z) - Math.hypot(b.b.p.x - f.x, b.b.p.z - f.z))[0]; if (e2) { f.state = "thr"; f.t = 0; f.envT = e2; } });
      if (E.env.every((x) => x.taken) || E.t > 12) endEvent();
    }
  }
  function scoreRound() {
    const [a, b] = S.f;
    for (let j = 0; j < 3; j++) {
      const sa = (a.roundDmg + a.roundLand * 0.5) * rand(0.85, 1.15), sb = (b.roundDmg + b.roundLand * 0.5) * rand(0.85, 1.15);
      let pa = 10, pb = 10; if (Math.abs(sa - sb) > 1.5) { if (sa > sb) pb = 9; else pa = 9; }
      pa -= a.kdRound; pb -= b.kdRound; S.cards[j][0] += Math.max(7, pa); S.cards[j][1] += Math.max(7, pb);
    }
  }
  function endRide() { const R = S.ride; if (!R) return; S.ride = null; dust(R.x, R.z, 18); world.remove(R.mesh); const f = R.f; f.m.g.visible = true; if (f.state === "ram") { f.state = "free"; f.think = 0.4; } }
  const unfreeze = () => { endEvent(); S.slipT = 0; endRide(); S.f.forEach((f) => { if (f.state === "tikus") { f.state = "free"; f.m.g.visible = true; } }); if (S.zw || document.body.classList.contains("beku")) { S.zw = null; document.body.classList.remove("beku"); } S.f.forEach((f) => { if (f.state === "frozen" || f.state === "zw") { f.state = "free"; f.frozen = null; f.act = null; } }); };
  const calm = () => { unfreeze(); S.f.forEach((f) => { if (f.grab) releaseGrab(f); if (f.lobMesh) { world.remove(f.lobMesh); f.lobMesh = null; } f.state = "free"; f.y = 0; f.act = null; f.guard = false; f.m.g.visible = true; if (f.m.rag) getUp(f, 0.5); }); };
  function endRound() {
    S.phase = "rest"; sfx.bell(); scoreRound(); S.projs.forEach((p) => { if (p.prop) hancur(p.prop); world.remove(p.mesh); }); S.projs = []; calm();
    if (S.round >= S.rounds) {
      let wa = 0, wb = 0; S.cards.forEach(([x, y]) => { if (x > y) wa++; else if (y > x) wb++; });
      const w = wa > wb ? S.f[0] : wb > wa ? S.f[1] : null; announce("BEL AKHIR!", 1.4); S.phase = "end";
      later(1.6, () => endFight(w, w ? "Angka" : "Seri", w ? `Menang angka (${wa}-${wb} juri)` : "Juri bilang seri")); return;
    }
    S.restT = 8; KA.heat(0.2); announce(`<small>Selesai ronde ${S.round}</small>ISTIRAHAT`, 1.3);
    S.f.forEach((f) => { f.sta = Math.min(100, f.sta + 30 + f.st.stamina * 2); f.hp = Math.min(100, f.hp + 6); }); showRest();
  }
  function startRound() {
    S.round++; S.clock = ffa() ? FFA_LEN : ROUND_LEN; S.phase = "fight";
    S.f.forEach((f) => { f.flip = Math.random() < 0.5; if (f.c.id === "monang" && f.plan !== "auto" && f.flip && !ffa()) later(2.5, () => feed(`${f.c.name} bilang "siap, Bos!" ke pojoknya... tapi dia malah melakukan kebalikannya.`, true));
      f.kdRound = 0; f.roundDmg = 0; f.roundLand = 0; if (isUp(f) && f.state !== "swim" && !f.m.rag) { f.state = "free"; f.y = 0; } f.think = rand(0.3, 0.8); });
    $("rest").hidden = true; sfx.bell();
    if (ffa()) { announce("TAWURAN!", 1.2); feed(`Tawuran ${S.f.length} orang dimulai! Bebas pakai apa saja!`, true); } else { announce(`RONDE ${S.round}`, 1.1); feed(`Ronde ${S.round} dimulai!`); }
  }
  function endFight(winner, method, how) {
    if (S.phase === "over" || S.phase === "done") return;
    S.phase = "over"; sfx.bell3(); S.result = { winner, method, how }; KA.heat(0.9); KA.duck(1.5, 0.4);
    if (winner && isUp(winner)) {
      if (winner.grab) releaseGrab(winner); if (winner.m.rag) getUp(winner, 0); dropProp(winner); winner.state = "celebrate"; winner.t = 0; winner.y = 0; winner.m.g.visible = true; S.hype = 1; crowdRoar(1.5);
      for (let k = 0; k < 6; k++) later(k * 0.28, () => bits.put("konfeti", winner.x, A.fy + 6.5, winner.z, 34, { color: ["#ffcf3f", "#ff4a5a", "#3a7bff", "#5cf08a", "#ffffff"], speed: 2.6, r: 2.6, ry: 1, life: 4.5, size: 1.1 })); S.winCam = winner;
    }
    later(3.2, showResult);
  }

  // ================= pose & animasi =================
  // waktu puncak klip (tangan paling depan) & penyaring angka pose
  const CK_BODY = /^(pp|py|pr|pyw|cp|cy|cr|hp|hr)$/, CK_NOFEET = /^(?!f\d|t\d)/, PEAK = {};
  const clipPeak = (nm, arm) => { const key = nm + arm; if (PEAK[key] != null) return PEAK[key]; const A = window.KA_ANIM, c = A.clips[nm], K = A.keys.length, j = A.keys.indexOf("h" + arm + "z"); let b = 0; for (let i = 1; i < c.n; i++) if (c.d[i * K + j] > c.d[b * K + j]) b = i; return (PEAK[key] = b / A.fps); };
  const P0 = Real.POSE0(), KEYS = Object.keys(P0), T9 = {}, WP = new V3(), WQ = new Q4(), WE = new THREE.Euler(), WS = new V3(1, 1, 1), WM = new THREE.Matrix4(), wv = new V3();
  const back = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, snap = (t) => { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); };
  const lp = (o, p) => { const s = Math.sin(o.a), c = Math.cos(o.a), dx = p.x - o.x, dz = p.z - o.z; return [dx * c - dz * s, p.y - A.fy, dx * s + dz * c]; };
  // cedera: pincang, tangan turun, sesekali pegang benjol / perut / tangan yang sakit
  function injPose(f, q, dt, t, mv) {
    const I = f.inj, st = f.state, free = st === "free" && !f.guard;
    const lg = I.leg[0] > I.leg[1] ? 0 : 1, L = I.leg[lg];
    if (L > 8 && (st === "free" || st === "fetch")) {
      const k = Math.min(1, (L - 8) / 22), a = f.ph + lg * Math.PI, plant = Math.max(0, -Math.cos(a));
      q["f" + lg + "y"] *= 1 - 0.6 * k; q["f" + lg + "z"] *= 1 - 0.4 * k; q["t" + lg] *= 0.5;
      q.py -= plant * 0.09 * k * Math.max(0.3, mv); q.pr += (lg ? 1 : -1) * plant * 0.08 * k; q.cr -= (lg ? 1 : -1) * plant * 0.06 * k;
    }
    for (let i = 0; i < 2; i++) if (I.arm[i] > 12 && st === "free") { const k = Math.min(1, (I.arm[i] - 12) / 20); q["h" + i + "y"] -= 0.55 * k; q["h" + i + "z"] -= 0.2 * k; q["h" + i + "x"] += (i ? 0.12 : -0.12) * k; }
    if (f.holdT > 0) {
      f.holdT -= dt; if (!free) { f.holdT = 0; return; }
      const w = Math.sin(t * 9) * 0.02;
      if (f.holdK === "head") { q.h1x = 0.16; q.h1y = 3.28 + w; q.h1z = 0.28; q.hp = 0.25; q.hr = -0.15; q.cp += 0.08; }
      else if (f.holdK === "body") { q.h0x = -0.08; q.h0y = 1.95 + w; q.h0z = 0.42; q.h1x = 0.1; q.h1y = 2.0; q.h1z = 0.4; q.cp += 0.35; q.pp += 0.12; q.hp = 0.3; }
      else if (f.holdK === "leg") { const i = I.leg[0] > I.leg[1] ? 0 : 1; q["h" + i + "x"] = i ? 0.3 : -0.3; q["h" + i + "y"] = 1.15 + w; q["h" + i + "z"] = 0.3; q.cp += 0.45; q.pp += 0.2; q.hp = 0.35; }
      else if (f.holdK === "arm") { const i = I.arm[0] > I.arm[1] ? 0 : 1, j = 1 - i; q["h" + i + "x"] = i ? 0.25 : -0.25; q["h" + i + "y"] = 2.0; q["h" + i + "z"] = 0.45; q["h" + j + "x"] = i ? 0.12 : -0.12; q["h" + j + "y"] = 2.05 + w; q["h" + j + "z"] = 0.5; q.hp = 0.3; }
      return;
    }
    f.injT -= dt;
    if (f.injT <= 0 && free && !f.human) {
      f.injT = rand(4, 8); const c = [["head", I.head - 18], ["body", I.body - 12], ["leg", Math.max(I.leg[0], I.leg[1]) - 14], ["arm", Math.max(I.arm[0], I.arm[1]) - 12]].filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
      if (c.length && Math.random() < 0.7) {
        f.holdK = c[0][0]; f.holdT = 1.3; const N = f.c.name;
        if (S.gt - S.lastFeed > 3 && Math.random() < 0.45) feed(pick({ head: [`${N} pegang benjol di kepalanya. Aduh...`, `${N} usap-usap jidat, benjolnya makin gede.`], body: [`${N} pegang perut, mules kena pukulan tadi.`, `${N} nahan perut sambil meringis.`], leg: [`${N} jalan pincang, kakinya kena terus.`, `${N} pijat-pijat paha sebentar.`], arm: [`${N} kibas-kibas tangan, kesemutan habis nangkis.`, `${N} pegangi lengannya yang ngilu.`] }[f.holdK]));
      }
    }
  }
  function animate(f, dt, t, ref) {
    const m = f.m, p = m.pose, q = T9; if (f.gone && !m.rag) return;
    if (f.state === "frozen") { m.pos.set(f.x, A.fy + f.y, f.z); m.yaw = f.a; Real.draw(m, 0); if (f.tag) { const hd = m.pts[ID.HD]; f.tag.position.set(hd.x, hd.y + 0.98, hd.z); } return; }
    // kecepatan gerak untuk langkah kaki
    if (dt > 0) { const vx = (f.x - f.lx) / dt, vz = (f.z - f.lz) / dt, s = Math.sin(f.a), c = Math.cos(f.a), k = Math.min(1, dt * 10); f.vf += (clamp(vx * s + vz * c, -5, 5) - f.vf) * k; f.vs += (clamp(vx * c - vz * s, -5, 5) - f.vs) * k; f.lx = f.x; f.lz = f.z; }
    m.pos.set(f.x, A.fy + f.y, f.z); m.yaw = f.a; m.handW = null; Object.assign(q, P0);
    const st2 = f.state, sp = Math.hypot(f.vf, f.vs), mv = clamp(sp / 1.6, 0, 1), br = Math.sin(t * 3.1 + f.i * 2), tired = f.sta < 30 ? 1 : 0; let rate = 15;
    const o = f.target || null, dd = o ? dist(f, o) : 2, camR = wrapA(S.camYaw - f.a); let look = o && !ref ? 0 : 0;
    // kuda-kuda: lutut sedikit tekuk, badan serong, napas
    q.py = -0.07 - 0.03 * br - 0.03 * Math.abs(Math.sin(t * 6 + f.i)) * (1 - mv); q.cy = 0.3; q.pyw = 0.15; q.cp = 0.1 + tired * 0.18; q.hp = tired * 0.12; q.hy = look + clamp(camR * 0.28, -0.42, 0.42) * clamp((2.6 - Math.abs(camR)) / 0.8, 0, 1);
    q.h0x = -0.22; q.h0y = 2.52 + 0.03 * br - tired * 0.3; q.h0z = 0.66; q.h1x = 0.2; q.h1y = 2.5 - 0.03 * br - tired * 0.3; q.h1z = 0.5;
    f.ph += sp * dt * 3.4; const step = (i, k = 1) => { const a = f.ph + i * Math.PI, sw = Math.sin(a), L2 = 0.46 * k * mv; q["f" + i + "x"] = lerp(P0["f" + i + "x"], (i ? 0.17 : -0.17), mv * 0.5) + sw * L2 * (f.vs / (sp + 0.01)); q["f" + i + "z"] = P0["f" + i + "z"] * (1 - mv * 0.75) + sw * L2 * (f.vf / (sp + 0.01)); q["f" + i + "y"] = Math.max(0, Math.cos(a)) * 0.2 * mv; q["t" + i] = -sw * 0.35 * mv + Math.max(0, Math.cos(a)) * 0.35 * mv; };
    step(0); step(1); q.py -= Math.abs(Math.sin(f.ph)) * 0.05 * mv; q.pp = clamp(f.vf * 0.03, -0.1, 0.16); q.pr = -clamp(f.vs * 0.02, -0.08, 0.08);
    if (ref) { // wasit
      q.cy = q.pyw = 0; q.f0x = -0.2; q.f1x = 0.2; q.cp = 0.05; q.h0x = -0.4; q.h0y = 1.5; q.h0z = 0.25; q.h1x = 0.4; q.h1y = 1.5; q.h1z = 0.25; q.hy = clamp(camR * 0.3, -0.5, 0.5);
      if (f.cnt) { const a = Math.abs(Math.sin(t * 3.14)); q.pp = 0.25; q.cp = 0.35; q.h1x = 0.5; q.h1y = 2.2 + a * 1.2; q.h1z = 0.55; q.h0y = 1.4; q.h0z = 0.6; }
      else if (S.phase === "over" && S.winCam) { q.h1y = 3.5; q.h1x = 0.5; }
    } else if (st2 === "free" && f.guard) { q.h0x = -0.16; q.h0y = 2.86; q.h0z = 0.5; q.h1x = 0.16; q.h1y = 2.82; q.h1z = 0.46; q.cp = 0.3; q.hp = 0.18; q.py = -0.18; q.elb = -1.2; rate = 26; }
    else if (st2 === "reach") { q.h0x = -0.3; q.h1x = 0.3; q.h0y = q.h1y = 2.0; q.h0z = q.h1z = 1.05; q.cp = 0.3; q.cy = 0; q.pyw = 0; q.pz = 0.15; }
    else if (st2 === "stun") { const w = t * 5 + f.i; q.pr = Math.sin(w) * 0.16; q.cr = Math.sin(w + 0.6) * 0.16; q.cp = 0.15 + Math.cos(w) * 0.14; q.hr = Math.sin(w + 1.2) * 0.4; q.hp = 0.2 + Math.cos(w * 0.9) * 0.25; q.px = Math.sin(w) * 0.12; q.h0y = 1.55; q.h1y = 1.5; q.h0z = 0.3; q.h1z = 0.15; q.h0x = -0.65 + Math.sin(w) * 0.1; q.h1x = 0.65 + Math.sin(w) * 0.1; q.f0z = 0.18; q.f1z = -0.14; q.py = -0.14;
      if (f.zap > 0) { f.zap -= dt; const r = () => rand(-0.22, 0.22); q.h0x = -0.8; q.h1x = 0.8; q.h0y = q.h1y = 2.6; q.hr = r() * 2; q.cr = r(); q.pr = r(); q.h0y += r() * 2; q.h1y += r() * 2; q.f0y = Math.abs(r()); rate = 60; if (Math.random() < dt * 40) { const b = m.pts[(Math.random() * 13) | 0]; bits.put("percik", b.x, b.y, b.z, 3, { speed: 3.5, life: 0.3, color: "#9fd8ff" }); } }
      if (f.cat) { q.h0x = -0.12; q.h1x = 0.12; q.h0y = q.h1y = 2.95; q.h0z = q.h1z = 0.62; rate = 30; q.hr = Math.sin(t * 22) * 0.35; q.cr = Math.sin(t * 17) * 0.2; } }
    else if (st2 === "fetch") { q.pp = 0.18; q.cp = 0.2; q.h0y = 1.9 + Math.sin(f.ph) * 0.2; q.h1y = 1.9 - Math.sin(f.ph) * 0.2; q.h0z = 0.4 + Math.sin(f.ph) * 0.3; q.h1z = 0.4 - Math.sin(f.ph) * 0.3; q.h0x = -0.5; q.h1x = 0.5; }
    else if (st2 === "lift") { const k = f.t < 0.2 ? back(f.t / 0.2) : 1 - back((f.t - 0.2) / 0.3); q.py = -0.95 * k - 0.07; q.pp = 0.3 * k; q.cp = 0.3 * k; q.cy = q.pyw = 0; q.pz = -0.12 * k; q.f0x = -0.32; q.f1x = 0.32; q.f0z = 0.15; q.f1z = -0.05; q.e0 = q.e1 = 0.5; q.h0x = -0.3; q.h1x = 0.3; q.h0y = q.h1y = lerp(1.7, 0.35, k); q.h0z = q.h1z = 0.85; rate = 26; }
    else if (st2 === "climbTo") { q.pp = 0.15; }
    else if (st2 === "perch") { const k = back(f.t / 0.5); if (k < 1) { q.h0y = q.h1y = 2.7 - k; q.h0z = q.h1z = 0.75; q.f0y = 0.5 * Math.sin(k * 9); q.f1y = 0.5 * Math.cos(k * 9); q.pp = 0.3; } else { const u = back((f.t - 0.55) / 0.35); q.f0z = 0.06; q.f1z = -0.06; q.f0x = -0.13; q.f1x = 0.13; q.py = -0.1 - Math.max(0, f.t - 0.88) * 2.4; q.h0x = -0.75; q.h1x = 0.75; q.h0y = q.h1y = lerp(1.9, 3.35, u); q.h0z = q.h1z = 0.1; q.cp = -0.1; q.cy = 0; q.pyw = 0; } rate = 20; }
    else if (st2 === "air" && !m.rag) { const k = clamp(f.t / 0.45, 0, 1); q.py = 0.0; q.pp = lerp(0.2, 1.25, k); q.cp = -0.1; q.cy = lerp(0, 0.9, k); q.hp = -0.9 * k; q.f0x = -0.2; q.f1x = 0.2; q.f0y = lerp(0.1, 0.95, k); q.f1y = lerp(0.3, 1.25, k); q.f0z = lerp(0, -1.05, k); q.f1z = lerp(0, -0.85, k); q.h0x = -0.9; q.h0y = 2.4; q.h0z = 0.6; q.h1x = 0.1; q.h1y = 1.55; q.h1z = 1.45; rate = 18; }
    else if (st2 === "grabbed" && !m.rag) { const w = t * 19; q.h0x = -0.14; q.h1x = 0.14; q.h0y = q.h1y = 2.5; q.h0z = q.h1z = 0.28; q.hp = -0.25 + Math.sin(w) * 0.1; q.hr = Math.sin(w * 0.7) * 0.25; q.cp = -0.12; q.f0y = Math.max(0, Math.sin(w * 0.6)) * 0.25; q.f1y = Math.max(0, -Math.sin(w * 0.6)) * 0.25; q.cy = q.pyw = 0; }
    else if (st2 === "celebrate") { const j = Math.abs(Math.sin(f.t * 5)), w = Math.floor(f.t / 1.2) % 2; q.py = -0.16 + j * 0.2; q.f0y = q.f1y = Math.max(0, j - 0.45) * 0.45; q.f0x = -0.24; q.f1x = 0.24; q.f0z = q.f1z = 0; q.cy = q.pyw = 0; q.cp = -0.1; q.hp = -0.15; q.h0x = -0.6; q.h1x = 0.6; q.h0y = 3.35 + (w ? j * 0.2 : 0); q.h1y = 3.35 + (w ? 0 : j * 0.2); q.h0z = q.h1z = 0.15; q.hy = 0; f.a += clamp(wrapA(S.camYaw - f.a), -3 * dt, 3 * dt); }
    else if (st2 === "grab" && f.grab) {
      const G = f.grab, O = G.o.m.pts; q.cy = q.pyw = 0; q.f0x = -0.3; q.f1x = 0.3; q.f0z = 0.15; q.f1z = -0.15; rate = 22; m.handW = m.hw || (m.hw = [new V3(), new V3()]);
      if (G.kind === "slam") { const [cy2, cz, u, d] = G.c || [1.8, 0.7, 0, 0]; q.py = -0.4 * Math.sin(clamp(f.t / 0.5, 0, 1) * Math.PI) - 0.1 - d * 0.35; q.pp = lerp(0.2, -0.05, u) + d * 0.7; q.cp = lerp(0.2, -0.12, u) + d * 0.35; q.hp = -0.2 * u; q.f0z = 0.15 + d * 0.5; m.handW[0].copy(loc(f, -0.34, cy2 - 0.2, cz)); m.handW[1].copy(loc(f, 0.34, cy2 - 0.2, cz)); }
      else if (G.kind === "suplex") { const k = clamp(-(G.th || 0) / 2.75, 0, 1); q.pp = lerp(0.2, -1.35, k); q.cp = -0.35 * k; q.py = -0.25 - 0.45 * k; q.pz = 0.15 + 0.1 * k; q.hp = -0.4 * k; q.f0z = 0.2; q.f1z = 0.1; [0, 1].forEach((i) => m.handW[i].copy(O[i ? ID.SL : ID.SR]).lerp(O[i ? ID.HL : ID.HR], 0.55)); rate = 30; }
      else if (G.kind === "choke") { q.cp = 0.15; q.pp = -0.12; q.pz = -0.1; const n = O[ID.HD]; [0, 1].forEach((i) => m.handW[i].copy(loc(f, (i ? 0.42 : -0.42) + Math.sin(t * 24) * 0.02, 2.35, 0.42))); if (G.coil) { const nk = O[ID.SL].clone().add(O[ID.SR]).multiplyScalar(0.5); nk.y += 0.2; G.coil.slice(0, 3).forEach((c, i) => { c.position.copy(nk); c.position.y += i * 0.05 - 0.04; c.quaternion.copy(G.o.m.rq.c).multiply(new Q4().setFromEuler(WE.set(Math.PI / 2 + (i - 1) * 0.12, 0, 0))); }); [3, 4].forEach((j, i) => { const c = G.coil[j], a = m.pts[i ? ID.AR : ID.AL], b = nk.clone().add(wv.set((i ? 1 : -1) * 0.19, 0, 0).applyQuaternion(m.rq.c)); c.position.copy(a).add(b).multiplyScalar(0.5); wv.subVectors(b, a); c.scale.set(1, wv.length(), 1); c.quaternion.setFromUnitVectors(new V3(0, 1, 0), wv.normalize()); }); } }
      else { const k = clamp((f.t - 0.35) / 1.05, 0, 1); q.pp = -0.1 - 0.28 * k; q.cp = 0.1; q.py = -0.3; const a = f.a * 1; q.f0y = Math.max(0, Math.sin(a * 2)) * 0.12; q.f1y = Math.max(0, -Math.sin(a * 2)) * 0.12; m.handW[0].copy(O[ID.FL]); m.handW[1].copy(O[ID.FR]); if (f.t < 0.3) { q.py = -0.5; q.pp = 0.4; } }
    } else if (st2 === "ram" && S.ride && S.ride.bike) { const a = f.ph * 2.2, R2 = 0.2; q.pz = -0.48; q.py = 0.12; q.pp = 0.55; q.cp = 0.2; q.cy = q.pyw = 0; q.hp = -0.45; q.hy = 0; q.px = 0; q.pr = 0;
      q.h0x = -0.35; q.h1x = 0.35; q.h0y = q.h1y = 1.62; q.h0z = q.h1z = 0.62; q.elb = -0.4;
      [0, 1].forEach((i) => { const b = a + i * Math.PI; q["f" + i + "x"] = i ? 0.2 : -0.2; q["f" + i + "y"] = 0.6 + Math.sin(b) * R2 - 0.09; q["f" + i + "z"] = -0.05 + Math.cos(b) * R2; q["t" + i] = 0; q["e" + i] = 0.15; }); rate = 40;
    } else if (st2 === "tapa") { const k = back(f.t / 0.4); q.cy = q.pyw = 0; q.py = -0.35 * k; q.h0x = -0.05; q.h1x = 0.05; q.h0y = q.h1y = 2.45; q.h0z = q.h1z = 0.45; q.hp = 0.2; q.f0x = -0.4; q.f1x = 0.4; q.f0z = q.f1z = 0; rate = 14;
    } else if (st2 === "nasihat") { const w = Math.sin(t * 5); q.cy = q.pyw = 0; q.h1x = 0.45; q.h1y = 2.9 + w * 0.15; q.h1z = 0.55; q.h0x = -0.25; q.h0y = 1.7; q.h0z = -0.2; q.hp = 0.1 + w * 0.05; q.cp = -0.05; rate = 12;
    } else if (st2 === "dengar") { q.py = -1.05; q.pp = 0.15; q.cp = 0.35; q.hp = 0.3; q.f0z = 0.6; q.f1z = 0.6; q.f0x = -0.35; q.f1x = 0.35; q.h0x = -0.25; q.h1x = 0.25; q.h0y = q.h1y = 1.1; q.h0z = q.h1z = 0.55; q.cy = q.pyw = 0; rate = 9;
    } else if (st2 === "hack") { const ty = Math.sin(t * 40) * 0.03; q.cy = q.pyw = 0; q.cp = 0.3; q.hp = 0.45; q.h0x = -0.22; q.h1x = 0.22; q.h0y = 2.05 + ty; q.h1y = 2.05 - ty; q.h0z = q.h1z = 0.75; rate = 20;
    } else if (st2 === "dodong" && (f.dk === "chat" || f.dk === "pusing" || f.dk === "pegal")) { q.cy = q.pyw = 0; rate = 10;
      if (f.dk === "chat") { q.hp = 0.5; q.h0x = -0.08; q.h1x = 0.08; q.h0y = q.h1y = 2.75; q.h0z = q.h1z = 0.55; q.hr = Math.sin(t * 2) * 0.1; }
      else if (f.dk === "pusing") { const w = t * 3; q.h0x = -0.32; q.h1x = 0.32; q.h0y = q.h1y = 3.25; q.h0z = q.h1z = 0.1; q.pr = Math.sin(w) * 0.08; q.cr = Math.sin(w + 1) * 0.1; q.hp = 0.25; q.py = -0.12; }
      else { q.cp = 0.45; q.pp = 0.15; q.py = -0.2; q.h1x = 0.32; q.h1y = 1.4; q.h1z = -0.3; q.h0x = -0.4; q.h0y = 1.9; q.h0z = 0.5; q.hp = 0.3; }
    } else if (st2 === "kerja" && S.ev && S.ev.k === "ultah") { const cl = Math.abs(Math.sin(t * 8 + f.i)); q.cy = q.pyw = 0; q.cp = 0.05; q.hp = -0.15; q.hy = Math.sin(t * 1.3 + f.i) * 0.3; q.h0x = -0.06 - cl * 0.2; q.h1x = 0.06 + cl * 0.2; q.h0y = q.h1y = 2.3; q.h0z = q.h1z = 0.5; q.f0x = -0.18; q.f1x = 0.18; q.f0z = q.f1z = 0; rate = 14;
    } else if (st2 === "kerja") { const ty = Math.sin(t * 26 + f.i) * 0.025; q.cy = q.pyw = 0; q.cp = 0.25; q.hp = 0.35; q.hy = Math.sin(t * 0.7 + f.i) * 0.25; q.h0x = -0.2; q.h1x = 0.2; q.h0y = 1.95 + ty; q.h1y = 1.95 - ty; q.h0z = q.h1z = 0.62; q.f0x = -0.18; q.f1x = 0.18; q.f0z = q.f1z = 0; rate = 12;
    } else if (st2 === "elus" && f.petT) { q.py = -0.85; q.pp = 0.5; q.cp = 0.45; q.hp = 0.5; q.f0z = 0.35; q.f1z = -0.15; q.h0y = 1.3; q.h0x = -0.3; q.h0z = 0.6; q.h1x = 0.1 + Math.sin(t * 7) * 0.12; q.h1y = 0.65; q.h1z = 0.85; q.cy = q.pyw = 0; rate = 12;
    } else if (st2 === "tikus") { q.py = -0.5; q.pp = 0.6; q.cp = 0.3; q.h0y = q.h1y = 1.4; q.h0z = q.h1z = 0.7; rate = 25;
    } else if (st2 === "dodong") { const k = f.dk;
      if (k === "dadah") { q.cy = q.pyw = 0; q.hy = clamp(camR, -0.9, 0.9); q.h1x = 0.75 + Math.sin(t * 12) * 0.25; q.h1y = 3.5; q.h1z = 0.25; q.h0y = 1.5; q.h0x = -0.45; q.h0z = 0.2; q.hr = Math.sin(t * 6) * 0.12; f.a += clamp(wrapA(S.camYaw - f.a), -3 * dt, 3 * dt); }
      else if (k === "joget") { const j = Math.sin(t * 9); q.cy = q.pyw = 0; q.px = j * 0.18; q.pr = j * 0.12; q.cr = -j * 0.2; q.py = -0.12 - Math.abs(j) * 0.1; q.h0x = -0.5; q.h1x = 0.5; q.h0y = 2.7 + j * 0.4; q.h1y = 2.7 - j * 0.4; q.h0z = q.h1z = 0.4; q.hr = j * 0.25; q.f0y = Math.max(0, j) * 0.22; q.f1y = Math.max(0, -j) * 0.22; }
      else { q.cy = q.pyw = 0; q.hp = -0.55; q.hy = Math.sin(t * 0.8) * 0.5; q.h1x = 0.32; q.h1y = 3.3; q.h1z = 0.15; q.h0y = 1.5; q.h0x = -0.42; q.h0z = 0.1; q.cp = -0.05; }
      rate = 12;
    } else if (st2 === "zw" && !f.act) { const k = back(f.t / 0.35); q.h0x = lerp(-0.22, -0.05, k); q.h0y = lerp(2.5, 3.05, k); q.h0z = lerp(0.66, 0.55, k); q.h1x = 0.9 * k; q.h1y = lerp(2.5, 3.4, k); q.h1z = 0.4; q.hp = 0.25 * k; q.cy = 0; q.pyw = 0; q.hy = 0; rate = 22;
    } else if ((st2 === "punch" || st2 === "zw") && f.act) {
      const a = f.act, mv2 = a.mv, w = clamp(a.t / a.wind, 0, 1), h = a.t - a.wind, ext = w < 1 ? 0 : h < mv2.act ? snap(h / (mv2.act * 0.45)) : 1 - back((h - mv2.act) / mv2.rec), cock = w < 1 ? back(w) : 0, sd = mv2.arm != null ? (mv2.arm ? 1 : -1) : mv2.leg ? 1 : -1; rate = w < 1 ? 20 : h < mv2.act ? 62 : 16;
      const tg = o ? o.m.pts[mv2.target === "body" ? ID.HL : ID.HD] : null, L3 = tg ? lp(f, tg) : [0, 3.1, 1.7]; if (mv2.target === "body" && tg) { L3[1] = 2.0; L3[0] *= 0.3; } const lun = clamp(dd - 1.42, -0.1, 0.75);
      if (mv2.leg == null) {
        const hx = "h" + mv2.arm + "x", hy = "h" + mv2.arm + "y", hz = "h" + mv2.arm + "z"; q.pz = lun * ext; q.py -= 0.06 * ext + (mv2.up ? 0.22 * cock : 0); q.cy = 0.3 + sd * (-0.45 * cock) * 1 + sd * 0.95 * ext * 1; q.cy = lerp(0.3, 0, cock || ext) - sd * 0.55 * cock * -1 * 0 + (sd > 0 ? -0.5 : 0.5) * cock * -1 * 0 + (sd > 0 ? (-0.45 * cock + 0.8 * ext) : (0.45 * cock - 0.8 * ext)); q.pyw = q.cy * 0.4; q.cp += 0.12 * ext;
        const R2 = 0.42, vx = L3[0], vz = L3[2] - R2, vy = L3[1] - (mv2.target === "head" ? 0.12 : 0);
        if (mv2.arc) { q[hx] = lerp(q[hx] + sd * 0.45 * cock, vx + sd * 0.28 * (1 - ext), ext); q[hy] = lerp(q[hy], vy, ext); q[hz] = lerp(q[hz] - 0.25 * cock, vz + 0.15, ext); q.elb = lerp(-0.75, 0.25, Math.max(cock, ext)); q.cr = -sd * 0.12 * ext; }
        else if (mv2.up) { q[hx] = lerp(q[hx], vx, ext); q[hy] = lerp(q[hy] - 0.85 * cock, vy - 0.22 + 0.5 * ext, ext); q[hz] = lerp(q[hz], vz + 0.2, ext); q.py += 0.2 * ext; q.cp -= 0.25 * ext; }
        else { q[hx] = lerp(q[hx] + sd * 0.1 * cock, vx, ext); q[hy] = lerp(q[hy] - 0.1 * cock, vy, ext); q[hz] = lerp(q[hz] - 0.3 * cock, vz, ext); if (mv2.target === "body") { q.py -= 0.25 * Math.max(cock, ext); q.cp += 0.15; } }
        q[(mv2.arm ? "f1" : "f0") + "z"] += 0.12 * ext; q[mv2.arm ? "t1" : "t0"] = 0.4 * ext;
        if (mv2.elbow) { q.elb = lerp(-0.75, -1.9, Math.max(cock, ext)); q[hz] -= 0.38 * ext; q[hy] += 0.1 * ext; q.pz += 0.15 * ext; }
        if (mv2.chain) { q.pz = 0.1 + lun * 0.6; q.cy *= 0.25; q.pyw *= 0.25; q.elb = lerp(-0.75, -0.15, ext); }
        if (mv2.palm) { q.pz = Math.min(0.35, lun) * ext; q.py -= 0.08 * ext; q.elb = lerp(-0.75, 0.1, ext); }
      } else {
        const F = "f" + mv2.leg, K2 = cock || ext; q[F + "y"] = lerp(0.55 * cock, mv2.arc ? 1.95 : 1.45, ext); q[F + "x"] = mv2.arc ? lerp(sd * 0.55 * cock, L3[0] + sd * 0.1, ext) : lerp(sd * 0.15, 0, ext); q[F + "z"] = lerp(0.1 + 0.15 * cock, Math.min(dd - 0.42, 1.5), ext); q["t" + mv2.leg] = mv2.arc ? 0.3 : -1.1 * K2; q["e" + mv2.leg] = mv2.arc ? 1.4 : 0.2;
        q.pp = mv2.arc ? -0.1 : -0.42 * ext; q.pr = mv2.arc ? sd * 0.75 * ext + sd * 0.2 * cock : 0; q.pyw = mv2.arc ? -sd * 0.5 * cock + sd * 0.9 * ext : sd * 0.25 * ext; q.cy = -q.pyw * 0.4; q.cr = -q.pr * 0.45; q.cp = 0.15; q.pz = lun * 0.5 * ext; q["f" + (1 - mv2.leg) + "x"] *= 0.3; q["f" + (1 - mv2.leg) + "z"] = 0; q.h0x = -0.5; q.h1x = 0.5; q.h0y = 2.3; q.h1y = 2.3; q["h" + mv2.leg + "z"] = 0.1; q.hr = -q.pr * 0.5;
        if (mv2.high) { q[F + "y"] = lerp(0.6 * cock, 2.6, ext); q[F + "x"] = lerp(sd * 0.15, L3[0] * 0.5, ext); q[F + "z"] = lerp(0.1 + 0.15 * cock, Math.min(dd - 0.35, 1.6), ext); q["t" + mv2.leg] = -1.3 * K2; q.pp = -0.75 * ext; q.cp = 0.05; q.py -= 0.08 * ext; }
        else if (mv2.knee) { q[F + "y"] = lerp(0.35 * cock, 0.85, ext); q[F + "x"] = sd * 0.1; q[F + "z"] = lerp(0.05, 0.12, ext); q["t" + mv2.leg] = -1.5 * K2; q["e" + mv2.leg] = 0.2; q.pz = 0.15 + lun * 0.8 * ext; q.pp = -0.2 * ext; q.pr = 0; q.pyw = 0; q.cy = 0; q.cr = 0; q.cp = 0.25 * K2; q.h0x = -0.22; q.h1x = 0.22; q.h0y = q.h1y = lerp(2.5, 3.0, K2); q.h0z = q.h1z = lerp(0.6, 0.95, K2); q.hr = 0; }
        else if (mv2.low) { q[F + "y"] = lerp(0.05, 0.2, ext); q[F + "x"] = lerp(sd * 0.7 * cock, L3[0] * 0.6 - sd * 0.2, ext); q[F + "z"] = lerp(-0.1, Math.min(dd - 0.4, 1.35), ext); q.py -= 0.6 * K2; q.pp = 0.15; q.pr = sd * 0.2 * ext; q.cp = 0.3 * K2; q["f" + (1 - mv2.leg) + "z"] = -0.15; q.h0y = q.h1y = 1.5; q.h0x = -0.6; q.h1x = 0.6; q.h0z = q.h1z = 0.35; }
      }
    } else if (st2 === "lob" && f.sig && f.sig.kick) { const k = f.t < 0.42 ? back(f.t / 0.42) : 1 - back((f.t - 0.5) / 0.3), hit = f.t >= 0.42 && f.t < 0.6 ? snap((f.t - 0.42) / 0.08) : 0; q.cy = q.pyw = 0; q.f1y = lerp(0.35 * k, 1.1, hit); q.f1z = lerp(-0.7 * k, 1.0, hit); q.f1x = 0.18; q.t1 = hit ? -0.9 : 0.4; q.f0z = 0.1; q.f0x = -0.15; q.pp = -0.1 - 0.25 * hit; q.cp = 0.2 * k; q.h0x = -0.7; q.h1x = 0.6; q.h0y = q.h1y = 2.4; q.h0z = q.h1z = 0.1; q.hp = 0.4 * k; rate = hit ? 60 : 18;
    } else if (st2 === "lob") { const k = f.t < 0.5 ? back(f.t / 0.4) : 1 - snap((f.t - 0.5) / 0.12); q.h1x = 0.45; q.h1y = lerp(2.2, 3.3, k); q.h1z = lerp(1.2, -0.45, k); q.h0y = 2.6; q.h0z = 0.95; q.cy = lerp(0.75, -0.7, k); q.pyw = q.cy * 0.4; q.cp = lerp(0.35, -0.2, k); q.pz = f.t > 0.5 ? 0.25 : -0.1; rate = f.t > 0.5 ? 50 : 18; }
    // ---------- klip gerakan asli (Quaternius UAL, anim.js) ----------
    if (window.KA_ANIM && !ref) {
      const a = f.act, mv3 = a && a.mv;
      if (st2 === "punch" && mv3 && mv3.leg == null && !mv3.arc && !mv3.up && !mv3.chain && !mv3.elbow && !mv3.palm) {
        const nm = mv3.arm ? "Punch_Cross" : "Punch_Jab", pk = clipPeak(nm, mv3.arm), L = Real.clipLen(nm);
        const tt = a.t < a.wind ? pk * (a.t / a.wind) : pk + (L - pk) * clamp((a.t - a.wind) / (mv3.act + mv3.rec), 0, 1);
        Real.clip(nm, tt, q, 0.75, false, CK_BODY); rate = Math.max(rate, 30);
      } else if (st2 === "celebrate" && f.i % 2) { Real.clip("Dance_Loop", f.t, q, 1, true); rate = 24; }
      else if (st2 === "dodong" && f.dk === "chat") { Real.clip("Idle_TalkingPhone_Loop", t + f.i, q, 1, true); rate = 14; }
      else if (st2 === "dodong" && f.dk === "joget") { Real.clip("Dance_Loop", t + f.i, q, 1, true); rate = 24; }
      else if (st2 === "nasihat") { Real.clip("Idle_Talking_Loop", t, q, 1, true); rate = 12; }
      else if (st2 === "lob" && !(f.sig && f.sig.kick)) { const L = Real.clipLen("OverhandThrow"), pk = clipPeak("OverhandThrow", 1); Real.clip("OverhandThrow", f.t < 0.5 ? pk * f.t / 0.5 : pk + (L - pk) * clamp((f.t - 0.5) / 0.45, 0, 1), q, 0.85, false, CK_NOFEET); rate = 40; }
      if (f.react > 0 && (f.reactKind === "head" || f.reactKind === "body") && ["free", "stun", "punch"].includes(st2)) { const nm = f.reactKind === "body" ? "Hit_Chest" : "Hit_Head"; const u = clamp(1 - f.react / (f.react0 || 0.3), 0, 1); Real.clip(nm, u * Real.clipLen(nm) * 0.85, q, 0.9 * Math.sin(Math.PI * Math.min(1, u * 1.15)), false, CK_NOFEET, true); rate = Math.max(rate, 26); }
    }
    if (f.react > 0 && ["free", "stun", "punch"].includes(st2) && !ref) { const k = clamp(f.react * 5, 0, 1); if (f.reactKind === "dodge") { q.px = 0.28 * k * (f.dodgeS || 1); q.pr = -0.2 * k * (f.dodgeS || 1); q.cr = -0.35 * k * (f.dodgeS || 1); q.py -= 0.25 * k; rate = 28; } else if (f.reactKind === "block") { q.h0x = -0.16; q.h0y = 2.86; q.h0z = 0.48; q.h1x = 0.16; q.h1y = 2.82; q.h1z = 0.44; q.cp += 0.2; rate = 30; } else if (window.KA_ANIM) { /* kena pukul: pakai klip Hit_Head / Hit_Chest di atas */ } else if (f.reactKind === "body") { q.cp += 0.55 * k; q.pz -= 0.15 * k; q.h0y = 1.75; q.h1y = 1.75; q.h0z = q.h1z = 0.35; } else { q.pz -= 0.18 * k; q.h0y -= 0.3 * k; q.h1y -= 0.3 * k; } }
    // ---------- barang di tangan ----------
    if (f.prop) {
      const W = WEAP[f.prop.kind], hv = W.style === "berat", one = W.style === "satu", [tw, ts] = SWT[W.style], sd = f.side || 1; let K = 14; m.handW = null;
      const kursi = f.prop.kind === "kursi", bob = Math.abs(Math.sin(f.ph * 1)) * mv;
      let a = hv ? [0, 1.66 + 0.03 * br - 0.05 * bob, 0.78, 0, 0, 0] : kursi ? [0, 2.05 + 0.03 * br - 0.04 * bob, 0.95, 0.3, 0, 0] : [0.34, 1.8 + 0.03 * br, 0.5, -0.45, 0, -0.28], cy = hv || kursi ? 0 : -0.15; q.cp = hv ? -0.14 : kursi ? -0.06 : 0.1;
      if (hv || kursi) { q.pp = hv ? -0.08 : -0.04; q.pyw = 0; q.py -= (hv ? 0.1 : 0.05) + 0.05 * bob; q.hp = hv ? 0.12 : 0.05; } // badan condong ke belakang menahan beban, lutut sedikit tekuk
      if (st2 === "swing") {
        const reach = hv ? 1.35 : one ? 1.75 : 1.95, tgY = o ? lp(f, o.m.pts[ID.HD])[1] : 3, hit = f.t - tw; q.pz = clamp(dd - reach, -0.2, 0.9) * back((f.t - tw * 0.6) / (tw * 0.4 + ts));
        if (f.t < tw) { const k = back(f.t / (tw * 0.8)); if (hv) { a = [0, lerp(1.78, 3.85, k), lerp(0.74, -0.12, k), -0.35 * k, 0, 0]; q.cp = -0.3 * k; q.py = -0.25 * Math.sin(k * Math.PI) - 0.02; q.f0z = 0.4; } else { a = [0.42 * sd, lerp(1.8, 2.7, k), lerp(0.5, -0.1, k), lerp(-0.45, -1.35, k), 0, -0.75 * sd * k]; cy = -0.85 * sd * k; q.cp = -0.12 * k; } q.f0z = 0.42; K = 20; }
        else if (hit < ts) { const k = snap(hit / ts); K = 60; rate = 60; if (hv) { a = [0, tgY + 0.05, lerp(0.2, 1.15, k), 1.15 * k, 0, 0]; q.cp = 0.5 * k; q.pp = 0.2 * k; } else { a = [lerp(0.3 * sd, 0, k), lerp(2.75, Math.max(2.5, tgY - 0.35), k), lerp(0.1, 0.78, k), lerp(-1.0, 1.28, k), 0, lerp(-0.7 * sd, 0.12 * sd, k)]; cy = lerp(-0.85, 0.55, k) * sd; q.cp = 0.25 * k; } }
        else { const k = back((hit - ts) / 0.16), r2 = back((hit - ts - 0.2) / 0.22); K = 26; if (hv) { a = [0, lerp(lerp(2.9, 1.3, k), 1.78, r2), lerp(1.15, 0.74, r2), lerp(1.3, 0, r2), 0, 0]; q.cp = 0.55 * (1 - r2); q.pp = 0.2 * (1 - r2); } else { a = [lerp(-0.25 * sd, 0.34, r2), lerp(lerp(2.5, 1.5, k), 1.8, r2), lerp(0.72, 0.5, r2), lerp(lerp(1.3, 2.1, k), -0.45, r2), 0, lerp(0.6 * sd, -0.28, r2)]; cy = lerp(0.85 * sd, -0.15, r2); q.cp = 0.35 * (1 - r2) + 0.1; } }
        q.cy = cy; q.pyw = cy * 0.45;
      } else if (st2 === "hurl") { const k = back(f.t / 0.36); if (f.t < 0.38) { a = hv ? [0, lerp(1.8, 3.8, k), -0.25 * k, -0.4 * k, 0, 0] : [0.35, lerp(1.8, 3.1, k), -0.35 * k, -1.2 * k, 0, 0]; q.cp = -0.35 * k; q.cy = hv ? 0 : -0.6 * k; } else { const j = snap((f.t - 0.38) / 0.08); a = [0, 3.2, lerp(-0.2, 1.0, j), 0.9 * j, 0, 0]; q.cp = 0.4 * j; q.cy = hv ? 0 : 0.5 * j; K = 60; rate = 60; } q.f0z = 0.45; } else { q.cy = cy; q.pyw = cy * 0.4; }
      WP.set(a[0] + q.px, a[1] + q.py * 0.5, a[2] + q.pz); m.loc(WP.x, WP.y, WP.z, WP); WQ.setFromEuler(WE.set(a[3], 0, a[5], "YXZ")).premultiply(new Q4().setFromAxisAngle(new V3(0, 1, 0), f.a + (st2 === "swing" && !hv ? cy * 0.5 : 0)));
      f.grabT = (f.grabT || 0) + dt; const kk = 1 - Math.exp(-K * (f.grabT < 0.35 ? 0.6 : 1) * dt), cp = f.cp || (f.cp = new V3()), cq = f.cq || (f.cq = new Q4()); if (f.grabT <= dt * 1.5) { f.pm.decompose(cp, cq, wv); } cp.lerp(WP, kk); cq.slerp(WQ, kk);
      WM.compose(cp, cq, WS); const pm2 = f.prop.mesh; new THREE.Matrix4().multiplyMatrices(WM, W.M).decompose(pm2.position, pm2.quaternion, wv);
      m.hw = m.hw || [new V3(), new V3()]; m.handW = [null, null]; W.g.forEach((gp, i) => { if (!gp) return; m.hw[i].set(...gp).applyMatrix4(WM); m.handW[i] = m.hw[i]; }); if (hv || f.prop.kind === "kursi") q.elb = -0.3;
    } else f.grabT = 0;
    if (f.hkMesh) { const a = m.pts[ID.AL], b = m.pts[ID.AR]; f.hkMesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 - 0.1, (a.z + b.z) / 2); f.hkMesh.rotation.set(0, f.a + Math.PI, 0); }
    if (f.lobMesh && f.sig && f.sig.kick) { { const ft = m.pts[ID.FR]; f.lobMesh.position.set(ft.x + Math.sin(f.a) * 0.35, Math.max(ft.y, A.fy + 0.32), ft.z + Math.cos(f.a) * 0.35); } }
    else if (f.lobMesh) { const h = m.pts[ID.AR]; f.lobMesh.position.copy(h); f.lobMesh.position.y += f.sig.sig === "cat" ? 0 : 0.15; f.lobMesh.rotation.y = f.a; }
    if (!ref && f.inj && isUp(f)) injPose(f, q, dt, t, mv);
    { const w = rate * 1.6, pv = m.pv || (m.pv = {}), e = Math.exp(-w * dt); for (const k of KEYS) { const x = p[k] - q[k], v = pv[k] || 0, c = (v + w * x) * dt; p[k] = q[k] + (x + c) * e; pv[k] = (v - w * c) * e; } }
    Real.draw(m, dt);
    if (ref) return;
    if (f.cat) { f.cat.t -= dt; const c = f.cat.m, h = m.pts[ID.HD]; c.position.copy(h).add(wv.set(0, -0.25, 0.75).applyQuaternion(m.rq.h)); c.quaternion.copy(m.rq.h).multiply(new Q4().setFromEuler(WE.set(-0.9, Math.PI, Math.sin(t * 25) * 0.2))); if (f.cat.t <= 0 || m.rag) { bodies.add(c, { v: new V3(Math.sin(f.a) * 3, 5, Math.cos(f.a) * 3), life: 1.3, junk: 1 }); f.cat = null; sfx.meow(); } }
    const hd = m.pts[ID.HD], vis = m.g.visible && !f.gone; f.tag.visible = vis && isUp(f) && S.phase !== "over"; f.tag.position.set(hd.x, hd.y + 0.98, hd.z);
    f.stars.visible = vis && (st2 === "stun" || (f.counting || st2 === "ko") && m.still > 0); if (f.stars.visible) { f.stars.position.set(hd.x, hd.y + 0.72, hd.z); f.stars.rotation.y += dt * 4; }
  }

  // ================= kamera =================
  const camT = new V3(0, 2, 0), camP = new V3(); S.camYaw = S.yaw;
  function resize() { st.resize(); }
  addEventListener("resize", resize); addEventListener("orientationchange", () => setTimeout(resize, 250));
  const ptrs = new Map(); let pinch0 = 0, zoom0 = 1;
  canvas.addEventListener("pointerdown", (e) => { if (S.me && stick && stick.on && e.pointerType !== "mouse") return; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* abaikan */ } ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = S.zoom; } });
  canvas.addEventListener("pointermove", (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    if (ptrs.size === 1) { S.yaw -= (e.clientX - p.x) * 0.007; S.pitch = clamp(S.pitch + (e.clientY - p.y) * 0.004, 0.1, 1.2); S.dragT = 0; }
    p.x = e.clientX; p.y = e.clientY; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) S.zoom = clamp(zoom0 * pinch0 / d, 0.5, 2.6); }
  });
  const endPtr = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = 0; }; canvas.addEventListener("pointerup", endPtr); canvas.addEventListener("pointercancel", endPtr);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); S.zoom = clamp(S.zoom * (e.deltaY > 0 ? 1.1 : 0.9), 0.5, 2.6); }, { passive: false });
  canvas.addEventListener("dblclick", () => { S.zoom = 1; S.pitch = 0.42; S.dragT = 9; });
  const HOME = Math.PI / 4;
  function stepCam(rdt) {
    const asp = camera.aspect, up = S.f.filter((f) => isUp(f) || S.phase === "over"); let want = new V3(0, A.fy + 1.6, 0), D, pitch = S.pitch, yaw;
    S.dragT += rdt; S.cineT = Math.max(0, S.cineT - rdt); const fit = asp < 1 ? 1 / Math.pow(asp, 0.72) : asp < 1.4 ? 1.1 : 1;
    if (S.f.length && S.phase !== "done" && up.length) {
      let x0 = 99, x1 = -99, z0 = 99, z1 = -99; up.forEach((f) => { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); z0 = Math.min(z0, f.z); z1 = Math.max(z1, f.z); }); let cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sp = Math.hypot(x1 - x0, z1 - z0);
      if (S.me && isUp(S.me)) { const o = S.me.target; cx = S.me.x; cz = S.me.z; sp = 3; if (o) { cx = lerp(cx, o.x, 0.42); cz = lerp(cz, o.z, 0.42); sp = dist(S.me, o); } }
      want.set(cx, A.fy + 1.75, cz); { const gb = S.f.find((x) => x.state === "grabbed" || x.state === "air"); if (gb) { const hy = gb.m.pts[ID.HD].y - A.fy; if (hy > 2.4) { want.y = A.fy + lerp(1.75, hy - 0.4, 0.6); sp += 1.5; } } } D = (10.2 + sp * 1.15) * fit * S.zoom * (S.near ? 1 : 1.45); if (!S.near) want.lerp(new V3(0, A.fy + 1.4, 0), A.half > 8 ? 0.2 : 0.6);
      // sutradara otomatis: cari sisi samping dua petarung, tetap di depan penonton
      if (S.dragT > 3.5 && up.length >= 2) { const a = S.me && isUp(S.me) ? S.me : up[0], b = a.target && up.includes(a.target) ? a.target : up.find((u) => u !== a); if (b && dist(a, b) > 0.8) { let s = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2; if (Math.cos(s - HOME) < 0) s += Math.PI; const tg = HOME + clamp(wrapA(s - HOME), -0.75, 0.75); S.yaw += clamp(wrapA(tg - S.yaw), -1, 1) * rdt * (S.me ? 0.35 : 0.8); } }
      if (S.phase === "over" && S.winCam) { const w = S.winCam; want.set(w.x, A.fy + 2.1, w.z); D = 8.2 * fit; pitch = 0.16; }
      if (S.cineT > 0) { want.set(S.cineX, A.fy + S.cineY * 0.75 + 0.35, S.cineZ); D = Math.min(D, (S.me ? 12 : 11) * Math.pow(fit, 0.8)); pitch = S.me ? pitch * 0.85 : 0.3; }
      if (S.intro > 0) { S.intro -= rdt; const k = back(1 - S.intro / 2); D = lerp(38, D, k); pitch = lerp(0.75, pitch, k); }
      yaw = S.cineT > 0 && !S.me ? S.cineYaw : S.yaw;
    } else { if (S.dragT > 2) S.yaw += rdt * 0.05 * (Math.cos(S.yaw * 1 - HOME) > 0.55 ? (S.dirY || 1) : (S.dirY = -Math.sign(wrapA(S.yaw - HOME)) || 1, S.dirY)); D = 40 * Math.pow(fit, 0.85) * S.zoom; pitch = 0.34; want.set(0, 1.5 + (asp < 1 ? -5 : 0), 0); yaw = S.yaw; if (asp > 1.2) { want.x -= Math.cos(yaw) * 9; want.z += Math.sin(yaw) * 9; } }
    const k = 1 - Math.exp(-rdt * (S.cineT > 0 ? 7 : 3.4)); camT.lerp(want, k); S.dist = lerp(S.dist, D, 1 - Math.exp(-rdt * (S.cineT > 0 ? 7.5 : 2.6))); S.camPitch = lerp(S.camPitch == null ? pitch : S.camPitch, pitch, k); S.camYaw += wrapA(yaw - S.camYaw) * (1 - Math.exp(-rdt * 6));
    S.trauma = Math.max(0, S.trauma - rdt * 1.7); const [sx, sy] = KA.shakeXY(S.trauma, time), cp = Math.cos(S.camPitch), s = S.dist * 0.022;
    camP.set(camT.x + Math.sin(S.camYaw) * cp * S.dist, camT.y + Math.sin(S.camPitch) * S.dist, camT.z + Math.cos(S.camYaw) * cp * S.dist); camP.y = Math.max(camP.y, 0.6); camera.position.copy(camP); camera.lookAt(camT.x + sx * s * Math.cos(S.camYaw), camT.y + sy * s, camT.z - sx * s * Math.sin(S.camYaw)); camera.rotation.z += sx * 0.012;
  }

  // ================= tampilan skor =================
  function hudInit() {
    $("hud").classList.toggle("ffa", ffa()); $("roster").hidden = !ffa(); document.body.classList.toggle("main", !!S.me);
    if (ffa()) $("roster").innerHTML = S.f.map((f, i) => `<button class="rs" id="rs${i}" style="--c:${hex(f.color)}" aria-label="Sorakin ${f.c.name}"><img src="potret/${f.c.id}.jpg" alt="">${f.human ? "KAMU" : f.c.name}<i><b id="rsb${i}"></b></i></button>`).join("");
    else S.f.forEach((f, i) => { $("h-f" + i).src = "potret/" + f.c.id + ".jpg"; $("h-n" + i).textContent = (f === S.kingF ? "👑 " : "") + f.c.name; });
    $("roster").querySelectorAll("button").forEach((b, i) => (b.onclick = () => cheer(S.f[i]))); $("feed").innerHTML = "";
    const mine = S.bets.map((b) => `${byId(b.who).name} → ${S.f[b.pick].c.name}`); $("mybet").hidden = !mine.length; $("mybet").innerHTML = "🎟️ " + mine.slice(0, 3).join("<br>🎟️ ") + (mine.length > 3 ? `<br>+${mine.length - 3} lagi` : "");
    $("cheer").hidden = !!S.me; $("pad").hidden = !S.me; $("spd").hidden = !!S.me; S.f.forEach((f, i) => { const b = $("ch" + i); if (b && !ffa()) { b.querySelector("span").textContent = f.c.name; } }); $("cheer").classList.toggle("ffa", ffa()); $("ch-tip").hidden = !ffa();
  }
  function hudUpdate(rdt) {
    S.f.forEach((f) => { f.hpV += (f.hp - f.hpV) * Math.min(1, rdt * 2.2); f.hurt = Math.max(0, f.hurt - rdt * 4); });
    if (ffa()) S.f.forEach((f, i) => { const b = $("rsb" + i); if (b) { b.style.width = clamp(f.hp, 0, 100) + "%"; $("rs" + i).classList.toggle("ko", !isUp(f)); } });
    else S.f.forEach((f, i) => { $("h-hp" + i).style.width = clamp(f.hp, 0, 100) + "%"; $("h-hv" + i).style.width = clamp(f.hpV, 0, 100) + "%"; $("h-st" + i).style.width = clamp(f.sta, 0, 100) + "%"; $("h-sg" + i).style.width = clamp(f.sigCharge, 0, 100) + "%"; $("h-f" + i).style.transform = f.hurt > 0.05 ? `translate(${rand(-4, 4) * f.hurt}px,${rand(-4, 4) * f.hurt}px)` : ""; const t = f.kdTotal ? "Jatuh " + f.kdTotal + "×" : f.sigCharge >= 100 ? "⭐ jurus siap" : ""; if ($("h-kd" + i).textContent !== t) $("h-kd" + i).textContent = t; });
    const rd = ffa() ? `SISA ${S.f.filter(isUp).length}` : S.ladder ? `TANGGA ${S.ladder.i + 1}/${S.ladder.list.length}` : `RONDE ${Math.max(1, S.round)}/${S.rounds}`; if ($("h-rd").textContent !== rd) $("h-rd").textContent = rd;
    const c = Math.max(0, Math.ceil(S.clock)), ct = Math.floor(c / 60) + ":" + String(c % 60).padStart(2, "0"); if ($("h-clk").textContent !== ct) { $("h-clk").textContent = ct; $("h-clk").classList.toggle("hot", c <= 10 && S.phase === "fight"); if (c <= 5 && c > 0 && S.phase === "fight") sfx.count(); }
    S.cheerT = Math.max(0, S.cheerT - rdt); $("cheer").style.setProperty("--cd", S.cheerT / 3); $("cheer").classList.toggle("wait", S.cheerT > 0);
    const f = S.me; if (f) {
      const dn = f.state === "down" || f.state === "grabbed" && f.by && f.by.grab && f.by.grab.kind !== "choke", set = (id, t, on = true) => { const b = $(id); if (b.lastChild.textContent !== t) b.lastChild.textContent = t; b.classList.toggle("off", !on); }; $("pad").classList.toggle("bangun", dn && isUp(f)); $("pad").classList.toggle("mati", !isUp(f));
      const o = f.target, d = o ? dist(f, o) : 9; set("p-a", f.prop ? "HANTAM" : nearProp(f, 2.3) ? "AMBIL" : spots.some((s) => Math.hypot(s.x - f.x, s.z - f.z) < 1.7) && d > 2.4 ? "LOMPAT" : "TENDANG"); set("p-g", f.prop ? "LEMPAR" : "BANTING", f.prop || d < 2.1); set("p-p", f.prop ? "HANTAM" : "PUKUL"); $("p-j").classList.toggle("off", f.sigCharge < 100); $("p-j").style.setProperty("--k", f.sigCharge / 100);
    }
    KA.heat(S.phase === "fight" ? clamp(0.35 + S.hype * 0.35 + (Math.min(...S.f.filter(isUp).map((x) => x.hp), 100) < 35 ? 0.3 : 0), 0, 1) : S.phase === "rest" ? 0.2 : 0.6);
  }
  function cheer(f) { if (!f || S.me || S.cheerT > 0 || S.phase !== "fight" || !isUp(f)) return; S.cheerT = 3; f.sta = Math.min(100, f.sta + 14); f.sigCharge = Math.min(100, f.sigCharge + 8); f.hp = Math.min(100, f.hp + 1.5); if (f.counting) f.count = Math.max(0, f.count - 1); S.hype = Math.max(S.hype, 0.8); crowdRoar(1); KA.buzz(15); popText(f.x, A.fy + 4.9, f.z, pick(["SEMANGAT!", "AYO " + f.c.name.toUpperCase() + "!", "GASPOL!"]), hex(f.color), 3); KA.event("ring_sorak", 1); }
  function setHud(on) { ["hud", "feed", "ctrl"].forEach((k) => ($(k).hidden = !on)); $("back").hidden = on; gear.hidden = on; document.body.classList.toggle("play", on); if (!on) { ["rest", "mybet", "roster", "cheer", "pad"].forEach((k) => ($(k).hidden = true)); } }
  function showRest() {
    const el = $("rest");
    const row = (f, i) => `<div class="row ${i ? "red" : ""}"><img src="potret/${f.c.id}.jpg" alt=""><b>${f.c.name}</b>${Object.entries(PLANS).map(([k, p]) => `<button class="chip" data-f="${i}" data-plan="${k}" aria-pressed="${f.plan === k}">${p.label}</button>`).join("")}</div>`;
    const rows = S.f.map(row).filter((x, i) => !S.f[i].human);
    el.innerHTML = `<h3><span>Istirahat, atur strategi pojok</span><span id="rest-t">8 dtk</span></h3>${S.me ? `<div class="tip">Tarik napas dulu. Tenagamu pulih dan kamu dapat sedikit nyawa.</div>` : rows.join("")}<div class="tip">Ronde berikutnya mulai otomatis.</div><div style="text-align:right;margin-top:6px"><button class="btn" id="rest-go" style="padding:6px 16px;font-size:16px">Lanjut ▶</button></div>`;
    el.hidden = false;
    el.querySelectorAll("[data-plan]").forEach((b) => b.onclick = () => { const f = S.f[+b.dataset.f]; f.plan = b.dataset.plan; sfx.click(); el.querySelectorAll(`[data-f="${b.dataset.f}"]`).forEach((x) => x.setAttribute("aria-pressed", x === b)); });
    $("rest-go").onclick = () => { S.restT = 0; };
  }

  // ================= layar & menu =================
  const screens = ["s-title", "s-pick", "s-bet", "s-tour", "s-wallet", "s-raja", "s-result"];
  function show(id) { screens.forEach((s) => ($(s).hidden = s !== id)); KA.music(id ? "lobi" : "tarung", id ? 0.5 : 0.4); document.body.classList.toggle("title", id === "s-title"); if (id === "s-title") rajaSub(); }
  function renderOpts() {
    document.querySelectorAll("[data-rounds]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.rounds === S.rounds));
    document.querySelectorAll("[data-lv]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.lv === S.level));
    $("opt-blood").setAttribute("aria-pressed", S.blood); $("opt-ev").setAttribute("aria-pressed", S.events); $("opt-cine").setAttribute("aria-pressed", S.cine); $("c-cine").setAttribute("aria-pressed", S.cine);
  }
  document.querySelectorAll("[data-rounds]").forEach((b) => b.onclick = () => { S.rounds = +b.dataset.rounds; store.set("rk_rounds", S.rounds); sfx.click(); renderOpts(); });
  document.querySelectorAll("[data-lv]").forEach((b) => b.onclick = () => { S.level = +b.dataset.lv; store.set("rk_level", S.level); sfx.click(); renderOpts(); });
  $("opt-blood").onclick = () => { S.blood = !S.blood; store.set("rk_blood", S.blood); renderOpts(); sfx.click(); };
  $("opt-ev").onclick = () => { S.events = !S.events; store.set("rk_events", S.events); renderOpts(); sfx.click(); };
  const togCine = () => { S.cine = !S.cine; store.set("rk_cine", S.cine); if (!S.cine) S.cineT = S.slowT = 0; renderOpts(); sfx.click(); if (S.phase !== "menu") feed(S.cine ? "🔍 Zoom jurus: NYALA" : "🔍 Zoom jurus: MATI"); };
  $("opt-cine").onclick = togCine; $("c-cine").onclick = togCine;
  document.querySelectorAll("[data-go]").forEach((b) => b.onclick = () => { sfx.click(); const g = b.dataset.go; if (g === "duel" || g === "ffa" || g === "main") openPick(g); else if (g === "tour") openTour(); else if (g === "raja") openRaja(); else openWallet(); });

  // ---------- pilih arena & petinju ----------
  // Tangga Juara: lawan semua orang kantor, dari yang paling kalem sampai paling galak
  function startLadder(c) { const list = CREW.filter((x) => x !== c).sort((a, b) => statsOf(a).rating - statsOf(b).rating || (a.id < b.id ? -1 : 1)), lad = store.get("rk_ladder", {}); S.tour = null; S.ladder = { me: c, list, i: Math.min(lad[c.id] || 0, list.length - 1) }; nextLadder(); }
  function nextLadder() { const L2 = S.ladder, keep = L2; S.bets = []; playMatch("duel", [L2.me, L2.list[L2.i]], Object.keys(ARENAS)[L2.i % 5], keep); }
  function playMatch(mode, list, arena, ladder) { S.ladder = ladder || null; KA.tutorial("ring_main", "Cara naik ring", TIPS(), () => startMatch(mode, list, arena, true)); }
  const TIPS = () => (matchMedia("(pointer: coarse)").matches ? [["🕹️", "Geser jempol kiri di layar untuk jalan."], ["👊", "PUKUL beruntun 4 kali: jab, lurus, hook, uppercut."], ["🪑", "Dekat barang? AMBIL, lalu HANTAM atau LEMPAR."], ["🛡️", "Tahan TANGKIS. Pas waktunya, lawan jadi pusing."], ["⭐", "Bintang penuh? Keluarkan jurus khasmu."]] : [["🕹️", "WASD atau panah untuk jalan."], ["👊", "J pukul. Empat kali beruntun jadi kombo."], ["🪑", "K ambil barang, hantam, atau tendang. L banting atau lempar."], ["🛡️", "Tahan I atau Shift untuk tangkis. Pas waktunya, lawan pusing."], ["⭐", "Spasi untuk jurus khas saat bintang penuh."]]);
  let pickSel = [], pickMode = "duel", arenaSel = store.get("rk_arena", "acak");
  if (arenaSel !== "acak" && !ARENAS[arenaSel]) arenaSel = "acak";
  function openPick(mode) { pickMode = mode; pickSel = []; S.tour = null; S.ladder = null; renderPick(); show("s-pick"); }
  function renderPick() {
    $("arena-row").innerHTML = [["acak", "🎲 Acak", "Biar seru"]].concat(Object.entries(ARENAS).map(([k, a]) => [k, a.ic + " " + a.name, a.desc])).map(([k, n, d]) => `<button data-ar="${k}" aria-pressed="${arenaSel === k}">${n}<small>${d}</small></button>`).join("");
    const need = pickMode === "main" ? 1 : pickMode === "duel" ? 2 : 3, lad = store.get("rk_ladder", {});
    $("pick-play").hidden = pickMode === "main"; $("pick-play").setAttribute("aria-pressed", playSelf);
    $("pick-title").textContent = pickMode === "main" ? "Kamu jadi siapa?" : pickMode === "duel"
      ? (pickSel.length === 0 ? "Pilih petinju pojok BIRU" : pickSel.length === 1 ? "Pilih petinju pojok MERAH" : "Siap!")
      : `Pilih 3–8 jagoan (${pickSel.length} dipilih)`;
    $("pick-grid").innerHTML = CREW.map((c) => {
      const i = pickSel.indexOf(c), s = statsOf(c);
      const style = i >= 0 ? `style="background:${hex(TEAM[i])}55"` : "";
      return `<button class="pf" data-id="${c.id}" ${style}>${i >= 0 ? `<span class="tagc" style="background:${hex(TEAM[i])}">${!i && (playSelf || pickMode === "main") ? "KAMU" : pickMode === "duel" ? (i ? "MERAH" : "BIRU") : "#" + (i + 1)}</span>` : ""}<img src="potret/${c.id}.jpg" alt="">${c.name}<small>${pickMode === "main" && lad[c.id] ? (lad[c.id] >= CREW.length - 1 ? "👑 Juara kantor" : "Tangga " + (lad[c.id] + 1) + "/" + (CREW.length - 1)) : "⭐ " + s.rating} · ${GAYA[c.id] ? GAYA[c.id].gaya : sigOf(c).name}</small></button>`;
    }).join("");
    $("pick-ok").disabled = pickSel.length < need;
  }
  $("arena-row").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; arenaSel = b.dataset.ar; store.set("rk_arena", arenaSel); sfx.click(); renderPick(); };
  $("pick-grid").onclick = (e) => {
    const b = e.target.closest(".pf"); if (!b) return;
    const c = byId(b.dataset.id); sfx.click();
    const i = pickSel.indexOf(c), max = pickMode === "main" ? 1 : pickMode === "duel" ? 2 : 8;
    if (i >= 0) pickSel.splice(i, 1); else if (pickSel.length < max) pickSel.push(c); else if (pickMode === "duel") pickSel[1] = c; else if (pickMode === "main") pickSel = [c];
    renderPick();
  };
  $("pick-rand").onclick = () => { pickSel = shuffle(CREW).slice(0, pickMode === "main" ? 1 : pickMode === "duel" ? 2 : Math.min(6, CREW.length)); sfx.click(); renderPick(); };
  $("pick-back").onclick = () => show("s-title");
  let playSelf = store.get("rk_self", false);
  $("pick-play").onclick = () => { playSelf = !playSelf; store.set("rk_self", playSelf); sfx.click(); renderPick(); };
  $("pick-ok").onclick = () => { if (pickMode === "main") { if (pickSel.length) startLadder(pickSel[0]); return; } if (playSelf && pickSel.length >= (pickMode === "duel" ? 2 : 3)) { S.bets = []; playMatch(pickMode, pickSel.slice(), resolveArena()); return; } if (pickSel.length >= (pickMode === "duel" ? 2 : 3)) openBet(pickSel.slice(), pickMode); };
  const resolveArena = () => (arenaSel === "acak" ? pick(Object.keys(ARENAS)) : arenaSel);

  // ---------- taruhan ----------
  let betList = null, betMode = "duel";
  function statBars(c) { const s = statsOf(c); return `<div class="stats">${[["Tenaga", s.power], ["Kecepatan", s.speed], ["Dagu kuat", s.chin], ["Stamina", s.stamina]].map(([n, v]) => `<div class="st">${n}<i style="--v:${v * 10}%"></i></div>`).join("")}</div>${GAYA[c.id] ? `<small style="font-size:12px;display:block">🥋 <b>${GAYA[c.id].gaya}</b>: ${GAYA[c.id].kuat}. <i style="opacity:.75">Lemah: ${GAYA[c.id].lemah}.</i></small>` : ""}<small style="font-size:12px">⭐ ${sigOf(c).name}</small>`; }
  function openBet(list, mode) {
    betList = list; betMode = mode; S.bets = [];
    const od = oddsFor(list);
    $("bet-title").textContent = S.tour ? `Turnamen · ${S.tour.label}` : mode === "ffa" ? `Taruhan Tawuran ${list.length} Orang` : "Pasang Taruhan";
    if (mode === "duel") {
      $("bet-vs").hidden = false; $("bet-field").hidden = true;
      const [a, b] = list;
      $("bet-vs").innerHTML = `<div class="corner blue"><img src="potret/${a.id}.jpg" alt=""><b>${a.name}</b><span class="odds">x${od[0]}</span>${statBars(a)}</div><div class="vs-mid">VS</div><div class="corner red"><img src="potret/${b.id}.jpg" alt=""><b>${b.name}</b><span class="odds">x${od[1]}</span>${statBars(b)}</div>`;
    } else {
      $("bet-vs").hidden = true; $("bet-field").hidden = false;
      $("bet-field").innerHTML = list.map((c, i) => `<div class="corner" style="border-color:${hex(TEAM[i])}"><img src="potret/${c.id}.jpg" alt=""><b>${c.name}</b><span class="odds">x${od[i]}</span></div>`).join("");
    }
    $("bet-back").textContent = S.tour ? "◀ Bagan" : "◀";
    renderWho($("bet-who"), (c) => betModal(c, "match"));
    renderBetList();
    show("s-bet");
  }
  function renderWho(el, onPick) {
    el.innerHTML = CREW.map((c) => `<button data-id="${c.id}"><img src="potret/${c.id}.jpg" alt="">${c.name}<small>💰${fmt(getPts(c.id))}</small></button>`).join("");
    el.onclick = (e) => { const b = e.target.closest("button"); if (b) { sfx.click(); onPick(byId(b.dataset.id)); } };
  }
  function renderBetList() {
    $("bet-list").innerHTML = S.bets.map((b, i) => `<div class="bet"><img src="potret/${b.who}.jpg" alt="">${byId(b.who).name} pasang <b>${fmt(b.amount)}</b> untuk <b>${betList[b.pick].name}</b>${b.method !== "any" ? ` (${b.method === "ko" ? "menang KO" : "menang angka"})` : ""} · x${b.mult}<button class="x" data-i="${i}">✕</button></div>`).join("") || "<small>Belum ada taruhan. Boleh langsung mulai juga.</small>";
    $("bet-list").querySelectorAll(".x").forEach((x) => x.onclick = () => { const b = S.bets.splice(+x.dataset.i, 1)[0]; setPts(b.who, getPts(b.who) + b.amount); renderBetList(); renderWho($("bet-who"), (c) => betModal(c, "match")); });
  }
  function betModal(c, kind) {
    let pts = getPts(c.id);
    if (pts <= 0) { setPts(c.id, 500); pts = 500; announce(`<small>${c.name} dapat modal 500 poin dari Bos 😄</small>`, 1.6); }
    const list = kind === "match" ? betList : S.tour.players;
    const od = kind === "match" ? oddsFor(betList) : S.tour.champOdds;
    const st = { pick: null, method: "any", amount: Math.min(100, pts) };
    const card = $("modal-card");
    const render = () => {
      let mult = 0;
      if (st.pick != null) mult = kind === "match" && betMode === "duel" ? Math.round(od[st.pick] * (st.method === "any" ? 1 : st.method === "ko" ? 1.8 : 1.4) * 20) / 20 : od[st.pick];
      card.innerHTML = `<h3><img src="potret/${c.id}.jpg" alt="">${c.name} <small style="margin-left:auto">💰 ${fmt(pts)}</small></h3>
        <div class="lbl">${kind === "match" ? "Jagoanmu siapa?" : "Siapa yang bakal juara?"}</div>
        <div class="seg">${list.map((p, i) => `<button data-pick="${i}" aria-pressed="${st.pick === i}" ${st.pick === i ? `style="background:${hex(TEAM[i % 8])};color:#fff"` : ""}>${p.name} x${od[i]}</button>`).join("")}</div>
        ${kind === "match" && betMode === "duel" ? `<div class="lbl">Menang dengan cara?</div><div class="seg"><button data-m="any" aria-pressed="${st.method === "any"}">Bebas</button><button data-m="ko" aria-pressed="${st.method === "ko"}">KO (x1.8)</button><button data-m="angka" aria-pressed="${st.method === "angka"}">Angka (x1.4)</button></div>` : ""}
        <div class="lbl">Pasang berapa?</div>
        <div class="seg">${[50, 100, 250, 500].filter((v) => v <= pts).map((v) => `<button data-a="${v}" aria-pressed="${st.amount === v}">${v}</button>`).join("")}<button data-a="${pts}" aria-pressed="${st.amount === pts}">Semua (${fmt(pts)})</button></div>
        <div class="payout">${st.pick == null ? "Pilih jagoan dulu." : `Kalau menang dapat <b>${fmt(st.amount * mult)}</b> poin (x${mult}).`}</div>
        <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn ghost" id="m-cancel">Batal</button><button class="btn" id="m-ok" ${st.pick == null || st.amount <= 0 ? "disabled" : ""}>Pasang ✓</button></div>`;
      card.querySelectorAll("[data-pick]").forEach((b) => b.onclick = () => { st.pick = +b.dataset.pick; sfx.click(); render(); });
      card.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => { st.method = b.dataset.m; sfx.click(); render(); });
      card.querySelectorAll("[data-a]").forEach((b) => b.onclick = () => { st.amount = +b.dataset.a; sfx.click(); render(); });
      $("m-cancel").onclick = () => { $("modal").hidden = true; };
      $("m-ok").onclick = () => {
        if (st.pick == null) return;
        setPts(c.id, pts - st.amount); sfx.coin();
        const bet = { who: c.id, pick: st.pick, method: st.method, amount: st.amount, mult };
        if (kind === "match") { S.bets.push(bet); KA.event("tebak", 0); renderBetList(); renderWho($("bet-who"), (x) => betModal(x, "match")); }
        else { S.tour.champBets.push(bet); renderTour(); }
        $("modal").hidden = true;
      };
    };
    render(); $("modal").hidden = false;
  }
  $("modal").onclick = (e) => { if (e.target === $("modal")) $("modal").hidden = true; };
  $("bet-back").onclick = () => {
    S.bets.forEach((b) => setPts(b.who, getPts(b.who) + b.amount)); S.bets = [];
    if (S.tour) { renderTour(); show("s-tour"); } else { renderPick(); show("s-pick"); }
  };
  $("bet-go").onclick = () => { S.ladder = null; startMatch(betMode, betList, S.tour ? pick(Object.keys(ARENAS)) : resolveArena()); };

  // ---------- turnamen ----------
  function openTour() {
    const players = shuffle(CREW).slice(0, CREW.length >= 8 ? 8 : 4);
    S.tour = {
      players, champBets: [], locked: false, champOdds: oddsFor(players).map((o) => Math.round(clamp(o * 1.6, 2, 30) * 2) / 2),
      rounds: [players.map((p, i) => i).reduce((acc, i) => (i % 2 ? acc : acc.concat([[i, i + 1]])), []).map(([a, b]) => ({ a, b, w: null }))],
    };
    renderTour(); show("s-tour");
  }
  function tourNext() {
    const T = S.tour;
    for (let r = 0; r < T.rounds.length; r++) for (const m of T.rounds[r]) if (m.w == null) return { r, m };
    return null;
  }
  function stageName(r, n) { const left = n >> r; return left === 2 ? "Final" : left === 4 ? "Semifinal" : "Perempat Final"; }
  function renderTour() {
    const T = S.tour, n = T.players.length, total = Math.log2(n), nx = tourNext();
    let html = "";
    for (let r = 0; r < total; r++) {
      const ms = T.rounds[r] || [], cnt = n >> (r + 1);
      html += `<div class="col"><b style="font-size:12px;text-align:center">${stageName(r, n)}</b>` + Array.from({ length: cnt }, (_, i) => {
        const m = ms[i];
        if (!m) return '<div class="bm">…<br>…</div>';
        const line = (pi) => { const p = T.players[pi]; const cls = m.w == null ? "" : m.w === pi ? "w" : "l"; return `<div class="${cls}"><img src="potret/${p.id}.jpg" alt="">${p.name}</div>`; };
        return `<div class="bm ${nx && nx.m === m ? "now" : ""}">${line(m.a)}${line(m.b)}</div>`;
      }).join("") + "</div>";
    }
    if (total < 3) html += '<div class="col"></div>';
    $("bracket").innerHTML = html;
    const fin = T.rounds[total - 1] && T.rounds[total - 1][0];
    $("tour-title").textContent = fin && fin.w != null ? `👑 Juara: ${T.players[fin.w].name}` : "Turnamen Ring Kantor";
    $("champ-sub").textContent = T.locked ? "Tebakan sudah dikunci." : "Ketuk wajahmu, lalu pilih siapa yang bakal juara. Hanya sebelum pertandingan pertama.";
    $("champ-who").hidden = T.locked;
    if (!T.locked) renderWho($("champ-who"), (c) => betModal(c, "champ"));
    $("champ-list").innerHTML = T.champBets.map((b) => `<div class="bet"><img src="potret/${b.who}.jpg" alt="">${byId(b.who).name} tebak <b>${T.players[b.pick].name}</b> juara · ${fmt(b.amount)} x${b.mult}${b.res != null ? `<span class="res ${b.res > 0 ? "win" : "lose"}">${b.res > 0 ? "+" + fmt(b.res) : "kalah"}</span>` : ""}</div>`).join("") || "<small>Belum ada tebakan.</small>";
    $("tour-go").hidden = !nx;
    if (nx) $("tour-go").textContent = `${stageName(nx.r, n)}: ${T.players[nx.m.a].name} vs ${T.players[nx.m.b].name} ▶`;
  }
  $("tour-go").onclick = () => {
    const nx = tourNext(); if (!nx) return;
    S.tour.locked = true; S.tour.label = stageName(nx.r, S.tour.players.length); S.tour.curMatch = nx;
    openBet([S.tour.players[nx.m.a], S.tour.players[nx.m.b]], "duel");
  };
  $("tour-quit").onclick = () => {
    if (S.tour && !S.tour.locked) S.tour.champBets.forEach((b) => setPts(b.who, getPts(b.who) + b.amount));
    S.tour = null; show("s-title");
  };

  // ---------- dompet ----------
  // ---------- 👑 Raja Kantor: statistik, rekor & sabuk ----------
  const ST0 = () => ({ m: 0, w: 0, l: 0, d: 0, ko: 0, kd: 0, sig: 0, dmg: 0, top: 0, best: 0, cur: 0, reign: 0, def: 0, tj: 0, props: {} });
  const getStats = () => store.get("rk_stats", {});
  const kingNow = () => { const k = store.get("rk_sabuk", null); return k && byId(k.id) ? k : null; };
  function crown(id, how, st) { const h = store.get("rk_sabuk_hist", []); h.unshift({ id, how, t: Date.now() }); store.set("rk_sabuk_hist", h.slice(0, 12)); st[id] = Object.assign(ST0(), st[id]); st[id].reign++; return { id, def: 0, t: Date.now() }; }
  function recordMatch(w, method) {
    const msgs = []; if (!S.result || S.result.rec) return msgs; S.result.rec = true;
    const st = getStats();
    S.f.forEach((f) => {
      const s = st[f.c.id] = Object.assign(ST0(), st[f.c.id]); const dm = Math.round(f.dmgOut || 0);
      s.m++; s.dmg += dm; s.top = Math.max(s.top, dm); s.sig += f.sigN || 0; s.kd += f.kdN || 0; for (const k in f.propN || {}) s.props[k] = (s.props[k] || 0) + f.propN[k];
      if (!w) { s.d++; s.cur = 0; } else if (f === w) { s.w++; s.cur++; s.best = Math.max(s.best, s.cur); if (method === "KO" || method === "TKO" || ffa()) s.ko++; } else { s.l++; s.cur = 0; }
    });
    let K = kingNow();
    if (!ffa() && w) {
      if (!K) { K = crown(w.c.id, "merebut sabuk kosong", st); msgs.push(`👑 ${w.c.name} jadi RAJA KANTOR pertama!`); }
      else if (S.f.some((f) => f.c.id === K.id)) {
        if (w.c.id === K.id) { K.def++; st[K.id].def = Math.max(st[K.id].def, K.def); msgs.push(`👑 ${w.c.name} mempertahankan sabuk! Sudah ${K.def}x bertahan.`); }
        else { const old = byId(K.id).name; K = crown(w.c.id, `merebut dari ${old}`, st); msgs.push(`🏆 SABUK BERPINDAH! ${w.c.name} jatuhkan ${old} dan jadi Raja Kantor baru!`); }
      }
    }
    if (K) store.set("rk_sabuk", K); store.set("rk_stats", st); return msgs;
  }
  let beltParts = null;
  function beltMesh() {
    if (!beltParts) {
      const strap = Real.paint(new THREE.CylinderGeometry(1, 1, 0.15, 32, 1, true), 0x17171b, { r: 0.45 }); strap.scale(0.375, 1, 0.272); strap.translate(0, 0.17, 0);
      const plate = Real.paint(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 28), 0xf2c230, { r: 0.2, m: 1 }); plate.rotateX(Math.PI / 2); plate.scale(1.25, 1, 1); plate.translate(0, 0.17, 0.285);
      const gem = Real.paint(new THREE.OctahedronGeometry(0.055), 0xd81e2c, { r: 0.1, e: 0.4 }); gem.translate(0, 0.17, 0.32);
      const side = [-1, 1].map((sg) => { const g = Real.paint(new THREE.BoxGeometry(0.05, 0.13, 0.13), 0xe0b02a, { r: 0.25, m: 1 }); g.rotateY(sg * 0.95); g.translate(sg * 0.3, 0.17, 0.17); return g; });
      beltParts = [strap, plate, gem].concat(side);
    }
    const g = new THREE.Group(); g.matrixAutoUpdate = false; beltParts.forEach((geo) => { const m = new THREE.Mesh(geo, Real.SOLID); m.castShadow = true; g.add(m); }); return g;
  }
  const PROP_NM = (k) => (PROPS[k] && PROPS[k].name) || (WEAP[k] && WEAP[k].name) || k;
  let rajaPair = null;
  function openRaja() {
    const st = getStats(), K = kingNow(), rows = CREW.map((c) => ({ c, s: Object.assign(ST0(), st[c.id]) }));
    const score = (r) => r.s.w * 3 + r.s.d + r.s.ko + r.s.reign * 4 + r.s.def * 2 + r.s.tj * 5;
    rows.sort((a, b) => score(b) - score(a) || statsOf(b.c).rating - statsOf(a.c).rating);
    const kc = K && byId(K.id), chall = rows.find((r) => !kc || r.c !== kc).c, other = rows.find((r) => r.c !== chall && r.c !== kc).c;
    rajaPair = kc ? [kc, chall] : [chall, other];
    const ks = kc && rows.find((r) => r.c === kc).s, tgl = K ? new Date(K.t).toLocaleDateString("id-ID", { day: "numeric", month: "short" }) : "";
    $("raja-king").innerHTML = kc ? `<div class="kf"><span class="crown">👑</span><img src="potret/${kc.id}.jpg" alt=""></div><div><small>RAJA KANTOR</small><div class="kn">${kc.name}</div><div class="kd2">Bertahan <b>${K.def}x</b> · naik takhta ${tgl}<br>Rekor ${ks.w}M ${ks.l}K ${ks.d}S · ${ks.ko} KO</div><div class="kd2">Penantang No.1: <b>${chall.name}</b></div></div>`
      : `<div class="kf"><span class="crown">👑</span><img src="potret/${chall.id}.jpg" alt="" style="filter:grayscale(1) opacity(.5)"></div><div><small>TAKHTA KOSONG</small><div class="kn">Belum ada raja</div><div class="kd2">Sabuk diperebutkan: <b>${chall.name}</b> vs <b>${other.name}</b>. Juara turnamen juga langsung jadi raja.</div></div>`;
    $("raja-go").textContent = kc ? `Tantang sang Raja: ${chall.name} 🔔` : "Perebutan sabuk 🔔";
    const fav = (s) => { const e = Object.entries(s.props).sort((a, b) => b[1] - a[1])[0]; return e ? PROP_NM(e[0]) : "–"; };
    $("raja-tbl").innerHTML = `<thead><tr><th>#</th><th class="l">Nama</th><th>Main</th><th>Mng</th><th>Klh</th><th>KO</th><th>Jurus</th><th>Damage</th><th>👑</th><th class="l">Senjata favorit</th></tr></thead><tbody>` + rows.map((r, i) => { const s = r.s; return `<tr class="${kc === r.c ? "rj" : ""}"><td>${i + 1}</td><td class="l nm"><span><img src="potret/${r.c.id}.jpg" alt="">${kc === r.c ? "👑 " : ""}${r.c.name}</span></td><td>${s.m}</td><td>${s.w}</td><td>${s.l}</td><td>${s.ko}</td><td>${s.sig}</td><td>${fmt(s.dmg)}</td><td>${s.reign || ""}</td><td class="l">${fav(s)}</td></tr>`; }).join("") + "</tbody>";
    const rec = (lbl, key, unit) => { const b = rows.slice().sort((a, c) => c.s[key] - a.s[key])[0]; return b && b.s[key] > 0 ? `<div><span>${lbl}</span><img src="potret/${b.c.id}.jpg" alt=""><b>${b.c.name}</b><i>${fmt(b.s[key])} ${unit}</i></div>` : `<div><span>${lbl}</span><i>belum ada</i></div>`; };
    $("raja-rec").innerHTML = [rec("Raja paling awet", "def", "x bertahan"), rec("Runtunan menang terpanjang", "best", "beruntun"), rec("Tukang KO", "ko", "KO"), rec("Paling sering jatuhkan lawan", "kd", "kali"), rec("Damage terbesar 1 laga", "top", "damage"), rec("Tukang jurus", "sig", "jurus"), rec("Juara turnamen terbanyak", "tj", "trofi")].join("");
    const h = store.get("rk_sabuk_hist", []).filter((x) => byId(x.id));
    $("raja-hist").innerHTML = h.length ? h.map((x, i) => `<div>${i ? "·" : "👑"}<img src="potret/${x.id}.jpg" alt="">${byId(x.id).name}<span>${x.how} · ${new Date(x.t).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</span></div>`).join("") : `<div>Belum ada yang pernah pegang sabuk.</div>`;
    show("s-raja");
  }
  $("raja-back").onclick = () => show("s-title");
  $("raja-go").onclick = () => { if (!rajaPair) return; sfx.click(); S.tour = null; S.ladder = null; pickMode = "duel"; pickSel = rajaPair.slice(); openBet(rajaPair.slice(), "duel"); };
  $("raja-reset").onclick = () => { if (confirm("Hapus semua statistik dan sabuk Raja Kantor?")) { store.set("rk_stats", {}); store.set("rk_sabuk", null); store.set("rk_sabuk_hist", []); openRaja(); } };
  function rajaSub() { const K = kingNow(), el = $("raja-sub"); if (el) el.textContent = K ? `Raja sekarang: ${byId(K.id).name} · ${K.def}x bertahan` : "Takhta kosong. Siapa yang pertama?"; }
  rajaSub();

  function openWallet() {
    const list = CREW.map((c) => ({ c, p: getPts(c.id) })).sort((a, b) => b.p - a.p);
    $("lead").innerHTML = list.map((x, i) => `<div>${i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1 + "."}<img src="potret/${x.c.id}.jpg" alt="">${x.c.name}<span>💰 ${fmt(x.p)}</span></div>`).join("");
    show("s-wallet");
  }
  $("wallet-back").onclick = () => show("s-title");
  $("wallet-reset").onclick = () => { if (confirm("Reset poin semua orang jadi 1.000?")) { store.set("rk_wallet", {}); openWallet(); } };

  function settle(winnerIdx, method) {
    const isKO = method === "KO" || method === "TKO", isDec = method === "Angka";
    S.bets.forEach((b) => {
      const ok = winnerIdx === b.pick && (b.method === "any" || (b.method === "ko" && isKO) || (b.method === "angka" && isDec));
      b.res = ok ? Math.round(b.amount * b.mult) : 0;
      if (ok) { setPts(b.who, getPts(b.who) + b.res); KA.event("tebak", 1); }
    });
  }
  function showResult() {
    const R0 = S.result, w = R0.winner, wi = w ? S.f.indexOf(w) : -1;
    settle(wi, R0.method);
    const beltMsg = recordMatch(w, R0.method);
    setHud(false);
    $("r-face").src = "potret/" + (w ? w.c.id : S.refC.id) + ".jpg";
    $("r-big").textContent = w ? (ffa() ? `👑 ${w.c.name} JUARA TAWURAN!` : `${w.c.name} MENANG!`) : "SERI!";
    const stat = S.f.map((f) => `${f.c.name} ${f.landed}`).join(", ");
    $("r-how").textContent = `${R0.method === "Seri" || R0.method === "Tawuran" ? "" : R0.method + " · "}${R0.how} · Serangan masuk: ${stat}`;
    $("r-cards-wrap").hidden = ffa() || R0.method === "KO" || R0.method === "TKO";
    $("r-cards").innerHTML = S.cards.map(([x, y], j) => `<div>Juri ${j + 1}<br>${x} - ${y}</div>`).join("");
    $("r-rank-wrap").hidden = !ffa();
    if (ffa()) {
      const standing = S.f.filter((f) => isUp(f) && f !== w).sort((a, b) => b.hp - a.hp);
      const ranked = (w ? [w] : []).concat(standing, S.elim.slice().reverse().filter((f) => f !== w));
      $("r-rank").innerHTML = ranked.map((f, i) => `<div>${i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1 + "."}<img src="potret/${f.c.id}.jpg" alt="">${f.c.name}<span>${f === w ? "juara" : isUp(f) ? "masih berdiri" : "tumbang ke-" + (S.elim.indexOf(f) + 1)}</span></div>`).join("");
    }
    let bets = S.bets.map((b) => `<div class="bet"><img src="potret/${b.who}.jpg" alt="">${byId(b.who).name} → ${S.f[b.pick].c.name} (${fmt(b.amount)})<span class="res ${b.res > 0 ? "win" : "lose"}">${b.res > 0 ? "+" + fmt(b.res) : "kalah"}</span></div>`).join("");
    const T = S.tour;
    if (T && T.curMatch) {
      const m = T.curMatch.m;
      const winIdx = w ? (w.c === T.players[m.a] ? m.a : m.b) : (Math.random() < 0.5 ? m.a : m.b);
      if (!w) bets += `<div class="bet">Seri! Lewat undian koin: <b>${T.players[winIdx].name}</b> lanjut.</div>`;
      m.w = winIdx;
      const r = T.curMatch.r, ms = T.rounds[r];
      if (ms.every((x) => x.w != null) && ms.length > 1) { const next = []; for (let i = 0; i < ms.length; i += 2) next.push({ a: ms[i].w, b: ms[i + 1].w, w: null }); T.rounds[r + 1] = next; }
      T.curMatch = null;
      if (!tourNext()) {
        T.champBets.forEach((b) => { b.res = b.pick === winIdx ? Math.round(b.amount * b.mult) : 0; if (b.res) setPts(b.who, getPts(b.who) + b.res); });
        { const champ = T.players[winIdx], st = getStats(), K = kingNow(); st[champ.id] = Object.assign(ST0(), st[champ.id]); st[champ.id].tj++; if (!K || K.id !== champ.id) { store.set("rk_sabuk", crown(champ.id, K ? `juara turnamen, rebut dari ${byId(K.id).name}` : "juara turnamen", st)); beltMsg.push(`👑 ${champ.name} juara turnamen dan merebut sabuk Raja Kantor!`); } else beltMsg.push(`👑 ${champ.name} juara turnamen. Rajanya memang dia.`); store.set("rk_stats", st); }
        bets += `<div class="bet">👑 <b>${T.players[winIdx].name}</b> JUARA TURNAMEN!</div>` + T.champBets.map((b) => `<div class="bet"><img src="potret/${b.who}.jpg" alt="">${byId(b.who).name} tebak juara ${T.players[b.pick].name}<span class="res ${b.res > 0 ? "win" : "lose"}">${b.res > 0 ? "+" + fmt(b.res) : "meleset"}</span></div>`).join("");
      }
    }
    $("r-bets-wrap").hidden = !bets; $("r-bets").innerHTML = bets;
    $("r-belt").hidden = !beltMsg.length; $("r-belt").innerHTML = beltMsg.join("<br>"); if (beltMsg.some((m) => /BERPINDAH|pertama|merebut/.test(m))) { KA.fx("level"); sfx.cash && sfx.cash(); }
    $("r-next").hidden = !T; $("r-next").textContent = T && tourNext() ? "Lanjut Turnamen ▶" : "Lihat Bagan ▶";
    $("r-again").hidden = !!T;
    S.phase = "done"; $("r-lad").hidden = true;
    const win = S.me && w === S.me, L2 = S.ladder; $("r-again").textContent = S.me && !win ? "Balas dendam!" : "Tanding lagi";
    if (S.me) {
      $("r-big").textContent = win ? (ffa() ? "KAMU JUARA TAWURAN!" : "KAMU MENANG!") : w ? "KAMU KALAH" : "SERI!"; KA.fx(win ? "level" : "fail"); KA.xp(win ? (ffa() ? 60 : 45) : 15, win ? "Menang di ring" : "Pengalaman berharga"); if (win) KA.event("brawl_menang", 1);
      if (L2) { const lad = store.get("rk_ladder", {}); if (win) { lad[L2.me.id] = Math.max(lad[L2.me.id] || 0, L2.i + 1); store.set("rk_ladder", lad); } const habis = win && L2.i >= L2.list.length - 1; if (habis) KA.event("brawl_juara", 1); $("r-lad").hidden = false; $("r-lad").textContent = habis ? "Semua orang kantor sudah tumbang. Kamu raja ring!" : win ? `Berikutnya: ${L2.list[L2.i + 1].name}` : `Masih di anak tangga ${L2.i + 1} dari ${L2.list.length}`; $("r-next").hidden = !win || habis; $("r-next").textContent = "Lawan berikutnya"; }
    } else { KA.event("ring_nonton", 1); KA.xp(12, "Nonton pertandingan"); if (w) KA.fx("good"); }
    show("s-result"); KA.heat(0.5);
  }
  $("r-next").onclick = () => { if (S.ladder) { S.ladder.i++; nextLadder(); return; } renderTour(); show("s-tour"); };
  $("r-again").onclick = () => { sfx.click(); if (S.ladder) nextLadder(); else if (S.me) startMatch(S.mode, S.f.map((f) => f.c), A.id, true); else openBet(S.f.map((f) => f.c), S.mode); };
  $("r-menu").onclick = () => { clearFight(); S.tour = S.ladder = null; show("s-title"); idleCrowd(); };
  function clearFight() {
    unfreeze(); S.f.forEach((f) => { if (f.hkMesh) world.remove(f.hkMesh); }); S.hackT = 0; S.run++; S.timers = []; S.f.forEach((f) => { if (f.grab && f.grab.coil) f.grab.coil.forEach((m) => world.remove(m)); if (f.lobMesh) world.remove(f.lobMesh); if (f.cat) world.remove(f.cat.m); if (f.prop) world.remove(f.prop.mesh); world.remove(f.m.g, f.tag, f.stars); }); S.f = []; S.me = null; S.winCam = null;
    if (S.ref) world.remove(S.ref.m.g); S.ref = null; crowd.clear(); bodies.clear(); bits.clear(); S.props = []; S.projs.forEach((p) => world.remove(p.mesh)); S.projs = []; S.fx.forEach((e) => world.remove(e.o)); S.fx = [];
    decals.forEach((d) => world.remove(d)); decals.length = 0; document.querySelectorAll(".announce").forEach((e) => e.remove()); S.elim = []; S.cineT = S.slowT = S.stopT = S.trauma = 0; inp.q = null; inp.guard = false;
  }
  function fillCrowd(exclude) { const pool = CREW.filter((c) => !exclude.includes(c)), order = shuffle(pool.length ? pool : CREW), s = KA.lowGfx() ? seats.filter((q, i) => i % 2) : seats; crowd.set(s.map((q, i) => ({ c: order[i % order.length], x: q.x, y: q.y, z: q.z, face: q.face }))); }
  function startMatch(mode, list, arenaId, self) {
    clearFight(); S.mode = mode; buildArena(arenaId); CREW.forEach((c) => Real.heal(c)); S.f = list.map((c, i) => makeFighter(c, i));
    if (self) { S.me = S.f[0]; S.me.human = true; S.me.sigCharge = 40; if (S.ladder) { const o = S.f[1], k = S.ladder.i / Math.max(1, S.ladder.list.length - 1); o.st = Object.assign({}, o.st, { power: o.st.power + k * 2.5, speed: o.st.speed + k * 1.5 }); } }
    const n = S.f.length, r = mode === "duel" ? 2.6 : Math.min(A.half - 1, 1.2 + n * 0.5);
    S.f.forEach((f, i) => { const ang = (i / n) * TAU + Math.PI * 0.75; f.x = f.lx = Math.cos(ang) * r; f.z = f.lz = Math.sin(ang) * r; f.a = Math.atan2(-f.x, -f.z); f.target = S.f[(i + 1) % n]; animate(f, 0.016, 0); });
    const refPool = CREW.filter((c) => !list.includes(c)); S.refC = pick(refPool.length ? refPool : CREW); S.bossC = pick(refPool.filter((c) => c !== S.refC).length ? refPool.filter((c) => c !== S.refC) : CREW); S.evT = rand(12, 18); S.lastEv = null;
    if (mode === "duel") { const m = Real.person(S.refC, { shirt: 0xf2f2ee, team: 0x17181c, pants: 0x17181c, shoe: 0x111114 }); S.ref = { m, x: 0, y: 0, z: -2.5, lx: 0, lz: -2.5, a: 0, vf: 0, vs: 0, ph: 0, i: 5, sta: 100, state: "ref", react: 0, cnt: 0 }; world.add(m.g); }
    fillCrowd(list.concat([S.refC]));
    A.props.forEach((kind, i) => { const ang = (i / A.props.length) * TAU + 0.4; spawnProp(kind, Math.cos(ang) * (A.half - 1.1), Math.sin(ang) * (A.half - 1.1), false); });
    Object.assign(S, { round: 0, clock: mode === "ffa" ? FFA_LEN : ROUND_LEN, phase: "intro", cards: [[0, 0], [0, 0], [0, 0]], hype: 0.7, gt: 0, lastFeed: -9, result: null, paused: false, propT: 8, intro: 2, zoom: 1, dragT: 9, pitch: self ? 0.5 : 0.42, yaw: HOME, cheerT: 0 });
    const K = kingNow(); S.kingF = K ? S.f.find((f) => f.c.id === K.id) || null : null; S.titleFight = !!S.kingF && mode === "duel"; if (S.kingF) { S.kingF.belt = beltMesh(); S.kingF.m.g.add(S.kingF.belt); }
    if (self && S.speed !== 1) setSpeed(1); show(null); setHud(true); hudInit(); hudUpdate(0);
    announce(`<small>${S.titleFight ? "👑 PERTARUNGAN SABUK" : A.name}</small>${mode === "ffa" ? "TAWURAN!" : list[0].name + " vs " + list[1].name}${mode !== "ffa" && GAYA[list[0].id] && GAYA[list[1].id] ? `<small>${GAYA[list[0].id].gaya} vs ${GAYA[list[1].id].gaya}</small>` : ""}`, 1.9);
    if (mode !== "ffa" && GAYA[list[0].id] && GAYA[list[1].id]) later(1.1, () => feed(`🥋 ${GAYA[list[0].id].gaya} lawan ${GAYA[list[1].id].gaya}. Gaya mana yang menang?`));
    if (S.kingF) later(2.6, () => feed(S.titleFight ? `👑 Sabuk Raja Kantor dipertaruhkan! ${S.kingF.c.name} sudah bertahan ${K.def}x.` : `👑 Sang Raja ${S.kingF.c.name} ikut tawuran. Semua mengincar dia!`, true));
    feed(mode === "duel" ? `Selamat datang di ${A.name}! Wasit hari ini: ${S.refC.name}.` : `${n} orang masuk ${A.name}. Tidak ada aturan!`); crowdRoar(1); later(2.0, startRound);
  }
  function setSpeed(v) { S.speed = v; $("spd").textContent = v + "×"; }
  $("spd").onclick = () => { setSpeed(S.speed === 1 ? 2 : S.speed === 2 ? 4 : 1); sfx.click(); };
  $("c-follow").onclick = () => { S.near = !S.near; $("c-follow").setAttribute("aria-pressed", S.near); S.zoom = 1; S.dragT = 9; sfx.click(); };
  function quit() { S.bets.forEach((b) => setPts(b.who, getPts(b.who) + b.amount)); S.bets = []; const T = S.tour; S.paused = false; clearFight(); setHud(false); if (T) { renderTour(); show("s-tour"); } else { S.ladder = null; show("s-title"); } idleCrowd(); }
  const pause = () => { if (!S.f.length || S.phase === "done" || KA.sheetOpen()) return; S.paused = true; inp.guard = false; KA.pause({ resume: () => { S.paused = false; }, quit, restart: S.tour ? null : () => { const me = !!S.me, l = S.f.map((f) => f.c); S.paused = false; startMatch(S.mode, l, A.id, me); } }); };
  $("c-pause").onclick = pause; document.addEventListener("visibilitychange", () => { if (document.hidden && S.phase === "fight") pause(); });
  [0, 1].forEach((i) => ($("ch" + i).onclick = () => cheer(S.f[i])));
  // ---------- kendali pemain ----------
  const stick = KA.stick(canvas, { zone: 0.55 }), keys = {}; stick.enabled = false;
  [["p-p", "pukul"], ["p-a", "aksi"], ["p-g", "banting"], ["p-j", "jurus"]].forEach(([id, k]) => $(id).addEventListener("pointerdown", (e) => { e.preventDefault(); $(id).classList.add("dn"); press(k); }));
  $("p-b").addEventListener("pointerdown", (e) => { e.preventDefault(); $("p-b").classList.add("dn"); if (S.me && S.me.state === "down") press("pukul"); inp.guard = true; });
  ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => ["p-p", "p-a", "p-g", "p-j", "p-b"].forEach((id) => $(id).addEventListener(ev, () => { $(id).classList.remove("dn"); if (id === "p-b") inp.guard = false; })));
  const KM = { KeyJ: "pukul", KeyZ: "pukul", KeyK: "aksi", KeyX: "aksi", KeyL: "banting", KeyC: "banting", Space: "jurus" };
  addEventListener("keydown", (e) => {
    if (!S.f.length || S.phase === "done") return; if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    if (e.code === "Escape" || e.code === "KeyP") { pause(); return; } if (e.repeat) return; keys[e.code] = 1;
    if (S.me) { if (KM[e.code]) press(KM[e.code]); if (e.code === "KeyI" || e.code === "ShiftLeft" || e.code === "ShiftRight") inp.guard = true; return; }
    if (e.code === "Space") pause(); if (e.code === "KeyQ") { S.yaw += 0.8; S.dragT = 0; } if (e.code === "KeyE") { S.yaw -= 0.8; S.dragT = 0; } if (["Digit1", "Digit2", "Digit4"].includes(e.code)) setSpeed(+e.code.slice(-1)); if (e.code === "KeyA") cheer(S.f[0]); if (e.code === "KeyL") cheer(S.f[1]);
  });
  addEventListener("keyup", (e) => { keys[e.code] = 0; if (e.code === "KeyI" || e.code.startsWith("Shift")) inp.guard = false; }); addEventListener("blur", () => { for (const k in keys) keys[k] = 0; inp.guard = false; });
  function readInput() {
    stick.enabled = !!S.me && !S.paused; if (!S.me) { inp.x = inp.z = 0; return; }
    let x = stick.x + (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), y = stick.y + (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    const s = Math.sin(S.camYaw), c = Math.cos(S.camYaw); inp.x = x * c + y * s; inp.z = -x * s + y * c;
  }
  function idleCrowd() { fillCrowd([]); S.hype = 0; }

  // ================= putaran utama =================
  let t0 = performance.now(), time = 0;
  function frame(now) { requestAnimationFrame(frame); const raw = (now - t0) / 1000, rdt = Math.min(raw, 0.05); t0 = now; if (document.hidden) return; st.watch(raw); tick(rdt); render(rdt); }
  function tick(rdt) {
    if (S.paused) return;
    time += rdt; readInput(); let left = rdt; if (S.stopT > 0) { const u = Math.min(S.stopT, left); S.stopT -= u; left -= u; } S.slowT = Math.max(0, S.slowT - left); S.bigT = Math.max(0, S.bigT - rdt);
    const gdt = left * (S.f.length ? S.speed : 1) * (S.slowT > 0 ? S.slowK : 1), steps = Math.max(1, Math.ceil(gdt / (1 / 60)));
    for (let i = 0; i < steps; i++) {
      const dt = gdt / steps, due = []; S.timers = S.timers.filter((tm) => { if (tm.run !== S.run) return false; tm.t -= dt; if (tm.t <= 0) { due.push(tm); return false; } return true; }); due.forEach((tm) => { if (tm.run === S.run) tm.fn(); });
      if (S.f.length && S.phase !== "done") simStep(dt); if (S.f.length) S.f.forEach((f) => { animate(f, dt, time); if (f.belt) { f.belt.matrix.copy(f.m.P.pelvis.matrix); f.belt.matrixWorldNeedsUpdate = true; } }); if (S.ref) animate(S.ref, dt, time, true); bits.step(dt);
    }
    S.fx = S.fx.filter((e) => { e.t += rdt; const k = e.t / e.dur, z = e.s * (k < 0.12 ? lerp(0.4, 1.15, k / 0.12) : 1); e.o.position.y += rdt * 0.9; e.o.scale.set(z, z * 0.3125, 1); e.o.material.opacity = 1 - Math.max(0, k - 0.6) * 2.5; if (k >= 1) { world.remove(e.o); e.o.material.dispose(); return false; } return true; });
    if (S.f.length && S.phase !== "done") hudUpdate(rdt); anims.forEach((fn) => fn(rdt, time)); arenaAnims.forEach((fn) => fn(Math.max(gdt, 0.0001), time));
  }
  function render(rdt) { if (!S.paused) { const u = S.f.find(isUp); crowd.update(time, S.hype, u ? u.x : 0, u ? u.z : 0); } stepCam(S.paused ? 0 : rdt); drawLayar(rdt); renderer.render(scene, camera); }

  // ================= mulai =================
  const gear = KA.gear(); KA.lens(true); KA.visit("ring"); st.r.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); err("Grafik berhenti sebentar. Refresh halaman ini ya."); });
  const fonts = document.fonts && document.fonts.load ? Promise.race([document.fonts.load("60px Bungee").catch(() => 0), new Promise((r) => setTimeout(r, 2500))]) : Promise.resolve();
  Promise.all([Real.loadFaces(CREW), fonts]).then(() => new Promise((r) => setTimeout(r, 30))).then(() => {
    CREW = CREW.filter((c) => Real.faceImg[c.id]);
    if (CREW.length < 3) { $("load").hidden = true; err("Foto wajah kurang. Jalankan lewat server lokal (lihat README)."); return; }
    evInit(); bodies = new Real.Bodies(world, ground); bits = new Real.Bits(world, ground); crowd = new Real.Crowd(world); bits.onDie = (n, b) => decal(n === "darah" ? "darah" : "air", b.p.x, b.p.z, n === "darah" ? rand(0.05, 0.14) : rand(0.06, 0.2)); bodies.onHit = (b, v) => { if (S.gt - (b.snd || -9) > 0.15 && v > 2.5) { b.snd = S.gt; sfx.jatuh(b.prop ? b.prop.kind : "", v); } };
    bodies.wall = (b) => { if (A.edge !== "walls" && A.edge !== "ropes") return; if (b.o.junk) return; const e = A.half + 0.1; ["x", "z"].forEach((k) => { if (Math.abs(b.p[k]) > e) { b.p[k] = Math.sign(b.p[k]) * e; b.v[k] *= -0.4; } }); };
    buildDesk(); buildArena(arenaSel === "acak" ? "ring" : arenaSel); idleCrowd(); renderOpts(); resize(); show("s-title"); stepCam(1); S.dist = 40;
    const warm = new THREE.Group(); Object.keys(window.KA_MODELS).forEach((n, i) => { const m = Real.model(n); m.position.set((i % 10) * 0.01, A.fy + 2, 0); m.scale.setScalar(0.001); warm.add(m); }); const ws = textSprite("PANAS!", "#ffb04a", 1); ws.position.set(0, A.fy + 2, 0); warm.add(ws); world.add(warm);
    ["tuts", "kaca", "kertas", "serpih", "konfeti", "air", "darah", "percik", "debu"].forEach((k) => bits.put(k, 0, A.fy + 2, 0, 1, { life: 0.05, size: 0.01 }));
    renderer.compile(scene, camera); renderer.render(scene, camera); world.remove(warm); warnRing.visible = false; $("load").classList.add("out"); setTimeout(() => ($("load").hidden = true), 500);
    window.__rk = { S, st, start: startMatch, startPunch, ARENAS, CREW: () => CREW, oddsFor, statsOf, press, inp, bodies, bits, startGrab, startSwing, startHurl, take, trySignature, spawnProp, startEvent, ev: () => S.ev, draw: () => render(0.016), tick, sim(sec) { for (let t = 0; t < sec; t += 0.05) tick(0.05); return { phase: S.phase, round: S.round, hp: S.f.map((f) => Math.round(f.hp)), st: S.f.map((f) => f.state), result: S.result && { w: S.result.winner && S.result.winner.c.name, m: S.result.method } }; } };
    requestAnimationFrame(frame);
  });
})();

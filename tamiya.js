/* BALAP MOBIL MINI KANTOR — kejuaraan mobil mini otomatis antar karyawan.
   Lintasan 3 jalur (desain sendiri) di aula kantor: jembatan pindah jalur, tanjakan lompat, gelombang, tikungan S.
   Mobil jalan sendiri (tanpa remote, seperti mini 4WD asli): dinamo, gigi, roller, peredam, baterai.
   Tiap karyawan punya mobil rakitan bertema dirinya. Course out = gugur. Odds dihitung dari simulasi. */
"use strict";
(function () {
  const K = window.K3D, $ = K.$, THREE = window.THREE, Real = window.Real;
  const err = (m) => { $("err").textContent = m; $("err").hidden = false; };
  if (!THREE || !K || !Real) { err("Gagal memuat. Cek internet lalu refresh."); return; }
  const { clamp, lerp, rand, pick, shuffle, fmt, hex } = K;
  const TAU = Math.PI * 2, V3 = THREE.Vector3;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let CREW = [];

  // ================= ukuran (1 unit ≈ 58 cm, sama dengan skala orang di Ring Kantor) =================
  const LW = 0.3, WT = 0.022, WH = 0.1, BASEY = 0.3, G = 16.9, CS = 0.14;   // lebar jalur, tebal & tinggi dinding, tinggi lintasan, gravitasi, skala mobil
  const COL = [0xff4a5a, 0x3a7bff, 0xffc23a];                                // warna tanda pembalap (jalur start 1-3)
  const LVL = [{ name: "Santai", risk: 0.45, grip: 1.12 }, { name: "Normal", risk: 1, grip: 1 }, { name: "Ganas", risk: 1.9, grip: 0.92 }];

  const S = {
    laps: K.store.get("tm_laps", 6), lv: K.store.get("tm_lv", 1), speed: 1, paused: false, cam: "tv", phase: "menu",
    cars: [], t: 0, bets: [], gp: null, follow: 0, title: "", finished: [], order: [],
  };

  // ================= panggung =================
  let st; try { st = Real.init($("game"), { fov: 32, area: 19, exposure: 0.95, env: 0.6, sun: [9, 26, 12] }); } catch (e) { err("Browser ini belum mendukung WebGL."); return; }
  const { scene, camera, renderer } = st; camera.near = 0.04; camera.far = 240; camera.updateProjectionMatrix();
  addEventListener("resize", st.resize);
  const world = new THREE.Group(); scene.add(world);
  const B = Real.rbox, put = (m, x = 0, y = 0, z = 0, ry = 0, s) => { m.position.set(x, y, z); m.rotation.y = ry; if (s) m.scale.setScalar(s); return m; };

  // ================= jalur tengah lintasan =================
  // tiga sirkuit; f = titik fitur (tanjakan, gelombang, jembatan pindah jalur)
  const TREKS = [
    { name: "Oval Kantor", cp: [[-12, 7.4], [-4, 7.6], [4, 7.6], [10.5, 7.2], [14.6, 4.6], [16, 0.4], [14.4, -4.4], [9.6, -7.2], [3, -7.6], [-3, -7.6], [-9, -7.6], [-13.4, -7.0], [-16.6, -4.2], [-17.6, 0], [-16.8, 4.0], [-14.6, 6.7]],
      f: { slope: [3, 7.6], wave: [5.5, -7.5], lc: [-4.5, -7.6] } },
    { name: "Kacang Pantry", cp: [[-12, 7.4], [-4, 7.6], [4, 7.6], [10.5, 7.2], [14.6, 4.6], [16, 0.4], [14.4, -4.4], [9.6, -7.4], [5.4, -7.2], [0, -5.0], [-5.4, -7.2], [-9.6, -7.5], [-14.2, -6.4], [-17, -2.8], [-17.3, 2.2], [-15.2, 6.1]],
      f: { slope: [7.6, 7.4], wave: [-17.2, -0.3], lc: [-1.4, 7.6] } },
    { name: "Ular Gudang", cp: [[-12, 7.4], [-3, 7.6], [6, 7.4], [12.5, 6], [16, 2], [15.6, -3], [12, -6.4], [7, -7.2], [3, -5.2], [-1, -2.8], [-5, -3.6], [-9, -6.8], [-13.8, -7.2], [-17, -4], [-17.4, 1], [-15.4, 5.6]],
      f: { slope: [9.4, 7], wave: [-17.3, -1.2], lc: [1.2, 7.6] } },
  ];
  const TREK = clamp(K.store.get("tm_trek", 0) | 0, 0, TREKS.length - 1), CP = TREKS[TREK].cp;
  const DS = 0.05;   // jarak sampel
  const C = (() => {
    const curve = new THREE.CatmullRomCurve3(CP.map(([x, z]) => new V3(x, 0, z)), true, "centripetal");
    const dense = curve.getSpacedPoints(6000), cum = [0];
    for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + dense[i].distanceTo(dense[i - 1]));
    const L = cum[cum.length - 1], n = Math.floor(L / DS), X = new Float32Array(n), Z = new Float32Array(n);
    let j = 0; for (let i = 0; i < n; i++) { const s = i * L / n; while (cum[j + 1] < s) j++; const k = (s - cum[j]) / (cum[j + 1] - cum[j] || 1); X[i] = lerp(dense[j].x, dense[j + 1].x, k); Z[i] = lerp(dense[j].z, dense[j + 1].z, k); }
    // geser supaya indeks 0 = garis start
    let best = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.hypot(X[i] + 8, Z[i] - 7.5); if (d < bd) { bd = d; best = i; } }
    const rx = new Float32Array(n), rz = new Float32Array(n); for (let i = 0; i < n; i++) { rx[i] = X[(i + best) % n]; rz[i] = Z[(i + best) % n]; }
    return { n, L: n * DS, X: rx, Z: rz };
  })();
  const ci = (i) => ((i % C.n) + C.n) % C.n;
  const nearS = (x, z) => { let best = 0, bd = 1e9; for (let i = 0; i < C.n; i++) { const d = Math.hypot(C.X[i] - x, C.Z[i] - z); if (d < bd) { bd = d; best = i; } } return best * DS; };
  // fitur lintasan (dalam jarak sepanjang jalur tengah)
  const TF = TREKS[TREK].f, F = { slope: nearS(...TF.slope), wave: nearS(...TF.wave), lc: nearS(...TF.lc) };
  F.lc0 = F.lc - 3.4; F.lc1 = F.lc + 3.4;
  const bumpAt = (s, c, w, h) => { const u = (s - c) / w; return Math.abs(u) < 0.5 ? h * 0.5 * (1 + Math.cos(u * TAU)) : 0; };
  const baseY = (s) => BASEY + bumpAt(s, F.slope, 3.0, 0.42) + [-1.1, 0, 1.1].reduce((a, o) => a + bumpAt(s, F.wave + o, 1.1, 0.07), 0);

  // tiap "jalur" k = lintasan mobil yang mulai di slot k: di jembatan pindah jalur slot k → k+1 (slot 2 menyeberang lewat atas)
  const slotOff = (j) => (j - 1) * LW;
  const RAW = [0, 1, 2].map((k) => {
    const n = C.n, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = i * DS, a = ci(i - 2), b = ci(i + 2); let tx = C.X[b] - C.X[a], tz = C.Z[b] - C.Z[a]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const u = (s - F.lc0) / (F.lc1 - F.lc0), w = smooth(0.32, 0.68, u), off = lerp(slotOff(k), slotOff((k + 1) % 3), w);
      const br = k === 2 ? 0.34 * smooth(0, 0.3, u) * (1 - smooth(0.7, 1, u)) : 0;
      X[i] = C.X[i] + tz * off; Z[i] = C.Z[i] - tx * off; Y[i] = baseY(s) + br;
    }
    return { X, Y, Z };
  });
  // titik jalur k di indeks i, boleh lewat garis start: setelah finis mobil lanjut di jalur k+1
  const PT = (k, i) => { const n = C.n; if (i >= n) { k = (k + 1) % 3; i -= n; } else if (i < 0) { k = (k + 2) % 3; i += n; } return [RAW[k].X[i], RAW[k].Y[i], RAW[k].Z[i]]; };
  const LANES = [0, 1, 2].map((k) => {
    const n = C.n, { X, Y, Z } = RAW[k], cum = new Float32Array(n + 1), kap = new Float32Array(n), dy = new Float32Array(n), ddy = new Float32Array(n), hx = new Float32Array(n), hz = new Float32Array(n);
    for (let i = 0; i < n; i++) { const q = PT(k, i + 1); cum[i + 1] = cum[i] + Math.hypot(q[0] - X[i], q[1] - Y[i], q[2] - Z[i]); }
    for (let i = 0; i < n; i++) {
      const A = PT(k, i - 3), Bq = PT(k, i + 3), ax = X[i] - A[0], az = Z[i] - A[2], bx = Bq[0] - X[i], bz = Bq[2] - Z[i], la = Math.hypot(ax, az) || 1e-4, lb = Math.hypot(bx, bz) || 1e-4;
      let dth = Math.atan2(bx, bz) - Math.atan2(ax, az); dth = Math.atan2(Math.sin(dth), Math.cos(dth)); kap[i] = dth / ((la + lb) / 2);
      hx[i] = (bx / lb + ax / la) / 2; hz[i] = (bz / lb + az / la) / 2; const hl = Math.hypot(hx[i], hz[i]) || 1; hx[i] /= hl; hz[i] /= hl;
      dy[i] = (Bq[1] - A[1]) / (la + lb); ddy[i] = ((Bq[1] - Y[i]) / lb - (Y[i] - A[1]) / la) / ((la + lb) / 2);
    }
    const ks = new Float32Array(n); for (let i = 0; i < n; i++) { let t = 0; for (let o = -4; o <= 4; o++) t += kap[ci(i + o)]; ks[i] = t / 9; }
    return { k, X, Y, Z, cum, kap: ks, dy, ddy, hx, hz, len: cum[n] };
  });
  // cari indeks sampel pada jarak d (cum hampir seragam → tebak lalu geser)
  function at(L, d) {
    const n = C.n; let i = clamp(Math.floor(d / L.len * n), 0, n - 1);
    while (i > 0 && L.cum[i] > d) i--; while (i < n - 1 && L.cum[i + 1] < d) i++;
    return { i, f: clamp((d - L.cum[i]) / ((L.cum[i + 1] - L.cum[i]) || 1), 0, 1) };
  }
  const sample = (L, arr, d) => { const p = at(L, d); if (p.i === C.n - 1) return arr[p.i]; return lerp(arr[p.i], arr[p.i + 1], p.f); };

  // ================= karakter mobil tiap orang =================
  // body: bentuk bodi; c1/c2: warna; mod: geser statistik; sp: nama kemampuan
  const SPEC = {
    josh:   { car: "Elang Senja", body: "elang", c1: 0x15161c, c2: 0xe8b84a, mod: { top: 0.7, acc: 1.4, grip: 5, land: 1.5 }, sp: "Waktu Berhenti: di lap akhir, semua lawan seperti membeku sesaat" },
    monang: { car: "Dodong-01", body: "dodong", c1: 0xff86b0, mod: { top: 0.3 }, sp: "Mode Dodong: kadang salah pasang part" },
    sidik:  { car: "Mini MPV Keluarga", body: "mpv", c1: 0x2456c9, mod: { top: -0.1, acc: 0.2, grip: -2 }, sp: "Kaki Gas: kencang di trek lurus, goyang di tikungan" },
    sharil: { car: "Truk Boks Mini", body: "truk", c1: 0x2f6fe0, mod: { top: -0.05, acc: 0.6, land: 3, grip: 3 }, sp: "Berat badan: susah terlempar, tapi lambat" },
    fajar:  { car: "Biru-Merah 10", body: "garis", c1: 0x1e3a8a, c2: 0xa50044, mod: { drain: -0.0012, top: 0.35, grip: 2 }, sp: "Tiki-taka: stabil sampai akhir" },
    anang:  { car: "Oprekan Toko", body: "oprek", c1: 0x1f2c55, c2: 0xff8a2a, mod: { top: 0.25, grip: 1 }, sp: "Tukang oprek: setelannya pas, makin kencang di lap 2" },
    lana:   { car: "Kurir Kilat", body: "kurir", c1: 0x8aa0b8, c2: 0x27a84a, mod: { grip: 7, top: 0.15 }, sp: "Hafal jalan: paling lengket di tikungan" },
    irul:   { car: "Preman Pasar", body: "preman", c1: 0x1a1a1d, c2: 0xd8283a, mod: { acc: 1.8, top: 0.4, land: -1.2 }, sp: "Mantan jagoan: ngegas brutal, tapi rapuh" },
    ardi:   { car: "Aero Gowes", body: "sepeda", c1: 0x1d8f4a, c2: 0xffe14a, mod: { acc: 1.8, land: -0.6, top: -0.05 }, sp: "Pesepeda: sprint di lap terakhir" },
    heriw:  { car: "Warung Melaju", body: "warung", c1: 0xe9e4dc, c2: 0xd23a2a, mod: { top: 0.15 }, sp: "Bawa gorengan: penonton ikut semangat" },
    topik:  { car: "Root Access", body: "hacker", c1: 0x101114, c2: 0x2cff7a, mod: { top: 0.9 }, sp: "Dinamo oprekan: super kencang, bisa kepanasan" },
    ali:    { car: "Printer Laser", body: "printer", c1: 0xe9e9e6, c2: 0x3d6fb6, mod: { land: 1.2, grip: 1, top: 0.15 }, sp: "Tukang printer: rapi dan jarang macet" },
    dani:   { car: "Mandor Beton", body: "dozer", c1: 0xf2c200, c2: 0x1d1d20, mod: { land: 3, grip: 4, top: 0.2 }, sp: "Ahli bangunan: pondasinya kokoh, tak gampang terlempar" },
    wawan:  { car: "Kebal-X", body: "tank", c1: 0x6a6f78, c2: 0xf4dbe3, mod: { top: 0.05, grip: 3 }, sp: "Ilmu kebal: tidak bisa terlempar saat mendarat" },
    paktas: { car: "Klasik 1978", body: "klasik", c1: 0x7a4a2a, c2: 0xf0e2c0, mod: { top: -0.3, grip: 6, drain: -0.001 }, sp: "Paling senior: pelan tapi berpengalaman" },
    hery:   { car: "Si Bijak", body: "garis", c1: 0x2f8a6a, c2: 0xd8283a, mod: { grip: 2, land: 1, top: -0.1 }, sp: "Bijak, tapi kalau tensinya naik mobilnya ikut pusing" },
    pakrt:  { car: "Patroli Gang", body: "patroli", c1: 0xf2f2ee, c2: 0x5d6068, mod: { grip: 3, top: 0.25 }, sp: "Kenal semua gang: mulus di jembatan pindah jalur" },
  };
  const statsOf = (c) => {
    const b = K.statsOf(c), m = (SPEC[c.id] || {}).mod || {};
    return { top: 11.4 + b.speed * 0.12 + (m.top || 0), acc: 7.5 + b.power * 0.35 + (m.acc || 0), grip: 31 + b.chin * 1.8 + (m.grip || 0), land: 5.2 + b.chin * 0.35 + (m.land || 0), drain: 0.009 - b.stamina * 0.0007 + (m.drain || 0) * 1.5 };
  };
  
  // ================= logika balap (dipakai juga untuk simulasi odds) =================
  function newCar(c, slot) {
    const s = statsOf(c); s.top += rand(-0.2, 0.2);   // kondisi baterai hari ini
    return { c, id: c.id, slot, k: slot, d: 0.05 * slot, v: 0, lap: 0, y: LANES[slot].Y[0], vy: 0, air: false, airT: 0, out: false, fin: false, time: 0, bat: 1, s, laps: [], lapT: 0, boost: 0, slow: 0, gripM: 1, freeze: 0, used: {}, prog: 0, odo: 0 };
  }
  // ev(car, kind, info) dipanggil untuk komentar & efek; null saat simulasi
  function stepCar(car, dt, R, ev) {
    if (car.out || car.fin) return;
    const L = LANES[car.k], p = at(L, car.d), i = p.i, lv = LVL[R.lv], s = car.s, sp = car.c.id;
    const kap = Math.abs(L.kap[i]), slope = L.dy[i];
    car.bat = Math.max(0, car.bat - s.drain * dt);
    let top = s.top * (0.78 + 0.22 * car.bat) * (car.boost > 0 ? 1.28 : 1) * (car.slow > 0 ? 0.62 : 1) * (car.freeze > 0 ? 0.25 : 1);
    if (sp === "ardi" && car.lap === R.laps - 1) top += 0.6;
    if (sp === "anang" && car.lap >= 1) top += 0.2;
    car.boost -= dt; car.slow -= dt; car.freeze -= dt;
    let a;
    if (car.air) a = -0.25 * car.v * 0.1;
    else a = s.acc * (1 - car.v / top) - 0.11 * car.v * car.v * kap * Math.pow(44 / (s.grip * car.gripM), 1.4) * (sp === "pakrt" && R.inLC(car) ? 0.5 : 1) - G * slope * 0.55;
    car.v = Math.max(0.6, car.v + a * dt); car.d += car.v * dt; car.odo += car.v * dt; car.time += dt; car.lapT += dt;
    // vertikal: lepas landas kalau lintasan menurun lebih cepat dari gravitasi
    const ty = sample(L, L.Y, car.d), tvy = sample(L, L.dy, car.d) * car.v;
    if (!car.air) {
      const need = sample(L, L.ddy, car.d) * car.v * car.v;
      if (need < -G * 1.02) { car.air = true; car.airT = 0; car.y = ty; car.vy = tvy; }
      else { car.y = ty; car.vy = tvy; }
    } else {
      car.airT += dt; car.vy -= G * dt; car.y += car.vy * dt;
      if (car.y <= ty) {
        const hit = tvy - car.vy; car.mHit = Math.max(car.mHit || 0, hit / s.land); car.air = false; car.y = ty; car.vy = tvy; car.v *= 0.95;
        if (car.airT > 0.22 && ev) ev(car, "jump", car.airT);
        const tol = s.land * (car.gripM < 1 ? 0.8 : 1);
        if (hit > tol * 0.78 && sp !== "wawan" && Math.random() < clamp((hit / tol - 0.78) * 1.2 * lv.risk, 0, 0.85)) return courseOut(car, "landing", ev);
        if (hit > tol * 0.85 && sp === "wawan" && ev && !car.used.kebal) { car.used.kebal = 1; ev(car, "kebal"); }
      }
    }
    // tikungan: roller menahan sampai batas
    const lat = car.v * car.v * kap, grip = s.grip * lv.grip * car.gripM;
    car.mLat = Math.max(car.mLat || 0, car.air ? 0 : lat / grip);
    const ex = lat / grip - 0.7; if (!car.air && ex > 0 && Math.random() < ex * ex * 15 * lv.risk * dt) return courseOut(car, "tikungan", ev);
    // kejadian khas tiap orang (sekali-sekali)
    if (ev || R.sim) quirks(car, dt, R, ev);
    if (car.d >= L.len) {
      car.d -= L.len; car.k = (car.k + 1) % 3; car.lap++; car.laps.push(car.lapT); car.lapT = 0; car.gripM = 1;
      if (car.lap >= R.laps) { car.fin = true; car.place = ++R.nfin; if (ev) ev(car, "finish"); }
      else if (ev) ev(car, "lap");
    }
    car.prog = car.lap + car.d / LANES[car.k].len;
  }
  function quirks(car, dt, R, ev) {
    const id = car.id, U = car.used, r = Math.random;
    if (id === "monang" && !U["l" + car.lap] && car.d > 8) { U["l" + car.lap] = 1; if (r() < 0.4) { const z = r(); if (z < 0.3) { car.boost = 3; ev && ev(car, "say", "Monang salah pasang gigi... eh malah jadi KENCANG! 😮"); } else if (z < 0.65) { car.slow = 1.8; ev && ev(car, "say", "Monang pasang dinamo kebalik! Mobilnya lemot sebentar 🙃"); } else { car.gripM = 0.78; ev && ev(car, "say", "Monang lupa kencangkan roller... goyang-goyang! 😬"); } } }
    if (id === "hery" && !U["h" + car.lap] && car.d > 20) { U["h" + car.lap] = 1; if (r() < 0.25) { car.slow = 1.4; ev && ev(car, "say", "Tensi Hery naik, mobilnya ikut pusing. Pelan dulu... 🫨"); } }
    if (id === "topik" && car.lap >= 2 && !U.panas && r() < dt * 0.05) { U.panas = 1; car.s.top -= 1.3; ev && ev(car, "smoke"); }
    if (id === "josh" && car.lap === R.laps - 1 && !U.za && car.d > 10) { U.za = 1; car.boost = 2.5; R.cars.forEach((o) => { if (o !== car && !o.out && !o.fin) o.freeze = 1.1; }); ev && ev(car, "za"); }
    if (id === "heriw" && !U.gor && car.lap === 1 && ev) { U.gor = 1; ev(car, "say", "Heri Warung bagi-bagi gorengan ke penonton sambil nunggu mobilnya lewat 🍤"); }
  }
  function courseOut(car, why, ev) {
    car.out = true; car.outWhy = why; car.outT = car.time;
    if (ev) ev(car, "out", why);
  }
  // simulasi cepat untuk peluang menang
  function simRace(list, laps, lv, sim = true) {
    const R = { laps, lv, nfin: 0, sim, cars: null, inLC: inLC };
    R.cars = list.map((c, i) => newCar(c, i));
    for (let t = 0; t < 400; t += 1 / 60) { R.cars.forEach((c) => stepCar(c, 1 / 60, R, null)); if (R.cars.every((c) => c.fin || c.out)) break; }
    return winnerOf(R.cars);
  }
  const inLC = (car) => { const s = (car.d / LANES[car.k].len) * C.L; return s > F.lc0 && s < F.lc1; };
  const winnerOf = (cars) => { const fin = cars.filter((c) => c.fin).sort((a, b) => a.place - b.place); if (fin.length) return fin[0]; return cars.slice().sort((a, b) => b.prog - a.prog)[0]; };
  function oddsFor(list, laps, lv, gp) {
    const win = new Map(list.map((c) => [c.id, gp ? 3 : 2])), N = gp ? 70 : 90;
    for (let n = 0; n < N; n++) {
      if (!gp) { const w = simRace(list, laps, lv).id; win.set(w, win.get(w) + 1); continue; }
      const heats = [0, 1, 2].map((h) => list.slice(h * 3, h * 3 + 3)), ws = heats.map((h) => simRace(h, laps, lv).c);
      const w = simRace(ws, laps, lv).id; win.set(w, win.get(w) + 1);
    }
    const tot = [...win.values()].reduce((a, b) => a + b, 0);
    return list.map((c) => Math.round(clamp(0.9 / (win.get(c.id) / tot), 1.2, gp ? 15 : 8) * 20) / 20);
  }

  // ================= aula kantor =================
  function buildHall() {
    const R2 = 36, HW = 16, hall = new THREE.Group(); scene.add(hall);
    scene.background = new THREE.Color(0xd9d5ce); scene.fog = new THREE.Fog(0xd9d5ce, 60, 150);
    const carpet = Real.canvasTex(512, 512, (g, W) => { g.fillStyle = "#59606c"; g.fillRect(0, 0, W, W); for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? "rgba(30,34,42,.18)" : "rgba(160,168,180,.12)"; g.fillRect(Math.random() * W, Math.random() * W, 2, 2); } g.strokeStyle = "rgba(20,22,28,.35)"; g.lineWidth = 3; g.strokeRect(0, 0, W, W); }, { rep: 36 });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2 * R2, 2 * R2), Real.texMat(carpet, { roughness: 0.95 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; hall.add(fl);
    // karpet acara di bawah lintasan
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(38, 20), new THREE.MeshStandardMaterial({ color: new THREE.Color(0x2a3a6a).convertSRGBToLinear(), roughness: 0.9 })); mat.rotation.x = -Math.PI / 2; mat.position.set(-0.2, 0.02, 0); mat.receiveShadow = true; hall.add(mat);
    const wallT = Real.canvasTex(2048, 512, (g, W, H) => {
      g.fillStyle = "#e9e4da"; g.fillRect(0, 0, W, H); g.fillStyle = "#cfc6b6"; g.fillRect(0, H - 40, W, 40);
      const y0 = 70, y1 = 330, sky = g.createLinearGradient(0, y0, 0, y1); sky.addColorStop(0, "#8fc1ea"); sky.addColorStop(1, "#d8ecf8"); g.fillStyle = sky; g.fillRect(0, y0, W, y1 - y0);
      for (let k = 0; k < 60; k++) { const bw = 30 + Math.random() * 70, bh = 60 + Math.random() * 190, x = Math.random() * W; g.fillStyle = ["#7f8d9c", "#94a3b1", "#6c7a89", "#a9b5c0"][k % 4]; g.fillRect(x, y1 - bh, bw, bh); g.fillStyle = "rgba(255,255,230,.35)"; for (let yy = y1 - bh + 8; yy < y1 - 6; yy += 12) for (let xx = x + 5; xx < x + bw - 6; xx += 10) if (Math.random() < 0.6) g.fillRect(xx, yy, 5, 6); }
      g.fillStyle = "#3d4148"; for (let x = 0; x <= W; x += 128) g.fillRect(x - 5, y0 - 6, 10, y1 - y0 + 12); g.fillRect(0, y0 - 8, W, 10); g.fillRect(0, y1, W, 10);
    });
    const wm = new THREE.MeshBasicMaterial({ map: wallT, toneMapped: false, color: 0xe8e8e8 });
    [[0, -R2, 0], [-R2, 0, Math.PI / 2], [0, R2, Math.PI], [R2, 0, -Math.PI / 2]].forEach(([x, z, ry]) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(2 * R2, HW), wm); w.position.set(x, HW / 2, z); w.rotation.y = ry; hall.add(w); });
    const ceil = Real.canvasTex(512, 512, (g, W) => { g.fillStyle = "#f2f0ea"; g.fillRect(0, 0, W, W); g.strokeStyle = "#c9c4b9"; g.lineWidth = 3; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 128, 0); g.lineTo(k * 128, W); g.moveTo(0, k * 128); g.lineTo(W, k * 128); g.stroke(); } g.fillStyle = "#fffdf4"; g.fillRect(140, 150, 104, 60); g.fillRect(396, 406, 104, 60); }, { rep: 8 });
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(2 * R2, 2 * R2), new THREE.MeshBasicMaterial({ map: ceil, toneMapped: false })); cl.rotation.x = Math.PI / 2; cl.position.y = HW; hall.add(cl);
    // spanduk
    const ban = Real.canvasTex(1024, 128, (g, W, H) => { g.fillStyle = "#1b2a55"; g.fillRect(0, 0, W, H); g.fillStyle = "#ffc23a"; g.fillRect(0, H - 14, W, 14); g.font = "700 64px Silkscreen, Fredoka, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff3d6"; g.fillText("KEJUARAAN MOBIL MINI KANTOR", W / 2, H / 2 - 4); });
    const bn = new THREE.Mesh(new THREE.PlaneGeometry(24, 3), new THREE.MeshBasicMaterial({ map: ban, toneMapped: false })); bn.position.set(0, HW - 4, -R2 + 0.2); hall.add(bn);
    // meja kerja menempel di dinding (kantornya tetap kantor)
    const desk = (x, z, ry) => { const d = put(new THREE.Group(), x, 0, z, ry); hall.add(d); d.add(B(3.0, 0.1, 1.5, 0xd9c8aa, 0, 1.15, 0, { t: 2, r: 0.5, b: 0.02 }), B(0.08, 1.1, 1.3, 0x3a3d45, -1.4, 0.55, 0, { m: 0.6, r: 0.4 }), B(0.08, 1.1, 1.3, 0x3a3d45, 1.4, 0.55, 0, { m: 0.6, r: 0.4 }), put(Real.model("monitor"), -0.3, 1.2, -0.35, 0, 0.95), B(0.9, 0.05, 0.3, 0x2a2c33, -0.3, 1.23, 0.15, { r: 0.6 })); };
    for (let x = -30; x <= 30; x += 3.4) { if (Math.abs(x) > 6) desk(x, -R2 + 1.2, 0); }
    for (let z = -26; z <= 26; z += 3.4) desk(-R2 + 1.2, z, Math.PI / 2);
    for (const [x, z] of [[-33, -33], [33, -33], [-33, 33], [33, 33], [22, 14], [-24, 14]]) hall.add(put(Real.model("palem"), x, 0, z, rand(0, 6), 0.5));
    hall.add(put(Real.model("galon"), 30, 0, -30, 0), put(Real.model("printer"), 26, 0, -33, 0));
    // meja pit (kotak alat & baterai) dekat garis start
    const pit = put(new THREE.Group(), -7, 0, 11.4, 0); hall.add(pit);
    pit.add(B(5, 0.08, 1.4, 0xd9c8aa, 0, 1.0, 0, { r: 0.5, b: 0.02 }), B(0.1, 1.0, 1.2, 0x3a3d45, -2.3, 0.5, 0), B(0.1, 1.0, 1.2, 0x3a3d45, 2.3, 0.5, 0));
    for (let i = 0; i < 6; i++) pit.add(B(0.5, 0.22, 0.35, [0xd23a2a, 0x2f6fe0, 0x1d1d20][i % 3], -2 + i * 0.8, 1.15, rand(-0.3, 0.3), { r: 0.4 }));
    Real.bake(hall); hall.traverse((m) => { if (m.isMesh && m !== fl && m !== mat) { m.castShadow = false; m.receiveShadow = true; } });
  }

  // ================= lintasan 3D =================
  function laneMesh(L) {
    const n = C.n, step = 2, prof = [[-LW / 2, WH], [-LW / 2 + WT, WH], [-LW / 2 + WT, 0], [LW / 2 - WT, 0], [LW / 2 - WT, WH], [LW / 2, WH], [LW / 2, -0.04], [-LW / 2, -0.04]];
    const cols = [0xe9eef5, 0xe9eef5, 0x2e323a, 0xe9eef5, 0xe9eef5, 0xb7c2d2, 0x6a7384, 0xb7c2d2].map((c) => new THREE.Color(c).convertSRGBToLinear());
    const P = [], N2 = [], Cc = [], I = []; let base = 0;
    for (let e = 0; e < prof.length; e++) {
      const [a0, b0] = prof[e], [a1, b1] = prof[(e + 1) % prof.length], cnt = Math.ceil(n / step) + 1;
      for (let q = 0; q < cnt; q++) {
        const ii = Math.min(q * step, C.n), pt = PT(L.k, ii), hh = ii >= C.n ? LANES[(L.k + 1) % 3] : L, i = ii % C.n, sx = hh.hz[i], sz = -hh.hx[i];
        for (const [o, h] of [[a0, b0], [a1, b1]]) { P.push(pt[0] + sx * o, pt[1] + h, pt[2] + sz * o); Cc.push(cols[e].r, cols[e].g, cols[e].b); }
        if (q) { const v = base + q * 2; I.push(v - 2, v - 1, v, v - 1, v + 1, v); }
      }
      base += cnt * 2;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 })); m.castShadow = m.receiveShadow = true; return m;
  }
  let lightsEl = null, flags = [];
  function buildTrack() {
    const tg = new THREE.Group(); world.add(tg);
    LANES.forEach((L) => tg.add(laneMesh(L)));
    // kaki penyangga
    for (let s = 1; s < C.L; s += 2.4) {
      const i = ci(Math.round(s / DS)), L = LANES[1], y = L.Y[i] - 0.04, a = Math.atan2(L.hx[i], L.hz[i]);
      tg.add(put(B(1.0, 0.03, 0.12, 0x8a93a3, 0, y - 0.015, 0, { m: 0.5, r: 0.4 }), L.X[i], 0, L.Z[i], a)); [-0.4, 0.4].forEach((o) => tg.add(B(0.05, y, 0.05, 0x8a93a3, L.X[i] + L.hz[i] * o, y / 2, L.Z[i] - L.hx[i] * o, { m: 0.5, r: 0.4 })));
    }
    // tiang jembatan pindah jalur
    // tiang jembatan pindah jalur: berdiri di luar lintasan, palang melintang di bawah jembatan
    const L2 = LANES[2]; for (let s = F.lc0 + 1.4; s < F.lc1 - 1; s += 1.3) { const i = ci(Math.round(s / DS)), a = ci(i - 2), b = ci(i + 2), tx = C.X[b] - C.X[a], tz = C.Z[b] - C.Z[a], tl = Math.hypot(tx, tz) || 1, nx = tz / tl, nz = -tx / tl, y = L2.Y[i] - 0.05, w = 1.5 * LW + 0.07;
      if (y < BASEY + 0.2) continue;
      [-w, w].forEach((o) => tg.add(B(0.04, y, 0.04, 0xff8a2a, C.X[i] + nx * o, y / 2, C.Z[i] + nz * o, { r: 0.5 })));
      tg.add(put(B(2 * w + 0.04, 0.03, 0.05, 0xff8a2a, 0, y + 0.02, 0, { r: 0.5 }), C.X[i], 0, C.Z[i], Math.atan2(tx, tz))); }
    // garis start kotak-kotak
    const chk = Real.canvasTex(64, 16, (g) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? "#111" : "#fff"; g.fillRect(x * 8, y * 8, 8, 8); } });
    chk.magFilter = THREE.NearestFilter;
    LANES.forEach((L) => { const ln = new THREE.Mesh(new THREE.PlaneGeometry(LW - 2 * WT, 0.07), new THREE.MeshStandardMaterial({ map: chk, roughness: 0.6 })); ln.rotation.x = -Math.PI / 2; const g = put(new THREE.Group(), L.X[0], L.Y[0] + 0.003, L.Z[0], Math.atan2(L.hx[0], L.hz[0])); g.add(ln); tg.add(g); });
    // gerbang start dengan lampu
    const i0 = 0, L1 = LANES[1], a0 = Math.atan2(L1.hx[i0], L1.hz[i0]), gate = put(new THREE.Group(), L1.X[i0], 0, L1.Z[i0], a0); tg.add(gate);
    gate.add(B(0.06, 1.3, 0.06, 0x23262e, -1.0, 0.65, 0, { m: 0.6 }), B(0.06, 1.3, 0.06, 0x23262e, 1.0, 0.65, 0, { m: 0.6 }), B(2.1, 0.22, 0.1, 0x14182b, 0, 1.3, 0));
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.2), new THREE.MeshBasicMaterial({ map: Real.canvasTex(512, 64, (g, W, H) => { g.fillStyle = "#14182b"; g.fillRect(0, 0, W, H); g.font = "700 40px Silkscreen, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#ffc23a"; g.fillText("START · FINISH", W / 2, H / 2 + 2); }), toneMapped: false, side: THREE.DoubleSide }));
    sg.position.set(0, 1.3, 0.052); gate.add(sg); const sg2 = sg.clone(); sg2.position.z = -0.052; sg2.rotation.y = Math.PI; gate.add(sg2);
    lightsEl = [-0.3, 0, 0.3].map((x) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0x3a1418 })); m.position.set(x, 1.48, 0); gate.add(m); return m; });
    // papan nama fitur
    const tag = (text, s, side, col) => { const i = ci(Math.round(s / DS)), L = LANES[side > 0 ? 2 : 0], t = Real.canvasTex(256, 64, (g, W, H) => { g.fillStyle = col; g.fillRect(0, 0, W, H); g.strokeStyle = "#1d1530"; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6); g.font = "700 30px Silkscreen, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#1d1530"; g.fillText(text, W / 2, H / 2 + 2); });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.28), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })), o = side * 0.6, g = put(new THREE.Group(), L.X[i] + L.hz[i] * o, 0, L.Z[i] - L.hx[i] * o, Math.atan2(L.hx[i], L.hz[i]) + Math.PI / 2 * side);
      const p2 = p.clone(); p2.rotation.y = Math.PI; g.add(B(0.04, 0.7, 0.04, 0x23262e, 0, 0.35, 0), put(p, 0, 0.75, 0.022), put(p2, 0, 0.75, -0.022)); p2.rotation.y = Math.PI; tg.add(g); };
    tag("TANJAKAN!", F.slope - 2.2, -1, "#ffc23a"); tag("PINDAH JALUR", F.lc0 + 0.5, 1, "#5cc0ff"); tag("GELOMBANG", F.wave - 2, -1, "#7cf08a");
    // bendera kecil di tikungan
    for (const s of [C.L * 0.3, C.L * 0.45, C.L * 0.8, C.L * 0.9]) { const i = ci(Math.round(s / DS)), L = LANES[0], o = -0.55, f = put(new THREE.Group(), L.X[i] + L.hz[i] * o, 0, L.Z[i] - L.hx[i] * o, 0); f.add(B(0.025, 0.9, 0.025, 0xdddddd, 0, 0.45, 0, { m: 0.7 })); const fl = B(0.3, 0.18, 0.01, pick([0xff4a5a, 0x3a7bff, 0xffc23a, 0x2fe06a]), 0.15, 0.8, 0); f.add(fl); flags.push(fl); tg.add(f); }
  }

  // ================= aset Kenney (CC0, kenney.nl) =================
  // mobil dari Kenney Car Kit (satu per orang); dekorasi arena dari Racing Kit
  const KEN = { josh: "race-future", topik: "race", sidik: "van", sharil: "delivery", pakrt: "police", dani: "tractor-shovel", paktas: "sedan", fajar: "sedan-sports", hery: "hatchback-sports", irul: "suv-luxury",
    lana: "delivery-flat", anang: "suv", monang: "garbage-truck", heriw: "truck-flat", ali: "ambulance", wawan: "firetruck", ardi: "taxi" };
  const DECO = ["grandStandCovered", "grandStand", "tent", "tentLong", "bannerTowerRed", "bannerTowerGreen", "flagCheckers", "flagRed", "flagGreen", "billboard", "billboardLow", "overheadLights", "lightPostModern", "barrierWhite", "barrierRed", "pylon", "camera_exclusive", "treeLarge", "treeSmall"];
  const GL = { car: {}, race: {} };
  function loadKenney() {
    if (!THREE.GLTFLoader) return Promise.resolve();
    const ld = new THREE.GLTFLoader(), get = (p, n = 2) => new Promise((r) => ld.load(p, (g) => r(g.scene), undefined, () => (n > 0 ? setTimeout(() => get(p, n - 1).then(r), 400) : r(null))));
    const T = (p) => new Promise((r) => setTimeout(() => r(null), 12000)).then(() => null);
    const all = [...new Set(Object.values(KEN))].map((n) => get("assets/kenney/car/" + n + ".glb").then((s) => { if (s) GL.car[n] = s; }))
      .concat(DECO.map((n) => get("assets/kenney/race/" + n + ".glb").then((s) => { if (s) GL.race[n] = s; })));
    return Promise.race([Promise.all(all), T()]);
  }
  const kmat = (o, shadow) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = shadow; m.receiveShadow = true; const mt = m.material; if (mt && mt.isMeshStandardMaterial) { mt.roughness = Math.max(0.35, mt.roughness * 0.7); mt.metalness = Math.min(mt.metalness, 0.2); } } }); return o; };
  const DBOX = [];
  const deco = (n, x, z, ry = 0, s = 5, parent) => { const src = GL.race[n]; if (!src) return null;
    if (!src.userData.c) { src.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(src); src.userData.c = [(b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2]; }
    const o = new THREE.Group(), in0 = kmat(src.clone(), false), c = src.userData.c; in0.position.set(-c[0], -c[1], -c[2]); o.add(in0); o.scale.setScalar(s); o.position.set(x, 0, z); o.rotation.y = ry; o.updateMatrixWorld(true);
    const bx = new THREE.Box3().setFromObject(o);
    // jangan sampai dekorasi menimpa lintasan
    for (const L of LANES) for (let i = 0; i < C.n; i += 2) if (L.X[i] > bx.min.x - 0.45 && L.X[i] < bx.max.x + 0.45 && L.Z[i] > bx.min.z - 0.45 && L.Z[i] < bx.max.z + 0.45 && L.Y[i] < bx.max.y) return null;
    DBOX.push(bx); (parent || scene).add(o); return o; };
  function kenneyBody(id) {
    const src = GL.car[KEN[id]]; if (!src) return null;
    const o = src.clone(), g = new THREE.Group(); g.add(o); o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new V3()), s = 2.35 / sz.z;
    o.scale.setScalar(s); o.position.set(-(b.min.x + b.max.x) / 2 * s, -b.min.y * s, -(b.min.z + b.max.z) / 2 * s); g.updateMatrixWorld(true);
    const wheels = o.children.filter((c) => /wheel/i.test(c.name)), wb = wheels.length ? new THREE.Box3().setFromObject(wheels[0]) : null, R = wb ? (wb.max.y - wb.min.y) / 2 : 0.4;
    const rc = new THREE.Raycaster(), meshes = []; o.traverse((m) => { if (m.isMesh && !wheels.some((w) => w === m || w.getObjectById(m.id))) meshes.push(m); });
    const yAt = (x, z) => { rc.set(new V3(x, 20, z), new V3(0, -1, 0)); const h = rc.intersectObjects(meshes, false)[0]; return h ? h.point.y : -1; };
    let best = null; for (let z = -0.75; z <= 0.751; z += 0.1) { const y = yAt(0, z); if (y < 0) continue; const flat = [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]].every(([dx, dz]) => Math.abs(yAt(dx, z + dz) - y) < 0.03); const sc = y + (flat ? 1 : 0) - Math.abs(z) * 0.05; if (!best || sc > best[2]) best = [z, y, sc]; }
    return { g: kmat(g, true), h: sz.y * s, st: best ? [best[0], best[1]] : [0.05, sz.y * s], wheels, R };
  }
  function buildArena() {
    const lo = K3.lowGfx, A = new THREE.Group(); scene.add(A);
    // tribun penonton di belakang lintasan
    for (const x of lo ? [-6, 0, 6] : [-12, -6, 0, 6, 12]) deco("grandStandCovered", x, -13.6, 0, 5.2, A);
    // tenda tim di dekat meja pit
    deco("tentLong", 2.5, 12.8, Math.PI, 4.6, A); if (!lo) deco("tentLong", 12.5, 12.8, Math.PI, 4.6, A);
    // menara spanduk & lampu di sudut karpet acara
    [[-19.6, -10.4], [19.2, -10.4], [-19.6, 10.4], [19.2, 10.4]].forEach(([x, z], k) => { deco(k % 2 ? "bannerTowerGreen" : "bannerTowerRed", x, z, 0, 3.2, A); deco("lightPostModern", x + (x < 0 ? 1.2 : -1.2), z, x < 0 ? 0 : Math.PI, 6, A); });
    // papan iklan di sisi kiri dan kanan
    [[-21.5, -4, Math.PI / 2], [-21.5, 4, Math.PI / 2], [21, -4, -Math.PI / 2], [21, 4, -Math.PI / 2]].forEach(([x, z, r]) => deco("billboard", x, z, r, 4, A));
    // bendera kotak-kotak di garis start, kamera TV
    const L1 = LANES[1]; [-1.6, 1.6].forEach((t) => deco("flagCheckers", L1.X[0] + L1.hx[0] * t, 10.4, 0, 2.4, A));
    deco("camera_exclusive", -18.6, 9.4, Math.PI * 0.75, 6, A); deco("camera_exclusive", 17.8, -9.6, -Math.PI * 0.25, 6, A);
    // pembatas merah-putih di tepi karpet acara
    if (!lo) for (let x = -18; x <= 18; x += 2.2) { if (x > -11 && x < -2.5) continue; deco(Math.round(x / 2.2) % 2 ? "barrierRed" : "barrierWhite", x, 10.6, 0, 6, A); }
    A.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.matrixAutoUpdate = true; } });
    for (let i = CAMS.length - 1; i >= 0; i--) { const p = CAMS[i]; if (DBOX.some((b) => p.x > b.min.x - 0.8 && p.x < b.max.x + 0.8 && p.z > b.min.z - 0.8 && p.z < b.max.z + 0.8)) CAMS.splice(i, 1); }
  }

  // ================= mobil 3D =================
  const faceTex = {};
  function stickerTex(c, n, col) {
    if (faceTex[c.id + n]) return faceTex[c.id + n];
    const img = Real.faceImg && Real.faceImg[c.id];
    const t = Real.canvasTex(256, 256, (g, W) => {
      g.fillStyle = hex(col); g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 4, 0, TAU); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 18, 0, TAU); g.fill();
      g.save(); g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 26, 0, TAU); g.clip(); if (img) { const s = Math.max((W - 52) / img.width, (W - 52) / img.height) * 1.05; g.drawImage(img, W / 2 - img.width * s / 2, W / 2 - img.height * s * 0.44, img.width * s, img.height * s); } g.restore();
      g.font = "700 44px Silkscreen, sans-serif"; g.textAlign = "center"; g.lineWidth = 8; g.strokeStyle = "#1d1530"; g.strokeText(n, W / 2, W - 30); g.fillStyle = "#ffc23a"; g.fillText(n, W / 2, W - 30);
    });
    return (faceTex[c.id + n] = t);
  }
  function sideTex(c, n, col) {
    return Real.canvasTex(512, 128, (g, W, H) => { g.clearRect(0, 0, W, H); g.fillStyle = hex(col); g.fillRect(0, 16, 110, H - 32); g.font = "700 64px Silkscreen, sans-serif"; g.textBaseline = "middle"; g.textAlign = "center"; g.fillStyle = "#fff"; g.fillText(n, 55, H / 2 + 2); g.font = "700 46px Fredoka, sans-serif"; g.textAlign = "left"; g.lineWidth = 8; g.strokeStyle = "rgba(0,0,0,.55)"; g.strokeText(c.name.toUpperCase(), 126, H / 2 + 2); g.fillStyle = "#fff"; g.fillText(c.name.toUpperCase(), 126, H / 2 + 2); });
  }
  const decal = (tex, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2 }));
  const Bc = (w, h, d, c, x, y, z, o = {}) => B(w, h, d, c, x, y, z, Object.assign({ t: 0 }, o)), Cy = (r, h, c, x, y, z, o = {}) => Real.cyl(r, h, c, x, y, z, Object.assign({ t: 0 }, o));
  function buildCar(c, slot) {
    const sp = SPEC[c.id] || {}, style = sp.body || "garis", c1 = sp.c1 != null ? sp.c1 : parseInt(c.shirt.slice(1), 16), c2 = sp.c2 != null ? sp.c2 : 0x1d1530, col = COL[slot];
    const root = new THREE.Group(), m = new THREE.Group(); m.scale.setScalar(CS); root.add(m);
    const R = style === "dozer" || style === "tank" || style === "truk" ? 0.44 : style === "sepeda" || style === "elang" ? 0.36 : 0.4, chs = style === "hacker" || style === "elang" ? 0x1d1d20 : 0x2a2d34;
    const glass = { r: 0.08, m: 0.2 }, glossy = { r: 0.25, b: 0.05 }, hub = { m: 0.85, r: 0.3 };
    const kb = kenneyBody(c.id);
    if (kb) { m.add(kb.g); const st1 = decal(stickerTex(c, String(slot + 1), col), 0.5, 0.5); st1.rotation.x = -Math.PI / 2; st1.position.set(0, kb.st[1] + 0.012, kb.st[0]); m.add(st1); return finishCar(root, c, col, kb.wheels, kb.R, kb.h * CS); }
    // sasis, bumper, plat roller, roller
    m.add(Bc(1.15, 0.16, 2.2, chs, 0, R * 0.55, 0, { r: 0.5 }), Bc(1.4, 0.1, 0.2, chs, 0, R * 0.6, 1.12), Bc(1.4, 0.1, 0.2, chs, 0, R * 0.6, -1.12));
    [1.14, -1.14].forEach((z) => { m.add(Bc(1.62, 0.04, 0.24, 0xb9c0c9, 0, R * 0.6 + 0.07, z, { m: 0.9, r: 0.25 })); [-0.76, 0.76].forEach((x) => m.add(Cy(0.13, 0.12, style === "elang" ? 0xe8b84a : 0xdfe6ee, x, R * 0.6 + 0.02, z, { m: 0.8, r: 0.2, n: 14 }))); });
    // roda
    const wheels = [];
    for (const x of [-0.6, 0.6]) for (const z of [-0.76, 0.76]) {
      const w = put(new THREE.Group(), x, R, z); const tire = Cy(R, 0.22, 0x1b1b1e, 0, 0, 0, { r: 0.9, n: 20 }); tire.rotation.z = Math.PI / 2; const hb = Cy(R * 0.6, 0.235, style === "elang" ? 0xe8b84a : style === "hacker" ? 0x2cff7a : 0xd8dde3, 0, 0, 0, Object.assign({ n: 12 }, hub)); hb.rotation.z = Math.PI / 2;
      const sp1 = Bc(0.24, R * 1.0, 0.06, 0x30343c, Math.sign(x) * 0.02, 0, 0); w.add(tire, hb, sp1); m.add(w); wheels.push(w);
    }
    const H0 = R * 0.6 + 0.08;   // tinggi atas sasis
    let top = H0 + 0.3, stick = [0, 0.3];   // posisi stiker wajah
    const wedge = (h = 0.26, nose = true) => { m.add(Bc(1.12, h, 1.75, c1, 0, H0 + h / 2, -0.1, glossy)); if (nose) { const n = Bc(1.0, 0.1, 0.55, c1, 0, H0 + 0.07, 0.92, glossy); n.rotation.x = 0.12; m.add(n); } m.add(Bc(0.26, 0.2, 1.1, c2, -0.6, H0 + 0.1, -0.1, glossy), Bc(0.26, 0.2, 1.1, c2, 0.6, H0 + 0.1, -0.1, glossy)); top = H0 + h; };
    const canopy = (z = -0.15, h = 0.2) => m.add(Bc(0.5, h, 0.62, 0x18202c, 0, top + h / 2 - 0.02, z, glass));
    const wing = (w = 1.36, y = top + 0.22, tilt = 0) => { const g = Bc(w, 0.05, 0.32, c2, 0, y, -0.98, glossy); g.rotation.z = tilt; m.add(g, Bc(0.05, y - top, 0.1, chs, -0.4, (y + top) / 2, -0.98), Bc(0.05, y - top, 0.1, chs, 0.4, (y + top) / 2, -0.98)); };
    if (style === "mpv") { m.add(Bc(1.2, 0.62, 2.0, c1, 0, H0 + 0.31, -0.02, Object.assign({ b: 0.14 }, glossy)), Bc(1.22, 0.2, 1.45, 0x18202c, 0, H0 + 0.46, -0.12, glass), Bc(1.06, 0.18, 0.3, 0x18202c, 0, H0 + 0.42, 0.78, glass), Bc(0.06, 0.04, 1.4, 0x9aa0a8, -0.45, H0 + 0.64, -0.1, { m: 0.8 }), Bc(0.06, 0.04, 1.4, 0x9aa0a8, 0.45, H0 + 0.64, -0.1, { m: 0.8 })); top = H0 + 0.62; stick = [-0.1, 0.62]; }
    else if (style === "truk") { m.add(Bc(1.2, 0.62, 0.68, c1, 0, H0 + 0.31, 0.74, glossy), Bc(1.0, 0.22, 0.05, 0x18202c, 0, H0 + 0.45, 1.09, glass), Bc(1.26, 0.82, 1.45, 0xf2f2ee, 0, H0 + 0.41, -0.38, { r: 0.55, b: 0.04 }), Bc(1.27, 0.14, 1.46, c1, 0, H0 + 0.2, -0.38, glossy)); top = H0 + 0.82; stick = [-0.38, 0.82]; }
    else if (style === "klasik") { m.add(Bc(1.16, 0.42, 1.95, c1, 0, H0 + 0.21, 0, { b: 0.2, r: 0.3 }), Bc(0.82, 0.3, 0.95, c1, 0, H0 + 0.55, -0.15, { b: 0.14, r: 0.3 }), Bc(0.84, 0.18, 0.8, 0x18202c, 0, H0 + 0.55, -0.15, glass), Bc(1.3, 0.08, 0.1, 0xd8dde3, 0, H0 + 0.05, 1.06, { m: 0.95, r: 0.15 }), Bc(1.3, 0.08, 0.1, 0xd8dde3, 0, H0 + 0.05, -1.06, { m: 0.95, r: 0.15 }), Bc(1.17, 0.07, 1.96, c2, 0, H0 + 0.3, 0, { b: 0.03 })); top = H0 + 0.42; stick = [0.55, 0.42]; }
    else if (style === "sepeda") { wedge(0.17); canopy(-0.1, 0.15); wing(1.6, top + 0.42); stick = [0.35, 0.17]; }
    else if (style === "elang") { wedge(0.22); canopy(-0.05, 0.2); m.add(Bc(0.06, 0.32, 0.6, c2, -0.42, top + 0.12, -0.7, { m: 0.8, r: 0.2 }), Bc(0.06, 0.32, 0.6, c2, 0.42, top + 0.12, -0.7, { m: 0.8, r: 0.2 }), Bc(1.13, 0.03, 0.12, c2, 0, top + 0.01, 0.2, { m: 0.85, r: 0.2 })); wing(1.5, top + 0.32); stick = [0.48, 0.22]; }
    else if (style === "dodong") { wedge(0.28); canopy(); wing(1.3, top + 0.2, 0.14); m.add(Bc(0.18, 0.12, 0.18, 0xffe14a, 0.35, top + 0.06, -0.55, { r: 0.4 })); stick = [0.45, 0.28]; }
    else if (style === "kurir") { wedge(0.24); canopy(0.1); m.add(Bc(0.72, 0.5, 0.58, c2, 0, top + 0.25, -0.72, { r: 0.5, b: 0.05 }), Bc(0.73, 0.08, 0.59, 0xffffff, 0, top + 0.35, -0.72)); stick = [0.5, 0.24]; }
    else if (style === "tank") { wedge(0.3); canopy(-0.2, 0.16); m.add(Bc(1.36, 0.07, 1.65, 0x50555e, 0, top + 0.02, -0.05, { m: 0.85, r: 0.35 }), Bc(1.6, 0.18, 0.12, 0x50555e, 0, H0, 1.2, { m: 0.85, r: 0.35 })); for (let i = 0; i < 6; i++) m.add(Cy(0.035, 0.03, 0xb9c0c9, -0.55 + i * 0.22, top + 0.06, 0.55, { m: 0.9 })); stick = [0.45, 0.33]; }
    else if (style === "warung") { wedge(0.26); canopy(); for (let i = 0; i < 6; i++) m.add(Bc(0.2, 0.04, 1.1, i % 2 ? 0xffffff : c2, -0.5 + i * 0.2, top + 0.42, -0.25, { r: 0.6 })); [-0.5, 0.5].forEach((x) => [-0.7, 0.2].forEach((z) => m.add(Bc(0.035, 0.42, 0.035, 0x8a6a3a, x, top + 0.21, z)))); stick = [0.55, 0.26]; }
    else if (style === "hacker") { wedge(0.24); canopy(-0.1, 0.18); m.add(Bc(0.08, 0.02, 1.7, c2, -0.3, top + 0.005, -0.1, { e: 1 }), Bc(0.08, 0.02, 1.7, c2, 0.3, top + 0.005, -0.1, { e: 1 }), Bc(1.14, 0.03, 0.06, c2, 0, H0 + 0.12, 1.02, { e: 1 })); wing(1.3, top + 0.25); stick = [0.45, 0.24]; }
    else if (style === "printer") { m.add(Bc(1.16, 0.46, 1.6, c1, 0, H0 + 0.23, -0.2, { r: 0.55, b: 0.06 }), Bc(1.0, 0.06, 0.08, 0x2a2c33, 0, H0 + 0.3, 0.61), Bc(0.22, 0.1, 0.3, 0x2a2c33, 0.35, H0 + 0.5, -0.75), Bc(0.06, 0.03, 0.06, 0x2cff7a, 0.3, H0 + 0.56, -0.75, { e: 1 })); const tray = Bc(0.8, 0.03, 0.55, 0xd8dde3, 0, H0 + 0.2, 0.86); tray.rotation.x = -0.2; const paper = Bc(0.62, 0.012, 0.4, 0xffffff, 0, H0 + 0.24, 0.86); paper.rotation.x = -0.2; m.add(tray, paper); top = H0 + 0.46; stick = [-0.25, 0.46]; }
    else if (style === "dozer") { wedge(0.3); canopy(-0.25, 0.22); const bl = Bc(1.62, 0.36, 0.08, c1, 0, H0 + 0.05, 1.34, { m: 0.4, r: 0.4 }); bl.rotation.x = -0.25; m.add(bl); for (let i = 0; i < 5; i++) m.add(Bc(0.14, 0.32, 0.01, c2, -0.6 + i * 0.3, H0 + 0.05, 1.385, { r: 0.6 })); m.add(Cy(0.06, 0.08, 0xff8a2a, 0, top + 0.3, -0.25, { e: 1, n: 10 })); stick = [0.45, 0.3]; }
    else if (style === "preman") { wedge(0.26); canopy(); wing(1.3, top + 0.2); for (let i = 0; i < 5; i++) { const sk = Cy(0.001, 0.2, 0xc9ced6, -0.56 + i * 0.28, H0 - 0.02, 1.3, { r2: 0.06, m: 0.9, n: 8 }); sk.rotation.x = Math.PI / 2; m.add(sk); } stick = [0.45, 0.26]; }
    else if (style === "patroli") { wedge(0.28); canopy(); m.add(Bc(0.5, 0.08, 0.14, 0xd8283a, -0.14, top + 0.25, -0.15, { e: 1 }), Bc(0.5, 0.08, 0.14, 0x3a7bff, 0.14, top + 0.25, -0.15, { e: 1 })); m.add(Bc(1.13, 0.1, 1.76, c2, 0, H0 + 0.12, -0.1, glossy)); stick = [0.48, 0.28]; }
    else if (style === "oprek") { wedge(0.26); canopy(); wing(1.4, top + 0.24); m.add(Bc(0.3, 0.16, 0.36, 0x9aa0a8, 0, top + 0.08, -0.6, { m: 0.9, r: 0.3 }), Bc(0.6, 0.02, 0.05, c2, 0, top + 0.002, 0.4)); stick = [0.45, 0.26]; }
    else { wedge(0.26); canopy(); wing(); m.add(Bc(0.28, 0.012, 1.76, c2, -0.25, top + 0.003, -0.1), Bc(0.28, 0.012, 1.76, c2, 0.25, top + 0.003, -0.1)); stick = [0.45, 0.26]; }
    // stiker wajah + nomor
    const num = String(slot + 1), st1 = decal(stickerTex(c, num, col), 0.52, 0.52); st1.rotation.x = -Math.PI / 2; st1.position.set(0, H0 + stick[1] + 0.012, stick[0]); m.add(st1);
    const stx = sideTex(c, num, col); [-1, 1].forEach((sd) => { const d2 = decal(stx, 1.3, 0.32); d2.position.set(sd * (style === "truk" ? 0.64 : style === "mpv" ? 0.611 : 0.735), H0 + (style === "truk" ? 0.45 : 0.12), style === "truk" ? -0.38 : -0.1); d2.rotation.y = sd * Math.PI / 2; m.add(d2); });
    return finishCar(root, c, col, wheels, R, (H0 + 0.45) * CS);
  }
  function finishCar(root, c, col, wheels, R, hgt) {
    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // tanda nama (terlihat dari jauh)
    const tag = K.textSprite(c.name, hex(col), 1); tag.position.y = 0.45; tag.material.depthTest = false; root.add(tag);
    world.add(root); return { root, wheels, tag, R, hgt };
  }

  // ================= efek =================
  const puffs = [];
  const puffMat = new THREE.SpriteMaterial({ map: Real.canvasTex(64, 64, (g) => { const a = g.createRadialGradient(32, 32, 2, 32, 32, 30); a.addColorStop(0, "rgba(255,255,255,.9)"); a.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = a; g.fillRect(0, 0, 64, 64); }), transparent: true, depthWrite: false });
  function puff(p, color, n = 6, size = 0.25, up = 0.6, life = 0.9) {
    for (let i = 0; i < n; i++) { const m = new THREE.Sprite(puffMat.clone()); m.material.color.set(color); m.position.copy(p); m.scale.setScalar(size); world.add(m); puffs.push({ m, v: new V3(rand(-0.4, 0.4), rand(0.2, up), rand(-0.4, 0.4)), t: 0, life: life * rand(0.7, 1.2), s: size }); }
  }
  function stepPuffs(dt) { for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t += dt; p.m.position.addScaledVector(p.v, dt); const k = p.t / p.life; p.m.material.opacity = 1 - k; p.m.scale.setScalar(p.s * (1 + k * 1.5)); if (k >= 1) { world.remove(p.m); p.m.material.dispose(); puffs.splice(i, 1); } } }
  const pops = [];
  function popText(p, text, color, sec = 1.4) { const s = K.textSprite(text, color, 1.4); s.position.copy(p).add(new V3(0, 0.6, 0)); world.add(s); pops.push({ s, t: 0, sec }); }
  function stepPops(dt) { for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += dt; p.s.position.y += dt * 0.3; p.s.material.opacity = 1 - Math.max(0, p.t / p.sec - 0.6) / 0.4; if (p.t > p.sec) { world.remove(p.s); pops.splice(i, 1); } } }

  // ================= suara dinamo =================
  let au = null;
  function motorOn() {
    if (au) return; try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)(), g = ctx.createGain(), lp = ctx.createBiquadFilter(), o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
      lp.type = "lowpass"; lp.frequency.value = 1400; o1.type = "sawtooth"; o2.type = "square"; o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(ctx.destination); g.gain.value = 0; o1.start(); o2.start(); au = { ctx, g, o1, o2 };
    } catch (e) { au = null; }
  }
  function motorSet(v, on) { if (!au) return; const t = au.ctx.currentTime, vol = on ? 0.028 * (window.KA ? KA.save().set.sfx : 1) : 0; au.g.gain.setTargetAtTime(vol, t, 0.08); au.o1.frequency.setTargetAtTime(140 + v * 46, t, 0.05); au.o2.frequency.setTargetAtTime(70 + v * 23.3, t, 0.05); }

  // ================= penonton =================
  let crowd = null, crowdList = [];
  function fillCrowd(racers) {
    const cx = C.X.reduce((a, b) => a + b, 0) / C.n, cz = C.Z.reduce((a, b) => a + b, 0) / C.n, spots = [];
    for (let s = 1.2; s < C.L; s += K3.lowGfx ? 3.6 : 2.4) {
      const i = ci(Math.round(s / DS)), L = LANES[1], nx = L.hz[i], nz = -L.hx[i], out = Math.sign((L.X[i] - cx) * nx + (L.Z[i] - cz) * nz) || 1, o = out * rand(1.4, 2.2);
      const x = L.X[i] + nx * o, z = L.Z[i] + nz * o; let ok = true;
      for (let j = 0; j < C.n; j += 6) if (Math.hypot(C.X[j] - x, C.Z[j] - z) < 1.1) { ok = false; break; }
      if (ok && !spots.some((q) => Math.hypot(q.x - x, q.z - z) < 1.2)) spots.push({ x, z, face: Math.atan2(L.X[i] - x, L.Z[i] - z) });
    }
    const fans = shuffle(CREW.filter((c) => !racers.includes(c))), list = [];
    spots.forEach((q, k) => list.push({ c: fans[k % fans.length], x: q.x, y: 0, z: q.z, face: q.face }));
    // pembalap berdiri di dekat garis start
    const L1 = LANES[1], sx = L1.hz[0], sz = -L1.hx[0], out0 = Math.sign((L1.X[0] - cx) * sx + (L1.Z[0] - cz) * sz) || 1;
    racers.forEach((c, k) => { const t = (k - 1) * 1.0, x = L1.X[0] + sx * out0 * 1.5 + L1.hx[0] * t, z = L1.Z[0] + sz * out0 * 1.5 + L1.hz[0] * t; list.push({ c, x, y: 0, z, face: Math.atan2(L1.X[0] - x, L1.Z[0] - z), racer: true }); });
    crowd.set(list); crowdList = list;
  }
  const K3 = { get lowGfx() { return window.KA ? KA.lowGfx() : false; } };

  // ================= jalannya balapan =================
  const R0 = { laps: 6, lv: 1, nfin: 0, cars: [], inLC, sim: false };
  let R = R0, meshes = [], camMode = "tv", camCut = null, camT = 0, time = 0, lastLead = null, feedT = 0, phaseT = 0;
  function clearRace() { meshes.forEach((m) => world.remove(m.root)); meshes = []; puffs.splice(0).forEach((p) => world.remove(p.m)); pops.splice(0).forEach((p) => world.remove(p.s)); }
  function startRace(list, title, done) {
    clearRace(); R = { laps: S.laps, lv: S.lv, nfin: 0, inLC, sim: false, cars: list.map((c, i) => newCar(c, i)), done, title };
    meshes = R.cars.map((car, i) => buildCar(car.c, i)); S.follow = 0; S.phase = "count"; phaseT = 0; lastLead = null; S.finished = [];
    fillCrowd(list); show(null); $("board").hidden = false; $("feed").hidden = false; $("ctrl").hidden = false; $("feed").innerHTML = ""; $("b-title").textContent = title;
    K.feed(`${title}: ${list.map((c) => c.name).join(" vs ")}. ${R.laps} lap, lintasan ${LVL[R.lv].name.toLowerCase()}.`, true);
    camMode = S.cam; camCut = null; camT = 0; renderBoard(); motorOn(); if (window.KA) { KA.music("balap", 0.35); }
    document.querySelectorAll(".lights").forEach((x) => x.remove());
    const el = document.createElement("div"); el.className = "lights"; el.id = "lights"; el.innerHTML = "<i></i><i></i><i></i>"; document.body.appendChild(el);
  }
  function lightsTick() {
    const el = $("lights"); if (!el) return; const n = Math.floor(phaseT / 0.8);
    [...el.children].forEach((x, i) => x.classList.toggle("on", i < n)); lightsEl.forEach((m, i) => m.material.color.set(i < n ? 0xff3b30 : 0x3a1418));
    if (n >= 1 && !el.dataset["b" + n] && n <= 3) { el.dataset["b" + n] = 1; K.beep(520, 0.18, "square", 0.08); }
    if (phaseT > 3.2) { el.classList.add("go"); lightsEl.forEach((m) => m.material.color.set(0x2fe06a)); K.beep(1040, 0.45, "square", 0.08); S.phase = "race"; K.announce("GO!", 0.8); setTimeout(() => el.remove(), 700); if (window.KA) KA.heat(0.75); }
  }
  // komentar & efek dari logika balap
  function onEv(car, kind, info) {
    const m = meshes[car.slot], nm = car.c.name, p = m.root.position.clone();
    if (kind === "jump") { if (info > 0.34) { popText(p, "TERBANG!", "#5cc0ff", 1.1); if (Math.random() < 0.5) K.feed(`${nm} terbang ${Math.round(info * 100) / 100} detik di tanjakan!`); } K.beep(180, 0.06, "triangle", 0.05); }
    else if (kind === "out") {
      const L = LANES[car.k], i = at(L, car.d).i, sd = Math.sign(L.kap[i]) || pick([-1, 1]), dir = new V3(L.hx[i], 0, L.hz[i]);
      car.fly = { p: p.clone(), v: dir.multiplyScalar(car.v * 0.75).add(new V3(-L.hz[i] * sd, 0, L.hx[i] * sd).multiplyScalar(car.v * 0.32)).add(new V3(0, rand(2.5, 4), 0)), w: new V3(rand(-14, 14), rand(-10, 10), rand(-14, 14)), rest: 0 };
      K.announce(`<small>${nm}</small>COURSE OUT!`, 1.4); K.feed(`COURSE OUT! Mobil ${nm} terlempar dari lintasan ${car.outWhy === "landing" ? "waktu mendarat" : "di tikungan"}! 💥`, true); popText(p, "COURSE OUT!", "#ff5a4a", 1.6);
      K.beep(240, 0.3, "sawtooth", 0.07, -160); if (window.KA) KA.shake && KA.shake(0.4); camCut = null; S.focusOut = { car, t: 2.2 };
    }
    else if (kind === "lap") { if (car === leader() && car.lap === R.laps - 1) { K.announce("LAP TERAKHIR!", 1.0); K.beep(880, 0.12, "square", 0.06); K.beep(1100, 0.2, "square", 0.06, 0, 0.14); } }
    else if (kind === "finish") {
      S.finished.push(car); K.beep(car.place === 1 ? 1320 : 990, 0.3, "triangle", 0.07);
      if (car.place === 1) { K.announce(`<small>Juara!</small>${nm.toUpperCase()}`, 1.8); K.feed(`🏁 ${nm} finis pertama! Waktu ${car.time.toFixed(2)} detik.`, true); puff(p.clone().add(new V3(0, 0.3, 0)), "#ffc23a", 14, 0.2, 1.6, 1.4); }
      else K.feed(`${nm} finis ke-${car.place} (${car.time.toFixed(2)} dtk).`);
    }
    else if (kind === "say") K.feed(info);
    else if (kind === "smoke") { K.feed("Dinamo oprekan Topik kepanasan! Ngebul, kecepatannya turun 💨", true); popText(p, "KEPANASAN!", "#ff8a2a", 1.4); car.smoke = 4; }
    else if (kind === "kebal") { K.feed(`${nm} mendarat keras... tapi mobilnya KEBAL! Ilmu kebal Wawan 🛡️`, true); popText(p, "KEBAL!", "#ffd84a", 1.4); }
    else if (kind === "za") { K.announce("<small>Josh</small>WAKTU BERHENTI!", 1.4); K.feed("Josh: \"Waktu... berhenti!\" Mobil lawan seperti membeku sesaat ⏱️", true); S.za = 1.1; K.beep(220, 0.6, "sine", 0.08, 440); }
  }
  const leader = () => R.cars.filter((c) => !c.out).sort((a, b) => (b.fin - a.fin) || (a.fin ? a.place - b.place : b.prog - a.prog))[0];
  function order() { return R.cars.slice().sort((a, b) => (a.out - b.out) || (b.fin - a.fin) || (a.fin && b.fin ? a.place - b.place : 0) || (a.out ? b.outT - a.outT : b.prog - a.prog)); }
  function renderBoard() {
    const o = order(), ld = o[0], lap = Math.min(R.laps, (ld ? ld.lap : 0) + 1);
    $("b-lap").textContent = S.phase === "count" ? `${R.laps} LAP` : `LAP ${lap}/${R.laps}`;
    $("b-rows").innerHTML = o.map((car, k) => {
      const gap = car.out ? "OUT" : car.fin ? car.time.toFixed(2) + "s" : k === 0 ? "" : "+" + Math.max(0, ((ld.prog - car.prog) * LANES[0].len / Math.max(1, car.v))).toFixed(1) + "s";
      return `<div class="row ${car.out ? "out" : ""} ${car.fin ? "fin" : ""}"><span class="pos">${car.out ? "✖" : k + 1}</span><img src="potret/${car.id}.jpg" alt=""><span class="nm"><i class="sw" style="background:${hex(COL[car.slot])}"></i>${car.c.name}</span><span class="lp">${car.fin ? "🏁" : "L" + Math.min(R.laps, car.lap + 1)}</span><span class="gap">${gap}</span></div>`;
    }).join("");
  }
  function placeCar(car, m, dt) {
    if (car.fly) {
      const f = car.fly; if (!f.rest) { f.v.y -= G * dt; f.p.addScaledVector(f.v, dt); m.root.rotation.x += f.w.x * dt; m.root.rotation.y += f.w.y * dt; m.root.rotation.z += f.w.z * dt;
        if (f.p.y < 0.03) { f.p.y = 0.03; f.v.y = Math.abs(f.v.y) * 0.32; f.v.x *= 0.55; f.v.z *= 0.55; f.w.multiplyScalar(0.5); if (Math.abs(f.v.y) < 0.4) { f.rest = 1; m.root.rotation.x = Math.round(m.root.rotation.x / Math.PI) * Math.PI; m.root.rotation.z = 0; if (Math.cos(m.root.rotation.x) < 0) f.p.y = (m.hgt || 0.12) + 0.01; } puff(f.p, "#e8e2d6", 4, 0.12, 0.4, 0.6); K.beep(150, 0.05, "triangle", 0.04); } }
      m.root.position.copy(f.p); m.tag.visible = false; return;
    }
    const L = LANES[car.k], p = at(L, car.d), j = (p.i + 1) % C.n, x = lerp(L.X[p.i], L.X[j], p.f), z = lerp(L.Z[p.i], L.Z[j], p.f);
    const hx = lerp(L.hx[p.i], L.hx[j], p.f), hz = lerp(L.hz[p.i], L.hz[j], p.f), slope = car.air ? car.vy / Math.max(1, car.v) : lerp(L.dy[p.i], L.dy[j], p.f);
    m.root.position.set(x, car.y, z); m.root.rotation.set(0, 0, 0); m.root.rotation.order = "YXZ"; m.root.rotation.y = Math.atan2(hx, hz); m.root.rotation.x = -Math.atan(slope); m.root.rotation.z = clamp(-L.kap[p.i] * car.v * 0.008, -0.08, 0.08);
    m.wheels.forEach((w) => (w.rotation.x = car.odo / (m.R * CS)));
    if (car.boost > 0 && Math.random() < 0.6) puff(m.root.position.clone().add(new V3(-hx * 0.2, 0.06, -hz * 0.2)), "#5cc0ff", 1, 0.08, 0.2, 0.3);
    if (car.smoke > 0 || (car.id === "topik" && car.used.panas && Math.random() < 0.15)) { car.smoke -= dt; if (Math.random() < 0.5) puff(m.root.position.clone().add(new V3(0, 0.1, 0)), "#8a8f99", 1, 0.1, 0.5, 0.8); }
  }
  function update(dt) {
    time += dt; if (S.phase === "count") { phaseT += dt; lightsTick(); }
    if (S.phase === "race" || S.phase === "done") {
      if (S.phase === "race") for (let k = 0; k < 2; k++) R.cars.forEach((c) => stepCar(c, dt / 2, R, onEv));
      R.cars.forEach((c, i) => placeCar(c, meshes[i], dt));
      // salip-menyalip
      const ld = leader(); if (ld && lastLead && ld !== lastLead && !ld.fin && S.phase === "race" && time - feedT > 1.2) { feedT = time; K.feed(`${ld.c.name} menyalip ${lastLead.c.name}! Sekarang memimpin 🔥`); }
      lastLead = ld;
      if (S.phase === "race" && R.cars.every((c) => c.fin || c.out)) { S.phase = "done"; phaseT = 0; }
      if (S.phase === "done") { phaseT += dt; if (phaseT > 2.6) finishRace(); }
      if ((time * 4 | 0) !== ((time - dt) * 4 | 0)) renderBoard();
    } else R.cars.forEach((c, i) => placeCar(c, meshes[i], dt));
    flags.forEach((f, i) => (f.rotation.y = Math.sin(time * 6 + i) * 0.3));
    stepPuffs(dt); stepPops(dt); if (S.focusOut) { S.focusOut.t -= dt; if (S.focusOut.t <= 0) S.focusOut = null; }
    const ld = leader(); if (crowd) crowd.update(time, S.phase === "race" ? 0.6 : 0.2, ld ? meshes[ld.slot].root.position.x : 0, ld ? meshes[ld.slot].root.position.z : 0);
    const fc = focusCar(); motorSet(fc ? fc.v : 0, S.phase === "race" && fc && !fc.out && !fc.fin && !S.paused);
  }

  // ================= kamera =================
  const CAMS = [];
  (function () { const cx = C.X.reduce((a, b) => a + b, 0) / C.n, cz = C.Z.reduce((a, b) => a + b, 0) / C.n; for (let s = 0; s < C.L; s += C.L / 14) { const i = ci(Math.round(s / DS)), L = LANES[1], nx = L.hz[i], nz = -L.hx[i], out = Math.sign((L.X[i] - cx) * nx + (L.Z[i] - cz) * nz) || 1; CAMS.push(new V3(L.X[i] - nx * out * 1.7 + L.hx[i] * 1.2, 0.95, L.Z[i] - nz * out * 1.7 + L.hz[i] * 1.2)); } })();
  const INS = (() => { const cx = C.X.reduce((a, b) => a + b, 0) / C.n, cz = C.Z.reduce((a, b) => a + b, 0) / C.n, L = LANES[1]; return Math.sign((L.X[0] - cx) * L.hz[0] + (L.Z[0] - cz) * -L.hx[0]) || 1; })();
  const camPos = new V3(0, 14, 20), camLook = new V3(), tmp = new V3();
  let orbit = 0.6, drag = null;
  function focusCar() {
    if (!R.cars.length) return null; if (S.focusOut && S.focusOut.car.fly && !S.focusOut.car.fly.rest) return S.focusOut.car;
    if (camMode === "ikut") { const live = R.cars.filter((c) => !c.out); return live.length ? live[S.follow % live.length] : R.cars[0]; }
    const live = R.cars.filter((c) => !c.out && !c.fin); if (!live.length) return R.cars.find((c) => c.place === 1) || R.cars[0];
    // kamera TV: ikuti duel terdekat, kalau tidak ada ya pemimpin
    const o = live.slice().sort((a, b) => b.prog - a.prog); let best = o[0], gap = 9;
    for (let i = 0; i + 1 < o.length; i++) { const g = o[i].prog - o[i + 1].prog; if (g < gap && g < 0.08) { gap = g; best = o[i + 1]; } } return best;
  }
  function stepCam(dt) {
    const fc = focusCar(), fp = fc ? meshes[fc.slot].root.position : tmp.set(0, 0, 0);
    let want = null, look = fp.clone(), fov = 32;
    if (S.phase === "menu") { orbit += dt * 0.08; want = new V3(Math.sin(orbit) * 22, 9, Math.cos(orbit) * 22); look.set(0, 0, 0); fov = 40; }
    else if (S.phase === "count") { const L = LANES[1], k = smooth(0, 3.2, phaseT), sd = -INS; want = new V3(L.X[0] + L.hx[0] * lerp(2.6, 1.9, k) + L.hz[0] * 0.12 * sd, lerp(0.95, 0.6, k), L.Z[0] + L.hz[0] * lerp(2.6, 1.9, k) - L.hx[0] * 0.12 * sd); look.set(L.X[0], 0.35, L.Z[0]); fov = 34; }
    if (S.dbgCam) { want = S.dbgCam[0].clone(); look = S.dbgCam[1].clone(); fov = S.dbgCam[2] || 30; camPos.copy(want); camLook.copy(look); }
    else if (camMode === "atas") { orbit += drag ? 0 : dt * 0.04; want = new V3(Math.sin(orbit) * 21, 15, Math.cos(orbit) * 21); look.set(0, 0, 0); fov = 44; }
    else if (camMode === "ikut") { const r = meshes[fc.slot].root, h = new V3(Math.sin(r.rotation.y), 0, Math.cos(r.rotation.y)); if (fc.fly) want = fp.clone().add(new V3(1.4, 1.1, 1.4)); else want = fp.clone().addScaledVector(h, -1.25).add(new V3(0, 0.55, 0)); look = fp.clone().addScaledVector(h, fc.fly ? 0 : 1.2).add(new V3(0, 0.1, 0)); fov = 46; }
    else { // tv
      camT -= dt; if (!camCut || camT <= 0 || camCut.distanceTo(fp) > 7.5) { let b = null, bd = 1e9; CAMS.forEach((c) => { const d = c.distanceTo(fp); if (d < bd && d > 1.4) { bd = d; b = c; } }); if (b && b !== camCut) { camCut = b; camT = rand(3.5, 5); camPos.copy(b); } }
      want = camCut ? camCut.clone() : new V3(0, 10, 16); fov = clamp(10 + 120 / Math.max(1.2, want.distanceTo(fp)) * 0.5, 16, 42);
    }
    if (S.phase === "menu" || camMode === "atas") camPos.lerp(want, Math.min(1, dt * 2)); else if (camMode === "tv") camPos.lerp(want, Math.min(1, dt * 20)); else camPos.lerp(want, Math.min(1, dt * 6));
    camLook.lerp(look, Math.min(1, dt * (camMode === "tv" ? 28 : camMode === "ikut" ? 20 : 7)));
    camera.position.copy(camPos); camera.lookAt(camLook); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, Math.min(1, dt * 4)); camera.updateProjectionMatrix(); }
    // tanda nama: hanya kalau jauh
    meshes.forEach((m) => { const d = camera.position.distanceTo(m.root.position); m.tag.visible = !R.cars[meshes.indexOf(m)].out && d > 5; m.tag.scale.set(clamp(d * 0.06, 0.5, 1.6), clamp(d * 0.03, 0.25, 0.8), 1); });
  }
  const cv = $("game");
  cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX }; });
  addEventListener("pointermove", (e) => { if (!drag) return; orbit -= (e.clientX - drag.x) * 0.006; drag.x = e.clientX; });
  addEventListener("pointerup", () => (drag = null));

  // ================= layar & alur =================
  const show = (id) => { ["s-title", "s-pick", "s-bet", "s-result"].forEach((s) => ($(s).hidden = s !== id)); $("back").hidden = id === null; };
  let pickSel = [];
  function renderPick() {
    $("pick-title").textContent = pickSel.length < 3 ? `Pilih pembalap ${pickSel.length + 1} dari 3` : "Siap balapan!";
    $("pick-grid").innerHTML = CREW.map((c) => { const i = pickSel.indexOf(c); return `<button class="pf" data-id="${c.id}" ${i >= 0 ? `style="background:${hex(COL[i])}55"` : ""}>${i >= 0 ? `<span class="tagc" style="background:${hex(COL[i])}">#${i + 1}</span>` : ""}<img src="potret/${c.id}.jpg" alt="">${c.name}<small>${(SPEC[c.id] || {}).car || "Mobil rakitan"}</small></button>`; }).join("");
    $("pick-ok").disabled = pickSel.length !== 3;
  }
  $("pick-grid").onclick = (e) => { const b = e.target.closest(".pf"); if (!b) return; const c = CREW.find((x) => x.id === b.dataset.id); K.sfx.click(); const i = pickSel.indexOf(c); if (i >= 0) pickSel.splice(i, 1); else if (pickSel.length < 3) pickSel.push(c); else pickSel[2] = c; renderPick(); };
  $("pick-rand").onclick = () => { pickSel = shuffle(CREW).slice(0, 3); renderPick(); };
  $("pick-back").onclick = () => show("s-title");
  $("pick-ok").onclick = () => openBet(pickSel.slice(), false);
  $("go-pick").onclick = () => { K.sfx.click(); pickSel = []; renderPick(); show("s-pick"); };
  $("go-rand").onclick = () => { K.sfx.click(); openBet(shuffle(CREW).slice(0, 3), false); };
  $("go-gp").onclick = () => { K.sfx.click(); openBet(shuffle(CREW).slice(0, 9), true); };
  const chips = (attr, key, val, set) => { document.querySelectorAll(`[data-${attr}]`).forEach((b) => { b.setAttribute("aria-pressed", String(b.dataset[attr] === String(val()))); b.onclick = () => { set(+b.dataset[attr]); K.store.set(key, val()); K.sfx.click(); chips(attr, key, val, set); }; }); };
  chips("lap", "tm_laps", () => S.laps, (v) => (S.laps = v)); chips("trek", "tm_trek", () => TREK, (v) => { if (v !== TREK) { K.store.set("tm_trek", v); location.reload(); } }); chips("lv", "tm_lv", () => S.lv, (v) => (S.lv = v));

  let betCtx = null;
  function openBet(list, gp) {
    const odds = oddsFor(list, S.laps, S.lv, gp); betCtx = { list, gp, odds }; S.bets = [];
    $("bet-title").textContent = gp ? "Kejuaraan 9 Orang" : "Garasi & Taruhan";
    $("bet-heats").hidden = !gp; if (gp) $("bet-heats").innerHTML = [0, 1, 2].map((h) => `<b>Babak ${h + 1}:</b> ${list.slice(h * 3, h * 3 + 3).map((c) => c.name).join(", ")}`).join("<br>") + "<br>Juara tiap babak masuk <b>FINAL</b>. Tebak juara umumnya!";
    const bar = (lbl, v, c) => `<span>${lbl}</span><i style="--v:${Math.round(clamp(v, 0.05, 1) * 100)}%;--c:${c}"></i>`;
    $("bet-racers").innerHTML = list.map((c, i) => { const s = statsOf(c), sp = SPEC[c.id] || {};
      return `<div class="racer"><img src="potret/${c.id}.jpg" alt=""><div><b>${c.name}</b> <span class="odds">x${odds[i]}</span><div class="car">🏎️ ${sp.car || "Mobil rakitan"}</div><div class="bars">${bar("Kecepatan", (s.top - 10.4) / 3.6, "#e8483a")}${bar("Akselerasi", (s.acc - 8) / 8, "#ff9a2a")}${bar("Tikungan", (s.grip - 36) / 22, "#2f6fe0")}${bar("Mendarat", (s.land - 5) / 6, "#27a84a")}</div>${sp.sp ? `<div class="sp">★ ${sp.sp}</div>` : ""}</div>${gp ? "" : `<span class="lane" style="background:${hex(COL[i])}">Jalur ${i + 1}</span>`}</div>`; }).join("");
    K.renderWho($("bet-who"), CREW, (c) => K.betModal(c, list.map((x, i) => ({ label: x.name, mult: odds[i] })), (b) => { S.bets.push(b); renderBets(); }));
    renderBets(); show("s-bet");
  }
  function renderBets() {
    $("bet-list").innerHTML = S.bets.map((b, i) => { const w = CREW.find((c) => c.id === b.who), p = betCtx.list[b.pick]; return `<div class="bet"><img src="potret/${w.id}.jpg" alt=""><span><b>${w.name}</b> pasang ${fmt(b.amount)} ke <b>${p.name}</b> (x${b.mult})</span><button class="x" data-i="${i}">✕</button></div>`; }).join("");
    $("bet-list").querySelectorAll(".x").forEach((x) => (x.onclick = () => { const b = S.bets.splice(+x.dataset.i, 1)[0]; K.setPts(b.who, K.getPts(b.who) + b.amount); renderBets(); }));
  }
  $("bet-back").onclick = () => { S.bets.forEach((b) => K.setPts(b.who, K.getPts(b.who) + b.amount)); S.bets = []; show("s-title"); };
  $("bet-go").onclick = () => { K.sfx.click(); if (window.KA) { KA.visit("tamiya"); } if (betCtx.gp) { S.gp = { list: betCtx.list, heat: 0, win: [], results: [] }; nextGP(); } else { S.gp = null; startRace(betCtx.list, "BALAP", (res) => endSingle(res)); } };
  function nextGP() {
    const g = S.gp; if (g.heat < 3) { const l = g.list.slice(g.heat * 3, g.heat * 3 + 3); startRace(l, `BABAK ${g.heat + 1}`, (res) => { g.win.push(res[0].c); g.results.push(res); showResult(res, `Babak ${g.heat + 1}`, false); g.heat++; }); }
    else startRace(g.win, "FINAL", (res) => { showResult(res, "Final", true); });
  }
  function endSingle(res) { showResult(res, "Balap", true); }
  function finishRace() {
    S.phase = "result"; motorSet(0, false); const res = order(); if (window.KA) { KA.xp(10, "Nonton balap mobil mini"); KA.event("tamiya_nonton", 1); KA.music("lobi", 0.3); }
    $("board").hidden = $("feed").hidden = $("ctrl").hidden = true; R.done && R.done(res);
  }
  function showResult(res, label, final) {
    const w = res[0], allOut = res.every((c) => c.out);
    $("r-face").src = "potret/" + w.id + ".jpg";
    $("r-big").textContent = allOut ? "SEMUA COURSE OUT!" : final && S.gp ? `${w.c.name.toUpperCase()} JUARA UMUM!` : `${w.c.name.toUpperCase()} MENANG!`;
    $("r-how").textContent = allOut ? `Tidak ada yang finis. ${w.c.name} paling jauh, jadi dianggap menang.` : `${label}: ${w.fin ? w.time.toFixed(2) + " detik" : "terjauh"} dengan ${(SPEC[w.id] || {}).car || "mobil rakitannya"}.`;
    $("r-box").innerHTML = res.map((c, k) => `<div class="bet"><b style="width:22px">${c.out ? "✖" : k + 1}</b><img src="potret/${c.id}.jpg" alt=""><span><b>${c.c.name}</b> · ${(SPEC[c.id] || {}).car || "Mobil rakitan"}</span><span class="res ${c.out ? "lose" : "win"}">${c.out ? "Course out (lap " + (c.lap + 1) + ")" : c.fin ? c.time.toFixed(2) + " dtk · lap terbaik " + Math.min(...c.laps).toFixed(2) : "—"}</span></div>`).join("");
    const betsDone = final; $("r-bets-wrap").hidden = !betsDone || !S.bets.length;
    if (betsDone && S.bets.length) {
      const wi = betCtx.list.findIndex((c) => c.id === w.id); K.settle(S.bets, wi);
      $("r-bets").innerHTML = S.bets.map((b) => { const p = CREW.find((c) => c.id === b.who); return `<div class="bet"><img src="potret/${p.id}.jpg" alt=""><span><b>${p.name}</b> → ${betCtx.list[b.pick].name}</span><span class="res ${b.res ? "win" : "lose"}">${b.res ? "+" + fmt(b.res) : "-" + fmt(b.amount)}</span></div>`; }).join("");
      if (S.bets.some((b) => b.res)) K.sfx.coin && K.sfx.coin();
    }
    $("r-again").textContent = !final ? (S.gp.heat < 2 ? `Lanjut Babak ${S.gp.heat + 2} ▶` : "Lanjut ke FINAL ▶") : "Balap lagi";
    $("r-again").onclick = () => { K.sfx.click(); if (!final) nextGP(); else { if (S.gp) openBet(shuffle(CREW).slice(0, 9), true); else openBet(betCtx.list, false); } };
    show("s-result");
  }
  $("r-menu").onclick = () => { S.phase = "menu"; clearRace(); R = R0; fillCrowd([]); show("s-title"); if (window.KA) KA.music("lobi", 0.3); };
  // kontrol
  $("c-spd").onclick = () => { S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 0.5 : 1; $("c-spd").textContent = (S.speed === 0.5 ? "½" : S.speed) + "×"; $("c-spd").setAttribute("aria-pressed", String(S.speed !== 1)); };
  document.querySelectorAll("[data-cam]").forEach((b) => (b.onclick = () => { S.cam = camMode = b.dataset.cam; camCut = null; document.querySelectorAll("[data-cam]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
  $("c-next").onclick = () => { S.follow++; if (camMode !== "ikut") { S.cam = camMode = "ikut"; document.querySelectorAll("[data-cam]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.cam === "ikut"))); } };
  $("c-pause").onclick = () => { if (!window.KA) { S.paused = !S.paused; return; } S.paused = true; motorSet(0, false); KA.pause({ resume: () => { S.paused = false; }, quit: () => { S.paused = false; S.bets.forEach((b) => K.setPts(b.who, K.getPts(b.who) + b.amount)); S.bets = []; $("lights") && $("lights").remove(); $("r-menu").onclick(); $("board").hidden = $("feed").hidden = $("ctrl").hidden = true; } }); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) motorSet(0, false); });

  // ================= mulai =================
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop); const rdt = Math.min(0.05, (now - last) / 1000); last = now; if (document.hidden) return;
    st.watch && st.watch(rdt);
    if (!S.paused) update(rdt * S.speed * (S.za > 0 ? 0.5 : 1)); if (S.za > 0) S.za -= rdt;
    stepCam(S.paused ? 0 : rdt); renderer.render(scene, camera);
  }
  const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.all([K.loadCrew(), fonts]).then(([crew]) => { CREW = crew.length ? crew : window.CREW || []; return Promise.all([Real.loadFaces(CREW), loadKenney()]); }).then(() => {
    buildHall(); buildTrack(); buildArena(); crowd = new Real.Crowd(world); fillCrowd([]); show("s-title"); $("load").classList.add("out"); setTimeout(() => $("load").remove(), 600);
    if (window.KA) { KA.gear && KA.gear(); KA.music("lobi", 0.3); }
    requestAnimationFrame(loop);
    window.__tm = { S, R: () => R, C, F, LANES, start: (ids) => startRace(ids.map((i) => CREW.find((c) => c.id === i)), "BALAP", (r) => endSingle(r)), sim: (sec) => { for (let t = 0; t < sec; t += 1 / 60) update(1 / 60); return { phase: S.phase, cars: R.cars.map((c) => ({ id: c.id, lap: c.lap, v: +c.v.toFixed(2), out: c.out, fin: c.fin, air: c.air })) }; }, simRace, oddsFor, statsOf, CREW: () => CREW, cam: (m) => { S.cam = camMode = m; camCut = null; }, dbg: (p, l, f) => { S.dbgCam = p ? [new V3(...p), new V3(...l), f] : null; }, car: (i) => meshes[i] && meshes[i].root.position.toArray() };
  }).catch((e) => { console.error(e); err("Gagal menyiapkan game: " + e.message); });
})();

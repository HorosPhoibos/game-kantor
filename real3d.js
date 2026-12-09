/* REAL3D — mesin tampilan bersama: bahan nyata (PBR), bayangan, model Blender (models.js),
   kepala 3D dari foto, rangka badan dengan fisika jatuh (ragdoll), benda keras, dan serpihan.
   Dimuat setelah three.js + models.js, sebelum skrip game. Semua lewat window.Real. */
"use strict";
(function () {
  if (!window.THREE) return;
  const T = THREE, V3 = T.Vector3, Q4 = T.Quaternion, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, rand = (a, b) => a + Math.random() * (b - a);
  const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const R = (window.Real = {});
  const low = () => !!(window.KA && KA.lowGfx && KA.lowGfx());
  const lin = (c) => new T.Color(c).convertSRGBToLinear();

  // ================= bahan =================
  const PATT = `
  varying vec4 vRme; varying vec3 vOP;
  float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
  float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float kaPat(float t,vec3 p,out float a){ a=1.; 
    if(t<.5) return 0.;
    if(t<1.5){ vec3 q=p*640.; float fd=1.-smoothstep(.3,1.3,length(fwidth(q))); float w=sin(q.x+q.y*.7+q.z)*fd; float m2=n3(p*95.), m3=n3(vec3(p.x*30.,p.y*4.,p.z*30.)); a=.95+.025*w+.05*(n3(p*9.)-.5)+.045*(m2-.5)+.03*(m3-.5); return w*.14+m2*.22+m3*.16; }
    if(t<2.5){ float g=n3(vec3(p.x*3.,p.y*3.,p.z*22.)+n3(p*2.)*2.); float f=n3(vec3(p.x*9.,p.y*9.,p.z*90.)); a=.78+.3*g+.12*f; return g*.4+f*.3; }
    if(t<3.5){ float g=n3(p*70.); a=.97+.05*g; return g*.35; }
    if(t<4.5){ float g=n3(vec3(p.x*8.,p.y*160.,p.z*8.)); a=.93+.1*g; return g*.12; }
    if(t<5.5){ float g=n3(vec3(p.x*6.,p.y*60.,p.z*6.)); a=.88+.1*g+.08*n3(p*11.); return g*.25+.15*sin(p.x*60.); }
    if(t<6.5){ float g=n3(p*48.); a=.97+.05*n3(p*9.); return g*.22; }
    if(t<7.5){ float g=n3(vec3(p.x*46.,p.y*9.,p.z*46.)); a=.6+.8*g; return g*.9; }
    float g=n3(vec3(p.x*60.,p.y*26.,p.z*40.)); a=.8+.35*g; return g*.9; }`;
  function patch(m, o = {}) {
    m.extensions = { derivatives: true };
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 rme; varying vec4 vRme; varying vec3 vOP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRme=rme; vOP=position;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + PATT)
        .replace("#include <color_fragment>", "#include <color_fragment>\nfloat kaA; float kaH=kaPat(vRme.w,vOP,kaA); diffuseColor.rgb*=kaA;")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(vRme.x+kaH*.12,.04,1.);")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor=vRme.y;")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec2 dh=vec2(dFdx(kaH),dFdy(kaH))*" + (o.bump || "0.006") + "; vec3 kR1=cross(sy,normal),kR2=cross(normal,sx); float kDt=dot(sx,kR1); vec3 kG=sign(kDt)*(dh.x*kR1+dh.y*kR2); normal=normalize(abs(kDt)*normal-kG); }")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=diffuseColor.rgb*vRme.z;");
    };
    m.customProgramCacheKey = () => "ka" + (o.bump || "");
    return m;
  }
  const SOLID = patch(new T.MeshStandardMaterial({ vertexColors: true }));
  const SOLID2 = patch(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }));   // badan: kain satu lapis, bagian dalam ikut tampil
  const SKINM = patch(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, skinning: true }));   // badan utuh yang melentur
  const DOUBLE = patch(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }));
  const GLASS = patch(new T.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }));
  R.SOLID = SOLID; R.GLASS = GLASS;

  // ================= model Blender =================
  const b64 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  const raw = {}, geoC = new Map();
  function unpack(d) {
    const q = new Uint16Array(b64(d.p)), n = new Int8Array(b64(d.n)), p = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) p[i] = d.o[i % 3] + q[i] * d.k;
    const o = { p: new T.BufferAttribute(p, 3), n: new T.BufferAttribute(n, 3, true), c: new Uint8Array(b64(d.c)), a: new Uint8Array(b64(d.a)), i: new T.BufferAttribute(new Uint16Array(b64(d.i)), 1) };
    if (d.u) { const u = new Uint16Array(b64(d.u)); o.u = new T.BufferAttribute(u, 2, true); }
    if (d.j) { o.j = new T.BufferAttribute(new Float32Array(new Uint8Array(b64(d.j))), 4); const w = new Uint8Array(b64(d.w)), f = new Float32Array(w.length); for (let i = 0; i < w.length; i += 4) { const s = (w[i] + w[i + 1] + w[i + 2] + w[i + 3]) || 1; for (let k = 0; k < 4; k++) f[i + k] = w[i + k] / s; } o.w = new T.BufferAttribute(f, 4); }
    return o;
  }
  const hasRaw = (name) => !!(window.KA_MODELS && window.KA_MODELS[name]);
  function rawOf(name) {
    if (raw[name]) return raw[name];
    const m = window.KA_MODELS[name]; if (!m) throw new Error("model " + name);
    return (raw[name] = { pal: m.pal, s: m.s && unpack(m.s), g: m.g && unpack(m.g), R: m.R });
  }
  // tint: {shirt:0x.., team:.., skin:..} mengisi warna slot
  function geo(name, tint, part = "s") {
    const key = name + part + (tint ? JSON.stringify(tint) : "");
    if (geoC.has(key)) return geoC.get(key);
    const r = rawOf(name), d = r[part], n = d.c.length, col = new Float32Array(n * 3), rme = new Float32Array(n * 4);
    const pal = r.pal.map((p) => { let c = p[0]; if (c[0] !== "#") c = (tint && tint[c] != null) ? tint[c] : 0xcccccc; return [lin(c), p[1], p[2], p[3], p[4]]; });
    for (let i = 0; i < n; i++) {
      const p = pal[d.c[i]], a = p[3] > 0.3 ? 1 : 0.12 + 0.88 * (d.a[i] / 255);
      col[i * 3] = p[0].r * a; col[i * 3 + 1] = p[0].g * a; col[i * 3 + 2] = p[0].b * a;
      rme[i * 4] = p[1]; rme[i * 4 + 1] = p[2]; rme[i * 4 + 2] = p[3]; rme[i * 4 + 3] = p[4];
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", d.p); g.setAttribute("normal", d.n); g.setAttribute("color", new T.BufferAttribute(col, 3)); g.setAttribute("rme", new T.BufferAttribute(rme, 4)); if (d.u) g.setAttribute("uv", d.u); if (d.j) { g.setAttribute("skinIndex", d.j); g.setAttribute("skinWeight", d.w); }
    g.setIndex(d.i); g.computeBoundingSphere(); g.computeBoundingBox(); geoC.set(key, g); return g;
  }
  R.geo = geo;
  const sh = (m, cast = true, rec = true) => { m.castShadow = cast; m.receiveShadow = rec; return m; };
  R.model = (name, tint, s = 1) => {
    const r = rawOf(name), g = new T.Group();
    if (r.s) g.add(sh(new T.Mesh(geo(name, tint, "s"), name === "palem" || name === "tanaman" ? DOUBLE : SOLID)));
    if (r.g) { const m = sh(new T.Mesh(geo(name, tint, "g"), GLASS), true, false); m.renderOrder = 3; g.add(m); }
    g.scale.setScalar(s); return g;
  };

  // ================= bentuk dasar =================
  function paint(g, c, o = {}) {
    const n = g.attributes.position.count, L = lin(c), col = new Float32Array(n * 3), r = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { col[i * 3] = L.r; col[i * 3 + 1] = L.g; col[i * 3 + 2] = L.b; r[i * 4] = o.r == null ? 0.6 : o.r; r[i * 4 + 1] = o.m || 0; r[i * 4 + 2] = o.e || 0; r[i * 4 + 3] = o.t == null ? 3 : o.t; }
    g.setAttribute("color", new T.BufferAttribute(col, 3)); g.setAttribute("rme", new T.BufferAttribute(r, 4)); return g;
  }
  R.paint = paint;
  // kotak sudut membulat, 3x3 petak per sisi
  function rboxGeo(w, h, d, b) {
    b = Math.min(b, w / 2.01, h / 2.01, d / 2.01);
    const g = new T.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, v = new V3(), c = new V3();
    const half = [w / 2, h / 2, d / 2];
    for (let i = 0; i < p.count; i++) {
      const a = [p.getX(i), p.getY(i), p.getZ(i)].map((x, k) => { const H = half[k]; return Math.abs(x) > H - 1e-4 ? x : Math.sign(x) * (H - b); });
      v.set(a[0], a[1], a[2]); c.set(clamp(v.x, -half[0] + b, half[0] - b), clamp(v.y, -half[1] + b, half[1] - b), clamp(v.z, -half[2] + b, half[2] - b));
      v.sub(c); if (v.lengthSq() < 1e-9) v.set(n.getX(i), n.getY(i), n.getZ(i)); v.normalize();
      n.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, c.x + v.x * b, c.y + v.y * b, c.z + v.z * b);
    }
    return g;
  }
  const rbC = new Map();
  R.rbox = (w, h, d, c, x = 0, y = 0, z = 0, o = {}) => {
    const k = [w, h, d, c, JSON.stringify(o)].join();
    if (!rbC.has(k)) rbC.set(k, paint(rboxGeo(w, h, d, o.b == null ? Math.min(0.06, Math.min(w, h, d) * 0.3) : o.b), c, o));
    const m = sh(new T.Mesh(rbC.get(k), o.glass ? GLASS : SOLID)); m.position.set(x, y, z); return m;
  };
  R.cyl = (r, h, c, x = 0, y = 0, z = 0, o = {}) => { const m = sh(new T.Mesh(paint(new T.CylinderGeometry(r, o.r2 || r, h, o.n || 24), c, o), SOLID)); m.position.set(x, y, z); return m; };
  // gabungkan semua mesh statis berbahan sama jadi satu gambar
  R.bake = (grp) => {
    grp.updateMatrixWorld(true); const inv = grp.matrixWorld.clone().invert(), sets = new Map(), rm = [];
    grp.traverse((m) => { if (m.isMesh && !m.userData.live && (m.material === SOLID || m.material === GLASS || m.material === DOUBLE)) { let p = m; while (p && p !== grp) { if (p.userData.live) return; p = p.parent; } if (!sets.has(m.material)) sets.set(m.material, []); sets.get(m.material).push(m); rm.push(m); } });
    sets.forEach((ms, mat) => {
      let nv = 0, ni = 0; ms.forEach((m) => { nv += m.geometry.attributes.position.count; ni += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count; });
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), Cc = new Float32Array(nv * 3), Rr = new Float32Array(nv * 4), I = new Uint32Array(ni), mx = new T.Matrix4(), nm = new T.Matrix3(), v = new V3(); let o = 0, k = 0;
      ms.forEach((m) => {
        const g = m.geometry, p = g.attributes.position, n = g.attributes.normal; mx.multiplyMatrices(inv, m.matrixWorld); nm.getNormalMatrix(mx);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mx); v.toArray(P, (o + i) * 3); v.fromBufferAttribute(n, i); if (n.normalized) v.multiplyScalar(1 / 127); v.applyMatrix3(nm).normalize().toArray(N, (o + i) * 3); }
        Cc.set(g.attributes.color.array, o * 3); Rr.set(g.attributes.rme.array, o * 4);
        if (g.index) for (let i = 0; i < g.index.count; i++) I[k++] = g.index.array[i] + o; else for (let i = 0; i < p.count; i++) I[k++] = i + o;
        o += p.count;
      });
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(P, 3)); g.setAttribute("normal", new T.BufferAttribute(N, 3)); g.setAttribute("color", new T.BufferAttribute(Cc, 3)); g.setAttribute("rme", new T.BufferAttribute(Rr, 4)); g.setIndex(new T.BufferAttribute(I, 1));
      const b = sh(new T.Mesh(g, mat), true, mat !== GLASS); b.userData.baked = true; grp.add(b);
    });
    rm.forEach((m) => m.parent.remove(m)); return grp;
  };
  R.canvasTex = (w, h, draw, o = {}) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; draw(cv.getContext("2d"), w, h); const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.anisotropy = 8; t.cv = cv; if (o.rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(o.rep, o.rep); } return t; };
  R.texMat = (map, o = {}) => new T.MeshStandardMaterial(Object.assign({ map, roughness: 0.7, metalness: 0 }, o));

  // ================= panggung =================
  R.init = (canvas, o = {}) => {
    const hemat = low();
    const r = new T.WebGLRenderer({ canvas, antialias: !hemat, powerPreference: "high-performance" });
    r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = o.exposure || 1.0;
    r.physicallyCorrectLights = false; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(o.fov || 30, 1, 1, 400);
    // cahaya studio kantor untuk pantulan
    const es = new T.Scene(), B = (w, h, d, x, y, z, c, e) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { c: { value: lin(c).multiplyScalar(e) } }, vertexShader: "void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);\n#include <encodings_fragment>\n}" })); m.position.set(x, y, z); es.add(m); };
    B(40, 24, 40, 0, 6, 0, 0x6d6a72, 0.55); B(39, 0.2, 39, 0, -5, 0, 0x7a5638, 0.5);
    B(10, 0.3, 4, -6, 16, 2, 0xfff2dd, 9); B(10, 0.3, 4, 7, 16, -5, 0xfff2dd, 9); B(0.3, 9, 14, 19, 7, 2, 0xcfe4ff, 5); B(9, 5, 0.3, -6, 5, -19, 0x8fb8ff, 1.6);
    const pm = new T.PMREMGenerator(r); scene.environment = pm.fromScene(es, 0.03).texture; pm.dispose();
    SOLID.envMapIntensity = DOUBLE.envMapIntensity = o.env || 0.55; GLASS.envMapIntensity = 1.2;
    const hemi = new T.HemisphereLight(0xdfe8ff, 0x8a6a4c, 0.32); scene.add(hemi);
    const sun = new T.DirectionalLight(0xfff0d8, 1.75); sun.position.set(...(o.sun || [11, 24, 13])); sun.castShadow = true;
    const S = o.area || 13; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 4, far: 60 }); sun.shadow.mapSize.setScalar(hemat ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3; scene.add(sun, sun.target);
    const rim = new T.DirectionalLight(0x86b4ff, 0.75); rim.position.set(-14, 10, -16); scene.add(rim);
    const st = { r, renderer: r, scene, cam, camera: cam, sun, rim, hemi, dpr: 1 };
    st.resize = () => { const w = innerWidth, h = innerHeight; if (!w || !h) return; st.dpr = Math.min(devicePixelRatio || 1, low() ? 1 : st.cap || 2); r.setPixelRatio(st.dpr); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    // turunkan ketajaman otomatis kalau perangkat kewalahan
    let acc = 0, cnt = 0; st.cap = 2;
    st.watch = (dt) => { if (document.hidden || dt > 0.2) return; acc += dt; cnt++; if (acc > 3) { const f = cnt / acc; if (f < 40 && st.cap > 1) { st.cap = Math.max(1, st.cap - 0.35); st.resize(); } acc = cnt = 0; } };
    st.resize(); return st;
  };

  // ================= kepala dari foto =================
  // letak mata kiri, mata kanan, dan mulut di foto wajah/ (persen lebar/tinggi; diukur otomatis oleh tools/wajah_ai.swift), gaya rambut, warna rambut, besar badan
  const FACE = {
    ali: [33.6, 46.3, 66.7, 46.2, 52.3, 76.4, "pendek", "#15110f", 1], anang: [32.8, 46.2, 66.2, 46.3, 51.5, 77.2, "poni", "#26262c", 1.02], ardi: [33.8, 46.0, 66.4, 46.1, 48.7, 73.5, "belah", "#17120f", 1],
    dani: [33.6, 46.0, 66.4, 46.1, 51.3, 77.0, "topi", "#2c2a2a", 0.98], fajar: [33.0, 46.1, 66.5, 46.0, 53.3, 75.1, "pendek", "#12141a", 1.14], heriw: [33.9, 46.4, 66.6, 46.2, 48.6, 78.7, "cepak", "#14161c", 0.92],
    hery: [33.5, 45.9, 66.7, 45.9, 50.9, 73.5, "pendek", "#121212", 1], irul: [33.3, 46.1, 66.6, 46.1, 51.7, 73.8, "pendek", "#1c1513", 0.95], josh: [33.5, 45.9, 66.5, 46.0, 52.0, 74.2, "belahkanan", "#1a1412", 1.1],
    lana: [33.8, 45.7, 66.5, 45.8, 52.3, 73.2, "cepak", "#1d1a1c", 1], monang: [33.2, 46.1, 66.2, 45.9, 53.7, 75.9, "jabrik", "#191512", 1.12], pakrt: [33.4, 46.3, 66.7, 46.2, 50.4, 77.3, "pendek", "#756e67", 1],
    paktas: [34.0, 46.0, 66.8, 45.9, 48.4, 74.9, "belah", "#b5b1ab", 1.02], sharil: [33.7, 45.9, 66.8, 45.9, 49.2, 73.0, "botak", "#1d1714", 1.04], sidik: [33.3, 45.9, 66.0, 46.0, 48.5, 76.2, "cepak", "#15171d", 0.96],
    topik: [32.9, 46.1, 66.4, 46.3, 54.3, 80.1, "gondrong", "#14120c", 0.94], wawan: [33.1, 46.0, 65.9, 46.3, 47.3, 75.6, "belah", "#1f1915", 1.05],
  };
  // bentuk badan per orang (varian MakeHuman: tools/manusia.py); yang lain "sedang"
  const BADAN = { fajar: "gemuk", monang: "gemuk", wawan: "gemuk", sharil: "gemuk", heriw: "kurus", ali: "kurus", sidik: "kurus", topik: "kurus", ardi: "kurus" };
  R.BADAN = BADAN;
  const faces = {}, cache = {};
  R.FACE = FACE; R.faceImg = faces;
  R.loadFaces = (crew) => Promise.all(crew.map((c) => (window.KA ? KA.image("wajah/" + c.id + ".jpg") : new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = "wajah/" + c.id + ".jpg"; })).then((i) => { if (i) faces[c.id] = i; })));
  const TW = 512, TH = 614, px = (x) => (x + 0.5) * TW, py = (y) => (0.5 - y / 1.2) * TH;
  function headSkin(c) {
    if (cache[c.id]) return cache[c.id];
    const L = FACE[c.id] || [32, 45, 66, 45, 49, 72, "pendek", "#1b1614", 1], img = faces[c.id];
    const cv = document.createElement("canvas"); cv.width = TW; cv.height = TH; const g = cv.getContext("2d", { willReadFrequently: true });
    const base = new T.Color(c.skin); let skin = [base.r * 255, base.g * 255, base.b * 255];
    if (img) {
      // muka "diluruskan": mata sejajar di y 0.03, mulut di y -0.3 (pas hidung & mulut kepala 3D), garis tengah hidung-bibir
      // ke x 0. Sisi kiri & kanan diregang terpisah (muka yang agak nengok jadi lurus), regangan dibatasi supaya tidak melar.
      const iw = img.width, ih = img.height, exL = L[0] * iw / 100, exR = L[2] * iw / 100, ey = (L[1] + L[3]) / 2 * ih / 100, mx = clamp(L[4] * iw / 100, lerp(exL, exR, 0.2), lerp(exL, exR, 0.8)), my = L[5] * ih / 100;
      const kv = 0.33 / Math.max(20, my - ey), hs = clamp(0.33 * 1.06 * (exR - exL) / Math.max(20, my - ey) / 2, 0.13, 0.19), lL = mx - exL, lR = exR - mx, RM = 1.6;
      const xn = lR * RM < lL ? hs * (lL - RM * lR) / (lL + RM * lR) : lL * RM < lR ? -hs * (lR - RM * lL) / (lR + RM * lL) : 0;
      g.fillStyle = c.skin; g.fillRect(0, 0, TW, TH); g.imageSmoothingQuality = "high";
      const dd = TH * kv / 1.2, ff = TH * (0.5 - 0.03 / 1.2) - ey * dd, cx = px(xn);
      [[(hs + xn) / lL, 0, cx], [(hs - xn) / lR, cx, TW]].forEach(([k, x0, x1]) => { const a = TW * k; g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0 + (x0 ? 0 : 1), TH); g.clip(); g.setTransform(a, 0, 0, dd, cx - mx * a, ff); g.drawImage(img, 0, 0); g.restore(); });
      g.setTransform(1, 0, 0, 1, 0, 0);
      try {
        const im = g.getImageData(0, 0, TW, TH), p = im.data; let r = 0, gg = 0, b = 0, n = 0;
        for (let y = Math.round(py(0)); y < py(-0.2); y += 2) for (let x = Math.round(px(-0.24)); x < px(0.24); x += 2) { const i = (y * TW + x) * 4, l = p[i] + p[i + 1] + p[i + 2]; if (l > 130) { r += p[i]; gg += p[i + 1]; b += p[i + 2]; n++; } }
        const me = [r / n, gg / n, b / n], ml = me[0] * 0.3 + me[1] * 0.59 + me[2] * 0.11, bl = skin[0] * 0.3 + skin[1] * 0.59 + skin[2] * 0.11, tl = lerp(ml, bl, 0.65) * 1.04;
        // warna kulit: rona foto dicampur rona data, supaya tidak keabu-abuan
        skin = skin.map((v, k) => lerp(me[k] * (tl / ml), v * (tl / bl), 0.55));
        const GX = 9, GY = 11, gl = new Float32Array(GX * GY), gw = new Float32Array(GX * GY), cr = me[0] / (me[0] + me[1] + me[2]), cb = me[2] / (me[0] + me[1] + me[2]);
        for (let y = 0; y < TH; y += 2) for (let x = 0; x < TW; x += 2) { const i = (y * TW + x) * 4, l = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11, X0 = x / TW - 0.5, Y0 = (0.5 - y / TH) * 1.2; if (Math.hypot(X0 / 0.36, (Y0 + 0.06) / 0.46) > 1 || l < 30) continue; const k = Math.min(GY - 1, (y / TH * GY) | 0) * GX + Math.min(GX - 1, (x / TW * GX) | 0); gl[k] += l; gw[k]++; }
        for (let k = 0; k < gl.length; k++) gl[k] = (gl[k] + ml * 12) / (gw[k] + 12);
        const samp = (u, v) => { u = clamp(u * GX - 0.5, 0, GX - 1.001); v = clamp(v * GY - 0.5, 0, GY - 1.001); const a = u | 0, e = v | 0, fu = u - a, fv = v - e, k = e * GX + a; return lerp(lerp(gl[k], gl[k + 1], fu), lerp(gl[k + GX], gl[k + GX + 1], fu), fv); };
        const W8 = new Float32Array(TW * TH), mm = [0, 0, 0]; let mw = 0;
        for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
          const i = (y * TW + x) * 4, X0 = x / TW - 0.5, Y0 = (0.5 - y / TH) * 1.2, rr = Math.hypot(X0 / 0.405, (Y0 + 0.05) / (Y0 > -0.05 ? 0.52 : 0.49)), sl = samp(x / TW, y / TH);
          const G = clamp(Math.pow(tl / sl, 0.78), 0.5, 2.3), sum = p[i] + p[i + 1] + p[i + 2] + 1, ch = Math.hypot(p[i] / sum - cr, p[i + 2] / sum - cb), li = (sum / 3) / sl;
          let w = 1 - sst(0.72, 1.0, rr); w *= 1 - sst(0.045, 0.1, ch) * sst(0.55, 0.8, rr); w *= 1 - sst(1.25, 1.6, li) * sst(0.6, 0.85, rr); if (Y0 < 0.1) w *= 1 - (1 - sst(0.3, 0.6, li)) * sst(0.62, 0.85, rr);
          W8[y * TW + x] = w; for (let k = 0; k < 3; k++) p[i + k] = clamp(p[i + k] * G, 0, 255);
          if (w > 0.5 && rr > 0.3 && li > 0.7) { mw++; for (let k = 0; k < 3; k++) mm[k] += p[i + k]; }
        }
        for (let i = 0, j = 0; j < W8.length; i += 4, j++) { for (let k = 0; k < 3; k++) { const gk = skin[k] / (mm[k] / mw); p[i + k] = clamp(lerp(skin[k], p[i + k] * gk, W8[j]), 0, 255); } p[i + 3] = 255; }
        g.putImageData(im, 0, 0);
      } catch (e) { /* dibuka tanpa server: pakai foto apa adanya */ }
    } else { g.fillStyle = c.skin; g.fillRect(0, 0, TW, TH); }
    const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    const mat = patch(new T.MeshStandardMaterial({ map: t, vertexColors: true })); mat.envMapIntensity = SOLID.envMapIntensity;
    return (cache[c.id] = { mat, cv, tex: t, skin: new T.Color(skin[0] / 255, skin[1] / 255, skin[2] / 255).getHex(), hair: L[6], hairC: L[7], size: L[8] });
  }
  // ================= luka di muka (makin parah makin banyak darah) =================
  // level 1 alis sobek, 2 mimisan, 3 bibir pecah + lebam, 4 darah dari pelipis. R.heal() mengembalikan muka bersih.
  function drip(g, x, y, len, w, seed) {
    let X = px(x), Y = py(y), r = seed;
    const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
    const steps = 14, dy = (py(y - len) - Y) / steps;
    w *= 2.3;
    for (const [col, k] of [["rgba(120,10,16,0.22)", 2.6], ["rgba(70,0,4,0.7)", 1.2], ["rgba(128,6,14,0.92)", 1], ["rgba(205,60,60,0.35)", 0.3]]) {
      g.strokeStyle = col; g.lineCap = "round"; let x0 = X, y0 = Y; r = seed;
      for (let i = 0; i < steps; i++) { const x1 = x0 + (rnd() - 0.5) * 3, y1 = y0 + dy * (0.8 + rnd() * 0.4); g.lineWidth = Math.max(0.6, w * k * (1 - i / steps * 0.55)); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); x0 = x1; y0 = y1; }
      g.fillStyle = col; g.beginPath(); g.ellipse(x0, y0 + 1, w * k * 0.75, w * k * 0.95, 0, 0, 7); g.fill();
    }
  }
  function blot(g, x, y, rx, ry, col) { const X = px(x), Y = py(y), gr = g.createRadialGradient(X, Y, 0, X, Y, Math.max(rx, ry)); gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.beginPath(); g.ellipse(X, Y, rx, ry, 0, 0, 7); g.fill(); }
  R.wound = (c, lv, side = 1) => {
    const H = headSkin(c); if (!H.cv) return; const g = H.cv.getContext("2d"); H.lv = H.lv || 0;
    if (!H.clean) H.clean = g.getImageData(0, 0, TW, TH);
    for (let l = H.lv + 1; l <= Math.min(4, lv); l++) {
      if (l === 1) { blot(g, side * 0.13, 0.13, 26, 14, "rgba(130,20,30,0.55)"); g.fillStyle = "rgba(55,0,4,0.95)"; g.beginPath(); g.ellipse(px(side * 0.125), py(0.133), 13, 3.2, -side * 0.15, 0, 7); g.fill(); g.fillStyle = "rgba(150,10,20,0.9)"; g.beginPath(); g.ellipse(px(side * 0.125), py(0.133), 9, 1.6, -side * 0.15, 0, 7); g.fill(); drip(g, side * 0.15, 0.12, 0.2, 3.2, 11); drip(g, side * 0.11, 0.125, 0.13, 2.2, 5); }
      if (l === 2) { drip(g, 0.022, -0.17, 0.2, 3.6, 3); drip(g, -0.022, -0.17, 0.26, 3.2, 8); }
      if (l === 3) { blot(g, -side * 0.15, 0.0, 34, 28, "rgba(80,30,90,0.4)"); blot(g, -side * 0.15, 0.0, 18, 15, "rgba(60,20,60,0.35)"); blot(g, side * 0.065, -0.3, 11, 8, "rgba(120,0,10,0.85)"); drip(g, side * 0.065, -0.31, 0.16, 2.6, 17); }
      if (l === 4) { drip(g, -side * 0.3, 0.2, 0.42, 4, 23); blot(g, -side * 0.28, 0.22, 12, 10, "rgba(100,0,10,0.7)"); }
    }
    H.lv = Math.max(H.lv, lv); H.tex.needsUpdate = true;
  };
  R.heal = (c) => { const H = cache[c.id]; if (!H || !H.clean) return; H.cv.getContext("2d").putImageData(H.clean, 0, 0); H.lv = 0; H.tex.needsUpdate = true; };
  // bercak darah di lantai: gumpalan tak beraturan + tetesan kecil, tekstur dibuat sekali
  R.splatTex = (() => { let L = null; return () => L || (L = [0, 1, 2, 3].map((k) => {
    const n = 128, cv = document.createElement("canvas"); cv.width = cv.height = n; const g = cv.getContext("2d"); let r = k * 77 + 13; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
    g.fillStyle = "#fff"; const blob = (x, y, rad) => { g.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * 6.283, rr = rad * (0.75 + 0.35 * rnd()); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); };
    const st = k === 3 ? 0.6 : 1; blob(64, 64, 22 * st); for (let i = 0; i < 5; i++) blob(64 + (rnd() - 0.5) * 30, 64 + (rnd() - 0.5) * 30, 10 * st * (0.6 + rnd()));
    for (let i = 0; i < 14 + k * 4; i++) { const a = rnd() * 6.283, d = 26 + rnd() * 34, s2 = 1 + rnd() * 3.5; g.beginPath(); g.ellipse(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, s2 * 1.6, s2, a, 0, 6.283); g.fill(); }
    if (k === 2) for (let i = 0; i < 4; i++) { g.lineWidth = 3 + rnd() * 3; g.strokeStyle = "#fff"; g.beginPath(); g.moveTo(64, 64); const a = rnd() * 6.283; g.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); g.stroke(); }
    const t = new T.CanvasTexture(cv); return t; })); })();
  R.headSkin = headSkin;
  const headGeo = (lo) => geo(lo ? "headlo" : "head", { skin: 0xffffff }), hairGeo = (c, lo) => { const h = headSkin(c); return h.hair === "topi" ? geo("hair_topi", { cap: 0x4a4642 }) : geo("hair_" + (hasRaw("hair_" + h.hair) ? h.hair : "pendek") + (lo ? "lo" : ""), { hair: h.hairC }); };
  R.head = (c, lo) => { const g = new T.Group(); g.add(sh(new T.Mesh(headGeo(lo), headSkin(c).mat)), sh(new T.Mesh(hairGeo(c, lo), SOLID))); if (c.id === "topik") g.add(sh(new T.Mesh(geo("kacamata"), SOLID))); return g; };

  // ================= rangka badan =================
  const HL = 0, HR = 1, SL = 2, SR = 3, HD = 4, EL = 5, AL = 6, ER = 7, AR = 8, KL = 9, FL = 10, KR = 11, FR = 12;
  const D = (R.DIM = { hip: 1.36, hx: 0.17, sx: 0.42, torso: 1.04, neck: 0.73, ua: 0.52, fa: 0.5, th: 0.665, sn: 0.66, ankle: 0.09 });
  const RAD = [0.19, 0.19, 0.17, 0.17, 0.43, 0.09, 0.1, 0.09, 0.1, 0.12, 0.09, 0.12, 0.09];
  const hyp = Math.hypot, LINK = [[HL, HR, 2 * D.hx, 1], [SL, SR, 2 * D.sx, 1], [HL, SL, hyp(D.sx - D.hx, D.torso), 1], [HR, SR, hyp(D.sx - D.hx, D.torso), 1], [HL, SR, hyp(D.sx + D.hx, D.torso), 1], [HR, SL, hyp(D.sx + D.hx, D.torso), 1],
    [SL, HD, hyp(D.sx, D.neck), 0.6], [SR, HD, hyp(D.sx, D.neck), 0.6], [HL, HD, hyp(D.hx, D.torso + D.neck), 0.25], [HR, HD, hyp(D.hx, D.torso + D.neck), 0.25],
    [SL, EL, D.ua, 1], [EL, AL, D.fa, 1], [SR, ER, D.ua, 1], [ER, AR, D.fa, 1], [HL, KL, D.th, 1], [KL, FL, D.sn, 1], [HR, KR, D.th, 1], [KR, FR, D.sn, 1]];
  const MINL = [[SL, AL, 0.34], [SR, AR, 0.34], [HL, FL, 0.5], [HR, FR, 0.5], [KL, KR, 0.24], [FL, FR, 0.2], [HD, AL, 0.5], [HD, AR, 0.5], [HL, AL, 0.3], [HR, AR, 0.3], [HL, EL, 0.3], [HR, ER, 0.3], [SL, KL, 0.5], [SR, KR, 0.5]];
  const v1 = new V3(), v2 = new V3(), v3 = new V3(), v4 = new V3(), v5 = new V3(), m4 = new T.Matrix4(), q1 = new Q4(), q2 = new Q4(), e1 = new T.Euler();
  const basis = (x, y, z, q) => q.setFromRotationMatrix(m4.makeBasis(x, y, z));
  // dua tulang: cari sendi di antara a dan b (b digeser kalau terlalu jauh), arah tekuk = pole
  function ik(a, b, l1, l2, pole, outJ) {
    v1.subVectors(b, a); let d = v1.length(); const mx = (l1 + l2) * 0.9985; if (d > mx) { v1.multiplyScalar(mx / d); b.copy(a).add(v1); d = mx; } if (d < 0.12) { d = 0.12; if (v1.lengthSq() < 1e-6) v1.set(0, 0, 1); v1.setLength(d); b.copy(a).add(v1); }
    v1.multiplyScalar(1 / d); const x = clamp((l1 * l1 - l2 * l2 + d * d) / (2 * d), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    v2.copy(pole).addScaledVector(v1, -pole.dot(v1)); if (v2.lengthSq() < 1e-6) v2.set(0.01, 0, 1).addScaledVector(v1, -v1.z); v2.normalize();
    outJ.copy(a).addScaledVector(v1, x).addScaledVector(v2, h);
  }
  // pose dasar: angka-angka yang dihaluskan tiap frame. lokal badan: +z depan, +y atas
  const POSE0 = () => ({ px: 0, py: 0, pz: 0, pp: 0, pyw: 0, pr: 0, cp: 0, cy: 0, cr: 0, hp: 0, hy: 0, hr: 0, h0x: -0.3, h0y: 2.5, h0z: 0.7, h1x: 0.3, h1y: 2.45, h1z: 0.6, f0x: -0.24, f0y: 0, f0z: 0.28, f1x: 0.24, f1y: 0, f1z: -0.25, t0: 0, t1: 0, e0: 0.2, e1: 0.2, elb: -0.75 });
  R.POSE0 = POSE0;
  // klip gerakan dari anim.js (Quaternius UAL, CC0): isi angka pose q pada waktu t (detik), dicampur dengan bobot w
  R.clipLen = (name) => { const A = window.KA_ANIM, c = A && A.clips[name]; return c ? (c.n - 1) / A.fps : 0; };
  R.clip = (name, t, q, w = 1, loop = false, only, add = false) => {
    const A = window.KA_ANIM, c = A && A.clips[name]; if (!c || w <= 0) return false;
    const K = A.keys.length; let f = t * A.fps; f = loop ? ((f % (c.n - 1)) + (c.n - 1)) % (c.n - 1) : Math.max(0, Math.min(c.n - 1, f));
    const i = Math.floor(f), j = Math.min(c.n - 1, i + 1), u = f - i, d = c.d;
    for (let k = 0; k < K; k++) { const key = A.keys[k]; if (only && !only.test(key)) continue; const v = d[i * K + k] + (d[j * K + k] - d[i * K + k]) * u; q[key] += add ? (v - d[k]) * w : (v - q[key]) * w; }
    return true;
  };
  R.person = (c, o = {}) => {
    const H = headSkin(c), g = new T.Group(), k = o.size || H.size, tint = { shirt: o.shirt != null ? o.shirt : c.shirt, team: o.team != null ? o.team : 0x2b3350, skin: H.skin, glove: o.glove != null ? o.glove : H.skin, pants: o.pants != null ? o.pants : 0x23262f, shoe: o.shoe != null ? o.shoe : 0x2b2d33 };
    const bd = o.badan || BADAN[c.id], kn = bd && hasRaw("kulit_" + bd) ? "kulit_" + bd : "kulit", skin = hasRaw(kn);
    // badan utuh (skinned): potongan dada/pinggul/lengan/kaki jadi tulang tak terlihat, yang tampil satu kain utuh
    const M = (n) => { if (skin && n !== "farm" && n !== "shoe") { const b = new T.Object3D(); b.matrixAutoUpdate = false; return b; } const m = sh(new T.Mesh(geo(n === "farm" || n === "shoe" || !bd || !hasRaw(n + "_" + bd) ? n : n + "_" + bd, tint), SOLID2)); m.matrixAutoUpdate = false; g.add(m); return m; };
    const P = { pelvis: M("pelvis"), chest: M("chest"), ua: [M("uarm"), M("uarm")], fa: [M("farm"), M("farm")], th: [M("thigh"), M("thigh")], sn: [M("shin"), M("shin")], sh: [M("shoe"), M("shoe")] };
    let bones = null;
    if (skin) {
      const RR = rawOf(kn).R, names = ["pelvis", "chest", "ua0", "ua1", "th0", "th1", "sn0", "sn1"];
      bones = names.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = false; return b; });
      const inv = names.map((k) => { const r = RR[k]; return new T.Matrix4().makeBasis(new V3(r[0], r[1], r[2]), new V3(r[3], r[4], r[5]), new V3(r[6], r[7], r[8])).setPosition(r[9], r[10], r[11]).invert(); });
      const sm = sh(new T.SkinnedMesh(geo(kn, tint), SKINM)); sm.bindMode = "detached"; sm.bind(new T.Skeleton(bones, inv), new T.Matrix4()); sm.frustumCulled = false; sm.matrixAutoUpdate = false; g.add(sm);
      bones.src = [P.pelvis, P.chest, P.ua[0], P.ua[1], P.th[0], P.th[1], P.sn[0], P.sn[1]];
    }
    const hs = (o.hs || 1) * (window.KA && KA.big && KA.big() ? 1.6 : 1), head = R.head(c); head.matrixAutoUpdate = false; g.add(head);
    const B = { g, c, P, bones, head, hs, k, tint, skin: H.skin, pose: POSE0(), pts: [], prev: [], rq: { p: new Q4(), c: new Q4(), h: new Q4(), f: [new Q4(), new Q4()] }, rag: false, blend: 0, snap: null, pins: [], still: 0, pos: new V3(), yaw: 0, sp: { hp: 0, hy: 0, hr: 0, vp: 0, vy: 0, vr: 0, cp: 0, cy: 0, cr: 0, wp: 0, wy: 0, wr: 0, dz: 0, wz: 0 }, flop: 0 };
    for (let i = 0; i < 13; i++) { B.pts.push(new V3()); B.prev.push(new V3()); }
    B.loc = (x, y, z, out) => { const s = Math.sin(B.yaw), cc = Math.cos(B.yaw); return out.set(B.pos.x + x * cc + z * s, B.pos.y + y, B.pos.z - x * s + z * cc); };
    return B;
  };
  // hentakan kena pukul: pegas kecil di leher & punggung
  R.jolt = (B, dir, power, up = 0, twist = 0) => { const s = B.sp, a = Math.atan2(dir.x, dir.z) - B.yaw, f = Math.cos(a) * power, l = Math.sin(a) * power; s.vp += f * 9 - up * 13; s.vr -= l * 8; s.vy += twist * 12 + l * 3; s.wp += f * 4.5 - up * 3; s.wr -= l * 3.5; s.wy += twist * 4; s.wz += 0; };
  const spring = (s, x, v, k, d, dt) => { s[v] += (-k * s[x] - d * s[v]) * dt; s[x] = clamp(s[x] + s[v] * dt, -1.1, 1.1); };
  const yA = new V3(0, 1, 0), qi = new Q4(), L0 = new V3();
  // hitung titik-titik badan dari pose
  function solve(B, out, rq) {
    const p = B.pose, s = B.sp, yq = q1.setFromAxisAngle(yA, B.yaw), a = new V3();
    rq.p.copy(yq).multiply(q2.setFromEuler(e1.set(p.pp, p.pyw, p.pr, "YXZ")));
    rq.c.copy(yq).multiply(q2.setFromEuler(e1.set(p.pp + p.cp + s.cp, p.pyw + p.cy + s.cy, p.pr + p.cr + s.cr, "YXZ")));
    rq.h.copy(yq).multiply(q2.setFromEuler(e1.set(p.hp + s.hp + (p.pp + p.cp) * 0.55 + s.cp, p.hy + s.hy + s.cy, p.hr + s.hr + (p.pr + p.cr) * 0.5 + s.cr, "YXZ")));
    const hip = B.loc(p.px, D.hip + p.py, p.pz, new V3()), waist = hip.clone().add(a.set(0, 0.3, 0).applyQuaternion(rq.p)), sho = waist.clone().add(a.set(0, D.torso - 0.3, 0).applyQuaternion(rq.c));
    out[HL].copy(hip).add(a.set(-D.hx, 0, 0).applyQuaternion(rq.p)); out[HR].copy(hip).add(a.set(D.hx, 0, 0).applyQuaternion(rq.p));
    out[SL].copy(sho).add(a.set(-D.sx, 0, 0).applyQuaternion(rq.c)); out[SR].copy(sho).add(a.set(D.sx, 0, 0).applyQuaternion(rq.c));
    out[HD].copy(sho).add(a.set(0, 0.16, 0.0).applyQuaternion(rq.c)).add(a.set(0, D.neck - 0.16, 0.03).applyQuaternion(rq.h));
    const pole = new V3();
    for (let i = 0; i < 2; i++) {
      const A = out[i ? AR : AL], F = out[i ? FR : FL], sd = i ? 1 : -1;
      B.loc(p["h" + i + "x"], p["h" + i + "y"], p["h" + i + "z"], A); if (B.hwK && B.hwK[i] > 1e-3) A.lerp(B.hwL[i], B.hwK[i]);
      if (!B.handW || !B.handW[i]) { // tangan jangan masuk badan / kepala
        qi.copy(rq.c).invert(); L0.copy(A).sub(waist).applyQuaternion(qi);
        if (L0.y > -0.25 && L0.y < D.torso - 0.25) { const e = (L0.x / 0.4) ** 2 + (L0.z / 0.27) ** 2; if (e < 1) { if (Math.abs(L0.z) < 1e-3) L0.z = 0.01; const r = Math.sqrt(e) || 1e-3; L0.x /= r; L0.z /= r; A.copy(L0.applyQuaternion(rq.c)).add(waist); } }
        const r = 0.36 * B.hs, dh = A.distanceTo(out[HD]); if (dh < r) A.sub(out[HD]).multiplyScalar(r / (dh || 1e-4)).add(out[HD]);
      }
      pole.set(sd * 0.75, p.elb, -0.25).applyQuaternion(rq.c); ik(out[i ? SR : SL], A, D.ua, D.fa, pole, out[i ? ER : EL]);
      B.loc(p["f" + i + "x"], D.ankle + p["f" + i + "y"], p["f" + i + "z"], F);
      pole.set(sd * p["e" + i], 0.05, 1).applyQuaternion(q2.copy(yq)); ik(out[i ? HR : HL], F, D.th, D.sn, pole, out[i ? KR : KL]);
      rq.f[i].copy(yq).multiply(q2.setFromEuler(e1.set(p["t" + i], sd * 0.18 + p.pyw * 0.4, 0, "YXZ")));
    }
  }
  // orientasi dari titik (saat ragdoll)
  function ragQ(B, rq) {
    const p = B.pts, x = new V3(), y = new V3(), z = new V3(), mh = v4.addVectors(p[HL], p[HR]).multiplyScalar(0.5).clone(), ms = v5.addVectors(p[SL], p[SR]).multiplyScalar(0.5).clone();
    const fr = (a, b, q) => { x.subVectors(b, a).normalize(); y.subVectors(ms, mh); z.crossVectors(x, y).normalize(); y.crossVectors(z, x); basis(x, y, z, q); };
    fr(p[HL], p[HR], rq.p); fr(p[SL], p[SR], rq.c);
    const fw = new V3(0, 0, 1).applyQuaternion(rq.c); y.subVectors(p[HD], ms).normalize(); z.copy(fw).addScaledVector(y, -fw.dot(y)).normalize(); x.crossVectors(y, z); basis(x, y, z, rq.h);
    for (let i = 0; i < 2; i++) { y.subVectors(p[i ? KR : KL], p[i ? FR : FL]).normalize(); z.set(0, 0, 1).applyQuaternion(rq.p); z.addScaledVector(y, -z.dot(y)).normalize(); z.addScaledVector(y, -0.45).normalize(); x.crossVectors(y, z).normalize(); y.crossVectors(z, x); basis(x, y, z, rq.f[i]); }
  }
  R.ragOn = (B, vel, spinAxis, spin) => {
    if (!B.rag) { B.rag = true; for (let i = 0; i < 13; i++) { v1.subVectors(B.pts[i], B.prev[i]); const l = v1.length(); if (l > 0.15) v1.multiplyScalar(0.15 / l); B.prev[i].copy(B.pts[i]).sub(v1); } } // bawa laju badan sebelum jatuh
    B.still = 0; B.flop = 0; B.pins.length = 0; const dt = 1 / 60, c = v3.addVectors(B.pts[HL], B.pts[SR]).multiplyScalar(0.5).clone();
    if (vel || spin) for (let i = 0; i < 13; i++) { v1.set(0, 0, 0); if (vel) v1.copy(vel); if (spin) v1.add(v2.subVectors(B.pts[i], c).cross(spinAxis).multiplyScalar(-spin)); B.prev[i].addScaledVector(v1, -dt); }
  };
  R.kick = (B, i, vel) => { if (B.rag) B.prev[i].addScaledVector(vel, -1 / 60); };
  R.ragOff = (B, sec = 0.55) => { if (!B.rag) return; B.rag = false; B.snap = { p: B.pts.map((v) => v.clone()), q: { p: B.rq.p.clone(), c: B.rq.c.clone(), h: B.rq.h.clone(), f: [B.rq.f[0].clone(), B.rq.f[1].clone()] }, t: 0, T: sec }; B.pins.length = 0; };
  // dt tetap 1/60. ground(x,z) → tinggi lantai; wall(p,i) boleh menggeser titik
  R.ragStep = (B, ground, wall, g = 20) => {
    const p = B.pts, q = B.prev, dt = 1 / 60; let mv = 0;
    for (let i = 0; i < 13; i++) { v1.subVectors(p[i], q[i]).multiplyScalar(0.985); const l = v1.length(); if (l > 0.6) v1.multiplyScalar(0.6 / l); mv += l; q[i].copy(p[i]); p[i].add(v1); p[i].y -= g * dt * dt; }
    for (let it = 0; it < 9; it++) {
      for (const [a, b, L, w] of LINK) { v1.subVectors(p[b], p[a]); const d = v1.length() || 1e-4; v1.multiplyScalar((d - L) / d * 0.5 * w); p[a].add(v1); p[b].sub(v1); }
      for (const [a, b, L] of MINL) { v1.subVectors(p[b], p[a]); const d = v1.length() || 1e-4; if (d < L) { v1.multiplyScalar((d - L) / d * 0.5); p[a].add(v1); p[b].sub(v1); } }
      for (const n of B.pins) { v1.subVectors(n.t, p[n.i]).multiplyScalar(n.w || 1); p[n.i].add(v1); }
      for (let i = 0; i < 13; i++) { if (wall) wall(p[i], i, B); const f = ground(p[i].x, p[i].z) + RAD[i] * (i === HD ? B.hs : 1); if (p[i].y < f) { const imp = (q[i].y - p[i].y) * 60; if (it === 0 && imp > B.flop) B.flop = imp; p[i].y = f; q[i].x = lerp(q[i].x, p[i].x, 0.5); q[i].z = lerp(q[i].z, p[i].z, 0.5); if (it === 8) q[i].y = p[i].y + (p[i].y - q[i].y) * 0.25; } }
    }
    // lutut tidak boleh menekuk ke depan
    ragQ(B, B.rq); const fw = v3.set(0, 0, 1).applyQuaternion(B.rq.p);
    for (let i = 0; i < 2; i++) { const K = p[i ? KR : KL]; v1.addVectors(p[i ? HR : HL], p[i ? FR : FL]).multiplyScalar(0.5).sub(K).negate(); const b = v1.dot(fw); if (b < 0.03) K.addScaledVector(fw, (0.03 - b) * 0.35); }
    B.still = mv / 13 < 0.006 ? B.still + dt : 0;
  };
  const X = new V3(), Y = new V3(), Z = new V3(), O = new T.Matrix4(), sc = new V3();
  function bone(m, a, b, front, w, flip) { Y.subVectors(b, a); const l = Y.length() || 1e-4; Y.multiplyScalar(1 / l); Z.copy(front).addScaledVector(Y, -front.dot(Y)); if (Z.lengthSq() < 1e-5) Z.set(0.3, 0.1, 1).addScaledVector(Y, -Y.z); Z.normalize(); X.crossVectors(Y, Z); O.makeBasis(X, Y, Z); O.scale(sc.set(w * (flip ? -1 : 1), 1, w)); O.setPosition(a); m.matrix.copy(O); m.matrixWorldNeedsUpdate = true; }
  const at = (m, pos, q, s) => { O.compose(pos, q, s); m.matrix.copy(O); m.matrixWorldNeedsUpdate = true; };
  // taruh semua potongan badan sesuai titik
  R.draw = (B, dt) => {
    const s = B.sp; let pts = B.pts, rq = B.rq;
    if (!B.rag) {
      const n = Math.max(1, Math.ceil(dt * 120)); for (let i = 0; i < n; i++) { const d = dt / n; spring(s, "hp", "vp", 260, 16, d); spring(s, "hy", "vy", 260, 16, d); spring(s, "hr", "vr", 260, 16, d); spring(s, "cp", "wp", 150, 15, d); spring(s, "cy", "wy", 150, 15, d); spring(s, "cr", "wr", 150, 15, d); }
      { // tangan pegang benda: masuk & lepas pelan
        const hk = B.hwK || (B.hwK = [0, 0]), hl = B.hwL || (B.hwL = [new V3(), new V3()]), kk = 1 - Math.exp(-14 * dt);
        for (let i = 0; i < 2; i++) { const on = B.handW && B.handW[i]; if (on) { if (hk[i] < 1e-3) hl[i].copy(on); else hl[i].lerp(on, Math.min(1, kk * 3)); } hk[i] += ((on ? 1 : 0) - hk[i]) * kk; }
      }
      for (let i = 0; i < 13; i++) B.prev[i].copy(pts[i]);
      solve(B, pts, rq);
      if (B.snap) {
        const S = B.snap; S.t += dt; const k = sst(0, 1, S.t / S.T); if (k >= 1) B.snap = null; else {
          for (let i = 0; i < 13; i++) { pts[i].lerpVectors(S.p[i], pts[i], k); }
          for (let it = 0; it < 4; it++) for (const [a, b, L] of LINK) { v1.subVectors(pts[b], pts[a]); const d = v1.length() || 1e-4; v1.multiplyScalar((d - L) / d * 0.5); pts[a].add(v1); pts[b].sub(v1); }
          for (const n of ["p", "c", "h"]) { q1.copy(S.q[n]).slerp(rq[n], k); rq[n].copy(q1); } for (let i = 0; i < 2; i++) { q1.copy(S.q.f[i]).slerp(rq.f[i], k); rq.f[i].copy(q1); }
        }
      }
    }
    const P = B.P, k = B.k, mh = v4.addVectors(pts[HL], pts[HR]).multiplyScalar(0.5), ms = v5.addVectors(pts[SL], pts[SR]).multiplyScalar(0.5);
    at(P.pelvis, mh, rq.p, sc.set(k, 1, k * k)); at(P.chest, ms, rq.c, sc.set(lerp(1, k, 0.7), 1, k * k)); at(B.head, pts[HD], rq.h, sc.setScalar(B.hs));
    const fw = v3, K = v2, lw = lerp(1, k, 0.6);
    for (let i = 0; i < 2; i++) {
      const S0 = pts[i ? SR : SL], E = pts[i ? ER : EL], A = pts[i ? AR : AL], H0 = pts[i ? HR : HL], N = pts[i ? KR : KL], F = pts[i ? FR : FL];
      fw.set(0, 0, 1).applyQuaternion(rq.c); K.addVectors(S0, A).multiplyScalar(0.5).sub(E).addScaledVector(fw, 0.12); bone(P.ua[i], S0, E, K, lw, !i && !B.bones); K.addVectors(S0, A).multiplyScalar(0.5).sub(E).negate(); fw.set(i ? -0.3 : 0.3, 0.6, 0.4).applyQuaternion(rq.c).multiplyScalar(0.25); K.negate().add(fw); bone(P.fa[i], E, A, K, lw, i);
      fw.set(0, 0, 1).applyQuaternion(rq.p); K.addVectors(H0, F).multiplyScalar(-0.5).add(N).addScaledVector(fw, 0.15); X.copy(K); bone(P.th[i], N, H0, K, 1); fix(P.th[i], H0, N, K, lw, !i && !B.bones); fix(P.sn[i], N, F, K, lw, !i && !B.bones);
      at(P.sh[i], F, rq.f[i], sc.setScalar(1));
    }
    if (B.bones) B.bones.forEach((b, i) => b.matrixWorld.copy(B.bones.src[i].matrix));
  };
  function fix(m, a, b, front, w, flip) { // tulang kaki: model memanjang ke +Y dari pangkal
    Y.subVectors(b, a).normalize(); Z.copy(front).addScaledVector(Y, -front.dot(Y)).normalize(); X.crossVectors(Y, Z); O.makeBasis(X, Y, Z); O.scale(sc.set(w * (flip ? -1 : 1), 1, w)); O.setPosition(a); m.matrix.copy(O); m.matrixWorldNeedsUpdate = true;
  }
  R.ID = { HL, HR, SL, SR, HD, EL, AL, ER, AR, KL, FL, KR, FR };

  // ================= benda keras (kotak jatuh, mental, guling) =================
  R.Bodies = class {
    constructor(world, ground) { this.w = world; this.g = ground; this.l = []; this.onHit = null; this.wall = null; }
    add(mesh, o = {}) {
      const bb = new T.Box3(); mesh.updateMatrixWorld(true); mesh.traverse((m) => { if (m.isMesh) { const b = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox); bb.union(b); } });
      const h = bb.getSize(new V3()).multiplyScalar(0.5 * mesh.scale.x), c = bb.getCenter(new V3()).multiplyScalar(mesh.scale.x);
      const b = { mesh, h, c, p: new V3(), q: mesh.quaternion.clone(), v: new V3(), w: new V3(), m: o.mass || 1, life: o.life || 1e9, t: 0, sleep: 0, e: o.e == null ? 0.32 : o.e, o };
      b.I = new V3((h.y * h.y + h.z * h.z) / 3, (h.x * h.x + h.z * h.z) / 3, (h.x * h.x + h.y * h.y) / 3).max(v1.setScalar(0.012));
      b.p.copy(mesh.position).add(v1.copy(c).applyQuaternion(b.q)); if (o.v) b.v.copy(o.v); if (o.w) b.w.copy(o.w);
      this.w.add(mesh); this.l.push(b); if (this.l.length > 60) { const d = this.l.find((x) => x.o.junk); if (d) this.remove(d); } return b;
    }
    remove(b) { const i = this.l.indexOf(b); if (i >= 0) this.l.splice(i, 1); if (b.mesh.parent) b.mesh.parent.remove(b.mesh); }
    step(dt) {
      const r = new V3(), vel = new V3(), n = new V3(0, 1, 0), rn = new V3(), im = new V3(), qi = new Q4(), Ii = (b, v, out) => { qi.copy(b.q).invert(); out.copy(v).applyQuaternion(qi); out.set(out.x / b.I.x, out.y / b.I.y, out.z / b.I.z).applyQuaternion(b.q); return out; }, tmp = new V3(), tmp2 = new V3();
      for (const b of this.l.slice()) {
        b.t += dt; if (b.t > b.life) { b.mesh.scale.multiplyScalar(0.86); if (b.t > b.life + 0.35) { this.remove(b); continue; } }
        if (b.sleep > 0.35) continue;
        b.v.y -= 20 * dt; b.p.addScaledVector(b.v, dt); const wl = b.w.length(); if (wl > 1e-5) { if (wl > 22) b.w.multiplyScalar(22 / wl); b.q.premultiply(q1.setFromAxisAngle(tmp.copy(b.w).multiplyScalar(1 / wl), Math.min(wl, 22) * dt)).normalize(); }
        const G = this.g(b.p.x, b.p.z); let pen = 0, hits = 0;
        if (b.p.y - b.h.length() < G) for (let k = 0; k < 8; k++) {
          r.set(k & 1 ? b.h.x : -b.h.x, k & 2 ? b.h.y : -b.h.y, k & 4 ? b.h.z : -b.h.z).applyQuaternion(b.q); const d = G - (b.p.y + r.y); if (d <= 0) continue; pen = Math.max(pen, d); hits++;
          vel.crossVectors(b.w, r).add(b.v); const vn = vel.y; if (vn < 0) {
            rn.crossVectors(r, n); Ii(b, rn, tmp); const kn = 1 + tmp2.crossVectors(tmp, r).y; const j = -(1 + (vn < -1.2 ? b.e : 0)) * vn / kn * 0.6; if (-vn > 2.2 && this.onHit) this.onHit(b, -vn);
            im.set(0, j, 0); const vt = hyp(vel.x, vel.z); if (vt > 1e-3) { const ft = Math.min(0.55 * j, vt * 0.35); im.x = -vel.x / vt * ft; im.z = -vel.z / vt * ft; }
            b.v.add(im); rn.crossVectors(r, im); b.w.add(Ii(b, rn, tmp));
          }
        }
        if (pen > 0) { b.p.y += pen * 0.75; b.w.multiplyScalar(1 - 1.8 * dt * hits); b.v.x *= 1 - dt * hits * 0.8; b.v.z *= 1 - dt * hits * 0.8; }
        if (this.wall) this.wall(b);
        b.sleep = hits >= 3 && b.v.lengthSq() < 0.12 && b.w.lengthSq() < 0.25 ? b.sleep + dt : 0;
        b.mesh.quaternion.copy(b.q); b.mesh.position.copy(b.p).sub(v1.copy(b.c).applyQuaternion(b.q));
      }
    }
    clear() { this.l.slice().forEach((b) => this.remove(b)); }
  };

  // ================= serpihan kecil =================
  const plain = (c, o) => patch(new T.MeshStandardMaterial(Object.assign({ vertexColors: true, color: c }, o || {})));
  const wrapBox = (w, h, d, c, o) => paint(new T.BoxGeometry(w, h, d), c, o);
  R.Bits = class {
    constructor(world, ground) {
      const hemat = low() ? 0.5 : 1; this.g = ground; this.k = {}; const ad = (n, g, m, max, o) => { max = Math.round(max * hemat); const im = new T.InstancedMesh(g, m, max); im.frustumCulled = false; im.castShadow = !!o.cast; im.receiveShadow = !!o.cast; im.instanceMatrix.setUsage(T.DynamicDrawUsage); const z = new T.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < max; i++) { im.setMatrixAt(i, z); im.setColorAt(i, new T.Color(1, 1, 1)); } world.add(im); this.k[n] = { im, o, i: 0, max, a: Array.from({ length: max }, () => ({ life: 0, p: new V3(), v: new V3(), q: new Q4(), ax: new V3(), w: 0, s: new V3(1, 1, 1) })) }; };
      ad("tuts", geo("keycap", { tint: 0xe6e4dc }), SOLID, 130, { g: 20, e: 0.42, rest: 0.03, cast: true });
      ad("kaca", geo("shard"), GLASS, 110, { g: 20, e: 0.3, rest: 0.015, cast: false });
      ad("kertas", wrapBox(0.42, 0.004, 0.58, 0xfbfaf4, { r: 0.9 }), SOLID, 60, { g: 2.6, e: 0, rest: 0.012, drag: 1.6, flut: 1, cast: true });
      ad("serpih", wrapBox(0.1, 0.04, 0.16, 0xffffff, { r: 0.6 }), SOLID, 150, { g: 20, e: 0.35, rest: 0.03, cast: true });
      ad("konfeti", wrapBox(0.12, 0.006, 0.18, 0xffffff, { r: 0.5 }), SOLID, 220, { g: 3.2, e: 0, rest: 0.015, drag: 1.2, flut: 1 });
      ad("air", paint(new T.SphereGeometry(0.06, 8, 6), 0xbfe4ff, { r: 0.05, t: 0 }), GLASS, 170, { g: 18, e: 0, die: 1, rest: 0.02 });
      ad("darah", paint(new T.SphereGeometry(0.035, 8, 6), 0x6e0510, { r: 0.08, t: 0 }), SOLID, 160, { g: 18, e: 0, die: 1, rest: 0.02 });
      ad("percik", wrapBox(0.025, 0.025, 0.22, 0xffc65a, { r: 0.5, e: 9, t: 0 }), SOLID, 110, { g: 11, e: 0.5, rest: 0.02, along: 1 });
      ad("debu", paint(new T.IcosahedronGeometry(0.16, 1), 0xe8dfce, { r: 1, t: 0 }), patch(new T.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false })), 70, { g: -0.5, e: 0, rest: 0.05, drag: 3.2, grow: 1 });
      this.onDie = null;
    }
    put(n, x, y, z, cnt, o = {}) {
      const K = this.k[n], cl = new T.Color();
      for (let i = 0; i < cnt; i++) {
        const j = K.i++ % K.max, b = K.a[j], sp = o.speed || 4, d = o.dir; b.p.set(x + rand(-1, 1) * (o.r || 0.2), y + rand(-1, 1) * (o.ry == null ? o.r || 0.2 : o.ry), z + rand(-1, 1) * (o.r || 0.2));
        b.v.set(rand(-1, 1), rand(-0.2, 1) * (o.up || 1), rand(-1, 1)).multiplyScalar(sp); if (d) b.v.addScaledVector(d, rand(0.3, 1.2) * (o.push || 4));
        b.ax.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); b.w = rand(4, 18); b.q.setFromAxisAngle(b.ax, rand(0, TAU)); const s = (o.size || 1) * rand(0.6, 1.35); b.s.set(s, s, s); if (o.len) b.s.z *= rand(0.6, o.len); b.life = b.T = (o.life || 3) * rand(0.7, 1.3); b.rest = false;
        const c = Array.isArray(o.color) ? o.color[(Math.random() * o.color.length) | 0] : o.color; K.im.setColorAt(j, c == null ? cl.set(0xffffff) : lin(c));
      }
      if (K.im.instanceColor) K.im.instanceColor.needsUpdate = true;
    }
    step(dt) {
      const q = new Q4(), f = new V3(0, 0, 1), s = new V3();
      for (const n in this.k) {
        const K = this.k[n], o = K.o; let any = false;
        for (let i = 0; i < K.max; i++) {
          const b = K.a[i]; if (b.life <= 0) continue; any = true; b.life -= dt;
          if (!b.rest) {
            b.v.y -= o.g * dt; if (o.drag) b.v.multiplyScalar(Math.max(0, 1 - o.drag * dt)); if (o.flut) { const t = b.life * 5 + i; b.v.x += Math.sin(t) * 5 * dt; b.v.z += Math.cos(t * 0.8) * 5 * dt; }
            b.p.addScaledVector(b.v, dt); b.q.premultiply(q.setFromAxisAngle(b.ax, b.w * dt)); const G = this.g(b.p.x, b.p.z) + o.rest;
            if (b.p.y < G && b.v.y < 0) { if (o.die) { if (this.onDie) this.onDie(n, b); b.life = 0; } else { b.p.y = G; b.v.y *= -o.e; b.v.x *= 0.6; b.v.z *= 0.6; b.w *= 0.5; if (Math.abs(b.v.y) < 0.7) { b.rest = true; e1.setFromQuaternion(b.q, "YXZ"); b.q.setFromEuler(e1.set(0, e1.y, 0)); } } }
          }
          const k = Math.min(1, b.life / 0.3); if (o.grow) s.copy(b.s).multiplyScalar((1 + (1 - b.life / b.T) * 3.2) * k); else s.copy(b.s).multiplyScalar(k);
          if (o.along && b.v.lengthSq() > 0.05) { v1.copy(b.v).normalize(); b.q.setFromUnitVectors(f, v1); }
          K.im.setMatrixAt(i, m4.compose(b.p, b.q, s)); if (b.life <= 0) K.im.setMatrixAt(i, m4.makeScale(0, 0, 0));
        }
        K.im.visible = any || K.was; K.was = any; if (any || K.im.visible) K.im.instanceMatrix.needsUpdate = true;
      }
    }
    clear() { for (const n in this.k) { this.k[n].a.forEach((b, i) => { b.life = 0; this.k[n].im.setMatrixAt(i, m4.makeScale(0, 0, 0)); }); this.k[n].im.instanceMatrix.needsUpdate = true; } }
  };

  // ================= penonton (digambar massal) =================
  const WHITE = new T.Color(1, 1, 1);
  R.Crowd = class {
    constructor(world) { this.w = world; this.g = null; }
    set(list) { // list: {c, x,y,z, face}
      this.clear(); const g = (this.g = new T.Group()); this.w.add(g); this.p = list.map((s, i) => Object.assign({ i, ph: rand(0, 6), tall: rand(0.92, 1.06), wild: rand(0.5, 1.2) }, s)); this.sets = [];
      const by = new Map(); this.p.forEach((p) => { if (!by.has(p.c.id)) by.set(p.c.id, []); by.get(p.c.id).push(p); });
      by.forEach((ps) => {
        const c = ps[0].c, H = headSkin(c), tint = { shirt: c.shirt, skin: H.skin, pants: 0x2b3042 }, I = (ge, mat, n, cast) => { const m = new T.InstancedMesh(ge, mat, n); for (let k = 0; k < n; k++) m.setColorAt(k, WHITE); /* instanceColor putih: program SOLID dipakai bareng partikel berwarna (r128 tak bedakan) */ m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.instanceMatrix.setUsage(T.DynamicDrawUsage); g.add(m); return m; };
        this.sets.push({ ps, body: I(geo("fan", tint), SOLID, ps.length, true), head: I(headGeo(true), H.mat, ps.length, true), hair: I(hairGeo(c, true), SOLID, ps.length, false), arm: I(geo("fanarm", tint), SOLID, ps.length * 2, false) });
      });
      this.update(0, 0, 0, 0);
    }
    update(t, hype, lookX, lookZ) {
      if (!this.sets) return; const q = new Q4(), qh = new Q4(), p = new V3(), s = new V3(), o = new V3();
      for (const S of this.sets) {
        S.ps.forEach((f, k) => {
          // karyawan: "kerja" = duduk mengetik (sesekali nengok ke ring), walk(t) = jalan keliling (OB, orang lewat)
          const kerja = f.kind === "kerja", jalan = !!f.walk; if (jalan) { const P = f.walk(t); f.x = P.x; f.z = P.z; f.face = P.a; }
          const h = kerja || jalan ? 0 : clamp(hype * f.wild, 0, 1), jump = jalan ? Math.abs(Math.sin(t * 7 + f.ph)) * 0.07 : kerja ? 0 : h > 0.35 ? Math.abs(Math.sin(t * 7.5 + f.ph)) * h * 0.55 : Math.abs(Math.sin(t * 1.6 + f.ph)) * 0.03, sway = jalan ? Math.sin(t * 3.5 + f.ph) * 0.05 : kerja ? Math.sin(t * 0.7 + f.ph) * 0.02 : Math.sin(t * 2 + f.ph) * 0.06 * (1 + h);
          q.setFromEuler(e1.set(kerja ? 0.12 : h * 0.08, f.face, sway, "YXZ")); p.set(f.x, f.y + jump, f.z); s.setScalar(f.tall); m4.compose(p, q, s); S.body.setMatrixAt(k, m4);
          const gl = kerja && Math.sin(t * 0.35 + f.ph * 3) > 0.82, ya = kerja && !gl ? 0 : jalan ? Math.sin(t * 0.5 + f.ph) * 0.4 : Math.atan2(lookX - f.x, lookZ - f.z) - f.face, yy = clamp(Math.atan2(Math.sin(ya), Math.cos(ya)), -1, 1); o.set(0, 2.72, 0.03).multiplyScalar(f.tall).applyQuaternion(q).add(p); qh.setFromEuler(e1.set(0.12 + 0.1 * Math.sin(t * 3 + f.ph) * h, f.face + yy, -sway, "YXZ")); m4.compose(o, qh, s.setScalar(0.95)); S.head.setMatrixAt(k, m4); S.hair.setMatrixAt(k, m4);
          for (let a = 0; a < 2; a++) { const sd = a ? 1 : -1, up = h > 0.35, cl = Math.sin(t * 9 + f.ph); if (kerja) e1.set(-1.2 + Math.sin(t * 13 + f.ph + a * 2) * 0.07, sd * -0.25, sd * -0.08, "YXZ"); else if (jalan) e1.set(f.tray && a ? -1.45 : Math.sin(t * 3.5 + f.ph + a * Math.PI) * 0.45, 0, sd * -0.08, "YXZ"); else e1.set(up ? -2.6 + cl * 0.25 + (f.i % 3 === 0 ? 0.3 : 0) : -0.35 + sway, up && f.i % 3 === 0 ? sd * 0.3 : 0, sd * (up ? (f.i % 3 === 0 ? -0.45 : -0.25) : -0.1), "YXZ"); o.set(sd * 0.42, 1.96, 0).multiplyScalar(f.tall).applyQuaternion(q).add(p); qh.setFromEuler(e1); qh.premultiply(q).multiply(q1.setFromAxisAngle(v1.set(1, 0, 0), Math.PI)); m4.compose(o, qh, s.setScalar(f.tall)); S.arm.setMatrixAt(k * 2 + a, m4); }
        });
        S.body.instanceMatrix.needsUpdate = S.head.instanceMatrix.needsUpdate = S.hair.instanceMatrix.needsUpdate = S.arm.instanceMatrix.needsUpdate = true;
      }
    }
    clear() { if (this.g) { this.w.remove(this.g); this.g.traverse((m) => m.isInstancedMesh && m.dispose()); } this.g = null; this.sets = null; this.p = []; }
  };
})();

// ============================================================
//  DAFTAR KRU — tambah orang baru cukup di sini.
//  1. Taruh fotonya di folder photos/
//  2. Tambah baris di CROPS pada tools_crop.py, lalu jalankan:  python tools_crop.py
//     lalu rapikan fotonya (latar & posisi mata seragam):  swift tools/potret.swift
//  3. Tambah satu baris di bawah ini (id harus sama dengan nama file di faces/)
//
//  skill: "ngebut"  -> mobil +10% lebih cepat
//         "halus"   -> barang 35% lebih tahan goncangan
//         "teknisi" -> waktu pasang +2 detik
//         "lobi"    -> tip dari klien +30%
//         "tikus"   -> waktu order +15 detik
// ============================================================
window.CREW = [
  { id: "sidik",  name: "Sidik",    shirt: "#2456c9", skin: "#9a6a55", skill: "ngebut",  skillName: "Kaki Gas" },
  { id: "monang", name: "Monang",   shirt: "#e7a6b8", skin: "#9a6448", skill: "lobi",    skillName: "Jago Lobi Klien" },
  { id: "wawan",  name: "Wawan",    shirt: "#f4dbe3", skin: "#9a6446", skill: "halus",   skillName: "Nyetir Halus" },
  { id: "dani",   name: "Pak Dani", shirt: "#c9a46a", skin: "#93624f", skill: "tikus",   skillName: "Hafal Jalan Tikus" },
  { id: "sharil", name: "Sharil",   shirt: "#2f6fe0", skin: "#916556", skill: "teknisi", skillName: "Colok Kilat" },
  { id: "fajar",  name: "Fajar",    shirt: "#2b46c8", skin: "#b38372", skill: "ngebut",  skillName: "Gas Pol" },
  { id: "lana",   name: "Lana",     shirt: "#b9c6d6", skin: "#9a6a55", skill: "teknisi", skillName: "Install Ngebut" },
  { id: "anang",  name: "Anang",    shirt: "#1f2c55", skin: "#9c6c56", skill: "halus",   skillName: "Bawa Barang Aman" },
  { id: "pakrt",  name: "Pak RT",   shirt: "#5d6068", skin: "#c9957e", skill: "tikus",   skillName: "Kenal Semua Gang" },
  { id: "josh",   name: "Josh",     shirt: "#f6f0c8", skin: "#a77e6a", skill: "lobi",    skillName: "Senyum Maut" },
  { id: "irul",   name: "Irul",     shirt: "#bcd3ee", skin: "#906a5b", skill: "halus",   skillName: "Sabar Pol" },
  { id: "paktas", name: "Pak Tas",  shirt: "#7d93d8", skin: "#a47062", skill: "lobi",    skillName: "Klien Langganan" },
  { id: "ardi",   name: "Ardi",     shirt: "#26282e", skin: "#a87660", skill: "ngebut",  skillName: "Senyum Sambil Ngebut" },
  { id: "hery",   name: "Hery",     shirt: "#d8283a", skin: "#a87660", skill: "teknisi", skillName: "Teknisi Andalan" },
  { id: "heriw",  name: "Heri Warung", shirt: "#e9e4dc", skin: "#9a6448", skill: "tikus", skillName: "Tau Warung Tiap Gang" },
  { id: "ali",    name: "Ali",      shirt: "#f2f5ee", skin: "#a06c55", skill: "halus",   skillName: "Muka Serius, Nyetir Rapi" },
  { id: "topik",  name: "Topik",    shirt: "#efe3ec", skin: "#a8775f", skill: "teknisi", skillName: "Hacker Kantor" },
];

// ============================================================
//  OFFICE BRAWL — jurus andalan tiap orang (boleh diganti sesukanya)
//  type: "proj"  -> lempar sesuatu lurus ke depan
//        "wave"  -> gelombang kejut jarak dekat-menengah
//        "drop"  -> benda jatuh dari atas ke posisi lawan (bisa dihindari)
//        "spin"  -> meluncur berputar menabrak lawan
//        "stun"  -> lemparan yang bikin lawan pusing sebentar
//  obj:  gambar bendanya: box, ball, cap, cpu, gorengan, heart, stamp, printer, clock, cup, kentongan
//  pants: warna celana; arena favorit dipakai di mode turnamen
// ============================================================
window.BRAWL = {
  sidik:  { type: "proj", obj: "box",       name: "Lempar Kardus Kilat",   pants: "#2b3350", say: "Paket express!" },
  monang: { type: "wave", obj: "thumb",     name: "Jempol Sakti",          pants: "#1d1d24", say: "Mantap jiwa!" },
  wawan:  { type: "stun", obj: "heart",     name: "Senyum Maut",           pants: "#3a4a6a", say: "Senyum dulu dong~" },
  dani:   { type: "proj", obj: "cap",       name: "Topi Bumerang",         pants: "#5a4a3a", say: "Topinya terbang!" },
  sharil: { type: "stun", obj: "eye",       name: "Tatapan Tajam",         pants: "#1d1d24", say: "Lihat mata saya." },
  fajar:  { type: "proj", obj: "ball",      name: "Tendangan Bebas",       pants: "#1f2c55", say: "Goool!" },
  lana:   { type: "spin", obj: "cable",     name: "Cambuk Kabel LAN",      pants: "#2b3350", say: "Koneksi putus!" },
  anang:  { type: "spin", obj: "batik",     name: "Puting Beliung Batik",  pants: "#2b3350", say: "Muter, muter!" },
  pakrt:  { type: "wave", obj: "kentongan", name: "Kentongan Ronda",       pants: "#4a4f5a", say: "Tong-tong-tong!" },
  josh:   { type: "stun", obj: "clock",     name: "Jam Tangan Stop",       pants: "#1d1d24", say: "Waktunya berhenti!" },
  irul:   { type: "drop", obj: "cpu",       name: "Hujan CPU",             pants: "#1d1d24", say: "Awas kejatuhan!" },
  paktas: { type: "wave", obj: "laugh",     name: "Tawa Bahagia",          pants: "#2b3350", say: "Hahaha!" },
  ardi:   { type: "proj", obj: "ball",      name: "Tendangan Setan Merah", pants: "#1d1d24", say: "Glory glory!" },
  hery:   { type: "drop", obj: "printer",   name: "Printer Macet Jatuh",   pants: "#f2f2f2", say: "Kertasnya nyangkut!" },
  heriw:  { type: "proj", obj: "gorengan",  name: "Lempar Gorengan Panas", pants: "#3a3a40", say: "Masih anget nih!" },
  ali:    { type: "drop", obj: "stamp",     name: "Stempel ACC Raksasa",   pants: "#3a4a3a", say: "Di-ACC!" },
  topik:  { type: "stun", obj: "laptop",    name: "Hack Sistem Lawan",     pants: "#2b3350", say: "Akses diterima! 💻" },
};

// ============================================================
//  RING KANTOR — jurus khas tiap orang (dipakai kalau bar jurus penuh)
//  sig: "weapon" -> keluarkan senjata pribadi lalu hantam (obj: palu, monitor, kentongan, cpu, printer, stempel)
//       "throw"  -> lempar sesuatu ke lawan (obj: kardus, bola, sp, tas, laptop, gorengan); stun: true = lawan pusing
//       "choke"  -> lilit lawan pakai kabel (obj: mouse, kabel)
//       "cat"    -> lepas kucing peliharaan untuk mencakar lawan
// ============================================================
window.RING = {
  sidik:  { sig: "ram",    obj: "mobil",     name: "Sopir Evalia Nyeruduk", tint: 0xdfe3e8 },
  monang: { sig: "cat",    obj: "kucing",    name: "Kucing Kesayangan Monang" },
  wawan:  { sig: "kebal",  obj: "palu",      name: "Ilmu Kebal Tenaga Dalam" },
  dani:   { sig: "weapon", obj: "palu",      name: "Palu Godam: Makna Paku" },
  sharil: { sig: "ram",    obj: "truk",      name: "Mobil Box Mundur, Tit Tit Tit" },
  fajar:  { sig: "throw",  obj: "bola",      name: "Tendangan Bola ala Barca", kick: true },
  lana:   { sig: "tikus",  obj: "kardus",    name: "Lewat Jalan Tikus: Paket COD Kilat", stun: true },
  anang:  { sig: "weapon", obj: "raket",     name: "Raket Nyamuk Oprekan 1000 Volt" },
  pakrt:  { sig: "weapon", obj: "kentongan", name: "Pentungan Ronda" },
  josh:   { sig: "time",   obj: "jam",       name: "Jam Tangan Stop: Waktu Berhenti" },
  irul:   { sig: "weapon", obj: "kursi",     name: "Kursi Tawuran Legendaris" },
  paktas: { sig: "throw",  obj: "tas",       name: "Tas Kerja Paling Senior" },
  ardi:   { sig: "ram",    obj: "sepeda",    name: "Gowes Seruduk", tint: 0x1f9bd6 },
  hery:   { sig: "nasihat", obj: "",         name: "Nasihat Bijak" },
  heriw:  { sig: "throw",  obj: "gorengan",  name: "Hujan Gorengan Panas", rain: 6 },
  ali:    { sig: "weapon", obj: "printer",   name: "Printer Habis Diservis" },
  topik:  { sig: "hack",   obj: "laptop",    name: "Hack Sistem Lawan" },
};

// ============================================================
//  RING KANTOR — GAYA BERTARUNG tiap orang (boleh diganti sesukanya)
//  st:    tenaga, kecepatan, dagu kuat, stamina (1-10)
//  tahan: pengali sakit yang diterima (0.5 = cuma kena separuh -> "badak")
//  dmg:   pengali tenaga pukulan/tendangan
//  jurus: bobot jurus. Pilihan: jab cross hook upper body kick spin
//         knee (lutut), elbow (sikut), sweep (sapu kaki), high (tendangan tinggi),
//         chain (pukulan beruntun Wing Chun), palm (dorongan telapak)
//  combo: peluang langsung sambung jurus berikutnya
//  grab:  pengali seberapa sering memegang/membanting lawan
//  banting: bobot bantingan: slam, suplex, throw (putar lempar), kunci (kuncian jiu-jitsu)
//  elak/tangkis: tambahan peluang menghindar/menangkis
//  balik: kalau berhasil menghindar, langsung "palm" (dorong balik) atau "throw" (banting balik)
//  ngawur: kekuatan acak (Monang): kadang pelan banget, kadang telak banget
// ============================================================
window.GAYA = {
  josh:   { gaya: "Jeet Kune Do", kuat: "Serba bisa, cepat, combo panjang", lemah: "Tidak ada yang jelek", st: [9, 9, 8, 8], tahan: 0.9, dmg: 1.05, combo: 0.35, jurus: { jab: 3, cross: 3, hook: 2, high: 2, kick: 2, spin: 1.2, sweep: 1 }, banting: { slam: 2, throw: 2 } },
  dani:   { gaya: "Gulat Tukang Bangunan", kuat: "Bantingan & suplex keras", lemah: "Lambat", st: [9, 5, 9, 8], tahan: 0.8, dmg: 1.1, grab: 2.6, jurus: { hook: 2, body: 3, upper: 2, palm: 1 }, banting: { suplex: 5, slam: 4, throw: 1 } },
  wawan:  { gaya: "Tenaga Dalam Kebal", kuat: "Daya tahan badak", lemah: "Pukulannya lemah, lambat", st: [5, 4, 10, 9], tahan: 0.5, dmg: 0.7, jurus: { jab: 3, cross: 2, body: 2, palm: 2 }, banting: { slam: 1 } },
  irul:   { gaya: "Petarung Jalanan", kuat: "Pukulan berat, sikut", lemah: "Gampang kena balik", st: [9, 6, 6, 6], tahan: 1.1, dmg: 1.22, combo: 0.2, jurus: { hook: 4, upper: 3, elbow: 3, cross: 2, kick: 0.6 }, banting: { slam: 3, throw: 2 }, tangkis: -0.06 },
  fajar:  { gaya: "Tendangan ala Barca", kuat: "Tendangan bertubi-tubi", lemah: "Tangan jarang dipakai", st: [7, 8, 6, 8], dmg: 1.05, jurus: { kick: 4, high: 3, spin: 2.5, sweep: 1.5, jab: 1 } },
  ardi:   { gaya: "Taekwondo Pesepeda", kuat: "Kaki kuat, stamina tak habis", lemah: "Dagu rapuh", st: [6, 7, 5, 10], jurus: { kick: 3, high: 3.5, spin: 2, jab: 1.5 }, combo: 0.25 },
  sidik:  { gaya: "Pencak Silat", kuat: "Sapuan kaki & lincah menghindar", lemah: "Tenaga sedang", st: [6, 8, 6, 7], jurus: { sweep: 3.5, palm: 2, kick: 2, jab: 2, elbow: 1 }, elak: 0.08 },
  sharil: { gaya: "Sumo Mobil Box", kuat: "Badan besar, dorongan telapak", lemah: "Paling lambat", st: [8, 3, 8, 7], tahan: 0.7, dmg: 1.05, grab: 1.6, jurus: { palm: 6, body: 2, hook: 1 }, banting: { slam: 4, throw: 2 } },
  lana:   { gaya: "Wing Chun", kuat: "Pukulan beruntun super cepat", lemah: "Pukulannya ringan", st: [5, 10, 6, 8], dmg: 1, combo: 0.8, jurus: { chain: 7, palm: 1.5, kick: 0.8 }, tangkis: 0.1 },
  topik:  { gaya: "Jiu-Jitsu", kuat: "Kuncian sampai lawan lemas", lemah: "Pukulan biasa saja", st: [7, 8, 7, 8], tahan: 0.85, grab: 3.4, jurus: { jab: 3, body: 2, kick: 1 }, banting: { kunci: 7, throw: 1 } },
  anang:  { gaya: "Muay Thai", kuat: "Lutut & sikut mematikan", lemah: "Boros tenaga", st: [8, 7, 7, 7], dmg: 1.12, jurus: { knee: 4, elbow: 3, kick: 2.5, jab: 1, hook: 1 }, combo: 0.25 },
  ali:    { gaya: "Tinju", kuat: "Jab cepat, tangkisan rapat", lemah: "Tidak pernah menendang", st: [7, 8, 7, 6], combo: 0.4, jurus: { jab: 5, cross: 4, hook: 3, upper: 2, body: 2 }, tangkis: 0.12 },
  heriw:  { gaya: "Karate Warung", kuat: "Pukulan lurus & tendangan depan", lemah: "Kaku", st: [6, 6, 6, 6], dmg: 0.95, jurus: { cross: 4, kick: 3, palm: 2, high: 1 } },
  hery:   { gaya: "Aikido", kuat: "Banting balik serangan lawan", lemah: "Jarang menyerang duluan", st: [7, 7, 8, 7], tahan: 0.85, elak: 0.22, balik: "throw", grab: 1.6, jurus: { palm: 3, jab: 1 }, banting: { throw: 4, slam: 2 }, rate: 0.8 },
  paktas: { gaya: "Tai Chi", kuat: "Tenang, mendorong balik", lemah: "Paling lambat bergerak", st: [6, 3, 9, 6], tahan: 0.65, elak: 0.14, balik: "palm", jurus: { palm: 6, sweep: 1 }, rate: 0.75 },
  monang: { gaya: "Gaya Ngawur", kuat: "Kadang telak banget", lemah: "Tidak bisa ditebak, termasuk oleh dia sendiri", st: [8, 5, 6, 6], ngawur: 1, jurus: { hook: 2, spin: 2, upper: 2, high: 1.5, chain: 1, sweep: 1, elbow: 1 } },
  pakrt:  { gaya: "Judo Ronda", kuat: "Lemparan & bantingan", lemah: "Lambat kalau jaraknya jauh", st: [7, 5, 8, 6], tahan: 0.9, grab: 2.2, jurus: { jab: 2, cross: 2, palm: 1 }, banting: { throw: 4, slam: 3, suplex: 1 } },
};

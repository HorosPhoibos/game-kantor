# Game Kantor

Game browser dengan wajah teman kantor:
- **Ring Kantor** (`ring.html`): smackdown otomatis. Duel atau tawuran 3–8 orang di 5 arena (ring, gudang, kolam, warung, parkiran). Banting, suplex, lempar keluar arena, hantam pakai barang kantor, jurus khas tiap orang. Tonton, atur strategi, dan taruhan pakai Poin Kantor.
- **Antar Rakit** (`antar.html`): antar komputer ke klien, cukup ketuk. Awas mobil nyelonong: telat ngerem = bayar ganti rugi.
- **Office Brawl** (`brawl.html`): adu jotos yang dimainkan sendiri, 1 lawan 1 atau tawuran.
- **Basket Kantor** (`basket.html`): streetball 3 lawan 3 otomatis, siang-malam, hujan, taruhan tim.
- **Tenis Kantor** (`tenis.html`): kompleks 4 lapangan (tanah liat, rumput, keras, karpet), skor tenis lengkap, suara wasit, taruhan.
- **Balap Mobil Mini** (`tamiya.html`): kejuaraan mobil mini otomatis di aula kantor, dengan 3 sirkuit (Oval Kantor, Kacang Pantry, Ular Gudang). Lintasan 3 jalur dengan jembatan pindah jalur, tanjakan lompat, gelombang, dan course out. Tiap orang punya mobil bertema dirinya. Balap 3 mobil atau kejuaraan 9 orang (3 babak + final), taruhan pakai Poin Kantor.
- **Hoki Kantor** (`hoki.html`): mesin hoki bergambar teman kantor (8 sama di mana saja, tumble, SK Naik Gaji = putaran gratis, Amplop THR = pengali). Poin bohongan, sama dengan dompet Ring Kantor.

Halaman depan `index.html` untuk memilih game.

Ring Kantor: kekuatan tiap petinju (tenaga, kecepatan, dagu, stamina) dihitung tetap dari namanya, jadi selalu sama tiap main. Poin taruhan tersimpan di browser HP/laptop masing-masing.

## Cara main di laptop
Buka terminal di folder ini lalu jalankan:

    python -m http.server 8080

Lalu buka http://localhost:8080 di browser. Kalau `index.html` dibuka langsung tanpa server, foto wajah tidak akan muncul.

## Tambah orang baru
1. Simpan fotonya di folder `photos/` (misalnya `photos/budi.jpg`).
2. Di `tools_crop.py`, tambah satu baris ke `CROPS`: `"budi": ("budi.jpg", tengahX, atasKepala, lebar)`.
3. Jalankan `python tools_crop.py`. Hasil potongannya ada di `faces/budi.png`, cek apakah wajahnya pas. Lalu jalankan `swift tools/potret.swift` (perlu Mac) supaya foto di menu dan HUD dapat latar dan posisi mata yang seragam di `potret/budi.png`. Foto di `potret/` sekarang hasil rapian Gemini: simpan hasilnya sebagai `gk-budi.png` di satu folder, lalu jalankan `swift tools/potret_ai.swift <folder>` supaya ukuran wajah dan posisi matanya sama dengan yang lain. Untuk muka di kepala 3D, jalankan juga `swift tools/wajah_ai.swift <folder>`: hasilnya masuk `wajah/budi.jpg`, dan tiga angka posisi mata dan mulut yang dicetak dimasukkan ke `FACE` di `real3d.js`.
4. Di `characters.js`, tambah satu baris di `CREW` dengan `id: "budi"`, dan satu baris di `BRAWL` untuk jurusnya.

Orang yang fotonya belum ada di `faces/` disembunyikan otomatis dari game.

## Antar Rakit
- Ketuk tombol kuning besar (atau gedung / kartu order): mobil jalan sendiri.
- Kalau muncul tombol PELAN / REM, ketuk cepat (atau Spasi).
- Opsional nyetir sendiri: panah/WASD (↑ kanan-atas, → kanan-bawah, ↓ kiri-bawah, ← kiri-atas). Enter = tombol kuning, K = kopi, P = jeda.

## Office Brawl
- Layar: tombol ◀ ▶, Pukul, Tendang, Tangkis (tahan), Jurus (kalau bar biru penuh).
- Keyboard pemain 1: A/D jalan, F pukul, G tendang, S tangkis, R jurus.
- Keyboard pemain 2: ←/→ jalan, K pukul, L tendang, ↓ tangkis, O jurus.
- Mode gampang (default nyala): jagoan jalan sendiri mendekati lawan.
- Mode Tawuran: 3–8 jagoan sekaligus (1–2 pemain, sisanya komputer). Yang terakhir berdiri menang.

## Ring Kantor
- Jurus khas tiap orang diatur di `characters.js` bagian `window.RING`.
- Opsi di layar judul: jumlah ronde, gaya pixel, suara, darah (ON/OFF), kamera sinematik (ON/OFF).

## Balap Mobil Mini
- Mobil jalan sendiri (tanpa remote). Model mobil dari Kenney Car Kit, dipetakan per orang di `KEN`, dekorasi arena dari Kenney Racing Kit. Statistik dasar dari nama orang, ditambah ciri khas tiap orang di `SPEC` dalam `tamiya.js` (bentuk bodi, warna, kemampuan).
- Peluang taruhan dihitung dari simulasi balapan, jadi kemampuan khas ikut terhitung.
- Opsi: 3/6/9 lap (kelipatan 3 supaya tiap mobil merasakan ketiga jalur), lintasan Santai/Normal/Ganas (makin ganas makin sering course out).
- Kamera: 📺 TV (pindah-pindah otomatis), 🎥 ikuti satu mobil (⇄ untuk ganti), 🛰️ dari atas.
- Mobil dan lintasannya desain sendiri, bukan replika produk atau mobil dari anime mana pun.

## Hoki Kantor
- Peluang diatur di `hoki-engine.js`. Rata-rata balik sekitar 95–96%, putaran gratis kira-kira tiap 270 putaran.

## Kredit aset
- Badan 3D (tubuh, kemeja, jeans, rangka tulang): dibuat dari **MakeHuman** lewat plugin **MPFB 2** untuk Blender. Aset sistem MakeHuman berlisensi **CC0** (domain publik). Skripnya ada di `tools/manusia.py`; hasilnya disimpan di `tools/manusia.json` lalu diolah `tools/bentuk.py` menjadi `models.js`.
- Semua model lain (kepala, rambut, barang kantor, lintasan) dibuat sendiri dengan skrip (`tools/bentuk.py`, `tamiya.js`).
- Mobil dan dekorasi arena Balap Mobil Mini: **Car Kit** dan **Racing Kit** dari [Kenney](https://kenney.nl) (lisensi **CC0**). Teks lisensinya ada di `assets/kenney/`.
- Gerakan petarung Ring (jab, straight, kena pukul, joget, telepon, ngobrol, lempar): klip dari **Universal Animation Library 1 & 2** oleh [Quaternius](https://quaternius.com) (lisensi **CC0**), diubah jadi angka pose oleh `tools/anim.py` ke `anim.js`.
- Musik dan efek suara dibuat oleh kode (`arcade.js`), tanpa file audio.
- [three.js](https://threejs.org) r128 (lisensi MIT).


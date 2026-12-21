# NaraMotion

Platform motion capture dan pelatihan berbasis AI untuk tari tradisional Indonesia — non-komersial, untuk pelestarian budaya.
*Low-cost motion capture and AI coaching for Indonesian traditional dance (non-commercial, cultural preservation).*

**Live:** https://naramotion.web.app · **Ekosistem (rich picture):** https://naramotion.web.app/ekosistem.html

## Isi repositori
| Folder | Isi |
|---|---|
| `index.html`, `css/`, `js/`, `assets/` | Web statis (Kelas Tari, Arsip) di Firebase Hosting |
| `arena.html`, `museum.html`, `ekosistem.html`, `404.html` | Arena Tari 3D dan VR, museum virtual, rich picture ekosistem, halaman tidak ditemukan |
| `print/` | Poster dan brosur (HTML, PDF); tidak ikut di-deploy |
| `ml/kaggle/` | Kernel Kaggle: ekstraksi pose RTMW, pelatihan TCN, IMU sintetis AIST++, IMU Turki, SAM 3D Body, Motion2MixamoRig |
| `ml/DATASETS.md` | Daftar dataset, lisensi, dan atribusi |
| `tools/` | Skrip build: video profil, figur & paper, rich picture, ekspor web |
| `blender/` | Adegan sinematik (Blender CLI) |
| `media/deck/` | Deck 12 slide (PDF, PPTX) |

Data mentah, hasil Kaggle, video, dan naskah paper tidak disimpan di repo ini.

## Menjalankan web secara lokal
```bash
python -m tools.serve 8765   # buka http://127.0.0.1:8765
```
Kamera AI tetap bisa dipakai di `localhost` karena peramban menganggap alamat itu aman.
Ruang kerja bisa dicoba tanpa akun lewat tombol **Try without signing in**; sesi rekaman mode demo hanya disimpan di peramban.

## Mode presentasi offline

Buka bagian **Try it**, pilih **Save for offline** saat masih terhubung ke internet, lalu tunggu hingga muncul **Saved for offline**. Paket sekitar 280–310 MB mencakup halaman, video produk bersubtitle Inggris, aset 3D, dan model AI. Setelah tersimpan, gunakan alamat web dan profil peramban yang sama. Login, sinkronisasi Firebase, dan sumber eksternal tetap membutuhkan internet.

Saat menyiapkan rilis baru, perbarui daftar aset publik di `offline-assets.json` dan samakan revisinya dengan `REVISION` di `sw.js`. Peramban akan menawarkan **Update offline copy**; salinan sebelumnya tersedia hingga pengunduhan baru berhasil. Aset yang dikecualikan dari Firebase Hosting harus tetap dikecualikan dari daftar publik.

## Studio dan rekaman sesi
Fitur Studio (perekaman, input tracker SlimeVR) dan daftar rekaman sesi di Archive sudah dihapus dari website. Perekaman gerak dengan tracker ada di repo aplikasi NaraMotion terpisah (`titanraditya/Naramotion`, halaman `/rekam`, `/debug` dan `/operator`). Tautan lama `#studio` dialihkan ke Kelas Tari.

## Arena VR dan museum virtual

Dance Arena menampilkan **Enter VR** jika browser dan headset mendukung sesi WebXR `immersive-vr` dengan referensi lantai. Pilih arena dan gerak sebelum memakai headset. Mode browser tetap menyediakan kontrol kamera; pengujian dengan headset fisik masih diperlukan.

- **Penari:** kostum dari klien Nara Motion yang menyesuaikan tari: Tari Piring (rekaman maupun video) memakai kostum Piring, Tari Saman memakai kostum Saman, selain itu kostum Pendet. Kostum tetap bisa diganti manual di panel. Gerak dasar Bali dan tari dari video (rig Mixamo) di-retarget ke kostum ini saat dimuat (`js/arena-dancer.mjs`).
- **NaraMotion VR Hall:** model Balai Tari asli dari `naramotion-client/app/web/aula/aula.glb` dengan lightmap asli yang dikompresi ke WebP. Huruf Inter (SIL OFL 1.1). Tekstur pameran dipotong dari [Batik Mega Mendung oleh Gunarta](https://commons.wikimedia.org/wiki/File:Batik_Mega_Mendung.jpg) ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)) dan [Gunungan oleh Boy Lawson, Collectie Wereldmuseum](https://commons.wikimedia.org/wiki/File:COLLECTIE_TROPENMUSEUM_Wajangfiguur_pauzeteken_TMnr_20026699.jpg) ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)), mengikuti *Third-Party Notices* klien NaraMotion.
- **Tari rekaman:** Pendet (3:38), Piring (1:30), dan Saman (3:29) utuh dari rekaman uji lapangan, diiringi gamelan Wikimedia Commons (audio asli rekaman tidak dipasang di situs publik). Bangun ulang dari folder Nara Motion: `python tools/build_arena_dances.py <folder-Naramotion>` (keluaran `assets/arena/tari/`: gerak biner Int16 ±0,5–1,2 MB per tari; `--audio` menyertakan iringan asli yang diputar sinkron, hanya bila izinnya sudah ada).
- **Grafis Smooth / Detailed:** dipilih otomatis (memori, inti CPU, ponsel, GPU lemah/software) atau lewat panel/`?q=low|high`. Smooth mematikan bloom, bayangan, MSAA, langit HDR, peta normal lantai, dan penonton; memakai satu lampu sorot panggung (bukan tiga), kostum ringan `assets/3d/client/lite/` (WebP 1024 px + meshopt, ±0,5 MB; dibuat dengan `gltf-transform optimize --texture-size 1024 --texture-compress webp --compress meshopt --simplify false --join false --flatten false`), dan `assets/arena/gamelan-lite.glb` (1 draw call, ±24 rb segitiga, 154 KB; `tools/build_gamelan_lite.mjs`). Keduanya memakai resolusi dinamis (Smooth sampai 50%). Detailed turun sendiri ke Smooth bila frame rate tetap rendah; Smooth yang masih lambat dikunci 30 fps (paksa dengan `?fps=30`).

Virtual Cultural Museum (`museum.html`) berisi lima model 3D interaktif (Semar, gamelan, Borobudur, joglo, gerbang Trowulan) dan ilustrasi motif kawung. Model dilengkapi atribusi CC BY 4.0 serta tautan referensi budaya. Halaman dan semua aset pameran termasuk dalam paket offline.

## Data penelitian
Grafik di `assets/research/` berasal dari laporan IMU vs Video tanggal 18 Desember 2026. Versi `-en.png` menerjemahkan label grafik tanpa mengubah data yang diplot. Grafik asli tetap dapat dibuka dari halaman Research. Bukti video lokal adalah cuplikan 12 detik dari tiga rekaman asli di folder Uji Coba EkosDance tanggal 16 Desember (`00059.MTS` Pendet, `00070.MTS` Saman, `00046.MTS` Piring). Cuplikan ada di `assets/research/local-footage/`; materi dokumentasi ini disiapkan untuk demo lokal dan publikasi mengikuti izin tim Ekosdance.

Rancangan perangkat menggunakan sepuluh node GY-85 9-axis dengan ESP32-C3 dan headset VR, target 100 Hz. Data uji lapangan menggunakan konfigurasi ESP + MPU-6500 sebelumnya (6-axis, 22.1–22.3 Hz). Angka pengujian dan spesifikasi GY-85 ditampilkan sesuai konfigurasi masing-masing.

## Materi visual presentasi

- Avatar Pendet, Saman dan Piring menggunakan kostum dan rig MakeHuman/MPFB 2 dari `naramotion-client` (CC0 1.0). Cuplikan gerak berasal dari rekaman pose video GVHMR uji lapangan 16 Desember 2026 (`00059.MTS`, `00070.MTS`, `00046.MTS`) dengan pemulusan ringan dan transisi loop. Avatar dimuat per pilihan tari, memakai model ringan pada ponsel atau perangkat dengan memori terbatas. Pendet menggunakan data jari dari rekaman. Artikulasi tangan Saman dan Piring diestimasi dari pose tubuh karena data detail jari tidak tersedia. Impor ulang aset melalui `python tools/import_client_avatars.py <folder-client>`. Pose ilustratif tersedia sebagai cadangan.
- Senyum, alis, kedipan dan tatapan avatar diilustrasikan menggunakan morph target. Tiga penari Saman memiliki variasi bentuk wajah, warna kulit, nuansa kain, dan waktu ekspresi. Kontak lantai dihitung dari titik permukaan mesh yang mengikuti rig, dengan bayangan kontak ringan pada mode Smooth dan Detailed (`js/avatar-details.mjs`).
- Dance Class menampilkan avatar serta kerangka berdasarkan pose yang dipilih. Nilai sensor dan skor pada mode Simulation merupakan nilai simulasi. Titik headset merupakan referensi kepala terpisah.
- Video produk mentor dengan subtitle Inggris `naramotion-video-produk-subtitle-en.mp4` (2:48) diputar langsung di website. Salinan web 1080p, poster, dan cuplikan bab VR, pembelajaran, museum, serta Piring berada di `assets/product-demo/` dan termasuk paket offline.
- Grafik dan nilai penelitian mengikuti materi Result and Discussion revisi IMU dan gambar dari laporan teknis 18 Desember 2026. Diagram digital, rekaman eksperimen, dan render mentor diberi keterangan sumber masing-masing.
- Audio orisinal `assets/music/naramotion-signature.mp3` (7,6 detik) dan `naramotion-ambient.mp3` (48 detik, berulang) disintesis dengan sumber komposisi `tools/naramotion_sound.py`. Musik latar dimulai bersama opening dengan volume rendah, lalu meningkat setelah opening. Kontrol Sound di navbar mengatur mute dan volume. Browser yang memblokir autoplay memulai audio setelah klik, sentuhan, atau penekanan tombol pertama.

## Deploy
Perlu akun yang punya akses ke project Firebase `naramotion`:
```bash
firebase login
firebase deploy --only hosting --project naramotion
```

## Data & lisensi pihak ketiga
- Video Dataset of Woman/Male Basic Balinese Dance Movement — Hendrawan dkk., Mendeley Data, CC BY 4.0
- AIST++ (anotasi CC BY 4.0) · Turkish Folk Dance IMU Dataset (CC BY 4.0)
- SAM 3D Body (Meta, SAM License) · Motion2MixamoRig (Apache 2.0) dengan SMPL-X & MANO (lisensi riset non-komersial; file model **tidak** disertakan) · karakter Y Bot (Adobe Mixamo)
- Data Javanese VICON dan Lenggang Nyai tanpa lisensi terbuka: hanya analisis internal, tidak didistribusikan.

## Tim
SMA Negeri 1 Surakarta: Afra Na’ila Arkana, Kim Arumi Malika Putri, Anyaila Wahyu · SMA Al-Abidin Bilingual Boarding School Surakarta: Khairan Athaya Wibowo, Nabila Azalea, Khaifat Attallah Wibowo

Kontak: naramotionn@gmail.com · Instagram @naramotion_id

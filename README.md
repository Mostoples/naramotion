# NaraMotion

Platform motion capture dan pelatihan berbasis AI untuk tari tradisional Indonesia — non-komersial, untuk pelestarian budaya.
*Low-cost motion capture and AI coaching for Indonesian traditional dance (non-commercial, cultural preservation).*

**Live:** https://naramotion.web.app · **Ekosistem (rich picture):** https://naramotion.web.app/ekosistem.html

## Isi repositori
| Folder | Isi |
|---|---|
| `index.html`, `css/`, `js/`, `assets/` | Web statis (Studio, Kelas Tari, Arsip) di Firebase Hosting |
| `arena.html`, `ekosistem.html`, `404.html` | Arena Tari 3D, rich picture ekosistem, halaman tidak ditemukan |
| `print/` | Poster dan brosur (HTML, PDF); tidak ikut di-deploy |
| `ml/kaggle/` | Kernel Kaggle: ekstraksi pose RTMW, pelatihan TCN, IMU sintetis AIST++, IMU Turki, SAM 3D Body, Motion2MixamoRig |
| `ml/DATASETS.md` | Daftar dataset, lisensi, dan atribusi |
| `tools/` | Skrip build: video profil, figur & paper, rich picture, ekspor web |
| `blender/` | Adegan sinematik (Blender CLI) |
| `media/deck/` | Deck 12 slide (PDF, PPTX) |

Data mentah, hasil Kaggle, video, dan naskah paper tidak disimpan di repo ini.

## Menjalankan web secara lokal
```bash
python -m http.server 8765 --bind 127.0.0.1   # buka http://127.0.0.1:8765
```
Kamera AI tetap bisa dipakai di `localhost` karena peramban menganggap alamat itu aman.
Ruang kerja bisa dicoba tanpa akun lewat tombol **Try without signing in**; sesi rekaman mode demo hanya disimpan di peramban.

## Studio: input tracker langsung (lokal)
1. Jalankan SlimeVR Server dari paket Nara Motion. Nyalakan tracker, hubungkan ke hotspot yang benar, tetapkan posisi masing-masing node, lalu kalibrasi dari aplikasi operator.
2. Buka `http://127.0.0.1:8765/#studio` dan pilih **Live trackers**.
3. Gunakan `ws://127.0.0.1:21110` (SolarXR). Proxy paket Nara Motion juga dapat digunakan bila berjalan di port 8080: `ws://127.0.0.1:8080/ws`. Tekan **Connect**.
4. Periksa jumlah node online, orientasi dan kanal yang diterima. Headset menjadi titik referensi terpisah. Tekan **Record**, **Stop**, kemudian **Download last recording** atau buka Archive.

Studio memakai data feed dari SolarXR-Protocol (commit `00c38a6dc28070b30850a89c26b17928e56245d4`) dan bone pose dari SlimeVR. Data akselerometer, giroskop dan magnetometer ditampilkan jika benar-benar tersedia. Pada SlimeVR v21.1.0, kanal akselerasi linear dan vektor magnetik mungkin tersedia; giroskop mentah bergantung pada dukungan server/firmware. Nilainya tidak disintesis dalam mode live. Rekaman live disimpan lokal dan dapat diekspor sebagai JSON. Rekaman simulasi yang sudah ada tetap dapat dibuka dan diekspor.

## Data penelitian
Grafik di `assets/research/` berasal dari laporan IMU vs Video tanggal 18 Desember 2026. Bukti video lokal adalah cuplikan 12 detik dari tiga rekaman asli di folder Uji Coba EkosDance tanggal 16 Desember (`00059.MTS` Pendet, `00070.MTS` Saman, `00046.MTS` Piring). Cuplikan ada di `assets/research/local-footage/`; materi dokumentasi ini disiapkan untuk demo lokal dan publikasi mengikuti izin tim Ekosdance.

Rancangan perangkat menggunakan sepuluh node GY-85 9-axis dengan ESP32-C3 dan headset VR, target 100 Hz. Data uji lapangan menggunakan konfigurasi ESP + MPU-6500 sebelumnya (6-axis, 22.1–22.3 Hz). Angka pengujian dan spesifikasi GY-85 ditampilkan sesuai konfigurasi masing-masing.

## Deploy
Perlu akun yang punya akses ke project Firebase `naramotion`:
```bash
firebase login
firebase deploy --only hosting --project naramotion
```

## Data & lisensi pihak ketiga
- Video Dataset of Woman/Male Basic Balinese Dance Movement — Hendrawan dkk., Mendeley Data, CC BY 4.0
- AIST++ (anotasi CC BY 4.0) · Turkish Folk Dance IMU Dataset (CC BY 4.0)
- SolarXR-Protocol (MIT/Apache-2.0) dan FlatBuffers 22.10.26; lisensi di `js/vendor/`.
- SAM 3D Body (Meta, SAM License) · Motion2MixamoRig (Apache 2.0) dengan SMPL-X & MANO (lisensi riset non-komersial; file model **tidak** disertakan) · karakter Y Bot (Adobe Mixamo)
- Data Javanese VICON dan Lenggang Nyai tanpa lisensi terbuka: hanya analisis internal, tidak didistribusikan.

## Tim
SMA Negeri 1 Surakarta: Afra Na’ila Arkana, Kim Arumi Malika Putri, Anyaila Wahyu · SMA Al-Abidin Bilingual Boarding School Surakarta: Khairan Athaya Wibowo, Nabila Azalea, Khaifat Attallah Wibowo

Kontak: naramotionn@gmail.com · Instagram @naramotion_id

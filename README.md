# 🚀 HB CBT Soal Masbek (CBT-3R) — Aplikasi Latihan Soal Anak Ala Duolingo

[![Version](https://img.shields.io/badge/version-v1.2.4-1CB0F6.svg)](https://github.com/hosterbytedev/hb-cbtsoalmasbek/releases)
[![PHP](https://img.shields.io/badge/PHP-8.1%2B-777BB4.svg)](https://www.php.net/)
[![SQLite](https://img.shields.io/badge/Database-SQLite3-003B57.svg)](https://www.sqlite.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Aplikasi **Computer Based Test (CBT)** sederhana, ringan, responsif di HP/laptop ala **Duolingo**, dan **minim biaya** untuk latihan soal serta evaluasi belajar anak (jenjang TK hingga SD/SMP).

> **🌱 Semangat Proyek & Berbagi Manfaat**
> Awalnya program ini dibuat secara sederhana untuk mencoba membuat latihan soal anak di rumah dengan **biaya seminimal mungkin** (tanpa server mahal, cukup PHP + 1 file SQLite) dan **terdokumentasi dengan rapi**.
>
> Proyek ini **bebas dipakai, bebas dimodifikasi, dan bebas dikembangkan** oleh siapa saja — orang tua, pengajar, kelompok jamaah, maupun developer. Silakan kembangkan sesuai kebutuhan masing-masing — **mohon tetap menyertakan tautan sumber repositori ini** sebagai bentuk apresiasi bersama:
>
> - **Sumber Repositori:** https://github.com/hosterbytedev/hb-cbtsoalmasbek
> - **Didukung oleh:** **Hosterbyte Dev Team** untuk perkembangan generus.

---

## ✨ Fitur Utama

### 👦👧 Untuk Anak / Siswa (Tanpa Login)
- **Zero-Login:** Cukup buka link di HP/tablet/laptop → tap **Profil Anak** → pilih **Kelas** → langsung kerjakan soal.
- **UI Ceria & Ramah Anak:** Desain taktil ala Duolingo, dukungan mode khusus TK (tulisan besar + gambar/SVG), serta **layout beranda 3-kolom compact**.
- **Dukungan Arab RTL & Visual:** Mendukung tulisan Arab berharakat (`Noto Naskh Arabic`) serta gambar/ilustrasi SVG maupun foto upload.
- **2 Mode Pengerjaan:**
  - **🌟 Mode Latihan:** Cek jawaban langsung per soal + pembahasan singkat agar anak langsung paham.
  - **📝 Mode Ulangan (CBT):** Kerjakan semua soal dulu, lalu lihat nilai akhir dan pembahasan di akhir.
- **Auto-Save SQLite Real-Time:** Progres tersimpan otomatis setiap klik dan heartbeat 10 detik. Jika browser tertutup/pindah perangkat, bisa langsung **Lanjutkan Latihan**.

### 👨‍👩‍👧‍👦 Panel Orang Tua / Pengelola (Terkunci PIN)
- **🔴 Live Monitor:** Pantau pengerjaan anak secara *real-time* (skor live, posisi soal, benar/salah, perangkat/IP, tombol Play/Pause auto-refresh 5 detik).
- **📊 Rekap Nilai & Snapshot Jawaban Salah:** Filter per anak, pencarian instan, serta tombol **Lihat Salah & Detail** dengan *frozen snapshot* permanen (`review_snapshot_json`) agar riwayat nilai tidak berubah meski soal diedit nanti.
- **🕵️ Log Aktivitas Lengkap:** Merekam aktivitas anak (`open_child`, `start_exam`, `resume_exam`, `finish_exam`) maupun seluruh aksi Orang Tua (`login`, `gagal PIN`, `lihat/tambah/edit/hapus soal`, `buat paket/kelas`, `reset skor`, `ubah suara/PIN`) lengkap dengan waktu WIB, IP, dan perangkat.
- **📚 Bank Soal Compact & CRUD Per Biji:**
  - Tampilan compact nyaman di HP & laptop (sticky search bar, grid 2 kolom di desktop & 1 kolom di HP).
  - Bisa **Lihat Full Soal**, **➕ Tambah Soal**, **✏️ Edit Soal**, dan **🗑️ Hapus Soal per biji** (2–6 opsi `A–F`, auto *renumbering* `1..N`), lengkap dengan **upload gambar (`PNG/JPG/WEBP/GIF`)** maupun **ilustrasi inline `<svg>`**, plus **Reset Skor per Paket Soal** tanpa menghapus soal.
- **➕ Tambah Paket Soal Mudah (`Smart Paste` + `Input Manual (+ Gambar)` + `Mode JSON`):** Generator prompt AI bawaan (buat soal baru atau ekstrak dari foto buku/LKS), mode input manual kartu per soal lengkap dengan upload gambar/`<svg>` + *live preview* sebelum simpan.
- **⚙️ Pengaturan:** Kontrol suara anak (default **OFF**) & ganti PIN Orang Tua (default: `2026`).

---

## 🧭 Alur Aplikasi & Cara Pakai

```text
[Halaman Beranda]
   │
   ├──► (Anak — Tanpa Login)
   │       1. Pilih Kartu Profil Anak (mis. Kakak / Adik SD / Adik TK)
   │       2. Pilih Kelas aktif (mis. Kelas 4 / Kelas 3 / TK B)
   │       3. Cari atau Pilih Paket Soal (filter: Semua / Belum Selesai / Sudah Selesai)
   │       4. Pilih Mode Latihan / Ulangan → Kerjakan Soal (Auto-Save aktif)
   │       5. Selesai → Lihat Nilai, Bintang, Akumulasi & Pembahasan Jawaban
   │
   └──► (Orang Tua — Klik tombol "👨‍👩‍👧‍👦 Orang Tua")
           1. Masukkan PIN (default: 2026 — segera ganti di menu ☰ → ⚙️ Pengaturan & PIN)
           2. Tab ➕ Tambah → Buat paket soal baru (Smart Paste teks/WA/AI, Input Manual + Gambar/SVG, atau JSON)
           3. Tab 📚 Paket Soal → Lihat soal compact, tambah/edit/hapus per biji (+ gambar), atau Reset Skor
           4. Tab 🔴 Live   → Pantau pengerjaan anak secara real-time (refresh 5 detik)
           5. Tab 📊 Nilai  → Lihat rekap nilai & detail jawaban salah anak
           6. Tab 🕵️ Log   → Audit seluruh aktivitas anak & orang tua
```

### Tips Penggunaan di Rumah
1. **Ganti PIN Orang Tua pertama kali:** Masuk ke `👨‍👩‍👧‍👦 Orang Tua` → PIN default `2026` → menu `☰` → `⚙️ Pengaturan & PIN` → ubah ke PIN khusus (4–8 digit angka).
2. **Suara anak default nonaktif:** Jika ingin mengaktifkan efek suara Duolingo saat anak menjawab, aktifkan 1-klik di menu `⚙️ Pengaturan & PIN`.
3. **Buat Soal Cepat dari Buku/LKS:** Buka tab `➕ Tambah`, klik **Copy Prompt AI**, kirim ke ChatGPT/Gemini bersama foto materi, lalu tempel hasilnya di kotak Smart Paste dan klik Simpan.

---

## 🚀 Cara Implementasi (Hosting & Server Lokal)

### Kebutuhan Sistem (Sangat Ringan)
- **PHP 8.1 atau lebih baru** (disarankan PHP 8.2 / 8.3) dengan ekstensi bawaan **`pdo_sqlite`** aktif.
- **Tidak perlu MySQL / MariaDB** — database SQLite (`public/storage/cbt3r.sqlite`) dibuat otomatis saat pertama kali dibuka.
- *(Opsional)* **Python 3** jika ingin mengisi profil & soal contoh awal lewat `scripts/seed_sample.py`.

---

### Opsi 1: Deploy di Shared Hosting (cPanel / DirectAdmin)
1. **Unduh / Clone repositori ini:**
   ```bash
   git clone https://github.com/hosterbytedev/hb-cbtsoalmasbek.git
   ```
   *(Atau klik **Code → Download ZIP** di GitHub lalu ekstrak).*
2. **Siapkan folder domain/subdomain di Hosting** (misal `soal.domainanda.com` atau subfolder `public_html/soal`).
3. **Upload seluruh isi folder `public/`** ke root subdomain/subfolder tersebut:
   - `index.php`, `api.php`, `.htaccess`
   - `assets/` (`app.js`, `style.css`, `uploads/.htaccess`)
   - `storage/` (`.htaccess`)
4. **Pastikan hak akses folder:**
   - Folder `storage/` dan `assets/uploads/` harus *writable* oleh PHP (`chmod 750` atau `755`).
   - Pastikan `storage/.htaccess` ikut ter-upload agar file `.sqlite` dan `.secret` terlindungi dari akses publik.
5. **Isi profil anak awal (opsional tapi disarankan):**
   - Jalankan `python3 scripts/seed_sample.py` sekali, lalu upload `public/storage/cbt3r.sqlite` ke folder `storage/` hosting (atau isi tabel `children` & `grades` via SQLite).
6. **Buka di browser & ganti PIN Admin:**
   - Login ke **👨‍👩‍👧‍👦 Orang Tua** dengan PIN default **`2026`**, lalu segera ubah di **☰ → ⚙️ Pengaturan & PIN**.

---

### Opsi 2: Jalankan di Server Lokal (Laptop / PC / LAN Rumah)

#### Cara A — Paling Cepat (PHP Built-in Server / WSL / Linux / macOS)
```bash
git clone https://github.com/hosterbytedev/hb-cbtsoalmasbek.git
cd hb-cbtsoalmasbek

# Isi 3 profil contoh & 3 paket soal (termasuk soal SVG TK B):
python3 scripts/seed_sample.py

# Jalankan server lokal (bisa diakses dari HP anak di WiFi rumah yang sama):
php -S 0.0.0.0:8080 -t public
```
- Akses di laptop: `http://localhost:8080`
- Akses dari HP/tablet anak di WiFi yang sama: `http://<IP-LAPTOP-ANDA>:8080`

#### Cara B — Pakai XAMPP / Laragon (Windows)
1. Ekstrak proyek ini ke `C:\xampp\htdocs\soal` (atau `C:\laragon\www\soal`).
2. Pastikan `extension=pdo_sqlite` dan `extension=sqlite3` aktif di `php.ini`, lalu restart Apache.
3. Jalankan `python scripts/seed_sample.py` (opsional untuk data contoh), lalu buka `http://localhost/soal/public/`.

---

## 🤖 Prompt AI Siap Pakai (Setup, Soal & Pengembangan)

Salin salah satu prompt berikut ke ChatGPT, Gemini, Claude, Antigravity, atau Cursor sesuai kebutuhan:

### 1. Prompt Setup & Kustomisasi Profil Anak
```text
Saya baru mengunduh proyek open-source "HB CBT Soal Masbek" dari https://github.com/hosterbytedev/hb-cbtsoalmasbek
(stack: PHP 8.1+ Native PDO, SQLite3 WAL, Vanilla JS SPA tanpa framework).

Tolong bantu saya setup aplikasi ini untuk anak-anak kami:
- Target deploy: [Shared Hosting cPanel / DirectAdmin / Server Lokal XAMPP / Laragon / PHP Built-in]
- Daftar profil anak & kelasnya:
  1. [Nama Anak 1, mis. Ali — SD Kelas 5]
  2. [Nama Anak 2, mis. Hana — SD Kelas 2]
  3. [Nama Anak 3, mis. Zaki — TK B (mode ramah TK)]

Tugas Anda:
1. Pandu instalasi sampai aplikasi berjalan di browser.
2. Buatkan / modifikasi skrip seeder berbasis scripts/seed_sample.py sesuai profil anak di atas.
3. Pastikan file storage/.htaccess aktif melindungi database SQLite dan ingatkan saya mengganti PIN Orang Tua default (2026).
4. Tetap pertahankan atribusi sumber https://github.com/hosterbytedev/hb-cbtsoalmasbek dan dukungan Hosterbyte Dev Team.
```

### 2. Prompt Buat Paket Soal Baru (Siap Tempel ke Tab `➕ Tambah`)
```text
Buatkan 10 soal pilihan ganda untuk latihan anak kelas [ISI KELAS, mis. SD Kelas 4 / TK B]
mata pelajaran [ISI MAPEL, mis. Matematika / IPAS / Bahasa Arab / Bahasa Indonesia]
materi: [ISI MATERI].

Aturan wajib:
1. Bahasa Indonesia yang jelas, ramah anak, dan sesuai jenjang kelas.
2. Jika ada bahasa Arab, gunakan harakat lengkap.
3. Kunci jawaban (A, B, C, D) harus bervariasi dan seimbang.
4. Sertakan pembahasan singkat yang mudah dipahami anak di setiap soal.
5. Outputkan HANYA dalam format JSON siap import:
[
  {
    "number": 1,
    "question_text": "Teks soal...",
    "options": [
      {"key": "A", "text": "Pilihan A"},
      {"key": "B", "text": "Pilihan B"},
      {"key": "C", "text": "Pilihan C"},
      {"key": "D", "text": "Pilihan D"}
    ],
    "correct_key": "B",
    "explanation": "Pembahasan singkat..."
  }
]
```

### 3. Prompt Mengembangkan Fitur Baru
```text
Saya sedang mengembangkan proyek HB CBT Soal Masbek (https://github.com/hosterbytedev/hb-cbtsoalmasbek)
yang menggunakan PHP 8.1+ Native PDO + SQLite3 (WAL + busy_timeout=5000) + Vanilla JS SPA.

Saya ingin menambahkan fitur: [JELASKAN FITUR BARU].

Aturan wajib:
1. Pertahankan arsitektur ringan tanpa bundler/Node build step agar tetap jalan di shared hosting sederhana.
2. Gunakan migrasi SQLite non-destruktif di initSchema() dan transaksi $pdo->beginTransaction().
3. Catat aksi penting ke activity_logs lewat logActivity() dan jangan melemahkan proteksi PIN/HMAC/.htaccess.
4. Perbarui CHANGELOG.md, naikkan cache-buster $v di public/index.php, lalu siapkan commit & git tag SemVer.
```

---

## 🏷️ Panduan Versioning & Git Tag (Untuk Kontributor)

Setiap ada penambahan fitur baru atau perbaikan bug, mohon selalu perbarui **`CHANGELOG.md`** dan buat **Git Tag** mengikuti Semantic Versioning (`vMAJOR.MINOR.PATCH`):

```bash
# Contoh setelah menambah fitur baru (v1.0.1 -> v1.1.0):
git add .
git commit -m "feat: deskripsi singkat fitur baru"
git tag -a v1.1.0 -m "Release v1.1.0 - Deskripsi singkat fitur baru"
git push origin main
git push origin v1.1.0
```

- Gunakan `v1.0.x` (PATCH) untuk perbaikan bug / perbaikan teks / dokumentasi.
- Gunakan `v1.x.0` (MINOR) untuk penambahan fitur baru.
- Gunakan `v2.0.0` (MAJOR) jika ada perubahan struktur besar yang tidak kompatibel ke belakang.

---

## 📂 Struktur Proyek

```text
hb-cbtsoalmasbek/
├── public/                     # Folder yang di-upload ke hosting / web root
│   ├── index.php               # Entry point HTML & cache-buster versi aset ($v)
│   ├── api.php                 # Backend REST API (PHP Native PDO + SQLite3)
│   ├── .htaccess               # Security headers & routing rules
│   ├── assets/
│   │   ├── app.js              # Frontend SPA (Anak + Panel Orang Tua)
│   │   ├── style.css           # Styling responsif mobile-first ala Duolingo
│   │   └── uploads/            # Folder gambar soal (dilindungi .htaccess)
│   └── storage/
│       └── .htaccess           # Blokir akses publik ke .sqlite & .secret
├── scripts/
│   └── seed_sample.py          # Skrip opsional inisialisasi profil & soal contoh
├── CHANGELOG.md                # Catatan rilis tiap versi
├── LICENSE                     # Lisensi MIT
└── README.md                   # Dokumentasi utama ini
```

---

## 🤝 Lisensi, Kontribusi & Dukungan

- **Lisensi:** [MIT License](LICENSE) — bebas dipakai, dimodifikasi, dan disebarluaskan untuk pendidikan anak & generus.
- **Sumber Resource:** https://github.com/hosterbytedev/hb-cbtsoalmasbek
- **Didukung oleh:** **Hosterbyte Dev Team** — *semoga bermanfaat bagi perkembangan generus.*

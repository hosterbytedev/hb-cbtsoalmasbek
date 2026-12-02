# Changelog — HB CBT Soal Masbek (CBT-3R)

Semua perubahan penting pada proyek ini dicatat di berkas ini.
Format mengacu pada [Keep a Changelog](https://keepachangelog.com/id/1.0.0/) dan penomoran versi mengikuti [Semantic Versioning (SemVer)](https://semver.org/):
- **`vMAJOR.MINOR.PATCH`**
  - `MAJOR`: perubahan arsitektur besar / breaking change.
  - `MINOR`: penambahan fitur baru yang kompatibel ke belakang (contoh: `v1.0.0` → `v1.1.0`).
  - `PATCH`: perbaikan bug, hardening, atau update dokumentasi minor (contoh: `v1.0.0` → `v1.0.1`).

---

## [v1.2.5] - 2026-12-03

### Ditambahkan
- **Kamus Tag Kompetensi per Mapel (`E01`, `#1`):** Tabel SQLite `competency_tags`, seed kamus default idempoten per mata pelajaran, endpoint terautentikasi (`parent_competency_tags`, `parent_save_competency_tag`, `parent_toggle_competency_tag`), serta UI pengelola kamus tag di menu `⚙️ Pengaturan & PIN` Panel Orang Tua.

## [v1.2.4] - 2026-12-03

### Ditambahkan
- Menambahkan keterangan `Managed by hosterbyte.com` (tautan ke `https://hosterbyte.com`) pada footer informasi versi di beranda dan panel orang tua.

## [v1.2.3] - 2026-12-03

### Ditambahkan
- Menampilkan info **Versi** dan **Pembaruan terakhir** secara ringkas di bagian bawah halaman beranda serta panel orang tua (`public/index.php` sebagai sumber tunggal metadata build).

## [v1.2.2] - 2026-12-03

### Diperbarui
- Menyederhanakan query endpoint `home` di `public/api.php` agar langsung memilih field publik minimal tanpa subquery statistik, join sekolah, dan pembacaan `child_grades` yang tidak terpakai pada beranda.

## [v1.2.1] - 2026-12-03

### Diperbarui
- Beranda anak memiliki pilihan kelas dinamis, grid profil adaptif, kartu yang dapat diakses lewat keyboard, dan tautan daftar nama setelah daftar profil.
- Identitas lengkap dan sekolah tidak lagi tampil pada beranda/banner profil publik, atau dikirim sebagai data profil oleh endpoint publik `home`, `child`, `grade_exams`, dan `exam`. Panel orang tua tetap menyimpan data pengelolaan lengkap.

## [v1.2.0] - 2026-12-01

### Ditambahkan
- **Halaman Pendaftaran Nama Umum (`#/daftarnama` & `/daftarnama`):**
  - Formulir publik mandiri untuk mendaftarkan profil anak baru ke jenjang kelas yang sudah ada (nama panggilan, nama lengkap, sekolah, pilih jenjang, avatar emoji, warna profil, dan **Mode TK / PAUD** yang otomatis tercentang saat memilih jenjang TK/PAUD).
  - **Proteksi Anti-Bot & PIN Pendaftaran (`0102` default):** Verifikasi PIN pendaftaran di server (`register_pin_hash`), *honeypot field*, pembatasan percobaan PIN salah & spam (*rate limit* per IP 5x/10 menit -> HTTP `429`), serta pencegahan nama duplikat pada jenjang yang sama.
  - **Pengaturan PIN Daftar Nama:** Orang tua dapat mengubah PIN halaman pendaftaran umum di Panel Orang Tua (`⚙️ Pengaturan & PIN` → `parent_change_register_pin`), dan seluruh aktivitas pendaftaran/gagal PIN tercatat di **Log Aktivitas** (`public_register_child`, `public_register_fail`, `parent_change_reg_pin`).

## [v1.1.0] - 2026-11-30

### Ditambahkan
- **Mode Input Soal Manual (+ Gambar / SVG) pada Tab `➕ Tambah`**:
  - Menambahkan sub-tab **`✍️ Input Manual (+ Gambar)`** berdampingan dengan *Smart Paste* dan *Mode JSON* untuk membuat paket soal baru satu per satu langsung dari UI.
  - Mendukung unggah foto/gambar soal (`PNG/JPG/WEBP/GIF`, maks. 3 MB via `parent_upload_image`) atau tempel URL gambar / kode ilustrasi inline **`<svg>...</svg>`** (dengan *live preview*), 2–6 pilihan jawaban (`A–F`), kunci jawaban, dan pembahasan opsional.
  - Mode JSON dan *live preview* kini ikut mendukung & menampilkan `question_visual`.
- **Upload, Edit & Hapus Visual pada Bank Soal Per Biji (`parent_edit_question`, `openQuestionBankModal`)**:
  - Orang tua kini bisa mengunggah gambar baru, mengganti URL/`<svg>`, atau menghapus visual langsung saat menambah maupun mengedit soal per biji.
  - Aksi unggah gambar (`parent_upload_image`) kini ikut tercatat di **Log Aktivitas**.

### Diperbarui
- **Penyeragaman Label UI `"Paket Soal"`**: Mengubah seluruh label UI `"Paket"` menjadi **`"Paket Soal"`** secara konsisten di halaman beranda anak, detail kelas/ujian, rekap, dan panel Orang Tua (`+ Paket Soal`, tab `Paket Soal`, modal editor).

## [v1.0.1] - 2026-11-30

### Diperbarui
- Menyelaraskan dokumentasi [README.md](README.md) (penambahan bagian **Tips Penggunaan di Rumah** dan panduan rincian versioning `v1.0.x` / `v1.x.0` / `v2.0.0`) agar konsisten dengan mekanisme rilis & dokumentasi di `hb-cbtcaberawit`.

## [v1.0.0] - 2026-11-30

### Ditambahkan
- **Aplikasi CBT Keluarga / Anak (Zero-Login)** berbasis PHP 8.1+ Native PDO + SQLite3 (`WAL` + `busy_timeout=5000`) + Vanilla ES6 SPA responsif ala Duolingo.
- **Beranda Profil Anak Compact (Desktop 3-Kolom & Mobile Friendly):** Mendukung multi-anak dan multi-jenjang kelas (TK hingga SD/SMP), termasuk mode tampilan khusus TK dengan font besar & ilustrasi SVG.
- **2 Mode Pengerjaan:** Mode Latihan (cek langsung + pembahasan) dan Mode Ulangan (CBT), mendukung **Arab RTL berharakat** (`Noto Naskh Arabic`), gambar/SVG, acak urutan soal default aktif, serta **Auto-Save SQLite real-time**.
- **Panel `👨‍👩‍👧‍👦 Orang Tua` (Terkunci PIN, default `2026`):**
  - **🔴 Live Monitor:** Pantau pengerjaan anak secara *real-time* (skor live, posisi soal, benar/salah, perangkat & IP, auto-refresh 5 detik Play/Pause, toleransi baca 90s + heartbeat 10s).
  - **📊 Rekap Nilai & Snapshot Jawaban Salah:** Filter per anak, pencarian instan, serta detail jawaban salah yang tersimpan permanen (`review_snapshot_json`).
  - **🕵️ Log Aktivitas Lengkap:** Pencatatan aktivitas anak & orang tua (`open_child`, `start_exam`, `resume_exam`, `finish_exam`, `parent_login`, `parent_login_fail`, `parent_view_questions`, `parent_add_question`, `parent_edit_question`, `parent_delete_question`, `parent_create_exam`, `parent_create_grade`, `parent_delete`, `parent_reset`, `parent_setting`, `parent_change_pin`) lengkap dengan waktu WIB, IP, dan perangkat.
  - **📚 Bank Soal Compact & CRUD Per Biji (`parent_exam_questions`, `parent_add_question`, `parent_edit_question`, `parent_delete_question`):** Sticky search soal, grid 2 kolom di laptop & 1 kolom di HP, tambah/edit/hapus soal per biji (2–6 opsi `A–F`), auto re-numbering `1..N`, proteksi draft aktif (`HTTP 409`), dan *auto-freeze* riwayat nilai lama.
  - **➕ Tambah Paket + Smart Paste & Prompt AI 1-Klik:** Generator prompt AI buat soal baru / ekstrak dari foto dokumen + parser teks/WA/JSON + live preview validasi.
  - **⚙️ Pengaturan:** Kontrol suara anak (default **OFF**) & ganti PIN Orang Tua.
- **Skrip Seeder Contoh (`scripts/seed_sample.py`):** Inisialisasi cepat 3 profil contoh & 3 paket soal (termasuk soal bergambar SVG).
- **Dokumentasi Lengkap:** `README.md` (alur aplikasi, panduan pakai, deploy hosting & lokal, prompt AI siap pakai) dan lisensi MIT.

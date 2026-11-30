# Changelog — HB CBT Soal Masbek (CBT-3R)

Semua perubahan penting pada proyek ini dicatat di berkas ini.
Format mengacu pada [Keep a Changelog](https://keepachangelog.com/id/1.0.0/) dan penomoran versi mengikuti [Semantic Versioning (SemVer)](https://semver.org/):
- **`vMAJOR.MINOR.PATCH`**
  - `MAJOR`: perubahan arsitektur besar / breaking change.
  - `MINOR`: penambahan fitur baru yang kompatibel ke belakang (contoh: `v1.0.0` → `v1.1.0`).
  - `PATCH`: perbaikan bug, hardening, atau update dokumentasi minor (contoh: `v1.0.0` → `v1.0.1`).

---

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

# Spec: Tag Kompetensi per Soal & Analisis Belajar (Panel Orang Tua)

- **Tanggal:** 3 Desember 2026
- **Status:** Disetujui melalui sesi `/grill-me` (siap implementasi bertahap)
- **Cakupan Rilis Tahap 1:** `E01`–`E05` (Kamus tag, skema/editor tag, pemetaan bertahap soal lama, API analisis kompetensi, dan tab UI `Kompetensi` + *drill-down* bukti jawaban).
- **Di luar Rilis Tahap 1:** Deteksi tren lintas periode & rekomendasi paket harian otomatis (`E06`–`E07`).

---

## 1. Masalah & Tujuan

Saat ini hasil latihan di Panel Orang Tua baru menunjukkan skor per paket dan paket yang nilai terakhirnya di bawah 80. Orang tua belum bisa melihat topik/kompetensi mana yang sudah dikuasai anak dan mana yang masih lemah di lintas paket.

**Tujuan Tahap 1:**
1. Menandai setiap soal dengan satu tag kompetensi baku per mata pelajaran.
2. Menyajikan ringkasan kekuatan dan materi yang perlu dilatih di tab **Kompetensi** pada Panel Orang Tua, lengkap dengan cakupan data dan penelusuran langsung ke soal serta jawaban sumbernya.

---

## 2. Keputusan Desain (Hasil `/grill-me`)

### 2.1 Struktur Data & Kamus Tag (`E01`–`E02`)
- **Satu tag utama per soal:** Menambahkan kolom non-destruktif `competency_tag TEXT NOT NULL DEFAULT ''` pada tabel `questions` (via pengecekan `PRAGMA table_info(questions)` + `ALTER TABLE` di `initSchema()`).
- **Kamus tag terkelola (`competency_tags`):**
  - Tabel SQLite baru `competency_tags (id, subject, slug, label, is_active, sort_order, created_at)` dengan indeks unik pada `(subject, slug)`.
  - Kamus default per mata pelajaran di-seed otomatis secara idempoten dari konfigurasi kode jika tabel masih kosong/belum punya entri mapel tersebut.
  - Orang tua/pengelola dapat **menambah** atau **menonaktifkan** tag dari Panel Orang Tua (`⚙️ Pengaturan` / pengelola tag), sehingga penamaan tetap konsisten tanpa perlu deploy ulang kode.
- **Kompatibilitas soal lama:** Soal tanpa tag (`competency_tag = ''`) tetap berfungsi normal dan dihitung dalam kategori `"Belum dipetakan"` (tidak dipaksa masuk persentase penguasaan).

### 2.2 Pemetaan Bertahap Soal Lama (`E03`)
- Soal lama tidak diwajibkan bertag secara instan saat migrasi.
- Pengisian dilakukan bertahap per jenjang/mapel menggunakan skrip bantu berbasis AI yang menghasilkan usulan tag dari kamus baku, lalu ditinjau manusia sebelum ditulis ke database.
- Form tambah/edit soal (manual, *Smart Paste*, JSON, dan editor bank soal per biji) menyediakan pilihan `competency_tag` sesuai mata pelajaran paket.

### 2.3 Aturan Metrik & Data Historis (`E04`)
- **Unit hitung:** Untuk setiap pasangan `(child_id, exam_id)`, hanya mengambil **percobaan terakhir** (*latest attempt*) agar pengulangan latihan yang sama tidak menggembungkan atau mendistorsi skor kompetensi.
- **Penentuan tag pada percobaan:**
  - Percobaan baru (`submit`) membekukan `competency_tag` ke dalam setiap item di `review_snapshot_json`.
  - Percobaan lama yang snapshot-nya belum menyimpan `competency_tag` memetakan `question_id` ke `questions.competency_tag` saat ini (diberi catatan cakupan bahwa tag mengikuti data soal terbaru; bila `question_id` sudah dihapus, masuk kategori `"Tidak diketahui"`).
  - Percobaan lama yang `review_snapshot_json`-nya kosong tidak dijadikan dasar kesimpulan otomatis tanpa peringatan keterbatasan.
- **Syarat minimal sampel & ambang status:**
  - `< 5` soal bertag terjawab → **`Sampel Terbatas`** (ditampilkan jumlah benar/total tanpa label kemampuan).
  - `>= 5` soal dan akurasi `>= 80%` → **`Kuat`**
  - `>= 5` soal dan akurasi `60%–79%` → **`Cukup`**
  - `>= 5` soal dan akurasi `< 60%` → **`Perlu Latihan`**
- **Transparansi angka:** Setiap baris kompetensi selalu menampilkan pembilang/penyebut (`benar/total soal`), jumlah paket sumber, dan jumlah soal `"Belum dipetakan"` pada periode yang dipilih.

### 2.4 Antarmuka Panel Orang Tua (`E05`)
- Menambah tab khusus **`Kompetensi`** di sidebar Panel Orang Tua (terautentikasi token orang tua, `HTTP 401` tanpa token) dengan:
  - Filter **Anak** dan **Rentang Waktu** (`Semua`, `7 hari`, `30 hari`, `90 hari`).
  - Banner cakupan data (total soal bertag vs belum dipetakan + catatan percobaan terakhir per paket).
  - Pengelompokan status (**Perlu Latihan**, **Cukup**, **Kuat**, **Sampel Terbatas**), memakai teks + badge warna (bukan warna saja).
  - Aksi **Lihat bukti soal** (*drill-down*) yang menampilkan daftar soal dan jawaban anak (menggunakan modal detail percobaan yang sudah ada).
- Pada kartu anak di tab **Ringkasan**, tampilkan ringkasan singkat (maksimal 1–2 tag terkuat / perlu latihan) dengan tautan cepat ke tab **Kompetensi**.

---

## 3. Batas Keamanan & Privasi

- Semua endpoint analisis kompetensi dan manajemen kamus tag wajib melewati `requireParent($appSecret)`.
- Endpoint publik (`home`, `child`, `grade_exams`, `exam`) tidak mengekspos ringkasan analisis kompetensi orang tua; saat `exam` dibuka anak, `competency_tag` tidak perlu ditampilkan di UI pengerjaan anak.
- Query SQL wajib memakai *prepared statements* dengan parameter terikat.

---

## 4. Kriteria Penerimaan Tahap 1

- [ ] Kamus `competency_tags` ter-seed aman, mendukung tambah/nonaktifkan tag dari Panel Orang Tua tanpa duplikasi `(subject, slug)`.
- [ ] Kolom `questions.competency_tag` terpasang non-destruktif; soal lama tanpa tag tetap berjalan normal.
- [ ] `submit` membekukan `competency_tag` di `review_snapshot_json`; percobaan lama memetakan tag dari `questions` dengan penanda keterbatasan yang jelas.
- [ ] Endpoint analisis kompetensi menolak akses tanpa token (`401`), hanya menghitung percobaan terakhir per `(child_id, exam_id)`, dan memisahkan soal `"Belum dipetakan"`.
- [ ] Tab **Kompetensi** terbaca rapi di desktop dan ponsel (`390 px`) tanpa overflow horizontal, serta mendukung *drill-down* ke soal/jawaban sumber.

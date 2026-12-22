-- ============================================================================
-- LAUNDRY DIGITAL SDIT CAHAYA QURANI — SKEMA DATABASE NEON POSTGRESQL
-- ============================================================================
-- Cara penggunaan di Neon Console (https://console.neon.tech):
-- 1. Buka project Anda -> pilih menu "SQL Editor".
-- 2. Tempel seluruh isi file ini lalu klik tombol "Run".
-- 3. Salin Connection String (DATABASE_URL) dari menu Dashboard / Connect.
-- 4. Tambahkan DATABASE_URL ke panel Settings -> Secrets di server aplikasi.
--
-- Catatan: Skrip ini idempoten (aman dijalankan berulang kali).
-- ============================================================================

CREATE TABLE IF NOT EXISTS data_kelas (
  id TEXT PRIMARY KEY,
  nama_kelas TEXT NOT NULL UNIQUE,
  tingkat INTEGER NOT NULL,
  wali_kelas TEXT NOT NULL DEFAULT '',
  urutan INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS data_siswa (
  id TEXT PRIMARY KEY,
  nis TEXT NOT NULL UNIQUE,
  nama_lengkap TEXT NOT NULL,
  kelas TEXT NOT NULL,
  no_wa_ortu TEXT NOT NULL,
  kode_verifikasi TEXT NOT NULL DEFAULT '',
  status_akun TEXT NOT NULL DEFAULT 'BELUM_AKTIF'
    CHECK (status_akun IN ('BELUM_AKTIF', 'AKTIF', 'NONAKTIF')),
  pin_hash TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_siswa_kelas ON data_siswa (kelas);

CREATE TABLE IF NOT EXISTS data_admin (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  jabatan TEXT NOT NULL DEFAULT 'Admin Laundry',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transaksi_laundry (
  id TEXT PRIMARY KEY,
  nomor_transaksi TEXT NOT NULL UNIQUE,
  tanggal_masuk TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  siswa_id TEXT NOT NULL DEFAULT '',
  nis TEXT NOT NULL,
  nama_siswa TEXT NOT NULL,
  kelas TEXT NOT NULL,
  layanan TEXT NOT NULL DEFAULT 'Cuci dan kering',
  berat_kg NUMERIC(10, 2) NOT NULL CHECK (berat_kg > 0),
  tarif_per_kg INTEGER NOT NULL CHECK (tarif_per_kg > 0),
  total_biaya INTEGER NOT NULL CHECK (total_biaya >= 0),
  status_pembayaran TEXT NOT NULL DEFAULT 'BELUM_DIBAYAR'
    CHECK (status_pembayaran IN ('BELUM_DIBAYAR', 'MENUNGGU_KONFIRMASI', 'SUDAH_DIBAYAR')),
  metode_pembayaran TEXT NOT NULL DEFAULT '',
  status_laundry TEXT NOT NULL DEFAULT 'MENUNGGU_ANTREAN'
    CHECK (status_laundry IN ('MENUNGGU_ANTREAN', 'SEDANG_DICUCI', 'PROSES_PENGERINGAN', 'SIAP_DIAMBIL', 'SUDAH_DISERAHKAN')),
  nama_admin TEXT NOT NULL DEFAULT '',
  catatan TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trx_nis ON transaksi_laundry (nis);
CREATE INDEX IF NOT EXISTS idx_trx_kelas ON transaksi_laundry (kelas);
CREATE INDEX IF NOT EXISTS idx_trx_tanggal ON transaksi_laundry (tanggal_masuk DESC);

CREATE TABLE IF NOT EXISTS pembayaran (
  id TEXT PRIMARY KEY,
  transaksi_id TEXT NOT NULL,
  nomor_transaksi TEXT NOT NULL,
  nis TEXT NOT NULL,
  nama_siswa TEXT NOT NULL,
  kelas TEXT NOT NULL,
  jumlah INTEGER NOT NULL CHECK (jumlah >= 0),
  metode TEXT NOT NULL CHECK (metode IN ('TUNAI', 'TRANSFER')),
  status TEXT NOT NULL CHECK (status IN ('BELUM_DIBAYAR', 'MENUNGGU_KONFIRMASI', 'SUDAH_DIBAYAR')),
  referensi_transfer TEXT NOT NULL DEFAULT '',
  nama_admin TEXT NOT NULL DEFAULT '',
  catatan TEXT NOT NULL DEFAULT '',
  tanggal_bayar TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pay_trx ON pembayaran (transaksi_id);

CREATE TABLE IF NOT EXISTS riwayat_status (
  id TEXT PRIMARY KEY,
  transaksi_id TEXT NOT NULL,
  nomor_transaksi TEXT NOT NULL,
  status_sebelumnya TEXT NOT NULL DEFAULT '',
  status_baru TEXT NOT NULL,
  diubah_oleh TEXT NOT NULL DEFAULT '',
  catatan TEXT NOT NULL DEFAULT '',
  waktu_perubahan TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_trx ON riwayat_status (transaksi_id);

CREATE TABLE IF NOT EXISTS riwayat_notifikasi (
  id TEXT PRIMARY KEY,
  transaksi_id TEXT NOT NULL,
  nomor_transaksi TEXT NOT NULL,
  nis TEXT NOT NULL,
  nama_siswa TEXT NOT NULL,
  kelas TEXT NOT NULL,
  nomor_tujuan TEXT NOT NULL,
  jenis_pesan TEXT NOT NULL CHECK (jenis_pesan IN ('CUCIAN_MASUK', 'SIAP_DIAMBIL', 'PEMBAYARAN')),
  isi_pesan TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('DISIAPKAN_ADMIN', 'DITANDAI_TERKIRIM_ADMIN')),
  dibuat_oleh TEXT NOT NULL DEFAULT '',
  tanggal_dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tanggal_ditandai_kirim TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS pengaturan (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS riwayat_aktivitas (
  id TEXT PRIMARY KEY,
  waktu TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  aktor TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'STUDENT')),
  aksi TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_log_waktu ON riwayat_aktivitas (waktu DESC);

-- Seed 13 kelas resmi SDIT Cahaya Qurani (idempoten)
INSERT INTO data_kelas (id, nama_kelas, tingkat, wali_kelas, urutan) VALUES
  ('KLS-01', 'Kelas 1 Al-Fatih', 1, '', 1),
  ('KLS-02', 'Kelas 1 An-Nur', 1, '', 2),
  ('KLS-03', 'Kelas 2 Al-Falah', 2, '', 3),
  ('KLS-04', 'Kelas 2 Ar-Rahman', 2, '', 4),
  ('KLS-05', 'Kelas 3 Al-Kautsar', 3, '', 5),
  ('KLS-06', 'Kelas 3 Al-Ikhlas', 3, '', 6),
  ('KLS-07', 'Kelas 4 Al-Azhar', 4, '', 7),
  ('KLS-08', 'Kelas 4 As-Salam', 4, '', 8),
  ('KLS-09', 'Kelas 5 Al-Hikmah', 5, '', 9),
  ('KLS-10', 'Kelas 5 Al-Bayan', 5, '', 10),
  ('KLS-11', 'Kelas 5 Al-Madinah', 5, '', 11),
  ('KLS-12', 'Kelas 6 Al-Aqsha', 6, '', 12),
  ('KLS-13', 'Kelas 6 Al-Furqan', 6, '', 13)
ON CONFLICT (id) DO NOTHING;

-- Seed pengaturan awal (tarif Rp8.000/kg)
INSERT INTO pengaturan (key, value) VALUES
  ('namaSekolah', 'SDIT Cahaya Qurani'),
  ('namaLayananLaundry', 'Laundry Digital SDIT Cahaya Qurani'),
  ('alamatSekolah', 'Lingkungan Kampus SDIT Cahaya Qurani'),
  ('nomorTeleponSekolah', ''),
  ('tarifPerKg', '8000'),
  ('jenisLayananDefault', 'Cuci dan kering'),
  ('footerNota', 'Terima kasih telah menggunakan layanan Laundry SDIT Cahaya Qurani.')
ON CONFLICT (key) DO NOTHING;

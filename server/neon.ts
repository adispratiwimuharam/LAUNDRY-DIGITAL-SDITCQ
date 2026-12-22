import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolClient } from 'pg';
import { DEFAULT_CLASSES, DEFAULT_SETTINGS } from '../src/shared/constants.ts';
import type {
  ActivityLogRecord,
  AdminAccount,
  LaundryStatus,
  LaundryTransaction,
  NotificationRecord,
  NotificationStatus,
  NotificationType,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  SchoolClass,
  SheetsDatabaseState,
  StatusHistoryRecord,
  StudentAccountStatus,
  StudentRecord,
  UserRole,
} from '../src/shared/types.ts';

const SCHEMA_SQL_PATH = path.resolve(process.cwd(), 'db', 'neon_schema.sql');

const EMBEDDED_NEON_SCHEMA_SQL = `-- LAUNDRY DIGITAL SDIT CAHAYA QURANI — SKEMA DATABASE NEON POSTGRESQL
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

INSERT INTO pengaturan (key, value) VALUES
  ('namaSekolah', 'SDIT Cahaya Qurani'),
  ('namaLayananLaundry', 'Laundry Digital SDIT Cahaya Qurani'),
  ('alamatSekolah', 'Lingkungan Kampus SDIT Cahaya Qurani'),
  ('nomorTeleponSekolah', ''),
  ('tarifPerKg', '8000'),
  ('jenisLayananDefault', 'Cuci dan kering'),
  ('footerNota', 'Terima kasih telah menggunakan layanan Laundry SDIT Cahaya Qurani.')
ON CONFLICT (key) DO NOTHING;
`;

let pool: Pool | null = null;
let poolUrl = '';
let schemaInitialized = false;

export function getNeonConfig(): { configured: boolean; hostLabel: string } {
  const raw = (process.env.DATABASE_URL || '').trim();
  if (!raw) {
    return { configured: false, hostLabel: '' };
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      return { configured: false, hostLabel: '' };
    }
    return { configured: true, hostLabel: parsed.hostname };
  } catch {
    return { configured: false, hostLabel: '' };
  }
}

export function getNeonSchemaSql(): string {
  try {
    if (fs.existsSync(SCHEMA_SQL_PATH)) {
      return fs.readFileSync(SCHEMA_SQL_PATH, 'utf8');
    }
  } catch {
    // Gunakan fallback embedded SQL pada lingkungan serverless (mis. Vercel)
  }
  return EMBEDDED_NEON_SCHEMA_SQL;
}

function getPool(): Pool {
  const raw = (process.env.DATABASE_URL || '').trim();
  if (!raw) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada environment server.');
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('Format DATABASE_URL tidak valid.');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL harus menggunakan skema postgresql:// atau postgres://.');
  }

  if (pool && poolUrl === raw) {
    return pool;
  }

  if (pool) {
    void pool.end().catch(() => {});
  }

  const isLocal =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '::1';

  pool = new Pool({
    connectionString: raw,
    ssl: isLocal ? false : { rejectUnauthorized: true },
    max: process.env.VERCEL ? 3 : 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
  });
  poolUrl = raw;
  schemaInitialized = false;
  return pool;
}

export async function ensureNeonSchema(): Promise<void> {
  const p = getPool();
  if (schemaInitialized) return;
  const sql = getNeonSchemaSql();
  const client = await p.connect();
  try {
    await client.query(sql);
    schemaInitialized = true;
  } catch (err) {
    console.error('Neon schema init error:', err);
    throw new Error('Gagal menginisialisasi tabel database Neon PostgreSQL.', { cause: err });
  } finally {
    client.release();
  }
}

function toIso(v: unknown): string {
  if (!v) return '';
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

export async function testNeonConnection(): Promise<{
  ok: boolean;
  message: string;
  databaseName?: string;
  tables?: string[];
}> {
  const cfg = getNeonConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      message:
        'DATABASE_URL belum diatur di panel Settings -> Secrets server. Tambahkan connection string Neon PostgreSQL terlebih dahulu.',
    };
  }
  const p = getPool();
  try {
    const res = await p.query<{ db: string }>(
      'SELECT current_database() AS db'
    );
    const tablesRes = await p.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' ORDER BY table_name`
    );
    return {
      ok: true,
      databaseName: res.rows[0]?.db || '',
      tables: tablesRes.rows.map((r) => r.table_name),
      message: `Berhasil terhubung ke database Neon PostgreSQL (${res.rows[0]?.db || cfg.hostLabel}).`,
    };
  } catch (err) {
    console.error('Neon test connection error:', err);
    return {
      ok: false,
      message:
        'Gagal terhubung ke Neon PostgreSQL. Periksa kembali DATABASE_URL, SSL mode (sslmode=require), dan status database di Neon Console.',
    };
  }
}

export async function initNeonTables(): Promise<{ ok: boolean; message: string }> {
  schemaInitialized = false;
  await ensureNeonSchema();
  return {
    ok: true,
    message: 'Seluruh tabel, indeks, 13 kelas resmi, dan pengaturan awal berhasil dibuat di Neon PostgreSQL.',
  };
}

export async function readNeonState(): Promise<SheetsDatabaseState> {
  await ensureNeonSchema();
  const p = getPool();

  try {
    const [
      kelasRes,
      siswaRes,
      adminRes,
      trxRes,
      payRes,
      statusRes,
      notifRes,
      settingRes,
      logRes,
    ] = await Promise.all([
      p.query('SELECT id, nama_kelas, tingkat, wali_kelas, urutan FROM data_kelas ORDER BY urutan ASC'),
      p.query(
        `SELECT id, nis, nama_lengkap, kelas, no_wa_ortu, kode_verifikasi, status_akun, pin_hash, created_at, updated_at
         FROM data_siswa ORDER BY nama_lengkap ASC`
      ),
      p.query(
        `SELECT id, nama, email, password_hash, jabatan, created_at, updated_at
         FROM data_admin ORDER BY created_at ASC`
      ),
      p.query(
        `SELECT id, nomor_transaksi, tanggal_masuk, siswa_id, nis, nama_siswa, kelas, layanan,
                berat_kg, tarif_per_kg, total_biaya, status_pembayaran, metode_pembayaran,
                status_laundry, nama_admin, catatan, created_at, updated_at
         FROM transaksi_laundry ORDER BY tanggal_masuk DESC`
      ),
      p.query(
        `SELECT id, transaksi_id, nomor_transaksi, nis, nama_siswa, kelas, jumlah, metode,
                status, referensi_transfer, nama_admin, catatan, tanggal_bayar, verified_at, created_at
         FROM pembayaran ORDER BY created_at DESC`
      ),
      p.query(
        `SELECT id, transaksi_id, nomor_transaksi, status_sebelumnya, status_baru, diubah_oleh, catatan, waktu_perubahan
         FROM riwayat_status ORDER BY waktu_perubahan DESC`
      ),
      p.query(
        `SELECT id, transaksi_id, nomor_transaksi, nis, nama_siswa, kelas, nomor_tujuan,
                jenis_pesan, isi_pesan, status, dibuat_oleh, tanggal_dibuat, tanggal_ditandai_kirim
         FROM riwayat_notifikasi ORDER BY tanggal_dibuat DESC`
      ),
      p.query('SELECT key, value, updated_at FROM pengaturan'),
      p.query(
        `SELECT id, waktu, aktor, role, aksi, detail
         FROM riwayat_aktivitas ORDER BY waktu DESC LIMIT 500`
      ),
    ]);

    const settingsMap: Record<string, string> = {
      namaSekolah: DEFAULT_SETTINGS.namaSekolah,
      namaLayananLaundry: DEFAULT_SETTINGS.namaLayananLaundry,
      alamatSekolah: DEFAULT_SETTINGS.alamatSekolah,
      nomorTeleponSekolah: DEFAULT_SETTINGS.nomorTeleponSekolah,
      tarifPerKg: String(DEFAULT_SETTINGS.tarifPerKg),
      jenisLayananDefault: DEFAULT_SETTINGS.jenisLayananDefault,
      footerNota: DEFAULT_SETTINGS.footerNota,
    };
    let latestSettingUpdate = new Date().toISOString();
    for (const row of settingRes.rows) {
      if (row.key) {
        settingsMap[String(row.key)] = String(row.value ?? '');
        if (row.updated_at) latestSettingUpdate = toIso(row.updated_at);
      }
    }
    const safeTarif = Number(settingsMap.tarifPerKg);

    const DATA_KELAS: SchoolClass[] =
      kelasRes.rows.length > 0
        ? kelasRes.rows.map((r) => ({
            id: String(r.id),
            namaKelas: String(r.nama_kelas),
            tingkat: Number(r.tingkat) || 1,
            waliKelas: String(r.wali_kelas || ''),
            urutan: Number(r.urutan) || 1,
          }))
        : DEFAULT_CLASSES.map((c) => ({ ...c }));

    const DATA_SISWA: StudentRecord[] = siswaRes.rows.map((r) => ({
      id: String(r.id),
      nis: String(r.nis),
      namaLengkap: String(r.nama_lengkap),
      kelas: String(r.kelas),
      noWaOrtu: String(r.no_wa_ortu || ''),
      kodeVerifikasi: String(r.kode_verifikasi || ''),
      statusAkun: String(r.status_akun || 'BELUM_AKTIF') as StudentAccountStatus,
      pinHash: r.pin_hash ? String(r.pin_hash) : '',
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    }));

    const DATA_ADMIN: AdminAccount[] = adminRes.rows.map((r) => ({
      id: String(r.id),
      nama: String(r.nama),
      email: String(r.email),
      passwordHash: String(r.password_hash || ''),
      jabatan: String(r.jabatan || 'Admin Laundry'),
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    }));

    const TRANSAKSI_LAUNDRY: LaundryTransaction[] = trxRes.rows.map((r) => ({
      id: String(r.id),
      nomorTransaksi: String(r.nomor_transaksi),
      tanggalMasuk: toIso(r.tanggal_masuk),
      siswaId: String(r.siswa_id || ''),
      nis: String(r.nis),
      namaSiswa: String(r.nama_siswa),
      kelas: String(r.kelas),
      layanan: String(r.layanan || 'Cuci dan kering'),
      beratKg: Number(r.berat_kg) || 0,
      tarifPerKg: Number(r.tarif_per_kg) || 8000,
      totalBiaya: Number(r.total_biaya) || 0,
      statusPembayaran: String(r.status_pembayaran || 'BELUM_DIBAYAR') as PaymentStatus,
      metodePembayaran: String(r.metode_pembayaran || '') as PaymentMethod | '',
      statusLaundry: String(r.status_laundry || 'MENUNGGU_ANTREAN') as LaundryStatus,
      namaAdmin: String(r.nama_admin || ''),
      catatan: String(r.catatan || ''),
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    }));

    const PEMBAYARAN: PaymentRecord[] = payRes.rows.map((r) => ({
      id: String(r.id),
      transaksiId: String(r.transaksi_id),
      nomorTransaksi: String(r.nomor_transaksi),
      nis: String(r.nis),
      namaSiswa: String(r.nama_siswa),
      kelas: String(r.kelas),
      jumlah: Number(r.jumlah) || 0,
      metode: String(r.metode || 'TUNAI') as PaymentMethod,
      status: String(r.status || 'SUDAH_DIBAYAR') as PaymentStatus,
      referensiTransfer: String(r.referensi_transfer || ''),
      namaAdmin: String(r.nama_admin || ''),
      catatan: String(r.catatan || ''),
      tanggalBayar: toIso(r.tanggal_bayar),
      verifiedAt: String(r.verified_at || ''),
      createdAt: toIso(r.created_at),
    }));

    const RIWAYAT_STATUS: StatusHistoryRecord[] = statusRes.rows.map((r) => ({
      id: String(r.id),
      transaksiId: String(r.transaksi_id),
      nomorTransaksi: String(r.nomor_transaksi),
      statusSebelumnya: String(r.status_sebelumnya || '') as LaundryStatus | '',
      statusBaru: String(r.status_baru) as LaundryStatus,
      diubahOleh: String(r.diubah_oleh || ''),
      catatan: String(r.catatan || ''),
      waktuPerubahan: toIso(r.waktu_perubahan),
    }));

    const RIWAYAT_NOTIFIKASI: NotificationRecord[] = notifRes.rows.map((r) => ({
      id: String(r.id),
      transaksiId: String(r.transaksi_id),
      nomorTransaksi: String(r.nomor_transaksi),
      nis: String(r.nis),
      namaSiswa: String(r.nama_siswa),
      kelas: String(r.kelas),
      nomorTujuan: String(r.nomor_tujuan),
      jenisPesan: String(r.jenis_pesan) as NotificationType,
      isiPesan: String(r.isi_pesan),
      status: String(r.status) as NotificationStatus,
      dibuatOleh: String(r.dibuat_oleh || ''),
      tanggalDibuat: toIso(r.tanggal_dibuat),
      tanggalDitandaiKirim: String(r.tanggal_ditandai_kirim || ''),
    }));

    const RIWAYAT_AKTIVITAS: ActivityLogRecord[] = logRes.rows.map((r) => ({
      id: String(r.id),
      waktu: toIso(r.waktu),
      aktor: String(r.aktor),
      role: String(r.role) as UserRole,
      aksi: String(r.aksi),
      detail: String(r.detail || ''),
    }));

    return {
      DATA_KELAS,
      DATA_SISWA,
      DATA_ADMIN,
      TRANSAKSI_LAUNDRY,
      PEMBAYARAN,
      RIWAYAT_STATUS,
      RIWAYAT_NOTIFIKASI,
      RIWAYAT_AKTIVITAS,
      PENGATURAN: {
        namaSekolah: settingsMap.namaSekolah,
        namaLayananLaundry: settingsMap.namaLayananLaundry,
        alamatSekolah: settingsMap.alamatSekolah,
        nomorTeleponSekolah: settingsMap.nomorTeleponSekolah,
        tarifPerKg: Number.isFinite(safeTarif) && safeTarif >= 500 ? safeTarif : 8000,
        jenisLayananDefault: settingsMap.jenisLayananDefault,
        footerNota: settingsMap.footerNota,
        updatedAt: latestSettingUpdate,
      },
    };
  } catch (err) {
    console.error('Neon read error:', err);
    throw new Error('Gagal membaca data dari Neon PostgreSQL.', { cause: err });
  }
}

async function replaceTableRows(client: PoolClient, state: SheetsDatabaseState): Promise<void> {
  await client.query('DELETE FROM data_kelas');
  for (const k of state.DATA_KELAS) {
    await client.query(
      `INSERT INTO data_kelas (id, nama_kelas, tingkat, wali_kelas, urutan)
       VALUES ($1, $2, $3, $4, $5)`,
      [k.id, k.namaKelas, Number(k.tingkat) || 1, k.waliKelas || '', Number(k.urutan) || 1]
    );
  }

  await client.query('DELETE FROM data_siswa');
  for (const s of state.DATA_SISWA) {
    await client.query(
      `INSERT INTO data_siswa (id, nis, nama_lengkap, kelas, no_wa_ortu, kode_verifikasi, status_akun, pin_hash, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        s.id,
        s.nis,
        s.namaLengkap,
        s.kelas,
        s.noWaOrtu,
        s.kodeVerifikasi || '',
        s.statusAkun || 'BELUM_AKTIF',
        s.pinHash || '',
        s.createdAt || new Date().toISOString(),
        s.updatedAt || new Date().toISOString(),
      ]
    );
  }

  await client.query('DELETE FROM data_admin');
  for (const a of state.DATA_ADMIN) {
    await client.query(
      `INSERT INTO data_admin (id, nama, email, password_hash, jabatan, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        a.id,
        a.nama,
        a.email,
        a.passwordHash,
        a.jabatan || 'Admin Laundry',
        a.createdAt || new Date().toISOString(),
        a.updatedAt || new Date().toISOString(),
      ]
    );
  }

  await client.query('DELETE FROM transaksi_laundry');
  for (const t of state.TRANSAKSI_LAUNDRY) {
    await client.query(
      `INSERT INTO transaksi_laundry
       (id, nomor_transaksi, tanggal_masuk, siswa_id, nis, nama_siswa, kelas, layanan,
        berat_kg, tarif_per_kg, total_biaya, status_pembayaran, metode_pembayaran,
        status_laundry, nama_admin, catatan, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        t.id,
        t.nomorTransaksi,
        t.tanggalMasuk || new Date().toISOString(),
        t.siswaId || '',
        t.nis,
        t.namaSiswa,
        t.kelas,
        t.layanan || 'Cuci dan kering',
        Number(t.beratKg) || 0.01,
        Math.round(Number(t.tarifPerKg) || 8000),
        Math.round(Number(t.totalBiaya) || 0),
        t.statusPembayaran || 'BELUM_DIBAYAR',
        t.metodePembayaran || '',
        t.statusLaundry || 'MENUNGGU_ANTREAN',
        t.namaAdmin || '',
        t.catatan || '',
        t.createdAt || new Date().toISOString(),
        t.updatedAt || new Date().toISOString(),
      ]
    );
  }

  await client.query('DELETE FROM pembayaran');
  for (const pay of state.PEMBAYARAN) {
    await client.query(
      `INSERT INTO pembayaran
       (id, transaksi_id, nomor_transaksi, nis, nama_siswa, kelas, jumlah, metode,
        status, referensi_transfer, nama_admin, catatan, tanggal_bayar, verified_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        pay.id,
        pay.transaksiId,
        pay.nomorTransaksi,
        pay.nis,
        pay.namaSiswa,
        pay.kelas,
        Math.round(Number(pay.jumlah) || 0),
        pay.metode,
        pay.status,
        pay.referensiTransfer || '',
        pay.namaAdmin || '',
        pay.catatan || '',
        pay.tanggalBayar || new Date().toISOString(),
        pay.verifiedAt || '',
        pay.createdAt || new Date().toISOString(),
      ]
    );
  }

  await client.query('DELETE FROM riwayat_status');
  for (const h of state.RIWAYAT_STATUS) {
    await client.query(
      `INSERT INTO riwayat_status
       (id, transaksi_id, nomor_transaksi, status_sebelumnya, status_baru, diubah_oleh, catatan, waktu_perubahan)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        h.id,
        h.transaksiId,
        h.nomorTransaksi,
        h.statusSebelumnya || '',
        h.statusBaru,
        h.diubahOleh || '',
        h.catatan || '',
        h.waktuPerubahan || new Date().toISOString(),
      ]
    );
  }

  await client.query('DELETE FROM riwayat_notifikasi');
  for (const n of state.RIWAYAT_NOTIFIKASI) {
    await client.query(
      `INSERT INTO riwayat_notifikasi
       (id, transaksi_id, nomor_transaksi, nis, nama_siswa, kelas, nomor_tujuan,
        jenis_pesan, isi_pesan, status, dibuat_oleh, tanggal_dibuat, tanggal_ditandai_kirim)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        n.id,
        n.transaksiId,
        n.nomorTransaksi,
        n.nis,
        n.namaSiswa,
        n.kelas,
        n.nomorTujuan,
        n.jenisPesan,
        n.isiPesan,
        n.status,
        n.dibuatOleh || '',
        n.tanggalDibuat || new Date().toISOString(),
        n.tanggalDitandaiKirim || '',
      ]
    );
  }

  const now = new Date().toISOString();
  const settingEntries: Array<[string, string]> = [
    ['namaSekolah', state.PENGATURAN.namaSekolah],
    ['namaLayananLaundry', state.PENGATURAN.namaLayananLaundry],
    ['alamatSekolah', state.PENGATURAN.alamatSekolah],
    ['nomorTeleponSekolah', state.PENGATURAN.nomorTeleponSekolah],
    ['tarifPerKg', String(state.PENGATURAN.tarifPerKg)],
    ['jenisLayananDefault', state.PENGATURAN.jenisLayananDefault],
    ['footerNota', state.PENGATURAN.footerNota],
  ];
  for (const [k, v] of settingEntries) {
    await client.query(
      `INSERT INTO pengaturan (key, value, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
      [k, v, now]
    );
  }

  await client.query('DELETE FROM riwayat_aktivitas');
  for (const l of state.RIWAYAT_AKTIVITAS.slice(0, 500)) {
    await client.query(
      `INSERT INTO riwayat_aktivitas (id, waktu, aktor, role, aksi, detail)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [l.id, l.waktu || now, l.aktor, l.role, l.aksi, l.detail || '']
    );
  }
}

export async function writeNeonState(state: SheetsDatabaseState): Promise<void> {
  await ensureNeonSchema();
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    await replaceTableRows(client, state);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Neon write error:', err);
    throw new Error('Gagal menyimpan data ke Neon PostgreSQL.', { cause: err });
  } finally {
    client.release();
  }
}

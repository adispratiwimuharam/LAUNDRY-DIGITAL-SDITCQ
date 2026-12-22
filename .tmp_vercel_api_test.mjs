// server.ts
import dotenv from "dotenv";
import fs3 from "node:fs";
import path3 from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { z } from "zod";

// src/shared/constants.ts
var DEFAULT_CLASSES = [
  { id: "KLS-01", namaKelas: "Kelas 1 Al-Fatih", tingkat: 1, waliKelas: "", urutan: 1 },
  { id: "KLS-02", namaKelas: "Kelas 1 An-Nur", tingkat: 1, waliKelas: "", urutan: 2 },
  { id: "KLS-03", namaKelas: "Kelas 2 Al-Falah", tingkat: 2, waliKelas: "", urutan: 3 },
  { id: "KLS-04", namaKelas: "Kelas 2 Ar-Rahman", tingkat: 2, waliKelas: "", urutan: 4 },
  { id: "KLS-05", namaKelas: "Kelas 3 Al-Kautsar", tingkat: 3, waliKelas: "", urutan: 5 },
  { id: "KLS-06", namaKelas: "Kelas 3 Al-Ikhlas", tingkat: 3, waliKelas: "", urutan: 6 },
  { id: "KLS-07", namaKelas: "Kelas 4 Al-Azhar", tingkat: 4, waliKelas: "", urutan: 7 },
  { id: "KLS-08", namaKelas: "Kelas 4 As-Salam", tingkat: 4, waliKelas: "", urutan: 8 },
  { id: "KLS-09", namaKelas: "Kelas 5 Al-Hikmah", tingkat: 5, waliKelas: "", urutan: 9 },
  { id: "KLS-10", namaKelas: "Kelas 5 Al-Bayan", tingkat: 5, waliKelas: "", urutan: 10 },
  { id: "KLS-11", namaKelas: "Kelas 5 Al-Madinah", tingkat: 5, waliKelas: "", urutan: 11 },
  { id: "KLS-12", namaKelas: "Kelas 6 Al-Aqsha", tingkat: 6, waliKelas: "", urutan: 12 },
  { id: "KLS-13", namaKelas: "Kelas 6 Al-Furqan", tingkat: 6, waliKelas: "", urutan: 13 }
];
var DEFAULT_SETTINGS = {
  namaSekolah: "SDIT Cahaya Qurani",
  namaLayananLaundry: "Laundry Digital SDIT Cahaya Qurani",
  alamatSekolah: "Lingkungan Kampus SDIT Cahaya Qurani",
  nomorTeleponSekolah: "",
  tarifPerKg: 8e3,
  jenisLayananDefault: "Cuci dan kering",
  footerNota: "Terima kasih telah menggunakan layanan Laundry SDIT Cahaya Qurani.",
  updatedAt: (/* @__PURE__ */ new Date()).toISOString()
};
function formatRupiah(amount) {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(safe);
}
function formatWeight(kg) {
  const safe = Number.isFinite(kg) ? kg : 0;
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 2
  }).format(safe);
}
function shortClassName(namaKelas) {
  return namaKelas.replace(/^Kelas\s+/i, "");
}
function normalizeClassKey(raw) {
  return String(raw || "").toLowerCase().replace(/^kelas\s*/i, "").replace(/[^a-z0-9]/g, "");
}
function stripArabicArticle(key) {
  return key.replace(/^([1-6])(al|an|ar|as)/, "$1");
}
function matchOfficialClass(rawKelas, classes) {
  const key = normalizeClassKey(rawKelas);
  if (!key) return void 0;
  for (const c of classes) {
    if (normalizeClassKey(c.namaKelas) === key) {
      return c.namaKelas;
    }
  }
  const stripped = stripArabicArticle(key);
  const candidates = classes.filter(
    (c) => stripArabicArticle(normalizeClassKey(c.namaKelas)) === stripped
  );
  return candidates.length === 1 ? candidates[0].namaKelas : void 0;
}
function normalizeIndonesianPhone(raw) {
  let digits = String(raw || "").replace(/[^\d]/g, "");
  if (!digits) {
    return { valid: false, formatted: "", error: "Nomor WhatsApp kosong." };
  }
  if (digits.startsWith("0062")) {
    digits = digits.slice(2);
  }
  let normalized = digits;
  if (normalized.startsWith("0")) {
    normalized = `62${normalized.slice(1)}`;
  } else if (normalized.startsWith("8")) {
    normalized = `62${normalized}`;
  } else if (!normalized.startsWith("62")) {
    return {
      valid: false,
      formatted: "",
      error: "Format nomor Indonesia harus diawali 08, 8, +62, atau 62."
    };
  }
  if (normalized.length < 10 || normalized.length > 15) {
    return {
      valid: false,
      formatted: "",
      error: "Panjang nomor WhatsApp tidak valid (10-15 digit)."
    };
  }
  return { valid: true, formatted: normalized };
}
function maskPhoneNumber(raw) {
  const norm = normalizeIndonesianPhone(raw);
  const target = norm.valid ? norm.formatted : String(raw || "").replace(/[^\d]/g, "");
  if (target.length <= 4) return "\u2022\u2022\u2022\u2022";
  return `${"\u2022".repeat(Math.max(4, target.length - 4))}${target.slice(-4)}`;
}
function buildWhatsAppMessage(type, trx) {
  const totalFormatted = formatRupiah(trx.totalBiaya);
  const beratFormatted = formatWeight(trx.beratKg);
  if (type === "CUCIAN_MASUK") {
    return `Assalamu'alaikum Ayah/Bunda.

Kami informasikan bahwa cucian ananda ${trx.namaSiswa} kelas ${trx.kelas} telah diterima oleh Laundry SDIT Cahaya Qurani.

Nomor transaksi: ${trx.nomorTransaksi}
Berat cucian: ${beratFormatted} kg
Total biaya: ${totalFormatted}

Terima kasih.`;
  }
  if (type === "SIAP_DIAMBIL") {
    return `Assalamu'alaikum Ayah/Bunda.

Alhamdulillah, cucian ananda ${trx.namaSiswa} kelas ${trx.kelas} sudah siap diambil.

Nomor transaksi: ${trx.nomorTransaksi}
Total biaya: ${totalFormatted}

Silakan melakukan pengambilan di bagian laundry sekolah.

Terima kasih.`;
  }
  return `Assalamu'alaikum Ayah/Bunda.

Pembayaran laundry ananda ${trx.namaSiswa} kelas ${trx.kelas} telah kami terima.

Nomor transaksi: ${trx.nomorTransaksi}
Total pembayaran: ${totalFormatted}
Status: LUNAS

Terima kasih.`;
}
function buildWhatsAppUrl(phoneRaw, message) {
  const normalized = normalizeIndonesianPhone(phoneRaw);
  if (!normalized.valid) {
    return {
      valid: false,
      url: "",
      phone: "",
      error: normalized.error || "Nomor WhatsApp tidak valid."
    };
  }
  const encoded = encodeURIComponent(message);
  return {
    valid: true,
    phone: normalized.formatted,
    url: `https://wa.me/${normalized.formatted}?text=${encoded}`
  };
}

// server/security.ts
import crypto from "node:crypto";
var EPHEMERAL_SECRET = crypto.randomBytes(32).toString("hex");
function getSessionSecret() {
  const fromEnv = (process.env.SESSION_SECRET || "").trim();
  if (fromEnv.length >= 16) return fromEnv;
  const stableSeed = (process.env.DATABASE_URL || "").trim() || (process.env.GAS_WEB_APP_URL || "").trim() || (process.env.ADMIN_PASSWORD || "").trim();
  if (stableSeed) {
    return crypto.createHash("sha256").update(`sdit-cahaya-qurani-laundry-session-v1:${stableSeed}`).digest("hex");
  }
  return EPHEMERAL_SECRET;
}
function hashSecret(raw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(raw, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifySecret(raw, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(raw, salt, 64);
    const keyBuf = Buffer.from(keyHex, "hex");
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}
function timingSafeStringEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
var revokedTokenIds = /* @__PURE__ */ new Map();
var SESSION_TTL_MS = 1e3 * 60 * 60 * 12;
function signPayload(payloadB64) {
  return crypto.createHmac("sha256", getSessionSecret()).update(payloadB64).digest("base64url");
}
function createSession(user) {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const jti = crypto.randomBytes(12).toString("base64url");
  const payload = { u: user, exp: expiresAt, jti };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(payloadB64);
  cleanupRevokedTokens();
  return { token: `${payloadB64}.${sig}`, expiresAt };
}
function verifySessionToken(bearerToken) {
  if (!bearerToken) return null;
  const parts = bearerToken.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;
  const expectedSig = signPayload(payloadB64);
  if (!timingSafeStringEqual(sig, expectedSig)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!payload || !payload.u || typeof payload.exp !== "number") return null;
  if (payload.exp < Date.now()) return null;
  if (payload.jti && revokedTokenIds.has(payload.jti)) return null;
  return payload.u;
}
function revokeSessionToken(bearerToken) {
  if (!bearerToken) return;
  const parts = bearerToken.split(".");
  if (parts.length !== 2) return;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (payload?.jti && typeof payload.exp === "number") {
      revokedTokenIds.set(payload.jti, payload.exp);
    }
  } catch {
  }
}
function cleanupRevokedTokens() {
  const now = Date.now();
  for (const [jti, exp] of revokedTokenIds.entries()) {
    if (exp < now) {
      revokedTokenIds.delete(jti);
    }
  }
}
function validateGoogleAppsScriptUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) {
    return { valid: false, error: "URL Google Apps Script wajib diisi." };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "Format URL tidak valid." };
  }
  if (parsed.protocol !== "https:") {
    return { valid: false, error: "URL Google Apps Script wajib menggunakan HTTPS." };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === "docs.google.com") {
    return {
      valid: false,
      error: "Itu adalah URL Google Sheets, bukan Web App. Deploy Code.gs dari menu Ekstensi -> Apps Script -> Deploy -> New deployment -> Web app, lalu salin URL script.google.com/macros/s/.../exec."
    };
  }
  const allowedHosts = /* @__PURE__ */ new Set(["script.google.com", "script.googleusercontent.com"]);
  if (!allowedHosts.has(hostname)) {
    return {
      valid: false,
      error: "URL harus mengarah ke domain resmi script.google.com."
    };
  }
  if (!parsed.pathname.includes("/macros/") && hostname === "script.google.com") {
    return {
      valid: false,
      error: "Gunakan URL Web App hasil deployment (/macros/s/.../exec)."
    };
  }
  return { valid: true, url: parsed };
}
var rateBuckets = /* @__PURE__ */ new Map();
function checkRateLimit(key, maxRequests, windowMs) {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}
function generateId(prefix) {
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}
function generateTransactionNumber(existingNumbers) {
  const now = /* @__PURE__ */ new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const prefix = `LDR-${yyyy}${mm}${dd}-`;
  let seq = 1;
  for (const num of existingNumbers) {
    if (num.startsWith(prefix)) {
      const tail = Number(num.slice(prefix.length));
      if (Number.isFinite(tail) && tail >= seq) {
        seq = tail + 1;
      }
    }
  }
  let candidate = `${prefix}${String(seq).padStart(4, "0")}`;
  while (existingNumbers.has(candidate)) {
    seq += 1;
    candidate = `${prefix}${String(seq).padStart(4, "0")}`;
  }
  return candidate;
}
function generateVerificationCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

// server/store.ts
import fs2 from "node:fs";
import path2 from "node:path";

// server/neon.ts
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
var SCHEMA_SQL_PATH = path.resolve(process.cwd(), "db", "neon_schema.sql");
var EMBEDDED_NEON_SCHEMA_SQL = `-- LAUNDRY DIGITAL SDIT CAHAYA QURANI \u2014 SKEMA DATABASE NEON POSTGRESQL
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
var pool = null;
var poolUrl = "";
var schemaInitialized = false;
function getNeonConfig() {
  const raw = (process.env.DATABASE_URL || "").trim();
  if (!raw) {
    return { configured: false, hostLabel: "" };
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
      return { configured: false, hostLabel: "" };
    }
    return { configured: true, hostLabel: parsed.hostname };
  } catch {
    return { configured: false, hostLabel: "" };
  }
}
function getNeonSchemaSql() {
  try {
    if (fs.existsSync(SCHEMA_SQL_PATH)) {
      return fs.readFileSync(SCHEMA_SQL_PATH, "utf8");
    }
  } catch {
  }
  return EMBEDDED_NEON_SCHEMA_SQL;
}
function getPool() {
  const raw = (process.env.DATABASE_URL || "").trim();
  if (!raw) {
    throw new Error("DATABASE_URL belum dikonfigurasi pada environment server.");
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Format DATABASE_URL tidak valid.");
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL harus menggunakan skema postgresql:// atau postgres://.");
  }
  if (pool && poolUrl === raw) {
    return pool;
  }
  if (pool) {
    void pool.end().catch(() => {
    });
  }
  const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "::1";
  pool = new Pool({
    connectionString: raw,
    ssl: isLocal ? false : { rejectUnauthorized: true },
    max: process.env.VERCEL ? 3 : 5,
    idleTimeoutMillis: 3e4,
    connectionTimeoutMillis: 15e3
  });
  poolUrl = raw;
  schemaInitialized = false;
  return pool;
}
async function ensureNeonSchema() {
  const p = getPool();
  if (schemaInitialized) return;
  const sql = getNeonSchemaSql();
  const client = await p.connect();
  try {
    await client.query(sql);
    schemaInitialized = true;
  } catch (err) {
    console.error("Neon schema init error:", err);
    throw new Error("Gagal menginisialisasi tabel database Neon PostgreSQL.", { cause: err });
  } finally {
    client.release();
  }
}
function toIso(v) {
  if (!v) return "";
  if (v instanceof Date) return v.toISOString();
  return String(v);
}
async function testNeonConnection() {
  const cfg = getNeonConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      message: "DATABASE_URL belum diatur di panel Settings -> Secrets server. Tambahkan connection string Neon PostgreSQL terlebih dahulu."
    };
  }
  const p = getPool();
  try {
    const res = await p.query(
      "SELECT current_database() AS db"
    );
    const tablesRes = await p.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' ORDER BY table_name`
    );
    return {
      ok: true,
      databaseName: res.rows[0]?.db || "",
      tables: tablesRes.rows.map((r) => r.table_name),
      message: `Berhasil terhubung ke database Neon PostgreSQL (${res.rows[0]?.db || cfg.hostLabel}).`
    };
  } catch (err) {
    console.error("Neon test connection error:", err);
    return {
      ok: false,
      message: "Gagal terhubung ke Neon PostgreSQL. Periksa kembali DATABASE_URL, SSL mode (sslmode=require), dan status database di Neon Console."
    };
  }
}
async function initNeonTables() {
  schemaInitialized = false;
  await ensureNeonSchema();
  return {
    ok: true,
    message: "Seluruh tabel, indeks, 13 kelas resmi, dan pengaturan awal berhasil dibuat di Neon PostgreSQL."
  };
}
async function readNeonState() {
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
      logRes
    ] = await Promise.all([
      p.query("SELECT id, nama_kelas, tingkat, wali_kelas, urutan FROM data_kelas ORDER BY urutan ASC"),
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
      p.query("SELECT key, value, updated_at FROM pengaturan"),
      p.query(
        `SELECT id, waktu, aktor, role, aksi, detail
         FROM riwayat_aktivitas ORDER BY waktu DESC LIMIT 500`
      )
    ]);
    const settingsMap = {
      namaSekolah: DEFAULT_SETTINGS.namaSekolah,
      namaLayananLaundry: DEFAULT_SETTINGS.namaLayananLaundry,
      alamatSekolah: DEFAULT_SETTINGS.alamatSekolah,
      nomorTeleponSekolah: DEFAULT_SETTINGS.nomorTeleponSekolah,
      tarifPerKg: String(DEFAULT_SETTINGS.tarifPerKg),
      jenisLayananDefault: DEFAULT_SETTINGS.jenisLayananDefault,
      footerNota: DEFAULT_SETTINGS.footerNota
    };
    let latestSettingUpdate = (/* @__PURE__ */ new Date()).toISOString();
    for (const row of settingRes.rows) {
      if (row.key) {
        settingsMap[String(row.key)] = String(row.value ?? "");
        if (row.updated_at) latestSettingUpdate = toIso(row.updated_at);
      }
    }
    const safeTarif = Number(settingsMap.tarifPerKg);
    const DATA_KELAS = kelasRes.rows.length > 0 ? kelasRes.rows.map((r) => ({
      id: String(r.id),
      namaKelas: String(r.nama_kelas),
      tingkat: Number(r.tingkat) || 1,
      waliKelas: String(r.wali_kelas || ""),
      urutan: Number(r.urutan) || 1
    })) : DEFAULT_CLASSES.map((c) => ({ ...c }));
    const DATA_SISWA = siswaRes.rows.map((r) => ({
      id: String(r.id),
      nis: String(r.nis),
      namaLengkap: String(r.nama_lengkap),
      kelas: String(r.kelas),
      noWaOrtu: String(r.no_wa_ortu || ""),
      kodeVerifikasi: String(r.kode_verifikasi || ""),
      statusAkun: String(r.status_akun || "BELUM_AKTIF"),
      pinHash: r.pin_hash ? String(r.pin_hash) : "",
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at)
    }));
    const DATA_ADMIN = adminRes.rows.map((r) => ({
      id: String(r.id),
      nama: String(r.nama),
      email: String(r.email),
      passwordHash: String(r.password_hash || ""),
      jabatan: String(r.jabatan || "Admin Laundry"),
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at)
    }));
    const TRANSAKSI_LAUNDRY = trxRes.rows.map((r) => ({
      id: String(r.id),
      nomorTransaksi: String(r.nomor_transaksi),
      tanggalMasuk: toIso(r.tanggal_masuk),
      siswaId: String(r.siswa_id || ""),
      nis: String(r.nis),
      namaSiswa: String(r.nama_siswa),
      kelas: String(r.kelas),
      layanan: String(r.layanan || "Cuci dan kering"),
      beratKg: Number(r.berat_kg) || 0,
      tarifPerKg: Number(r.tarif_per_kg) || 8e3,
      totalBiaya: Number(r.total_biaya) || 0,
      statusPembayaran: String(r.status_pembayaran || "BELUM_DIBAYAR"),
      metodePembayaran: String(r.metode_pembayaran || ""),
      statusLaundry: String(r.status_laundry || "MENUNGGU_ANTREAN"),
      namaAdmin: String(r.nama_admin || ""),
      catatan: String(r.catatan || ""),
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at)
    }));
    const PEMBAYARAN = payRes.rows.map((r) => ({
      id: String(r.id),
      transaksiId: String(r.transaksi_id),
      nomorTransaksi: String(r.nomor_transaksi),
      nis: String(r.nis),
      namaSiswa: String(r.nama_siswa),
      kelas: String(r.kelas),
      jumlah: Number(r.jumlah) || 0,
      metode: String(r.metode || "TUNAI"),
      status: String(r.status || "SUDAH_DIBAYAR"),
      referensiTransfer: String(r.referensi_transfer || ""),
      namaAdmin: String(r.nama_admin || ""),
      catatan: String(r.catatan || ""),
      tanggalBayar: toIso(r.tanggal_bayar),
      verifiedAt: String(r.verified_at || ""),
      createdAt: toIso(r.created_at)
    }));
    const RIWAYAT_STATUS = statusRes.rows.map((r) => ({
      id: String(r.id),
      transaksiId: String(r.transaksi_id),
      nomorTransaksi: String(r.nomor_transaksi),
      statusSebelumnya: String(r.status_sebelumnya || ""),
      statusBaru: String(r.status_baru),
      diubahOleh: String(r.diubah_oleh || ""),
      catatan: String(r.catatan || ""),
      waktuPerubahan: toIso(r.waktu_perubahan)
    }));
    const RIWAYAT_NOTIFIKASI = notifRes.rows.map((r) => ({
      id: String(r.id),
      transaksiId: String(r.transaksi_id),
      nomorTransaksi: String(r.nomor_transaksi),
      nis: String(r.nis),
      namaSiswa: String(r.nama_siswa),
      kelas: String(r.kelas),
      nomorTujuan: String(r.nomor_tujuan),
      jenisPesan: String(r.jenis_pesan),
      isiPesan: String(r.isi_pesan),
      status: String(r.status),
      dibuatOleh: String(r.dibuat_oleh || ""),
      tanggalDibuat: toIso(r.tanggal_dibuat),
      tanggalDitandaiKirim: String(r.tanggal_ditandai_kirim || "")
    }));
    const RIWAYAT_AKTIVITAS = logRes.rows.map((r) => ({
      id: String(r.id),
      waktu: toIso(r.waktu),
      aktor: String(r.aktor),
      role: String(r.role),
      aksi: String(r.aksi),
      detail: String(r.detail || "")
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
        tarifPerKg: Number.isFinite(safeTarif) && safeTarif >= 500 ? safeTarif : 8e3,
        jenisLayananDefault: settingsMap.jenisLayananDefault,
        footerNota: settingsMap.footerNota,
        updatedAt: latestSettingUpdate
      }
    };
  } catch (err) {
    console.error("Neon read error:", err);
    throw new Error("Gagal membaca data dari Neon PostgreSQL.", { cause: err });
  }
}
async function replaceTableRows(client, state) {
  await client.query("DELETE FROM data_kelas");
  for (const k of state.DATA_KELAS) {
    await client.query(
      `INSERT INTO data_kelas (id, nama_kelas, tingkat, wali_kelas, urutan)
       VALUES ($1, $2, $3, $4, $5)`,
      [k.id, k.namaKelas, Number(k.tingkat) || 1, k.waliKelas || "", Number(k.urutan) || 1]
    );
  }
  await client.query("DELETE FROM data_siswa");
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
        s.kodeVerifikasi || "",
        s.statusAkun || "BELUM_AKTIF",
        s.pinHash || "",
        s.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
        s.updatedAt || (/* @__PURE__ */ new Date()).toISOString()
      ]
    );
  }
  await client.query("DELETE FROM data_admin");
  for (const a of state.DATA_ADMIN) {
    await client.query(
      `INSERT INTO data_admin (id, nama, email, password_hash, jabatan, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        a.id,
        a.nama,
        a.email,
        a.passwordHash,
        a.jabatan || "Admin Laundry",
        a.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
        a.updatedAt || (/* @__PURE__ */ new Date()).toISOString()
      ]
    );
  }
  await client.query("DELETE FROM transaksi_laundry");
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
        t.tanggalMasuk || (/* @__PURE__ */ new Date()).toISOString(),
        t.siswaId || "",
        t.nis,
        t.namaSiswa,
        t.kelas,
        t.layanan || "Cuci dan kering",
        Number(t.beratKg) || 0.01,
        Math.round(Number(t.tarifPerKg) || 8e3),
        Math.round(Number(t.totalBiaya) || 0),
        t.statusPembayaran || "BELUM_DIBAYAR",
        t.metodePembayaran || "",
        t.statusLaundry || "MENUNGGU_ANTREAN",
        t.namaAdmin || "",
        t.catatan || "",
        t.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
        t.updatedAt || (/* @__PURE__ */ new Date()).toISOString()
      ]
    );
  }
  await client.query("DELETE FROM pembayaran");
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
        pay.referensiTransfer || "",
        pay.namaAdmin || "",
        pay.catatan || "",
        pay.tanggalBayar || (/* @__PURE__ */ new Date()).toISOString(),
        pay.verifiedAt || "",
        pay.createdAt || (/* @__PURE__ */ new Date()).toISOString()
      ]
    );
  }
  await client.query("DELETE FROM riwayat_status");
  for (const h of state.RIWAYAT_STATUS) {
    await client.query(
      `INSERT INTO riwayat_status
       (id, transaksi_id, nomor_transaksi, status_sebelumnya, status_baru, diubah_oleh, catatan, waktu_perubahan)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        h.id,
        h.transaksiId,
        h.nomorTransaksi,
        h.statusSebelumnya || "",
        h.statusBaru,
        h.diubahOleh || "",
        h.catatan || "",
        h.waktuPerubahan || (/* @__PURE__ */ new Date()).toISOString()
      ]
    );
  }
  await client.query("DELETE FROM riwayat_notifikasi");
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
        n.dibuatOleh || "",
        n.tanggalDibuat || (/* @__PURE__ */ new Date()).toISOString(),
        n.tanggalDitandaiKirim || ""
      ]
    );
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const settingEntries = [
    ["namaSekolah", state.PENGATURAN.namaSekolah],
    ["namaLayananLaundry", state.PENGATURAN.namaLayananLaundry],
    ["alamatSekolah", state.PENGATURAN.alamatSekolah],
    ["nomorTeleponSekolah", state.PENGATURAN.nomorTeleponSekolah],
    ["tarifPerKg", String(state.PENGATURAN.tarifPerKg)],
    ["jenisLayananDefault", state.PENGATURAN.jenisLayananDefault],
    ["footerNota", state.PENGATURAN.footerNota]
  ];
  for (const [k, v] of settingEntries) {
    await client.query(
      `INSERT INTO pengaturan (key, value, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
      [k, v, now]
    );
  }
  await client.query("DELETE FROM riwayat_aktivitas");
  for (const l of state.RIWAYAT_AKTIVITAS.slice(0, 500)) {
    await client.query(
      `INSERT INTO riwayat_aktivitas (id, waktu, aktor, role, aksi, detail)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [l.id, l.waktu || now, l.aktor, l.role, l.aksi, l.detail || ""]
    );
  }
}
async function writeNeonState(state) {
  await ensureNeonSchema();
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query("BEGIN");
    await replaceTableRows(client, state);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    console.error("Neon write error:", err);
    throw new Error("Gagal menyimpan data ke Neon PostgreSQL.", { cause: err });
  } finally {
    client.release();
  }
}

// server/store.ts
var DATA_DIR = process.env.VERCEL ? path2.resolve("/tmp", "laundry-data") : path2.resolve(process.cwd(), "data");
var LOCAL_DB_PATH = path2.resolve(DATA_DIR, "laundry_db.json");
function createEmptyState() {
  return {
    DATA_KELAS: DEFAULT_CLASSES.map((c) => ({ ...c })),
    DATA_SISWA: [],
    DATA_ADMIN: [],
    TRANSAKSI_LAUNDRY: [],
    PEMBAYARAN: [],
    RIWAYAT_STATUS: [],
    RIWAYAT_NOTIFIKASI: [],
    PENGATURAN: { ...DEFAULT_SETTINGS, updatedAt: (/* @__PURE__ */ new Date()).toISOString() },
    RIWAYAT_AKTIVITAS: []
  };
}
function normalizeState(raw) {
  const base = createEmptyState();
  if (!raw || typeof raw !== "object") return base;
  const classes = Array.isArray(raw.DATA_KELAS) && raw.DATA_KELAS.length > 0 ? raw.DATA_KELAS : base.DATA_KELAS;
  const mergedSettings = raw.PENGATURAN && typeof raw.PENGATURAN === "object" ? { ...base.PENGATURAN, ...raw.PENGATURAN } : base.PENGATURAN;
  const safeTarif = Number(mergedSettings.tarifPerKg);
  mergedSettings.tarifPerKg = Number.isFinite(safeTarif) && safeTarif >= 500 ? safeTarif : 8e3;
  return {
    DATA_KELAS: classes,
    DATA_SISWA: Array.isArray(raw.DATA_SISWA) ? raw.DATA_SISWA.filter(Boolean) : [],
    DATA_ADMIN: Array.isArray(raw.DATA_ADMIN) ? raw.DATA_ADMIN.filter(Boolean) : [],
    TRANSAKSI_LAUNDRY: Array.isArray(raw.TRANSAKSI_LAUNDRY) ? raw.TRANSAKSI_LAUNDRY.filter(Boolean).map((t) => ({
      ...t,
      beratKg: Number(t.beratKg) || 0,
      tarifPerKg: Number(t.tarifPerKg) || mergedSettings.tarifPerKg,
      totalBiaya: Number(t.totalBiaya) || 0
    })) : [],
    PEMBAYARAN: Array.isArray(raw.PEMBAYARAN) ? raw.PEMBAYARAN.filter(Boolean).map((p) => ({
      ...p,
      jumlah: Number(p.jumlah) || 0
    })) : [],
    RIWAYAT_STATUS: Array.isArray(raw.RIWAYAT_STATUS) ? raw.RIWAYAT_STATUS.filter(Boolean) : [],
    RIWAYAT_NOTIFIKASI: Array.isArray(raw.RIWAYAT_NOTIFIKASI) ? raw.RIWAYAT_NOTIFIKASI.filter(Boolean) : [],
    PENGATURAN: mergedSettings,
    RIWAYAT_AKTIVITAS: Array.isArray(raw.RIWAYAT_AKTIVITAS) ? raw.RIWAYAT_AKTIVITAS.filter(Boolean) : []
  };
}
function ensureLocalDbDir() {
  if (!fs2.existsSync(DATA_DIR)) {
    fs2.mkdirSync(DATA_DIR, { recursive: true });
  }
}
function readLocalState() {
  ensureLocalDbDir();
  if (!fs2.existsSync(LOCAL_DB_PATH)) {
    const empty = createEmptyState();
    fs2.writeFileSync(LOCAL_DB_PATH, JSON.stringify(empty, null, 2), "utf8");
    return empty;
  }
  try {
    const content = fs2.readFileSync(LOCAL_DB_PATH, "utf8");
    return normalizeState(JSON.parse(content));
  } catch {
    const empty = createEmptyState();
    fs2.writeFileSync(LOCAL_DB_PATH, JSON.stringify(empty, null, 2), "utf8");
    return empty;
  }
}
function writeLocalState(state) {
  ensureLocalDbDir();
  const tmpPath = `${LOCAL_DB_PATH}.tmp`;
  fs2.writeFileSync(tmpPath, JSON.stringify(state, null, 2), "utf8");
  fs2.renameSync(tmpPath, LOCAL_DB_PATH);
}
function getGasConfig() {
  const url = (process.env.GAS_WEB_APP_URL || "").trim();
  const secret = (process.env.GAS_API_SECRET || "").trim();
  if (!url) {
    return { url: "", secret, configured: false };
  }
  const check = validateGoogleAppsScriptUrl(url);
  return {
    url: check.valid && check.url ? check.url.toString() : "",
    secret,
    configured: check.valid
  };
}
async function callGasApi(urlStr, secret, action, extraPayload = {}) {
  const check = validateGoogleAppsScriptUrl(urlStr);
  if (!check.valid || !check.url) {
    throw new Error(check.error || "URL Google Apps Script tidak valid.");
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15e3);
  try {
    const res = await fetch(check.url.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        apiSecret: secret,
        ...extraPayload
      }),
      redirect: "follow",
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`Google Apps Script mengembalikan status HTTP ${res.status}.`);
    }
    const text = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(
        'Respons Google Apps Script bukan JSON valid. Pastikan Web App di-deploy dengan akses "Anyone".'
      );
    }
    if (!parsed.ok) {
      throw new Error(parsed.error || "Permintaan Google Apps Script gagal.");
    }
    return parsed;
  } finally {
    clearTimeout(timeout);
  }
}
async function testGasConnection(candidateUrl, candidateSecret) {
  const active = getGasConfig();
  const url = (candidateUrl || active.url || "").trim();
  const secret = candidateSecret !== void 0 && candidateSecret !== "" ? candidateSecret : active.secret;
  const check = validateGoogleAppsScriptUrl(url);
  if (!check.valid) {
    return { ok: false, message: check.error || "URL tidak valid." };
  }
  const result = await callGasApi(url, secret, "ping");
  return {
    ok: true,
    spreadsheetName: result.spreadsheetName,
    sheets: result.sheets,
    message: `Berhasil terhubung ke Google Sheets${result.spreadsheetName ? ` (${result.spreadsheetName})` : ""}.`
  };
}
var mutationQueue = Promise.resolve();
async function readDatabase() {
  const neon = getNeonConfig();
  if (neon.configured) {
    const state = await readNeonState();
    return { state, storageMode: "NEON_POSTGRES" };
  }
  const gas = getGasConfig();
  if (gas.configured) {
    const resp = await callGasApi(
      gas.url,
      gas.secret,
      "readAll"
    );
    const normalized = normalizeState(resp.data);
    if (normalized.DATA_KELAS.length === 0) {
      normalized.DATA_KELAS = DEFAULT_CLASSES.map((c) => ({ ...c }));
    }
    return { state: normalized, storageMode: "GOOGLE_SHEETS" };
  }
  return { state: readLocalState(), storageMode: "LOCAL_SERVER" };
}
function mutateDatabase(mutator) {
  const job = mutationQueue.then(async () => {
    const neon = getNeonConfig();
    if (neon.configured) {
      const state = await readNeonState();
      const result = await mutator(state);
      await writeNeonState(state);
      return result;
    }
    const gas = getGasConfig();
    if (gas.configured) {
      const resp = await callGasApi(
        gas.url,
        gas.secret,
        "readAll"
      );
      const state = normalizeState(resp.data);
      const result = await mutator(state);
      await callGasApi(gas.url, gas.secret, "writeAll", { data: state });
      return result;
    } else {
      const state = readLocalState();
      const result = await mutator(state);
      writeLocalState(state);
      return result;
    }
  });
  mutationQueue = job.catch(() => {
  });
  return job;
}
function appendActivity(state, aktor, role, aksi, detail) {
  const log = {
    id: generateId("LOG"),
    waktu: (/* @__PURE__ */ new Date()).toISOString(),
    aktor,
    role,
    aksi,
    detail
  };
  state.RIWAYAT_AKTIVITAS.unshift(log);
  if (state.RIWAYAT_AKTIVITAS.length > 500) {
    state.RIWAYAT_AKTIVITAS = state.RIWAYAT_AKTIVITAS.slice(0, 500);
  }
}
async function pushLocalToGoogleSheets() {
  const gas = getGasConfig();
  if (!gas.configured) {
    throw new Error("GAS_WEB_APP_URL belum dikonfigurasi pada environment server.");
  }
  const local = readLocalState();
  await callGasApi(gas.url, gas.secret, "writeAll", { data: local });
  return {
    ok: true,
    message: "Seluruh data berhasil disinkronkan ke Google Sheets."
  };
}
async function pushLocalToNeon() {
  const neon = getNeonConfig();
  if (!neon.configured) {
    throw new Error("DATABASE_URL belum dikonfigurasi pada environment server.");
  }
  const local = readLocalState();
  await writeNeonState(local);
  return {
    ok: true,
    message: "Seluruh data lokal berhasil disinkronkan ke Neon PostgreSQL."
  };
}

// server.ts
dotenv.config();
var PORT = Number(process.env.PORT || 3e3);
var GAS_SCRIPT_PATH = path3.resolve(process.cwd(), "gas", "Code.gs");
function extractBearer(req) {
  const header = req.headers.authorization;
  if (!header || typeof header !== "string") return void 0;
  if (!header.startsWith("Bearer ")) return void 0;
  return header.slice(7).trim();
}
function requireAuth(allowedRole) {
  return (req, res, next) => {
    const token = extractBearer(req);
    const user = verifySessionToken(token);
    if (!user) {
      res.status(401).json({ error: "Sesi tidak valid atau telah berakhir. Silakan masuk kembali." });
      return;
    }
    if (allowedRole && user.role !== allowedRole) {
      res.status(403).json({ error: "Akses ditolak untuk peran pengguna ini." });
      return;
    }
    req.user = user;
    req.bearerToken = token;
    next();
  };
}
function toPublicStudent(s) {
  return {
    id: s.id,
    nis: s.nis,
    namaLengkap: s.namaLengkap,
    kelas: s.kelas,
    noWaOrtu: s.noWaOrtu,
    kodeVerifikasi: s.kodeVerifikasi,
    statusAkun: s.statusAkun,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt
  };
}
function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown";
}
function getEnvAdminCredentials() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  return { email, password, configured: Boolean(password) };
}
function formatDayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}
function formatMonthKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
var adminSetupSchema = z.object({
  nama: z.string().trim().min(2, "Nama minimal 2 karakter").max(100),
  email: z.string().trim().email("Format email tidak valid").max(150),
  password: z.string().min(8, "Password minimal 8 karakter").max(128),
  jabatan: z.string().trim().max(80).optional()
});
var adminLoginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid"),
  password: z.string().min(1, "Password wajib diisi")
});
var studentLookupSchema = z.object({
  nis: z.string().trim().min(3, "NIS minimal 3 karakter").max(30)
});
var studentRegisterSchema = z.object({
  nis: z.string().trim().min(3).max(30),
  verificationValue: z.string().trim().min(4, "Masukkan 4 digit terakhir WA orang tua atau kode verifikasi sekolah").max(20),
  pin: z.string().regex(/^\d{6}$/, "PIN harus terdiri dari 6 angka")
});
var studentLoginSchema = z.object({
  nis: z.string().trim().min(3).max(30),
  pin: z.string().regex(/^\d{6}$/, "PIN harus terdiri dari 6 angka")
});
var studentCreateSchema = z.object({
  nis: z.string().trim().min(3, "NIS minimal 3 karakter").max(30),
  namaLengkap: z.string().trim().min(2, "Nama lengkap wajib diisi").max(120),
  kelas: z.string().trim().min(2, "Kelas wajib dipilih").max(60),
  noWaOrtu: z.string().trim().min(8, "Nomor WhatsApp orang tua wajib diisi").max(24),
  kodeVerifikasi: z.string().trim().max(20).optional()
});
var studentUpdateSchema = studentCreateSchema.partial().extend({
  statusAkun: z.enum(["BELUM_AKTIF", "AKTIF", "NONAKTIF"]).optional(),
  resetPin: z.boolean().optional()
});
var classUpdateSchema = z.object({
  waliKelas: z.string().trim().max(120)
});
var transactionCreateSchema = z.object({
  nis: z.string().trim().min(3, "Pilih siswa terlebih dahulu"),
  beratKg: z.preprocess(
    (v) => typeof v === "string" ? v.trim().replace(",", ".") : v,
    z.coerce.number().positive("Berat cucian harus lebih dari 0 kg").max(500, "Berat maksimal 500 kg")
  ),
  catatan: z.string().trim().max(500).optional(),
  layanan: z.string().trim().max(80).optional()
});
var statusUpdateSchema = z.object({
  statusBaru: z.enum([
    "MENUNGGU_ANTREAN",
    "SEDANG_DICUCI",
    "PROSES_PENGERINGAN",
    "SIAP_DIAMBIL",
    "SUDAH_DISERAHKAN"
  ]),
  catatan: z.string().trim().max(400).optional()
});
var paymentRecordSchema = z.object({
  transaksiId: z.string().trim().min(1),
  metode: z.enum(["TUNAI", "TRANSFER"]),
  status: z.enum(["BELUM_DIBAYAR", "MENUNGGU_KONFIRMASI", "SUDAH_DIBAYAR"]),
  referensiTransfer: z.string().trim().max(120).optional(),
  catatan: z.string().trim().max(400).optional()
});
var notifCreateSchema = z.object({
  transaksiId: z.string().trim().min(1),
  jenisPesan: z.enum(["CUCIAN_MASUK", "SIAP_DIAMBIL", "PEMBAYARAN"]),
  tandaiTerkirim: z.boolean().optional()
});
var notifUpdateSchema = z.object({
  status: z.enum(["DISIAPKAN_ADMIN", "DITANDAI_TERKIRIM_ADMIN"])
});
var settingsUpdateSchema = z.object({
  namaSekolah: z.string().trim().min(2).max(120),
  namaLayananLaundry: z.string().trim().min(2).max(140),
  alamatSekolah: z.string().trim().max(240),
  nomorTeleponSekolah: z.string().trim().max(40),
  tarifPerKg: z.coerce.number().int().min(500, "Tarif minimal Rp500").max(1e6),
  jenisLayananDefault: z.string().trim().min(2).max(80),
  footerNota: z.string().trim().max(240)
});
var importStudentsSchema = z.object({
  rows: z.array(
    z.object({
      nis: z.string().trim().min(1),
      namaLengkap: z.string().trim().min(1),
      kelas: z.string().trim().min(1),
      noWaOrtu: z.string().trim().min(1),
      kodeVerifikasi: z.string().trim().optional()
    })
  ).min(1, "Tidak ada baris data siswa untuk diimpor.").max(2e3, "Maksimal 2000 siswa per impor.")
});
function createApiApp() {
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use(express.json({ limit: "5mb" }));
  app2.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json({ error: "Format data permintaan (JSON) tidak valid." });
      return;
    }
    next(err);
  });
  app2.get("/api/auth/status", async (_req, res) => {
    try {
      const { state, storageMode } = await readDatabase();
      const envAdmin = getEnvAdminCredentials();
      const gas = getGasConfig();
      const neon = getNeonConfig();
      const payload = {
        adminConfigured: envAdmin.configured || state.DATA_ADMIN.length > 0,
        adminEnvManaged: envAdmin.configured,
        storageMode,
        neonConnected: neon.configured,
        sheetsConnected: gas.configured,
        namaSekolah: state.PENGATURAN.namaSekolah,
        namaLayananLaundry: state.PENGATURAN.namaLayananLaundry
      };
      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Gagal memeriksa koneksi database."
      });
    }
  });
  app2.post("/api/auth/admin/setup", async (req, res) => {
    const parsed = adminSetupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Input tidak valid." });
      return;
    }
    const envAdmin = getEnvAdminCredentials();
    if (envAdmin.configured) {
      res.status(403).json({
        error: "Akun admin utama dikelola melalui konfigurasi server (ADMIN_PASSWORD)."
      });
      return;
    }
    try {
      const created = await mutateDatabase((state) => {
        if (state.DATA_ADMIN.length > 0) {
          throw new Error("SETUP_LOCKED");
        }
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const admin = {
          id: generateId("ADM"),
          nama: parsed.data.nama,
          email: parsed.data.email.toLowerCase(),
          passwordHash: hashSecret(parsed.data.password),
          jabatan: parsed.data.jabatan || "Admin Laundry Utama",
          createdAt: now,
          updatedAt: now
        };
        state.DATA_ADMIN.push(admin);
        appendActivity(state, admin.nama, "ADMIN", "SETUP_ADMIN", `Akun admin utama (${admin.email}) dibuat.`);
        return admin;
      });
      const user = {
        role: "ADMIN",
        id: created.id,
        nama: created.nama,
        email: created.email
      };
      const session = createSession(user);
      res.status(201).json({ token: session.token, expiresAt: session.expiresAt, user });
    } catch (err) {
      if (err instanceof Error && err.message === "SETUP_LOCKED") {
        res.status(409).json({ error: "Akun admin utama sudah pernah dibuat." });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : "Gagal membuat akun admin."
      });
    }
  });
  app2.post("/api/auth/admin/login", async (req, res) => {
    const ip = clientIp(req);
    if (!checkRateLimit(`admin-login:${ip}`, 15, 6e4)) {
      res.status(429).json({ error: "Terlalu banyak percobaan login. Tunggu 1 menit." });
      return;
    }
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Input tidak valid." });
      return;
    }
    try {
      const email = parsed.data.email.toLowerCase();
      const envAdmin = getEnvAdminCredentials();
      if (envAdmin.configured) {
        const expectedEmail = envAdmin.email || email;
        if (timingSafeStringEqual(email, expectedEmail) && timingSafeStringEqual(parsed.data.password, envAdmin.password)) {
          const user2 = {
            role: "ADMIN",
            id: "ENV-ADMIN",
            nama: "Admin Laundry",
            email
          };
          const session2 = createSession(user2);
          res.json({ token: session2.token, expiresAt: session2.expiresAt, user: user2 });
          return;
        }
      }
      const { state } = await readDatabase();
      const matched = state.DATA_ADMIN.find((a) => a.email.toLowerCase() === email);
      if (!matched || !verifySecret(parsed.data.password, matched.passwordHash)) {
        res.status(401).json({ error: "Email atau password admin salah." });
        return;
      }
      const user = {
        role: "ADMIN",
        id: matched.id,
        nama: matched.nama,
        email: matched.email
      };
      const session = createSession(user);
      res.json({ token: session.token, expiresAt: session.expiresAt, user });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Gagal memproses login admin."
      });
    }
  });
  app2.post("/api/auth/student/lookup", async (req, res) => {
    const ip = clientIp(req);
    if (!checkRateLimit(`student-lookup:${ip}`, 20, 6e4)) {
      res.status(429).json({ error: "Terlalu banyak pencarian NIS. Tunggu sebentar." });
      return;
    }
    const parsed = studentLookupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "NIS tidak valid." });
      return;
    }
    try {
      const { state } = await readDatabase();
      const student = state.DATA_SISWA.find(
        (s) => s.nis.toLowerCase() === parsed.data.nis.toLowerCase()
      );
      if (!student) {
        res.status(404).json({
          error: "NIS tidak ditemukan dalam database sekolah. Hubungi admin laundry."
        });
        return;
      }
      if (student.statusAkun === "NONAKTIF") {
        res.status(403).json({
          error: "Akun siswa ini sedang dinonaktifkan oleh admin sekolah."
        });
        return;
      }
      res.json({
        nis: student.nis,
        namaLengkap: student.namaLengkap,
        kelas: student.kelas,
        alreadyRegistered: student.statusAkun === "AKTIF" && Boolean(student.pinHash),
        waMasked: maskPhoneNumber(student.noWaOrtu),
        hasKodeVerifikasi: Boolean(student.kodeVerifikasi)
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Gagal memeriksa NIS."
      });
    }
  });
  app2.post("/api/auth/student/register", async (req, res) => {
    const ip = clientIp(req);
    if (!checkRateLimit(`student-reg:${ip}`, 15, 6e4)) {
      res.status(429).json({ error: "Terlalu banyak percobaan registrasi. Tunggu sebentar." });
      return;
    }
    const parsed = studentRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Data registrasi tidak valid." });
      return;
    }
    try {
      const updated = await mutateDatabase((state) => {
        const student = state.DATA_SISWA.find(
          (s) => s.nis.toLowerCase() === parsed.data.nis.toLowerCase()
        );
        if (!student) {
          throw new Error("NOT_FOUND");
        }
        if (student.statusAkun === "NONAKTIF") {
          throw new Error("INACTIVE");
        }
        if (student.statusAkun === "AKTIF" && student.pinHash) {
          throw new Error("ALREADY_REGISTERED");
        }
        const inputVerify = parsed.data.verificationValue.trim().toUpperCase();
        const waDigits = normalizeIndonesianPhone(student.noWaOrtu).formatted || student.noWaOrtu.replace(/\D/g, "");
        const last4Wa = waDigits.slice(-4);
        const matchesWaLast4 = last4Wa.length === 4 && timingSafeStringEqual(inputVerify, last4Wa);
        const matchesSchoolCode = Boolean(student.kodeVerifikasi) && timingSafeStringEqual(inputVerify, student.kodeVerifikasi.trim().toUpperCase());
        if (!matchesWaLast4 && !matchesSchoolCode) {
          throw new Error("VERIFICATION_FAILED");
        }
        student.pinHash = hashSecret(parsed.data.pin);
        student.statusAkun = "AKTIF";
        student.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
        appendActivity(
          state,
          student.namaLengkap,
          "STUDENT",
          "REGISTRASI_SISWA",
          `Siswa ${student.namaLengkap} (${student.nis}) mengaktifkan akun portal.`
        );
        return student;
      });
      const user = {
        role: "STUDENT",
        id: updated.id,
        nama: updated.namaLengkap,
        nis: updated.nis,
        kelas: updated.kelas
      };
      const session = createSession(user);
      res.status(201).json({ token: session.token, expiresAt: session.expiresAt, user });
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      if (code === "NOT_FOUND") {
        res.status(404).json({ error: "NIS tidak ditemukan dalam database sekolah." });
        return;
      }
      if (code === "INACTIVE") {
        res.status(403).json({ error: "Akun siswa ini dinonaktifkan." });
        return;
      }
      if (code === "ALREADY_REGISTERED") {
        res.status(409).json({ error: "NIS ini sudah memiliki akun aktif. Silakan langsung masuk." });
        return;
      }
      if (code === "VERIFICATION_FAILED") {
        res.status(401).json({
          error: "Verifikasi identitas gagal. Pastikan 4 digit terakhir WA orang tua atau kode verifikasi sekolah sudah benar."
        });
        return;
      }
      res.status(500).json({ error: "Gagal membuat akun siswa." });
    }
  });
  app2.post("/api/auth/student/login", async (req, res) => {
    const ip = clientIp(req);
    if (!checkRateLimit(`student-login:${ip}`, 20, 6e4)) {
      res.status(429).json({ error: "Terlalu banyak percobaan login. Tunggu 1 menit." });
      return;
    }
    const parsed = studentLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "NIS atau PIN tidak valid." });
      return;
    }
    try {
      const { state } = await readDatabase();
      const student = state.DATA_SISWA.find(
        (s) => s.nis.toLowerCase() === parsed.data.nis.toLowerCase()
      );
      if (!student || student.statusAkun !== "AKTIF" || !student.pinHash || !verifySecret(parsed.data.pin, student.pinHash)) {
        res.status(401).json({ error: "NIS atau PIN tidak sesuai, atau akun belum diaktifkan." });
        return;
      }
      const user = {
        role: "STUDENT",
        id: student.id,
        nama: student.namaLengkap,
        nis: student.nis,
        kelas: student.kelas
      };
      const session = createSession(user);
      res.json({ token: session.token, expiresAt: session.expiresAt, user });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Gagal memproses login siswa."
      });
    }
  });
  app2.get("/api/auth/me", requireAuth(), (req, res) => {
    res.json({ user: req.user });
  });
  app2.post("/api/auth/logout", (req, res) => {
    const token = extractBearer(req);
    revokeSessionToken(token);
    res.json({ ok: true });
  });
  app2.get("/api/admin/dashboard", requireAuth("ADMIN"), async (_req, res) => {
    try {
      const { state } = await readDatabase();
      const now = /* @__PURE__ */ new Date();
      const todayKey = formatDayKey(now);
      const monthKey = formatMonthKey(now);
      const transaksiHariIni = state.TRANSAKSI_LAUNDRY.filter(
        (t) => formatDayKey(new Date(t.tanggalMasuk)) === todayKey
      ).length;
      const jumlahTransaksiBulanIni = state.TRANSAKSI_LAUNDRY.filter(
        (t) => formatMonthKey(new Date(t.tanggalMasuk)) === monthKey
      ).length;
      const laundryDiproses = state.TRANSAKSI_LAUNDRY.filter(
        (t) => t.statusLaundry === "MENUNGGU_ANTREAN" || t.statusLaundry === "SEDANG_DICUCI" || t.statusLaundry === "PROSES_PENGERINGAN"
      ).length;
      const laundrySiapDiambil = state.TRANSAKSI_LAUNDRY.filter(
        (t) => t.statusLaundry === "SIAP_DIAMBIL"
      ).length;
      const totalPendapatan = state.TRANSAKSI_LAUNDRY.filter(
        (t) => t.statusPembayaran === "SUDAH_DIBAYAR"
      ).reduce((sum, t) => sum + (Number(t.totalBiaya) || 0), 0);
      const unpaidTrx = state.TRANSAKSI_LAUNDRY.filter(
        (t) => t.statusPembayaran !== "SUDAH_DIBAYAR"
      );
      const totalTagihanBelumDibayar = unpaidTrx.reduce(
        (sum, t) => sum + (Number(t.totalBiaya) || 0),
        0
      );
      const transaksiHarian = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        const key = formatDayKey(d);
        const matching = state.TRANSAKSI_LAUNDRY.filter(
          (t) => formatDayKey(new Date(t.tanggalMasuk)) === key
        );
        transaksiHarian.push({
          tanggal: key,
          label: new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short" }).format(d),
          jumlah: matching.length,
          beratKg: Number(matching.reduce((s, t) => s + (Number(t.beratKg) || 0), 0).toFixed(2))
        });
      }
      const pendapatanBulanan = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = formatMonthKey(d);
        const matching = state.TRANSAKSI_LAUNDRY.filter(
          (t) => formatMonthKey(new Date(t.tanggalMasuk)) === key
        );
        const paidSum = matching.filter((t) => t.statusPembayaran === "SUDAH_DIBAYAR").reduce((s, t) => s + (Number(t.totalBiaya) || 0), 0);
        pendapatanBulanan.push({
          bulan: key,
          label: new Intl.DateTimeFormat("id-ID", { month: "short", year: "2-digit" }).format(d),
          pendapatan: paidSum,
          transaksi: matching.length
        });
      }
      const statistikPerKelas = state.DATA_KELAS.map((k) => {
        const studentCount = state.DATA_SISWA.filter((s) => s.kelas === k.namaKelas).length;
        const trxList = state.TRANSAKSI_LAUNDRY.filter((t) => t.kelas === k.namaKelas);
        return {
          kelas: k.namaKelas,
          singkat: shortClassName(k.namaKelas),
          jumlahSiswa: studentCount,
          jumlahTransaksi: trxList.length,
          totalKg: Number(trxList.reduce((s, t) => s + (Number(t.beratKg) || 0), 0).toFixed(2))
        };
      });
      const sortedTrx = [...state.TRANSAKSI_LAUNDRY].sort(
        (a, b) => new Date(b.tanggalMasuk).getTime() - new Date(a.tanggalMasuk).getTime()
      );
      const summary = {
        totalSiswa: state.DATA_SISWA.length,
        transaksiHariIni,
        laundryDiproses,
        laundrySiapDiambil,
        totalPendapatan,
        totalTagihanBelumDibayar,
        jumlahTransaksiBulanIni,
        transaksiHarian,
        pendapatanBulanan,
        statistikPerKelas,
        transaksiTerbaru: sortedTrx.slice(0, 8),
        belumDiambil: sortedTrx.filter((t) => t.statusLaundry === "SIAP_DIAMBIL"),
        totalTagihanCount: unpaidTrx.length
      };
      res.json(summary);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat dashboard." });
    }
  });
  app2.get("/api/admin/classes", requireAuth("ADMIN"), async (_req, res) => {
    try {
      const { state } = await readDatabase();
      const classes = state.DATA_KELAS.map((k) => ({
        ...k,
        jumlahSiswa: state.DATA_SISWA.filter((s) => s.kelas === k.namaKelas).length,
        akunAktif: state.DATA_SISWA.filter((s) => s.kelas === k.namaKelas && s.statusAkun === "AKTIF").length,
        jumlahTransaksi: state.TRANSAKSI_LAUNDRY.filter((t) => t.kelas === k.namaKelas).length
      }));
      res.json(classes);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat kelas." });
    }
  });
  app2.put("/api/admin/classes/:id", requireAuth("ADMIN"), async (req, res) => {
    const parsed = classUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Data kelas tidak valid." });
      return;
    }
    try {
      const updated = await mutateDatabase((state) => {
        const cls = state.DATA_KELAS.find((k) => k.id === req.params.id);
        if (!cls) throw new Error("NOT_FOUND");
        cls.waliKelas = parsed.data.waliKelas;
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "UPDATE_KELAS",
          `Memperbarui wali kelas ${cls.namaKelas}.`
        );
        return cls;
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === "NOT_FOUND") {
        res.status(404).json({ error: "Kelas tidak ditemukan." });
        return;
      }
      res.status(500).json({ error: "Gagal memperbarui kelas." });
    }
  });
  app2.get("/api/admin/students", requireAuth("ADMIN"), async (req, res) => {
    try {
      const { state } = await readDatabase();
      const q = String(req.query.q || "").trim().toLowerCase();
      const kelas = String(req.query.kelas || "").trim();
      let list = state.DATA_SISWA;
      if (kelas && kelas !== "SEMUA") {
        list = list.filter((s) => s.kelas === kelas);
      }
      if (q) {
        list = list.filter(
          (s) => s.nis.toLowerCase().includes(q) || s.namaLengkap.toLowerCase().includes(q) || s.kelas.toLowerCase().includes(q)
        );
      }
      res.json(
        [...list].sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap)).map(toPublicStudent)
      );
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat siswa." });
    }
  });
  app2.post("/api/admin/students", requireAuth("ADMIN"), async (req, res) => {
    const parsed = studentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Data siswa tidak valid." });
      return;
    }
    const phone = normalizeIndonesianPhone(parsed.data.noWaOrtu);
    if (!phone.valid) {
      res.status(400).json({ error: phone.error || "Nomor WhatsApp tidak valid." });
      return;
    }
    try {
      const created = await mutateDatabase((state) => {
        if (!state.DATA_KELAS.some((k) => k.namaKelas === parsed.data.kelas)) {
          throw new Error("INVALID_CLASS");
        }
        const exists = state.DATA_SISWA.some(
          (s) => s.nis.toLowerCase() === parsed.data.nis.toLowerCase()
        );
        if (exists) {
          throw new Error("DUPLICATE_NIS");
        }
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const student = {
          id: generateId("SW"),
          nis: parsed.data.nis,
          namaLengkap: parsed.data.namaLengkap,
          kelas: parsed.data.kelas,
          noWaOrtu: phone.formatted,
          kodeVerifikasi: (parsed.data.kodeVerifikasi || generateVerificationCode()).toUpperCase(),
          statusAkun: "BELUM_AKTIF",
          pinHash: "",
          createdAt: now,
          updatedAt: now
        };
        state.DATA_SISWA.push(student);
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "TAMBAH_SISWA",
          `Menambahkan siswa ${student.namaLengkap} (${student.nis}) - ${student.kelas}.`
        );
        return student;
      });
      res.status(201).json(toPublicStudent(created));
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      if (code === "INVALID_CLASS") {
        res.status(400).json({ error: "Kelas yang dipilih tidak valid." });
        return;
      }
      if (code === "DUPLICATE_NIS") {
        res.status(409).json({ error: "NIS sudah terdaftar dalam sistem." });
        return;
      }
      res.status(500).json({ error: "Gagal menambahkan siswa." });
    }
  });
  app2.put("/api/admin/students/:id", requireAuth("ADMIN"), async (req, res) => {
    const parsed = studentUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Data tidak valid." });
      return;
    }
    try {
      const updated = await mutateDatabase((state) => {
        const student = state.DATA_SISWA.find((s) => s.id === req.params.id);
        if (!student) throw new Error("NOT_FOUND");
        if (parsed.data.nis && parsed.data.nis.toLowerCase() !== student.nis.toLowerCase()) {
          const dup = state.DATA_SISWA.some(
            (s) => s.id !== student.id && s.nis.toLowerCase() === parsed.data.nis.toLowerCase()
          );
          if (dup) throw new Error("DUPLICATE_NIS");
          student.nis = parsed.data.nis;
        }
        if (parsed.data.namaLengkap) student.namaLengkap = parsed.data.namaLengkap;
        if (parsed.data.kelas) {
          if (!state.DATA_KELAS.some((k) => k.namaKelas === parsed.data.kelas)) {
            throw new Error("INVALID_CLASS");
          }
          student.kelas = parsed.data.kelas;
        }
        if (parsed.data.noWaOrtu) {
          const phone = normalizeIndonesianPhone(parsed.data.noWaOrtu);
          if (!phone.valid) throw new Error(`PHONE:${phone.error}`);
          student.noWaOrtu = phone.formatted;
        }
        if (parsed.data.kodeVerifikasi !== void 0 && parsed.data.kodeVerifikasi.trim()) {
          student.kodeVerifikasi = parsed.data.kodeVerifikasi.trim().toUpperCase();
        }
        if (parsed.data.statusAkun) {
          student.statusAkun = parsed.data.statusAkun;
        }
        if (parsed.data.resetPin) {
          student.pinHash = "";
          student.statusAkun = "BELUM_AKTIF";
          student.kodeVerifikasi = generateVerificationCode();
        }
        student.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          parsed.data.resetPin ? "RESET_PIN_SISWA" : "EDIT_SISWA",
          `Memperbarui data siswa ${student.namaLengkap} (${student.nis}).`
        );
        return student;
      });
      res.json(toPublicStudent(updated));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "NOT_FOUND") {
        res.status(404).json({ error: "Siswa tidak ditemukan." });
        return;
      }
      if (msg === "DUPLICATE_NIS") {
        res.status(409).json({ error: "NIS sudah digunakan siswa lain." });
        return;
      }
      if (msg === "INVALID_CLASS") {
        res.status(400).json({ error: "Kelas tidak valid." });
        return;
      }
      if (msg.startsWith("PHONE:")) {
        res.status(400).json({ error: msg.slice(6) });
        return;
      }
      res.status(500).json({ error: "Gagal memperbarui data siswa." });
    }
  });
  app2.delete("/api/admin/students/:id", requireAuth("ADMIN"), async (req, res) => {
    try {
      await mutateDatabase((state) => {
        const idx = state.DATA_SISWA.findIndex((s) => s.id === req.params.id);
        if (idx === -1) throw new Error("NOT_FOUND");
        const removed = state.DATA_SISWA[idx];
        const hasTrx = state.TRANSAKSI_LAUNDRY.some((t) => t.siswaId === removed.id || t.nis === removed.nis);
        if (hasTrx) throw new Error("HAS_TRANSACTIONS");
        state.DATA_SISWA.splice(idx, 1);
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "HAPUS_SISWA",
          `Menghapus siswa ${removed.namaLengkap} (${removed.nis}).`
        );
      });
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "NOT_FOUND") {
        res.status(404).json({ error: "Siswa tidak ditemukan." });
        return;
      }
      if (msg === "HAS_TRANSACTIONS") {
        res.status(409).json({
          error: "Siswa memiliki riwayat transaksi sehingga tidak dapat dihapus. Nonaktifkan akun saja."
        });
        return;
      }
      res.status(500).json({ error: "Gagal menghapus siswa." });
    }
  });
  app2.post("/api/admin/students/import", requireAuth("ADMIN"), async (req, res) => {
    const parsed = importStudentsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Data impor tidak valid." });
      return;
    }
    try {
      const result = await mutateDatabase((state) => {
        const existingNis = new Set(state.DATA_SISWA.map((s) => s.nis.toLowerCase()));
        let added = 0;
        let skipped = 0;
        const errors = [];
        parsed.data.rows.forEach((row, idx) => {
          const nis = row.nis.trim();
          const nama = row.namaLengkap.trim();
          const matchedKelas = matchOfficialClass(row.kelas, state.DATA_KELAS);
          const phone = normalizeIndonesianPhone(row.noWaOrtu);
          if (!nis || !nama) {
            skipped += 1;
            errors.push(`Baris ${idx + 2}: NIS atau nama kosong.`);
            return;
          }
          if (existingNis.has(nis.toLowerCase())) {
            skipped += 1;
            errors.push(`Baris ${idx + 2}: NIS ${nis} sudah terdaftar (dilewati).`);
            return;
          }
          if (!matchedKelas) {
            skipped += 1;
            errors.push(`Baris ${idx + 2}: Kelas "${row.kelas}" tidak cocok dengan 13 kelas resmi.`);
            return;
          }
          if (!phone.valid) {
            skipped += 1;
            errors.push(`Baris ${idx + 2}: Nomor WA "${row.noWaOrtu}" tidak valid.`);
            return;
          }
          const now = (/* @__PURE__ */ new Date()).toISOString();
          state.DATA_SISWA.push({
            id: generateId("SW"),
            nis,
            namaLengkap: nama,
            kelas: matchedKelas,
            noWaOrtu: phone.formatted,
            kodeVerifikasi: (row.kodeVerifikasi || generateVerificationCode()).toUpperCase(),
            statusAkun: "BELUM_AKTIF",
            pinHash: "",
            createdAt: now,
            updatedAt: now
          });
          existingNis.add(nis.toLowerCase());
          added += 1;
        });
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "IMPOR_SISWA",
          `Impor data siswa: ${added} berhasil ditambahkan, ${skipped} dilewati.`
        );
        return { added, skipped, errors: errors.slice(0, 20) };
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal mengimpor data siswa." });
    }
  });
  app2.get("/api/admin/transactions", requireAuth("ADMIN"), async (req, res) => {
    try {
      const { state } = await readDatabase();
      const q = String(req.query.q || "").trim().toLowerCase();
      const kelas = String(req.query.kelas || "").trim();
      const statusLaundry = String(req.query.statusLaundry || "").trim();
      const statusPembayaran = String(req.query.statusPembayaran || "").trim();
      const tanggal = String(req.query.tanggal || "").trim();
      const dari = String(req.query.dari || "").trim();
      const sampai = String(req.query.sampai || "").trim();
      let list = [...state.TRANSAKSI_LAUNDRY];
      if (kelas && kelas !== "SEMUA") list = list.filter((t) => t.kelas === kelas);
      if (statusLaundry && statusLaundry !== "SEMUA") {
        list = list.filter((t) => t.statusLaundry === statusLaundry);
      }
      if (statusPembayaran && statusPembayaran !== "SEMUA") {
        list = list.filter((t) => t.statusPembayaran === statusPembayaran);
      }
      if (tanggal) {
        list = list.filter((t) => formatDayKey(new Date(t.tanggalMasuk)) === tanggal);
      }
      if (dari) {
        list = list.filter((t) => formatDayKey(new Date(t.tanggalMasuk)) >= dari);
      }
      if (sampai) {
        list = list.filter((t) => formatDayKey(new Date(t.tanggalMasuk)) <= sampai);
      }
      if (q) {
        list = list.filter(
          (t) => t.nomorTransaksi.toLowerCase().includes(q) || t.namaSiswa.toLowerCase().includes(q) || t.nis.toLowerCase().includes(q) || t.kelas.toLowerCase().includes(q)
        );
      }
      list.sort((a, b) => new Date(b.tanggalMasuk).getTime() - new Date(a.tanggalMasuk).getTime());
      const waMap = new Map(state.DATA_SISWA.map((s) => [s.nis.toLowerCase(), s.noWaOrtu]));
      const enriched = list.map((t) => ({
        ...t,
        noWaOrtu: waMap.get(t.nis.toLowerCase()) || ""
      }));
      res.json(enriched);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Gagal memuat transaksi." });
    }
  });
  app2.get("/api/admin/transactions/:id/detail", requireAuth("ADMIN"), async (req, res) => {
    try {
      const { state } = await readDatabase();
      const trx = state.TRANSAKSI_LAUNDRY.find((t) => t.id === req.params.id);
      if (!trx) {
        res.status(404).json({ error: "Transaksi tidak ditemukan." });
        return;
      }
      const student = state.DATA_SISWA.find((s) => s.nis.toLowerCase() === trx.nis.toLowerCase());
      const statusHistory = state.RIWAYAT_STATUS.filter((h) => h.transaksiId === trx.id).sort(
        (a, b) => new Date(b.waktuPerubahan).getTime() - new Date(a.waktuPerubahan).getTime()
      );
      const payments = state.PEMBAYARAN.filter((p) => p.transaksiId === trx.id).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      const notifications = state.RIWAYAT_NOTIFIKASI.filter((n) => n.transaksiId === trx.id).sort(
        (a, b) => new Date(b.tanggalDibuat).getTime() - new Date(a.tanggalDibuat).getTime()
      );
      res.json({
        transaksi: { ...trx, noWaOrtu: student?.noWaOrtu || "" },
        riwayatStatus: statusHistory,
        pembayaran: payments,
        riwayatNotifikasi: notifications,
        pengaturan: state.PENGATURAN
      });
    } catch (err) {
      res.status(500).json({ error: "Gagal memuat detail transaksi." });
    }
  });
  app2.post("/api/admin/transactions", requireAuth("ADMIN"), async (req, res) => {
    const parsed = transactionCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Input transaksi tidak valid." });
      return;
    }
    try {
      const created = await mutateDatabase((state) => {
        const student = state.DATA_SISWA.find(
          (s) => s.nis.toLowerCase() === parsed.data.nis.toLowerCase()
        );
        if (!student) throw new Error("STUDENT_NOT_FOUND");
        const existingNumbers = new Set(state.TRANSAKSI_LAUNDRY.map((t) => t.nomorTransaksi));
        const nomorTransaksi = generateTransactionNumber(existingNumbers);
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const beratKg = Math.round(parsed.data.beratKg * 100) / 100;
        const tarifPerKg = state.PENGATURAN.tarifPerKg;
        const totalBiaya = Math.round(beratKg * tarifPerKg);
        const trx = {
          id: generateId("TRX"),
          nomorTransaksi,
          tanggalMasuk: now,
          siswaId: student.id,
          nis: student.nis,
          namaSiswa: student.namaLengkap,
          kelas: student.kelas,
          layanan: parsed.data.layanan || state.PENGATURAN.jenisLayananDefault || "Cuci dan kering",
          beratKg,
          tarifPerKg,
          totalBiaya,
          statusPembayaran: "BELUM_DIBAYAR",
          metodePembayaran: "",
          statusLaundry: "MENUNGGU_ANTREAN",
          namaAdmin: req.user?.nama || "Admin Laundry",
          catatan: parsed.data.catatan || "",
          createdAt: now,
          updatedAt: now
        };
        state.TRANSAKSI_LAUNDRY.unshift(trx);
        const hist = {
          id: generateId("STS"),
          transaksiId: trx.id,
          nomorTransaksi: trx.nomorTransaksi,
          statusSebelumnya: "",
          statusBaru: "MENUNGGU_ANTREAN",
          diubahOleh: trx.namaAdmin,
          catatan: "Cucian diterima oleh petugas laundry.",
          waktuPerubahan: now
        };
        state.RIWAYAT_STATUS.unshift(hist);
        appendActivity(
          state,
          trx.namaAdmin,
          "ADMIN",
          "TRANSAKSI_BARU",
          `${trx.nomorTransaksi} - ${trx.namaSiswa} (${beratKg} kg, Rp${totalBiaya.toLocaleString("id-ID")})`
        );
        return { ...trx, noWaOrtu: student.noWaOrtu };
      });
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof Error && err.message === "STUDENT_NOT_FOUND") {
        res.status(404).json({ error: "Siswa dengan NIS tersebut tidak ditemukan." });
        return;
      }
      res.status(500).json({ error: "Gagal menyimpan transaksi." });
    }
  });
  app2.put("/api/admin/transactions/:id/status", requireAuth("ADMIN"), async (req, res) => {
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Status tidak valid." });
      return;
    }
    try {
      const updated = await mutateDatabase((state) => {
        const trx = state.TRANSAKSI_LAUNDRY.find((t) => t.id === req.params.id);
        if (!trx) throw new Error("NOT_FOUND");
        const prev = trx.statusLaundry;
        const now = (/* @__PURE__ */ new Date()).toISOString();
        trx.statusLaundry = parsed.data.statusBaru;
        trx.updatedAt = now;
        const hist = {
          id: generateId("STS"),
          transaksiId: trx.id,
          nomorTransaksi: trx.nomorTransaksi,
          statusSebelumnya: prev,
          statusBaru: parsed.data.statusBaru,
          diubahOleh: req.user?.nama || "Admin Laundry",
          catatan: parsed.data.catatan || "",
          waktuPerubahan: now
        };
        state.RIWAYAT_STATUS.unshift(hist);
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "UPDATE_STATUS",
          `${trx.nomorTransaksi}: ${prev} -> ${parsed.data.statusBaru}`
        );
        const student = state.DATA_SISWA.find((s) => s.nis.toLowerCase() === trx.nis.toLowerCase());
        return { trx: { ...trx, noWaOrtu: student?.noWaOrtu || "" }, history: hist };
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === "NOT_FOUND") {
        res.status(404).json({ error: "Transaksi tidak ditemukan." });
        return;
      }
      res.status(500).json({ error: "Gagal memperbarui status cucian." });
    }
  });
  app2.delete("/api/admin/transactions/:id", requireAuth("ADMIN"), async (req, res) => {
    try {
      await mutateDatabase((state) => {
        const idx = state.TRANSAKSI_LAUNDRY.findIndex((t) => t.id === req.params.id);
        if (idx === -1) throw new Error("NOT_FOUND");
        const trx = state.TRANSAKSI_LAUNDRY[idx];
        state.TRANSAKSI_LAUNDRY.splice(idx, 1);
        state.RIWAYAT_STATUS = state.RIWAYAT_STATUS.filter((h) => h.transaksiId !== trx.id);
        state.PEMBAYARAN = state.PEMBAYARAN.filter((p) => p.transaksiId !== trx.id);
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "HAPUS_TRANSAKSI",
          `Menghapus transaksi ${trx.nomorTransaksi} (${trx.namaSiswa}).`
        );
      });
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof Error && err.message === "NOT_FOUND") {
        res.status(404).json({ error: "Transaksi tidak ditemukan." });
        return;
      }
      res.status(500).json({ error: "Gagal menghapus transaksi." });
    }
  });
  app2.get("/api/admin/payments", requireAuth("ADMIN"), async (_req, res) => {
    try {
      const { state } = await readDatabase();
      const sorted = [...state.PEMBAYARAN].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      res.json(sorted);
    } catch (err) {
      res.status(500).json({ error: "Gagal memuat data pembayaran." });
    }
  });
  app2.post("/api/admin/payments", requireAuth("ADMIN"), async (req, res) => {
    const parsed = paymentRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Input pembayaran tidak valid." });
      return;
    }
    try {
      const saved = await mutateDatabase((state) => {
        const trx = state.TRANSAKSI_LAUNDRY.find((t) => t.id === parsed.data.transaksiId);
        if (!trx) throw new Error("NOT_FOUND");
        const now = (/* @__PURE__ */ new Date()).toISOString();
        trx.metodePembayaran = parsed.data.metode;
        trx.statusPembayaran = parsed.data.status;
        trx.updatedAt = now;
        const record = {
          id: generateId("PAY"),
          transaksiId: trx.id,
          nomorTransaksi: trx.nomorTransaksi,
          nis: trx.nis,
          namaSiswa: trx.namaSiswa,
          kelas: trx.kelas,
          jumlah: trx.totalBiaya,
          metode: parsed.data.metode,
          status: parsed.data.status,
          referensiTransfer: parsed.data.referensiTransfer || "",
          namaAdmin: req.user?.nama || "Admin Laundry",
          catatan: parsed.data.catatan || "",
          tanggalBayar: now,
          verifiedAt: parsed.data.status === "SUDAH_DIBAYAR" ? now : "",
          createdAt: now
        };
        state.PEMBAYARAN.unshift(record);
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "CATAT_PEMBAYARAN",
          `${trx.nomorTransaksi}: ${parsed.data.metode} - ${parsed.data.status} (Rp${trx.totalBiaya.toLocaleString("id-ID")})`
        );
        const student = state.DATA_SISWA.find((s) => s.nis.toLowerCase() === trx.nis.toLowerCase());
        return { payment: record, transaksi: { ...trx, noWaOrtu: student?.noWaOrtu || "" } };
      });
      res.status(201).json(saved);
    } catch (err) {
      if (err instanceof Error && err.message === "NOT_FOUND") {
        res.status(404).json({ error: "Transaksi tidak ditemukan." });
        return;
      }
      res.status(500).json({ error: "Gagal mencatat pembayaran." });
    }
  });
  app2.get("/api/admin/notifications", requireAuth("ADMIN"), async (_req, res) => {
    try {
      const { state } = await readDatabase();
      const sorted = [...state.RIWAYAT_NOTIFIKASI].sort(
        (a, b) => new Date(b.tanggalDibuat).getTime() - new Date(a.tanggalDibuat).getTime()
      );
      res.json(sorted);
    } catch (err) {
      res.status(500).json({ error: "Gagal memuat riwayat notifikasi." });
    }
  });
  app2.post("/api/admin/notifications", requireAuth("ADMIN"), async (req, res) => {
    const parsed = notifCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Input notifikasi tidak valid." });
      return;
    }
    try {
      const saved = await mutateDatabase((state) => {
        const trx = state.TRANSAKSI_LAUNDRY.find((t) => t.id === parsed.data.transaksiId);
        if (!trx) throw new Error("TRX_NOT_FOUND");
        const student = state.DATA_SISWA.find((s) => s.nis.toLowerCase() === trx.nis.toLowerCase());
        if (!student) throw new Error("STUDENT_NOT_FOUND");
        const message = buildWhatsAppMessage(parsed.data.jenisPesan, trx);
        const wa = buildWhatsAppUrl(student.noWaOrtu, message);
        if (!wa.valid) throw new Error(`WA:${wa.error}`);
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const record = {
          id: generateId("WA"),
          transaksiId: trx.id,
          nomorTransaksi: trx.nomorTransaksi,
          nis: trx.nis,
          namaSiswa: trx.namaSiswa,
          kelas: trx.kelas,
          nomorTujuan: wa.phone,
          jenisPesan: parsed.data.jenisPesan,
          isiPesan: message,
          status: parsed.data.tandaiTerkirim ? "DITANDAI_TERKIRIM_ADMIN" : "DISIAPKAN_ADMIN",
          dibuatOleh: req.user?.nama || "Admin Laundry",
          tanggalDibuat: now,
          tanggalDitandaiKirim: parsed.data.tandaiTerkirim ? now : ""
        };
        state.RIWAYAT_NOTIFIKASI.unshift(record);
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "SIAPKAN_WA",
          `Pesan ${parsed.data.jenisPesan} disiapkan untuk wali ${trx.namaSiswa} (${trx.nomorTransaksi}).`
        );
        return { record, waUrl: wa.url };
      });
      res.status(201).json(saved);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "TRX_NOT_FOUND") {
        res.status(404).json({ error: "Transaksi tidak ditemukan." });
        return;
      }
      if (msg === "STUDENT_NOT_FOUND") {
        res.status(404).json({ error: "Data siswa tidak ditemukan." });
        return;
      }
      if (msg.startsWith("WA:")) {
        res.status(400).json({ error: msg.slice(3) });
        return;
      }
      res.status(500).json({ error: "Gagal mencatat notifikasi WhatsApp." });
    }
  });
  app2.put("/api/admin/notifications/:id", requireAuth("ADMIN"), async (req, res) => {
    const parsed = notifUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Status notifikasi tidak valid." });
      return;
    }
    try {
      const updated = await mutateDatabase((state) => {
        const rec = state.RIWAYAT_NOTIFIKASI.find((n) => n.id === req.params.id);
        if (!rec) throw new Error("NOT_FOUND");
        rec.status = parsed.data.status;
        if (parsed.data.status === "DITANDAI_TERKIRIM_ADMIN") {
          rec.tanggalDitandaiKirim = (/* @__PURE__ */ new Date()).toISOString();
        }
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "UPDATE_WA",
          `Notifikasi ${rec.nomorTransaksi} diubah menjadi ${parsed.data.status}.`
        );
        return rec;
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === "NOT_FOUND") {
        res.status(404).json({ error: "Riwayat notifikasi tidak ditemukan." });
        return;
      }
      res.status(500).json({ error: "Gagal memperbarui status notifikasi." });
    }
  });
  app2.get("/api/admin/settings", requireAuth("ADMIN"), async (_req, res) => {
    try {
      const { state, storageMode } = await readDatabase();
      const gas = getGasConfig();
      const neon = getNeonConfig();
      res.json({
        pengaturan: state.PENGATURAN,
        storageMode,
        neonConnected: neon.configured,
        neonHostLabel: neon.hostLabel,
        sheetsConnected: gas.configured,
        gasSecretConfigured: Boolean(gas.secret),
        aktivitas: state.RIWAYAT_AKTIVITAS.slice(0, 60)
      });
    } catch (err) {
      res.status(500).json({ error: "Gagal memuat pengaturan." });
    }
  });
  app2.put("/api/admin/settings", requireAuth("ADMIN"), async (req, res) => {
    const parsed = settingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Pengaturan tidak valid." });
      return;
    }
    try {
      const updated = await mutateDatabase((state) => {
        state.PENGATURAN = {
          ...parsed.data,
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "UPDATE_PENGATURAN",
          `Tarif laundry diperbarui menjadi Rp${parsed.data.tarifPerKg.toLocaleString("id-ID")}/kg.`
        );
        return state.PENGATURAN;
      });
      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: "Gagal menyimpan pengaturan." });
    }
  });
  app2.get("/api/admin/gas-script", requireAuth("ADMIN"), (_req, res) => {
    try {
      const content = fs3.readFileSync(GAS_SCRIPT_PATH, "utf8");
      res.json({ filename: "Code.gs", content });
    } catch {
      res.status(404).json({ error: "File template Google Apps Script tidak ditemukan." });
    }
  });
  app2.post("/api/admin/settings/test-gas", requireAuth("ADMIN"), async (req, res) => {
    try {
      const candidateUrl = typeof req.body?.url === "string" ? req.body.url : void 0;
      const candidateSecret = typeof req.body?.secret === "string" ? req.body.secret : void 0;
      const result = await testGasConnection(candidateUrl, candidateSecret);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : "Gagal menghubungkan ke Google Apps Script."
      });
    }
  });
  app2.post("/api/admin/settings/sync-gas", requireAuth("ADMIN"), async (req, res) => {
    try {
      const result = await pushLocalToGoogleSheets();
      await mutateDatabase((state) => {
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "SYNC_SHEETS",
          "Sinkronisasi data ke Google Sheets dijalankan."
        );
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : "Sinkronisasi Google Sheets gagal."
      });
    }
  });
  app2.get("/api/admin/neon-schema", requireAuth("ADMIN"), (_req, res) => {
    try {
      const content = getNeonSchemaSql();
      res.json({ filename: "neon_schema.sql", content });
    } catch {
      res.status(404).json({ error: "File skema SQL Neon tidak ditemukan." });
    }
  });
  app2.post("/api/admin/settings/test-neon", requireAuth("ADMIN"), async (_req, res) => {
    try {
      const result = await testNeonConnection();
      res.json(result);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : "Gagal menghubungkan ke Neon PostgreSQL."
      });
    }
  });
  app2.post("/api/admin/settings/init-neon", requireAuth("ADMIN"), async (req, res) => {
    try {
      const result = await initNeonTables();
      await mutateDatabase((state) => {
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "INIT_NEON_SCHEMA",
          "Inisialisasi tabel dan 13 kelas pada database Neon PostgreSQL."
        );
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : "Gagal menginisialisasi tabel Neon."
      });
    }
  });
  app2.post("/api/admin/settings/sync-neon", requireAuth("ADMIN"), async (req, res) => {
    try {
      const result = await pushLocalToNeon();
      await mutateDatabase((state) => {
        appendActivity(
          state,
          req.user?.nama || "Admin",
          "ADMIN",
          "SYNC_NEON",
          "Sinkronisasi data lokal ke Neon PostgreSQL dijalankan."
        );
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : "Sinkronisasi ke Neon PostgreSQL gagal."
      });
    }
  });
  app2.get("/api/admin/status-history", requireAuth("ADMIN"), async (_req, res) => {
    try {
      const { state } = await readDatabase();
      const sorted = [...state.RIWAYAT_STATUS].sort(
        (a, b) => new Date(b.waktuPerubahan).getTime() - new Date(a.waktuPerubahan).getTime()
      );
      res.json(sorted.slice(0, 150));
    } catch {
      res.status(500).json({ error: "Gagal memuat riwayat status." });
    }
  });
  app2.get("/api/student/dashboard", requireAuth("STUDENT"), async (req, res) => {
    try {
      const nis = req.user?.nis;
      if (!nis) {
        res.status(401).json({ error: "Identitas siswa tidak valid." });
        return;
      }
      const { state } = await readDatabase();
      const student = state.DATA_SISWA.find((s) => s.nis.toLowerCase() === nis.toLowerCase());
      if (!student) {
        res.status(404).json({ error: "Profil siswa tidak ditemukan." });
        return;
      }
      const ownTransactions = state.TRANSAKSI_LAUNDRY.filter(
        (t) => t.nis.toLowerCase() === student.nis.toLowerCase()
      ).sort((a, b) => new Date(b.tanggalMasuk).getTime() - new Date(a.tanggalMasuk).getTime());
      const ownTrxIds = new Set(ownTransactions.map((t) => t.id));
      const ownHistory = state.RIWAYAT_STATUS.filter((h) => ownTrxIds.has(h.transaksiId)).sort(
        (a, b) => new Date(b.waktuPerubahan).getTime() - new Date(a.waktuPerubahan).getTime()
      );
      const transaksiAktif = ownTransactions.filter((t) => t.statusLaundry !== "SUDAH_DISERAHKAN");
      const siapDiambilCount = ownTransactions.filter((t) => t.statusLaundry === "SIAP_DIAMBIL").length;
      const totalBelumDibayar = ownTransactions.filter((t) => t.statusPembayaran !== "SUDAH_DIBAYAR").reduce((sum, t) => sum + (Number(t.totalBiaya) || 0), 0);
      const payload = {
        profil: {
          nis: student.nis,
          namaLengkap: student.namaLengkap,
          kelas: student.kelas,
          noWaMasked: maskPhoneNumber(student.noWaOrtu),
          statusAkun: student.statusAkun,
          createdAt: student.createdAt
        },
        transaksiAktif,
        riwayatTransaksi: ownTransactions,
        riwayatStatus: ownHistory,
        siapDiambilCount,
        totalBelumDibayar
      };
      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Gagal memuat dashboard siswa."
      });
    }
  });
  app2.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "Endpoint API tidak ditemukan." });
  });
  return app2;
}
var app = createApiApp();
var server_default = app;
async function bootstrapServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path3.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path3.resolve(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Laundry Digital SDIT Cahaya Qurani berjalan di http://localhost:${PORT}`);
  });
}
var isVercelRuntime = Boolean(process.env.VERCEL);
var currentFilePath = fileURLToPath(import.meta.url);
var isDirectRun = !isVercelRuntime && typeof process.argv[1] === "string" && path3.resolve(process.argv[1]) === currentFilePath;
if (isDirectRun) {
  bootstrapServer().catch((err) => {
    console.error("Gagal menjalankan server:", err);
    process.exit(1);
  });
}

// api/index.ts
var index_default = server_default;
export {
  index_default as default
};

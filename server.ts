import dotenv from 'dotenv';
dotenv.config();

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  maskPhoneNumber,
  matchOfficialClass,
  normalizeIndonesianPhone,
  shortClassName,
} from './src/shared/constants.ts';
import type {
  AuthStatusInfo,
  DashboardSummary,
  LaundryStatus,
  LaundryTransaction,
  NotificationRecord,
  PaymentRecord,
  PublicStudentDTO,
  SessionUser,
  StatusHistoryRecord,
  StudentDashboardData,
  StudentRecord,
} from './src/shared/types.ts';
import {
  checkRateLimit,
  createSession,
  generateId,
  generateTransactionNumber,
  generateVerificationCode,
  hashSecret,
  revokeSessionToken,
  timingSafeStringEqual,
  verifySecret,
  verifySessionToken,
} from './server/security.ts';
import {
  appendActivity,
  getGasConfig,
  getNeonConfig,
  initNeonTables,
  mutateDatabase,
  pushLocalToGoogleSheets,
  pushLocalToNeon,
  readDatabase,
  testGasConnection,
  testNeonConnection,
} from './server/store.ts';
import { getNeonSchemaSql } from './server/neon.ts';

interface AuthedRequest extends Request {
  user?: SessionUser;
  bearerToken?: string;
}

const PORT = Number(process.env.PORT || 3000);
const GAS_SCRIPT_PATH = path.resolve(process.cwd(), 'gas', 'Code.gs');

function extractBearer(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return undefined;
  if (!header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function requireAuth(allowedRole?: 'ADMIN' | 'STUDENT') {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const token = extractBearer(req);
    const user = verifySessionToken(token);
    if (!user) {
      res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.' });
      return;
    }
    if (allowedRole && user.role !== allowedRole) {
      res.status(403).json({ error: 'Akses ditolak untuk peran pengguna ini.' });
      return;
    }
    req.user = user;
    req.bearerToken = token;
    next();
  };
}

function toPublicStudent(s: StudentRecord): PublicStudentDTO {
  return {
    id: s.id,
    nis: s.nis,
    namaLengkap: s.namaLengkap,
    kelas: s.kelas,
    noWaOrtu: s.noWaOrtu,
    kodeVerifikasi: s.kodeVerifikasi,
    statusAkun: s.statusAkun,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

function clientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function getEnvAdminCredentials(): { email: string; password: string; configured: boolean } {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  return { email, password, configured: Boolean(password) };
}

function formatDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// ============================================================================
// SCHEMAS (ZOD)
// ============================================================================

const adminSetupSchema = z.object({
  nama: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100),
  email: z.string().trim().email('Format email tidak valid').max(150),
  password: z.string().min(8, 'Password minimal 8 karakter').max(128),
  jabatan: z.string().trim().max(80).optional(),
});

const adminLoginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
});

const studentLookupSchema = z.object({
  nis: z.string().trim().min(3, 'NIS minimal 3 karakter').max(30),
});

const studentRegisterSchema = z.object({
  nis: z.string().trim().min(3).max(30),
  verificationValue: z.string().trim().min(4, 'Masukkan 4 digit terakhir WA orang tua atau kode verifikasi sekolah').max(20),
  pin: z.string().regex(/^\d{6}$/, 'PIN harus terdiri dari 6 angka'),
});

const studentLoginSchema = z.object({
  nis: z.string().trim().min(3).max(30),
  pin: z.string().regex(/^\d{6}$/, 'PIN harus terdiri dari 6 angka'),
});

const studentCreateSchema = z.object({
  nis: z.string().trim().min(3, 'NIS minimal 3 karakter').max(30),
  namaLengkap: z.string().trim().min(2, 'Nama lengkap wajib diisi').max(120),
  kelas: z.string().trim().min(2, 'Kelas wajib dipilih').max(60),
  noWaOrtu: z.string().trim().min(8, 'Nomor WhatsApp orang tua wajib diisi').max(24),
  kodeVerifikasi: z.string().trim().max(20).optional(),
});

const studentUpdateSchema = studentCreateSchema.partial().extend({
  statusAkun: z.enum(['BELUM_AKTIF', 'AKTIF', 'NONAKTIF']).optional(),
  resetPin: z.boolean().optional(),
});

const classUpdateSchema = z.object({
  waliKelas: z.string().trim().max(120),
});

const transactionCreateSchema = z.object({
  nis: z.string().trim().min(3, 'Pilih siswa terlebih dahulu'),
  beratKg: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim().replace(',', '.') : v),
    z.coerce.number().positive('Berat cucian harus lebih dari 0 kg').max(500, 'Berat maksimal 500 kg')
  ),
  catatan: z.string().trim().max(500).optional(),
  layanan: z.string().trim().max(80).optional(),
});

const statusUpdateSchema = z.object({
  statusBaru: z.enum([
    'MENUNGGU_ANTREAN',
    'SEDANG_DICUCI',
    'PROSES_PENGERINGAN',
    'SIAP_DIAMBIL',
    'SUDAH_DISERAHKAN',
  ]),
  catatan: z.string().trim().max(400).optional(),
});

const paymentRecordSchema = z.object({
  transaksiId: z.string().trim().min(1),
  metode: z.enum(['TUNAI', 'TRANSFER']),
  status: z.enum(['BELUM_DIBAYAR', 'MENUNGGU_KONFIRMASI', 'SUDAH_DIBAYAR']),
  referensiTransfer: z.string().trim().max(120).optional(),
  catatan: z.string().trim().max(400).optional(),
});

const notifCreateSchema = z.object({
  transaksiId: z.string().trim().min(1),
  jenisPesan: z.enum(['CUCIAN_MASUK', 'SIAP_DIAMBIL', 'PEMBAYARAN']),
  tandaiTerkirim: z.boolean().optional(),
});

const notifUpdateSchema = z.object({
  status: z.enum(['DISIAPKAN_ADMIN', 'DITANDAI_TERKIRIM_ADMIN']),
});

const settingsUpdateSchema = z.object({
  namaSekolah: z.string().trim().min(2).max(120),
  namaLayananLaundry: z.string().trim().min(2).max(140),
  alamatSekolah: z.string().trim().max(240),
  nomorTeleponSekolah: z.string().trim().max(40),
  tarifPerKg: z.coerce.number().int().min(500, 'Tarif minimal Rp500').max(1000000),
  jenisLayananDefault: z.string().trim().min(2).max(80),
  footerNota: z.string().trim().max(240),
});

const importStudentsSchema = z.object({
  rows: z
    .array(
      z.object({
        nis: z.string().trim().min(1),
        namaLengkap: z.string().trim().min(1),
        kelas: z.string().trim().min(1),
        noWaOrtu: z.string().trim().min(1),
        kodeVerifikasi: z.string().trim().optional(),
      })
    )
    .min(1, 'Tidak ada baris data siswa untuk diimpor.')
    .max(2000, 'Maksimal 2000 siswa per impor.'),
});

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));
  app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Format data permintaan (JSON) tidak valid.' });
      return;
    }
    next(err);
  });

  // ========================================================================
  // PUBLIC STATUS & AUTH
  // ========================================================================

  app.get('/api/auth/status', async (_req, res) => {
    try {
      const { state, storageMode } = await readDatabase();
      const envAdmin = getEnvAdminCredentials();
      const gas = getGasConfig();
      const neon = getNeonConfig();
      const payload: AuthStatusInfo = {
        adminConfigured: envAdmin.configured || state.DATA_ADMIN.length > 0,
        adminEnvManaged: envAdmin.configured,
        storageMode,
        neonConnected: neon.configured,
        sheetsConnected: gas.configured,
        namaSekolah: state.PENGATURAN.namaSekolah,
        namaLayananLaundry: state.PENGATURAN.namaLayananLaundry,
      };
      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memeriksa koneksi database.',
      });
    }
  });

  app.post('/api/auth/admin/setup', async (req, res) => {
    const parsed = adminSetupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input tidak valid.' });
      return;
    }

    const envAdmin = getEnvAdminCredentials();
    if (envAdmin.configured) {
      res.status(403).json({
        error: 'Akun admin utama dikelola melalui konfigurasi server (ADMIN_PASSWORD).',
      });
      return;
    }

    try {
      const created = await mutateDatabase((state) => {
        if (state.DATA_ADMIN.length > 0) {
          throw new Error('SETUP_LOCKED');
        }
        const now = new Date().toISOString();
        const admin = {
          id: generateId('ADM'),
          nama: parsed.data.nama,
          email: parsed.data.email.toLowerCase(),
          passwordHash: hashSecret(parsed.data.password),
          jabatan: parsed.data.jabatan || 'Admin Laundry Utama',
          createdAt: now,
          updatedAt: now,
        };
        state.DATA_ADMIN.push(admin);
        appendActivity(state, admin.nama, 'ADMIN', 'SETUP_ADMIN', `Akun admin utama (${admin.email}) dibuat.`);
        return admin;
      });

      const user: SessionUser = {
        role: 'ADMIN',
        id: created.id,
        nama: created.nama,
        email: created.email,
      };
      const session = createSession(user);
      res.status(201).json({ token: session.token, expiresAt: session.expiresAt, user });
    } catch (err) {
      if (err instanceof Error && err.message === 'SETUP_LOCKED') {
        res.status(409).json({ error: 'Akun admin utama sudah pernah dibuat.' });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat akun admin.',
      });
    }
  });

  app.post('/api/auth/admin/login', async (req, res) => {
    const ip = clientIp(req);
    if (!checkRateLimit(`admin-login:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan login. Tunggu 1 menit.' });
      return;
    }

    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input tidak valid.' });
      return;
    }

    try {
      const email = parsed.data.email.toLowerCase();
      const envAdmin = getEnvAdminCredentials();

      // Cek env-managed admin terlebih dahulu (override)
      if (envAdmin.configured) {
        const expectedEmail = envAdmin.email || email;
        if (
          timingSafeStringEqual(email, expectedEmail) &&
          timingSafeStringEqual(parsed.data.password, envAdmin.password)
        ) {
          const user: SessionUser = {
            role: 'ADMIN',
            id: 'ENV-ADMIN',
            nama: 'Admin Laundry',
            email,
          };
          const session = createSession(user);
          res.json({ token: session.token, expiresAt: session.expiresAt, user });
          return;
        }
      }

      const { state } = await readDatabase();
      const matched = state.DATA_ADMIN.find((a) => a.email.toLowerCase() === email);
      if (!matched || !verifySecret(parsed.data.password, matched.passwordHash)) {
        res.status(401).json({ error: 'Email atau password admin salah.' });
        return;
      }

      const user: SessionUser = {
        role: 'ADMIN',
        id: matched.id,
        nama: matched.nama,
        email: matched.email,
      };
      const session = createSession(user);
      res.json({ token: session.token, expiresAt: session.expiresAt, user });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memproses login admin.',
      });
    }
  });

  app.post('/api/auth/student/lookup', async (req, res) => {
    const ip = clientIp(req);
    if (!checkRateLimit(`student-lookup:${ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Terlalu banyak pencarian NIS. Tunggu sebentar.' });
      return;
    }

    const parsed = studentLookupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'NIS tidak valid.' });
      return;
    }

    try {
      const { state } = await readDatabase();
      const student = state.DATA_SISWA.find(
        (s) => s.nis.toLowerCase() === parsed.data.nis.toLowerCase()
      );
      if (!student) {
        res.status(404).json({
          error: 'NIS tidak ditemukan dalam database sekolah. Hubungi admin laundry.',
        });
        return;
      }
      if (student.statusAkun === 'NONAKTIF') {
        res.status(403).json({
          error: 'Akun siswa ini sedang dinonaktifkan oleh admin sekolah.',
        });
        return;
      }

      res.json({
        nis: student.nis,
        namaLengkap: student.namaLengkap,
        kelas: student.kelas,
        alreadyRegistered: student.statusAkun === 'AKTIF' && Boolean(student.pinHash),
        waMasked: maskPhoneNumber(student.noWaOrtu),
        hasKodeVerifikasi: Boolean(student.kodeVerifikasi),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memeriksa NIS.',
      });
    }
  });

  app.post('/api/auth/student/register', async (req, res) => {
    const ip = clientIp(req);
    if (!checkRateLimit(`student-reg:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan registrasi. Tunggu sebentar.' });
      return;
    }

    const parsed = studentRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data registrasi tidak valid.' });
      return;
    }

    try {
      const updated = await mutateDatabase((state) => {
        const student = state.DATA_SISWA.find(
          (s) => s.nis.toLowerCase() === parsed.data.nis.toLowerCase()
        );
        if (!student) {
          throw new Error('NOT_FOUND');
        }
        if (student.statusAkun === 'NONAKTIF') {
          throw new Error('INACTIVE');
        }
        if (student.statusAkun === 'AKTIF' && student.pinHash) {
          throw new Error('ALREADY_REGISTERED');
        }

        const inputVerify = parsed.data.verificationValue.trim().toUpperCase();
        const waDigits = normalizeIndonesianPhone(student.noWaOrtu).formatted || student.noWaOrtu.replace(/\D/g, '');
        const last4Wa = waDigits.slice(-4);
        const matchesWaLast4 = last4Wa.length === 4 && timingSafeStringEqual(inputVerify, last4Wa);
        const matchesSchoolCode =
          Boolean(student.kodeVerifikasi) &&
          timingSafeStringEqual(inputVerify, student.kodeVerifikasi.trim().toUpperCase());

        if (!matchesWaLast4 && !matchesSchoolCode) {
          throw new Error('VERIFICATION_FAILED');
        }

        student.pinHash = hashSecret(parsed.data.pin);
        student.statusAkun = 'AKTIF';
        student.updatedAt = new Date().toISOString();

        appendActivity(
          state,
          student.namaLengkap,
          'STUDENT',
          'REGISTRASI_SISWA',
          `Siswa ${student.namaLengkap} (${student.nis}) mengaktifkan akun portal.`
        );
        return student;
      });

      const user: SessionUser = {
        role: 'STUDENT',
        id: updated.id,
        nama: updated.namaLengkap,
        nis: updated.nis,
        kelas: updated.kelas,
      };
      const session = createSession(user);
      res.status(201).json({ token: session.token, expiresAt: session.expiresAt, user });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'NOT_FOUND') {
        res.status(404).json({ error: 'NIS tidak ditemukan dalam database sekolah.' });
        return;
      }
      if (code === 'INACTIVE') {
        res.status(403).json({ error: 'Akun siswa ini dinonaktifkan.' });
        return;
      }
      if (code === 'ALREADY_REGISTERED') {
        res.status(409).json({ error: 'NIS ini sudah memiliki akun aktif. Silakan langsung masuk.' });
        return;
      }
      if (code === 'VERIFICATION_FAILED') {
        res.status(401).json({
          error: 'Verifikasi identitas gagal. Pastikan 4 digit terakhir WA orang tua atau kode verifikasi sekolah sudah benar.',
        });
        return;
      }
      res.status(500).json({ error: 'Gagal membuat akun siswa.' });
    }
  });

  app.post('/api/auth/student/login', async (req, res) => {
    const ip = clientIp(req);
    if (!checkRateLimit(`student-login:${ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan login. Tunggu 1 menit.' });
      return;
    }

    const parsed = studentLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'NIS atau PIN tidak valid.' });
      return;
    }

    try {
      const { state } = await readDatabase();
      const student = state.DATA_SISWA.find(
        (s) => s.nis.toLowerCase() === parsed.data.nis.toLowerCase()
      );
      if (
        !student ||
        student.statusAkun !== 'AKTIF' ||
        !student.pinHash ||
        !verifySecret(parsed.data.pin, student.pinHash)
      ) {
        res.status(401).json({ error: 'NIS atau PIN tidak sesuai, atau akun belum diaktifkan.' });
        return;
      }

      const user: SessionUser = {
        role: 'STUDENT',
        id: student.id,
        nama: student.namaLengkap,
        nis: student.nis,
        kelas: student.kelas,
      };
      const session = createSession(user);
      res.json({ token: session.token, expiresAt: session.expiresAt, user });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memproses login siswa.',
      });
    }
  });

  app.get('/api/auth/me', requireAuth(), (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearer(req);
    revokeSessionToken(token);
    res.json({ ok: true });
  });

  // ========================================================================
  // ADMIN ROUTES (STRICT ROLE CHECK)
  // ========================================================================

  app.get('/api/admin/dashboard', requireAuth('ADMIN'), async (_req, res) => {
    try {
      const { state } = await readDatabase();
      const now = new Date();
      const todayKey = formatDayKey(now);
      const monthKey = formatMonthKey(now);

      const transaksiHariIni = state.TRANSAKSI_LAUNDRY.filter(
        (t) => formatDayKey(new Date(t.tanggalMasuk)) === todayKey
      ).length;

      const jumlahTransaksiBulanIni = state.TRANSAKSI_LAUNDRY.filter(
        (t) => formatMonthKey(new Date(t.tanggalMasuk)) === monthKey
      ).length;

      const laundryDiproses = state.TRANSAKSI_LAUNDRY.filter(
        (t) =>
          t.statusLaundry === 'MENUNGGU_ANTREAN' ||
          t.statusLaundry === 'SEDANG_DICUCI' ||
          t.statusLaundry === 'PROSES_PENGERINGAN'
      ).length;

      const laundrySiapDiambil = state.TRANSAKSI_LAUNDRY.filter(
        (t) => t.statusLaundry === 'SIAP_DIAMBIL'
      ).length;

      const totalPendapatan = state.TRANSAKSI_LAUNDRY.filter(
        (t) => t.statusPembayaran === 'SUDAH_DIBAYAR'
      ).reduce((sum, t) => sum + (Number(t.totalBiaya) || 0), 0);

      const unpaidTrx = state.TRANSAKSI_LAUNDRY.filter(
        (t) => t.statusPembayaran !== 'SUDAH_DIBAYAR'
      );
      const totalTagihanBelumDibayar = unpaidTrx.reduce(
        (sum, t) => sum + (Number(t.totalBiaya) || 0),
        0
      );

      // Grafik 7 hari terakhir (hanya dari transaksi nyata)
      const transaksiHarian: DashboardSummary['transaksiHarian'] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        const key = formatDayKey(d);
        const matching = state.TRANSAKSI_LAUNDRY.filter(
          (t) => formatDayKey(new Date(t.tanggalMasuk)) === key
        );
        transaksiHarian.push({
          tanggal: key,
          label: new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(d),
          jumlah: matching.length,
          beratKg: Number(matching.reduce((s, t) => s + (Number(t.beratKg) || 0), 0).toFixed(2)),
        });
      }

      // Grafik 6 bulan terakhir (hanya dari transaksi nyata)
      const pendapatanBulanan: DashboardSummary['pendapatanBulanan'] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = formatMonthKey(d);
        const matching = state.TRANSAKSI_LAUNDRY.filter(
          (t) => formatMonthKey(new Date(t.tanggalMasuk)) === key
        );
        const paidSum = matching
          .filter((t) => t.statusPembayaran === 'SUDAH_DIBAYAR')
          .reduce((s, t) => s + (Number(t.totalBiaya) || 0), 0);
        pendapatanBulanan.push({
          bulan: key,
          label: new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit' }).format(d),
          pendapatan: paidSum,
          transaksi: matching.length,
        });
      }

      // Statistik 13 kelas
      const statistikPerKelas = state.DATA_KELAS.map((k) => {
        const studentCount = state.DATA_SISWA.filter((s) => s.kelas === k.namaKelas).length;
        const trxList = state.TRANSAKSI_LAUNDRY.filter((t) => t.kelas === k.namaKelas);
        return {
          kelas: k.namaKelas,
          singkat: shortClassName(k.namaKelas),
          jumlahSiswa: studentCount,
          jumlahTransaksi: trxList.length,
          totalKg: Number(trxList.reduce((s, t) => s + (Number(t.beratKg) || 0), 0).toFixed(2)),
        };
      });

      const sortedTrx = [...state.TRANSAKSI_LAUNDRY].sort(
        (a, b) => new Date(b.tanggalMasuk).getTime() - new Date(a.tanggalMasuk).getTime()
      );

      const summary: DashboardSummary = {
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
        belumDiambil: sortedTrx.filter((t) => t.statusLaundry === 'SIAP_DIAMBIL'),
        totalTagihanCount: unpaidTrx.length,
      };
      res.json(summary);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat dashboard.' });
    }
  });

  // --- KELAS ---
  app.get('/api/admin/classes', requireAuth('ADMIN'), async (_req, res) => {
    try {
      const { state } = await readDatabase();
      const classes = state.DATA_KELAS.map((k) => ({
        ...k,
        jumlahSiswa: state.DATA_SISWA.filter((s) => s.kelas === k.namaKelas).length,
        akunAktif: state.DATA_SISWA.filter((s) => s.kelas === k.namaKelas && s.statusAkun === 'AKTIF')
          .length,
        jumlahTransaksi: state.TRANSAKSI_LAUNDRY.filter((t) => t.kelas === k.namaKelas).length,
      }));
      res.json(classes);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat kelas.' });
    }
  });

  app.put('/api/admin/classes/:id', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    const parsed = classUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data kelas tidak valid.' });
      return;
    }
    try {
      const updated = await mutateDatabase((state) => {
        const cls = state.DATA_KELAS.find((k) => k.id === req.params.id);
        if (!cls) throw new Error('NOT_FOUND');
        cls.waliKelas = parsed.data.waliKelas;
        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'UPDATE_KELAS',
          `Memperbarui wali kelas ${cls.namaKelas}.`
        );
        return cls;
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Kelas tidak ditemukan.' });
        return;
      }
      res.status(500).json({ error: 'Gagal memperbarui kelas.' });
    }
  });

  // --- SISWA ---
  app.get('/api/admin/students', requireAuth('ADMIN'), async (req, res) => {
    try {
      const { state } = await readDatabase();
      const q = String(req.query.q || '').trim().toLowerCase();
      const kelas = String(req.query.kelas || '').trim();
      let list = state.DATA_SISWA;
      if (kelas && kelas !== 'SEMUA') {
        list = list.filter((s) => s.kelas === kelas);
      }
      if (q) {
        list = list.filter(
          (s) =>
            s.nis.toLowerCase().includes(q) ||
            s.namaLengkap.toLowerCase().includes(q) ||
            s.kelas.toLowerCase().includes(q)
        );
      }
      res.json(
        [...list]
          .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap))
          .map(toPublicStudent)
      );
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat siswa.' });
    }
  });

  app.post('/api/admin/students', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    const parsed = studentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data siswa tidak valid.' });
      return;
    }

    const phone = normalizeIndonesianPhone(parsed.data.noWaOrtu);
    if (!phone.valid) {
      res.status(400).json({ error: phone.error || 'Nomor WhatsApp tidak valid.' });
      return;
    }

    try {
      const created = await mutateDatabase((state) => {
        if (!state.DATA_KELAS.some((k) => k.namaKelas === parsed.data.kelas)) {
          throw new Error('INVALID_CLASS');
        }
        const exists = state.DATA_SISWA.some(
          (s) => s.nis.toLowerCase() === parsed.data.nis.toLowerCase()
        );
        if (exists) {
          throw new Error('DUPLICATE_NIS');
        }
        const now = new Date().toISOString();
        const student: StudentRecord = {
          id: generateId('SW'),
          nis: parsed.data.nis,
          namaLengkap: parsed.data.namaLengkap,
          kelas: parsed.data.kelas,
          noWaOrtu: phone.formatted,
          kodeVerifikasi: (parsed.data.kodeVerifikasi || generateVerificationCode()).toUpperCase(),
          statusAkun: 'BELUM_AKTIF',
          pinHash: '',
          createdAt: now,
          updatedAt: now,
        };
        state.DATA_SISWA.push(student);
        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'TAMBAH_SISWA',
          `Menambahkan siswa ${student.namaLengkap} (${student.nis}) - ${student.kelas}.`
        );
        return student;
      });
      res.status(201).json(toPublicStudent(created));
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'INVALID_CLASS') {
        res.status(400).json({ error: 'Kelas yang dipilih tidak valid.' });
        return;
      }
      if (code === 'DUPLICATE_NIS') {
        res.status(409).json({ error: 'NIS sudah terdaftar dalam sistem.' });
        return;
      }
      res.status(500).json({ error: 'Gagal menambahkan siswa.' });
    }
  });

  app.put('/api/admin/students/:id', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    const parsed = studentUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data tidak valid.' });
      return;
    }

    try {
      const updated = await mutateDatabase((state) => {
        const student = state.DATA_SISWA.find((s) => s.id === req.params.id);
        if (!student) throw new Error('NOT_FOUND');

        if (parsed.data.nis && parsed.data.nis.toLowerCase() !== student.nis.toLowerCase()) {
          const dup = state.DATA_SISWA.some(
            (s) => s.id !== student.id && s.nis.toLowerCase() === parsed.data.nis!.toLowerCase()
          );
          if (dup) throw new Error('DUPLICATE_NIS');
          student.nis = parsed.data.nis;
        }
        if (parsed.data.namaLengkap) student.namaLengkap = parsed.data.namaLengkap;
        if (parsed.data.kelas) {
          if (!state.DATA_KELAS.some((k) => k.namaKelas === parsed.data.kelas)) {
            throw new Error('INVALID_CLASS');
          }
          student.kelas = parsed.data.kelas;
        }
        if (parsed.data.noWaOrtu) {
          const phone = normalizeIndonesianPhone(parsed.data.noWaOrtu);
          if (!phone.valid) throw new Error(`PHONE:${phone.error}`);
          student.noWaOrtu = phone.formatted;
        }
        if (parsed.data.kodeVerifikasi !== undefined && parsed.data.kodeVerifikasi.trim()) {
          student.kodeVerifikasi = parsed.data.kodeVerifikasi.trim().toUpperCase();
        }
        if (parsed.data.statusAkun) {
          student.statusAkun = parsed.data.statusAkun;
        }
        if (parsed.data.resetPin) {
          student.pinHash = '';
          student.statusAkun = 'BELUM_AKTIF';
          student.kodeVerifikasi = generateVerificationCode();
        }
        student.updatedAt = new Date().toISOString();

        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          parsed.data.resetPin ? 'RESET_PIN_SISWA' : 'EDIT_SISWA',
          `Memperbarui data siswa ${student.namaLengkap} (${student.nis}).`
        );
        return student;
      });
      res.json(toPublicStudent(updated));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'NOT_FOUND') {
        res.status(404).json({ error: 'Siswa tidak ditemukan.' });
        return;
      }
      if (msg === 'DUPLICATE_NIS') {
        res.status(409).json({ error: 'NIS sudah digunakan siswa lain.' });
        return;
      }
      if (msg === 'INVALID_CLASS') {
        res.status(400).json({ error: 'Kelas tidak valid.' });
        return;
      }
      if (msg.startsWith('PHONE:')) {
        res.status(400).json({ error: msg.slice(6) });
        return;
      }
      res.status(500).json({ error: 'Gagal memperbarui data siswa.' });
    }
  });

  app.delete('/api/admin/students/:id', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    try {
      await mutateDatabase((state) => {
        const idx = state.DATA_SISWA.findIndex((s) => s.id === req.params.id);
        if (idx === -1) throw new Error('NOT_FOUND');
        const removed = state.DATA_SISWA[idx];
        const hasTrx = state.TRANSAKSI_LAUNDRY.some((t) => t.siswaId === removed.id || t.nis === removed.nis);
        if (hasTrx) throw new Error('HAS_TRANSACTIONS');
        state.DATA_SISWA.splice(idx, 1);
        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'HAPUS_SISWA',
          `Menghapus siswa ${removed.namaLengkap} (${removed.nis}).`
        );
      });
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'NOT_FOUND') {
        res.status(404).json({ error: 'Siswa tidak ditemukan.' });
        return;
      }
      if (msg === 'HAS_TRANSACTIONS') {
        res.status(409).json({
          error: 'Siswa memiliki riwayat transaksi sehingga tidak dapat dihapus. Nonaktifkan akun saja.',
        });
        return;
      }
      res.status(500).json({ error: 'Gagal menghapus siswa.' });
    }
  });

  app.post('/api/admin/students/import', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    const parsed = importStudentsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data impor tidak valid.' });
      return;
    }

    try {
      const result = await mutateDatabase((state) => {
        const existingNis = new Set(state.DATA_SISWA.map((s) => s.nis.toLowerCase()));
        let added = 0;
        let skipped = 0;
        const errors: string[] = [];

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

          const now = new Date().toISOString();
          state.DATA_SISWA.push({
            id: generateId('SW'),
            nis,
            namaLengkap: nama,
            kelas: matchedKelas,
            noWaOrtu: phone.formatted,
            kodeVerifikasi: (row.kodeVerifikasi || generateVerificationCode()).toUpperCase(),
            statusAkun: 'BELUM_AKTIF',
            pinHash: '',
            createdAt: now,
            updatedAt: now,
          });
          existingNis.add(nis.toLowerCase());
          added += 1;
        });

        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'IMPOR_SISWA',
          `Impor data siswa: ${added} berhasil ditambahkan, ${skipped} dilewati.`
        );
        return { added, skipped, errors: errors.slice(0, 20) };
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mengimpor data siswa.' });
    }
  });

  // --- TRANSAKSI ---
  app.get('/api/admin/transactions', requireAuth('ADMIN'), async (req, res) => {
    try {
      const { state } = await readDatabase();
      const q = String(req.query.q || '').trim().toLowerCase();
      const kelas = String(req.query.kelas || '').trim();
      const statusLaundry = String(req.query.statusLaundry || '').trim();
      const statusPembayaran = String(req.query.statusPembayaran || '').trim();
      const tanggal = String(req.query.tanggal || '').trim();
      const dari = String(req.query.dari || '').trim();
      const sampai = String(req.query.sampai || '').trim();

      let list = [...state.TRANSAKSI_LAUNDRY];
      if (kelas && kelas !== 'SEMUA') list = list.filter((t) => t.kelas === kelas);
      if (statusLaundry && statusLaundry !== 'SEMUA') {
        list = list.filter((t) => t.statusLaundry === statusLaundry);
      }
      if (statusPembayaran && statusPembayaran !== 'SEMUA') {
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
          (t) =>
            t.nomorTransaksi.toLowerCase().includes(q) ||
            t.namaSiswa.toLowerCase().includes(q) ||
            t.nis.toLowerCase().includes(q) ||
            t.kelas.toLowerCase().includes(q)
        );
      }

      list.sort((a, b) => new Date(b.tanggalMasuk).getTime() - new Date(a.tanggalMasuk).getTime());

      // Sertakan noWaOrtu terlampir agar admin bisa langsung klik tombol WhatsApp
      const waMap = new Map(state.DATA_SISWA.map((s) => [s.nis.toLowerCase(), s.noWaOrtu]));
      const enriched = list.map((t) => ({
        ...t,
        noWaOrtu: waMap.get(t.nis.toLowerCase()) || '',
      }));

      res.json(enriched);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat transaksi.' });
    }
  });

  app.get('/api/admin/transactions/:id/detail', requireAuth('ADMIN'), async (req, res) => {
    try {
      const { state } = await readDatabase();
      const trx = state.TRANSAKSI_LAUNDRY.find((t) => t.id === req.params.id);
      if (!trx) {
        res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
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
        transaksi: { ...trx, noWaOrtu: student?.noWaOrtu || '' },
        riwayatStatus: statusHistory,
        pembayaran: payments,
        riwayatNotifikasi: notifications,
        pengaturan: state.PENGATURAN,
      });
    } catch (err) {
      res.status(500).json({ error: 'Gagal memuat detail transaksi.' });
    }
  });

  app.post('/api/admin/transactions', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    const parsed = transactionCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input transaksi tidak valid.' });
      return;
    }

    try {
      const created = await mutateDatabase((state) => {
        const student = state.DATA_SISWA.find(
          (s) => s.nis.toLowerCase() === parsed.data.nis.toLowerCase()
        );
        if (!student) throw new Error('STUDENT_NOT_FOUND');

        const existingNumbers = new Set(state.TRANSAKSI_LAUNDRY.map((t) => t.nomorTransaksi));
        const nomorTransaksi = generateTransactionNumber(existingNumbers);
        const now = new Date().toISOString();
        const beratKg = Math.round(parsed.data.beratKg * 100) / 100;
        const tarifPerKg = state.PENGATURAN.tarifPerKg;
        const totalBiaya = Math.round(beratKg * tarifPerKg);

        const trx: LaundryTransaction = {
          id: generateId('TRX'),
          nomorTransaksi,
          tanggalMasuk: now,
          siswaId: student.id,
          nis: student.nis,
          namaSiswa: student.namaLengkap,
          kelas: student.kelas,
          layanan: parsed.data.layanan || state.PENGATURAN.jenisLayananDefault || 'Cuci dan kering',
          beratKg,
          tarifPerKg,
          totalBiaya,
          statusPembayaran: 'BELUM_DIBAYAR',
          metodePembayaran: '',
          statusLaundry: 'MENUNGGU_ANTREAN',
          namaAdmin: req.user?.nama || 'Admin Laundry',
          catatan: parsed.data.catatan || '',
          createdAt: now,
          updatedAt: now,
        };
        state.TRANSAKSI_LAUNDRY.unshift(trx);

        const hist: StatusHistoryRecord = {
          id: generateId('STS'),
          transaksiId: trx.id,
          nomorTransaksi: trx.nomorTransaksi,
          statusSebelumnya: '',
          statusBaru: 'MENUNGGU_ANTREAN',
          diubahOleh: trx.namaAdmin,
          catatan: 'Cucian diterima oleh petugas laundry.',
          waktuPerubahan: now,
        };
        state.RIWAYAT_STATUS.unshift(hist);

        appendActivity(
          state,
          trx.namaAdmin,
          'ADMIN',
          'TRANSAKSI_BARU',
          `${trx.nomorTransaksi} - ${trx.namaSiswa} (${beratKg} kg, Rp${totalBiaya.toLocaleString('id-ID')})`
        );

        return { ...trx, noWaOrtu: student.noWaOrtu };
      });
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof Error && err.message === 'STUDENT_NOT_FOUND') {
        res.status(404).json({ error: 'Siswa dengan NIS tersebut tidak ditemukan.' });
        return;
      }
      res.status(500).json({ error: 'Gagal menyimpan transaksi.' });
    }
  });

  app.put('/api/admin/transactions/:id/status', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Status tidak valid.' });
      return;
    }

    try {
      const updated = await mutateDatabase((state) => {
        const trx = state.TRANSAKSI_LAUNDRY.find((t) => t.id === req.params.id);
        if (!trx) throw new Error('NOT_FOUND');
        const prev: LaundryStatus = trx.statusLaundry;
        const now = new Date().toISOString();
        trx.statusLaundry = parsed.data.statusBaru;
        trx.updatedAt = now;

        const hist: StatusHistoryRecord = {
          id: generateId('STS'),
          transaksiId: trx.id,
          nomorTransaksi: trx.nomorTransaksi,
          statusSebelumnya: prev,
          statusBaru: parsed.data.statusBaru,
          diubahOleh: req.user?.nama || 'Admin Laundry',
          catatan: parsed.data.catatan || '',
          waktuPerubahan: now,
        };
        state.RIWAYAT_STATUS.unshift(hist);

        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'UPDATE_STATUS',
          `${trx.nomorTransaksi}: ${prev} -> ${parsed.data.statusBaru}`
        );

        const student = state.DATA_SISWA.find((s) => s.nis.toLowerCase() === trx.nis.toLowerCase());
        return { trx: { ...trx, noWaOrtu: student?.noWaOrtu || '' }, history: hist };
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
        return;
      }
      res.status(500).json({ error: 'Gagal memperbarui status cucian.' });
    }
  });

  app.delete('/api/admin/transactions/:id', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    try {
      await mutateDatabase((state) => {
        const idx = state.TRANSAKSI_LAUNDRY.findIndex((t) => t.id === req.params.id);
        if (idx === -1) throw new Error('NOT_FOUND');
        const trx = state.TRANSAKSI_LAUNDRY[idx];
        state.TRANSAKSI_LAUNDRY.splice(idx, 1);
        state.RIWAYAT_STATUS = state.RIWAYAT_STATUS.filter((h) => h.transaksiId !== trx.id);
        state.PEMBAYARAN = state.PEMBAYARAN.filter((p) => p.transaksiId !== trx.id);
        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'HAPUS_TRANSAKSI',
          `Menghapus transaksi ${trx.nomorTransaksi} (${trx.namaSiswa}).`
        );
      });
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
        return;
      }
      res.status(500).json({ error: 'Gagal menghapus transaksi.' });
    }
  });

  // --- PEMBAYARAN ---
  app.get('/api/admin/payments', requireAuth('ADMIN'), async (_req, res) => {
    try {
      const { state } = await readDatabase();
      const sorted = [...state.PEMBAYARAN].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      res.json(sorted);
    } catch (err) {
      res.status(500).json({ error: 'Gagal memuat data pembayaran.' });
    }
  });

  app.post('/api/admin/payments', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    const parsed = paymentRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input pembayaran tidak valid.' });
      return;
    }

    try {
      const saved = await mutateDatabase((state) => {
        const trx = state.TRANSAKSI_LAUNDRY.find((t) => t.id === parsed.data.transaksiId);
        if (!trx) throw new Error('NOT_FOUND');

        const now = new Date().toISOString();
        trx.metodePembayaran = parsed.data.metode;
        trx.statusPembayaran = parsed.data.status;
        trx.updatedAt = now;

        const record: PaymentRecord = {
          id: generateId('PAY'),
          transaksiId: trx.id,
          nomorTransaksi: trx.nomorTransaksi,
          nis: trx.nis,
          namaSiswa: trx.namaSiswa,
          kelas: trx.kelas,
          jumlah: trx.totalBiaya,
          metode: parsed.data.metode,
          status: parsed.data.status,
          referensiTransfer: parsed.data.referensiTransfer || '',
          namaAdmin: req.user?.nama || 'Admin Laundry',
          catatan: parsed.data.catatan || '',
          tanggalBayar: now,
          verifiedAt: parsed.data.status === 'SUDAH_DIBAYAR' ? now : '',
          createdAt: now,
        };
        state.PEMBAYARAN.unshift(record);

        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'CATAT_PEMBAYARAN',
          `${trx.nomorTransaksi}: ${parsed.data.metode} - ${parsed.data.status} (Rp${trx.totalBiaya.toLocaleString('id-ID')})`
        );

        const student = state.DATA_SISWA.find((s) => s.nis.toLowerCase() === trx.nis.toLowerCase());
        return { payment: record, transaksi: { ...trx, noWaOrtu: student?.noWaOrtu || '' } };
      });
      res.status(201).json(saved);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
        return;
      }
      res.status(500).json({ error: 'Gagal mencatat pembayaran.' });
    }
  });

  // --- RIWAYAT NOTIFIKASI WHATSAPP ---
  app.get('/api/admin/notifications', requireAuth('ADMIN'), async (_req, res) => {
    try {
      const { state } = await readDatabase();
      const sorted = [...state.RIWAYAT_NOTIFIKASI].sort(
        (a, b) => new Date(b.tanggalDibuat).getTime() - new Date(a.tanggalDibuat).getTime()
      );
      res.json(sorted);
    } catch (err) {
      res.status(500).json({ error: 'Gagal memuat riwayat notifikasi.' });
    }
  });

  app.post('/api/admin/notifications', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    const parsed = notifCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input notifikasi tidak valid.' });
      return;
    }

    try {
      const saved = await mutateDatabase((state) => {
        const trx = state.TRANSAKSI_LAUNDRY.find((t) => t.id === parsed.data.transaksiId);
        if (!trx) throw new Error('TRX_NOT_FOUND');
        const student = state.DATA_SISWA.find((s) => s.nis.toLowerCase() === trx.nis.toLowerCase());
        if (!student) throw new Error('STUDENT_NOT_FOUND');

        const message = buildWhatsAppMessage(parsed.data.jenisPesan, trx);
        const wa = buildWhatsAppUrl(student.noWaOrtu, message);
        if (!wa.valid) throw new Error(`WA:${wa.error}`);

        const now = new Date().toISOString();
        const record: NotificationRecord = {
          id: generateId('WA'),
          transaksiId: trx.id,
          nomorTransaksi: trx.nomorTransaksi,
          nis: trx.nis,
          namaSiswa: trx.namaSiswa,
          kelas: trx.kelas,
          nomorTujuan: wa.phone,
          jenisPesan: parsed.data.jenisPesan,
          isiPesan: message,
          status: parsed.data.tandaiTerkirim ? 'DITANDAI_TERKIRIM_ADMIN' : 'DISIAPKAN_ADMIN',
          dibuatOleh: req.user?.nama || 'Admin Laundry',
          tanggalDibuat: now,
          tanggalDitandaiKirim: parsed.data.tandaiTerkirim ? now : '',
        };
        state.RIWAYAT_NOTIFIKASI.unshift(record);
        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'SIAPKAN_WA',
          `Pesan ${parsed.data.jenisPesan} disiapkan untuk wali ${trx.namaSiswa} (${trx.nomorTransaksi}).`
        );
        return { record, waUrl: wa.url };
      });
      res.status(201).json(saved);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'TRX_NOT_FOUND') {
        res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
        return;
      }
      if (msg === 'STUDENT_NOT_FOUND') {
        res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
        return;
      }
      if (msg.startsWith('WA:')) {
        res.status(400).json({ error: msg.slice(3) });
        return;
      }
      res.status(500).json({ error: 'Gagal mencatat notifikasi WhatsApp.' });
    }
  });

  app.put('/api/admin/notifications/:id', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    const parsed = notifUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Status notifikasi tidak valid.' });
      return;
    }

    try {
      const updated = await mutateDatabase((state) => {
        const rec = state.RIWAYAT_NOTIFIKASI.find((n) => n.id === req.params.id);
        if (!rec) throw new Error('NOT_FOUND');
        rec.status = parsed.data.status;
        if (parsed.data.status === 'DITANDAI_TERKIRIM_ADMIN') {
          rec.tanggalDitandaiKirim = new Date().toISOString();
        }
        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'UPDATE_WA',
          `Notifikasi ${rec.nomorTransaksi} diubah menjadi ${parsed.data.status}.`
        );
        return rec;
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Riwayat notifikasi tidak ditemukan.' });
        return;
      }
      res.status(500).json({ error: 'Gagal memperbarui status notifikasi.' });
    }
  });

  // --- PENGATURAN & LOG ---
  app.get('/api/admin/settings', requireAuth('ADMIN'), async (_req, res) => {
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
        aktivitas: state.RIWAYAT_AKTIVITAS.slice(0, 60),
      });
    } catch (err) {
      res.status(500).json({ error: 'Gagal memuat pengaturan.' });
    }
  });

  app.put('/api/admin/settings', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    const parsed = settingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Pengaturan tidak valid.' });
      return;
    }
    try {
      const updated = await mutateDatabase((state) => {
        state.PENGATURAN = {
          ...parsed.data,
          updatedAt: new Date().toISOString(),
        };
        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'UPDATE_PENGATURAN',
          `Tarif laundry diperbarui menjadi Rp${parsed.data.tarifPerKg.toLocaleString('id-ID')}/kg.`
        );
        return state.PENGATURAN;
      });
      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: 'Gagal menyimpan pengaturan.' });
    }
  });

  app.get('/api/admin/gas-script', requireAuth('ADMIN'), (_req, res) => {
    try {
      const content = fs.readFileSync(GAS_SCRIPT_PATH, 'utf8');
      res.json({ filename: 'Code.gs', content });
    } catch {
      res.status(404).json({ error: 'File template Google Apps Script tidak ditemukan.' });
    }
  });

  app.post('/api/admin/settings/test-gas', requireAuth('ADMIN'), async (req, res) => {
    try {
      const candidateUrl = typeof req.body?.url === 'string' ? req.body.url : undefined;
      const candidateSecret = typeof req.body?.secret === 'string' ? req.body.secret : undefined;
      const result = await testGasConnection(candidateUrl, candidateSecret);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal menghubungkan ke Google Apps Script.',
      });
    }
  });

  app.post('/api/admin/settings/sync-gas', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    try {
      const result = await pushLocalToGoogleSheets();
      await mutateDatabase((state) => {
        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'SYNC_SHEETS',
          'Sinkronisasi data ke Google Sheets dijalankan.'
        );
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Sinkronisasi Google Sheets gagal.',
      });
    }
  });

  app.get('/api/admin/neon-schema', requireAuth('ADMIN'), (_req, res) => {
    try {
      const content = getNeonSchemaSql();
      res.json({ filename: 'neon_schema.sql', content });
    } catch {
      res.status(404).json({ error: 'File skema SQL Neon tidak ditemukan.' });
    }
  });

  app.post('/api/admin/settings/test-neon', requireAuth('ADMIN'), async (_req, res) => {
    try {
      const result = await testNeonConnection();
      res.json(result);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal menghubungkan ke Neon PostgreSQL.',
      });
    }
  });

  app.post('/api/admin/settings/init-neon', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    try {
      const result = await initNeonTables();
      await mutateDatabase((state) => {
        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'INIT_NEON_SCHEMA',
          'Inisialisasi tabel dan 13 kelas pada database Neon PostgreSQL.'
        );
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal menginisialisasi tabel Neon.',
      });
    }
  });

  app.post('/api/admin/settings/sync-neon', requireAuth('ADMIN'), async (req: AuthedRequest, res) => {
    try {
      const result = await pushLocalToNeon();
      await mutateDatabase((state) => {
        appendActivity(
          state,
          req.user?.nama || 'Admin',
          'ADMIN',
          'SYNC_NEON',
          'Sinkronisasi data lokal ke Neon PostgreSQL dijalankan.'
        );
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Sinkronisasi ke Neon PostgreSQL gagal.',
      });
    }
  });

  // --- RIWAYAT STATUS (Global Admin View) ---
  app.get('/api/admin/status-history', requireAuth('ADMIN'), async (_req, res) => {
    try {
      const { state } = await readDatabase();
      const sorted = [...state.RIWAYAT_STATUS].sort(
        (a, b) => new Date(b.waktuPerubahan).getTime() - new Date(a.waktuPerubahan).getTime()
      );
      res.json(sorted.slice(0, 150));
    } catch {
      res.status(500).json({ error: 'Gagal memuat riwayat status.' });
    }
  });

  // ========================================================================
  // STUDENT ROUTES (STRICT SELF-DATA ISOLATION BY NIS)
  // ========================================================================

  app.get('/api/student/dashboard', requireAuth('STUDENT'), async (req: AuthedRequest, res) => {
    try {
      const nis = req.user?.nis;
      if (!nis) {
        res.status(401).json({ error: 'Identitas siswa tidak valid.' });
        return;
      }

      const { state } = await readDatabase();
      const student = state.DATA_SISWA.find((s) => s.nis.toLowerCase() === nis.toLowerCase());
      if (!student) {
        res.status(404).json({ error: 'Profil siswa tidak ditemukan.' });
        return;
      }

      const ownTransactions = state.TRANSAKSI_LAUNDRY.filter(
        (t) => t.nis.toLowerCase() === student.nis.toLowerCase()
      ).sort((a, b) => new Date(b.tanggalMasuk).getTime() - new Date(a.tanggalMasuk).getTime());

      const ownTrxIds = new Set(ownTransactions.map((t) => t.id));
      const ownHistory = state.RIWAYAT_STATUS.filter((h) => ownTrxIds.has(h.transaksiId)).sort(
        (a, b) => new Date(b.waktuPerubahan).getTime() - new Date(a.waktuPerubahan).getTime()
      );

      const transaksiAktif = ownTransactions.filter((t) => t.statusLaundry !== 'SUDAH_DISERAHKAN');
      const siapDiambilCount = ownTransactions.filter((t) => t.statusLaundry === 'SIAP_DIAMBIL').length;
      const totalBelumDibayar = ownTransactions
        .filter((t) => t.statusPembayaran !== 'SUDAH_DIBAYAR')
        .reduce((sum, t) => sum + (Number(t.totalBiaya) || 0), 0);

      const payload: StudentDashboardData = {
        profil: {
          nis: student.nis,
          namaLengkap: student.namaLengkap,
          kelas: student.kelas,
          noWaMasked: maskPhoneNumber(student.noWaOrtu),
          statusAkun: student.statusAkun,
          createdAt: student.createdAt,
        },
        transaksiAktif,
        riwayatTransaksi: ownTransactions,
        riwayatStatus: ownHistory,
        siapDiambilCount,
        totalBelumDibayar,
      };

      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat dashboard siswa.',
      });
    }
  });

  // Fallback JSON untuk endpoint /api yang tidak ditemukan
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  return app;
}

const app = createApiApp();
export default app;

async function bootstrapServer() {
  // ========================================================================
  // VITE DEV MIDDLEWARE / STATIC PROD SERVING (Standalone Server Only)
  // ========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Laundry Digital SDIT Cahaya Qurani berjalan di http://localhost:${PORT}`);
  });
}

const isVercelRuntime = Boolean(process.env.VERCEL);
const currentFilePath = fileURLToPath(import.meta.url);
const isDirectRun =
  !isVercelRuntime &&
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === currentFilePath;

if (isDirectRun) {
  bootstrapServer().catch((err) => {
    console.error('Gagal menjalankan server:', err);
    process.exit(1);
  });
}

import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CLASSES, DEFAULT_SETTINGS } from '../src/shared/constants.ts';
import type { ActivityLogRecord, SheetsDatabaseState, UserRole } from '../src/shared/types.ts';
import {
  getNeonConfig,
  initNeonTables,
  readNeonState,
  testNeonConnection,
  writeNeonState,
} from './neon.ts';
import { generateId, validateGoogleAppsScriptUrl } from './security.ts';

export { getNeonConfig, initNeonTables, testNeonConnection };

const DATA_DIR = process.env.VERCEL
  ? path.resolve('/tmp', 'laundry-data')
  : path.resolve(process.cwd(), 'data');
const LOCAL_DB_PATH = path.resolve(DATA_DIR, 'laundry_db.json');

function createEmptyState(): SheetsDatabaseState {
  return {
    DATA_KELAS: DEFAULT_CLASSES.map((c) => ({ ...c })),
    DATA_SISWA: [],
    DATA_ADMIN: [],
    TRANSAKSI_LAUNDRY: [],
    PEMBAYARAN: [],
    RIWAYAT_STATUS: [],
    RIWAYAT_NOTIFIKASI: [],
    PENGATURAN: { ...DEFAULT_SETTINGS, updatedAt: new Date().toISOString() },
    RIWAYAT_AKTIVITAS: [],
  };
}

function normalizeState(raw: Partial<SheetsDatabaseState> | undefined): SheetsDatabaseState {
  const base = createEmptyState();
  if (!raw || typeof raw !== 'object') return base;

  const classes =
    Array.isArray(raw.DATA_KELAS) && raw.DATA_KELAS.length > 0
      ? raw.DATA_KELAS
      : base.DATA_KELAS;

  const mergedSettings =
    raw.PENGATURAN && typeof raw.PENGATURAN === 'object'
      ? { ...base.PENGATURAN, ...raw.PENGATURAN }
      : base.PENGATURAN;
  const safeTarif = Number(mergedSettings.tarifPerKg);
  mergedSettings.tarifPerKg = Number.isFinite(safeTarif) && safeTarif >= 500 ? safeTarif : 8000;

  return {
    DATA_KELAS: classes,
    DATA_SISWA: Array.isArray(raw.DATA_SISWA) ? raw.DATA_SISWA.filter(Boolean) : [],
    DATA_ADMIN: Array.isArray(raw.DATA_ADMIN) ? raw.DATA_ADMIN.filter(Boolean) : [],
    TRANSAKSI_LAUNDRY: Array.isArray(raw.TRANSAKSI_LAUNDRY)
      ? raw.TRANSAKSI_LAUNDRY.filter(Boolean).map((t) => ({
          ...t,
          beratKg: Number(t.beratKg) || 0,
          tarifPerKg: Number(t.tarifPerKg) || mergedSettings.tarifPerKg,
          totalBiaya: Number(t.totalBiaya) || 0,
        }))
      : [],
    PEMBAYARAN: Array.isArray(raw.PEMBAYARAN)
      ? raw.PEMBAYARAN.filter(Boolean).map((p) => ({
          ...p,
          jumlah: Number(p.jumlah) || 0,
        }))
      : [],
    RIWAYAT_STATUS: Array.isArray(raw.RIWAYAT_STATUS) ? raw.RIWAYAT_STATUS.filter(Boolean) : [],
    RIWAYAT_NOTIFIKASI: Array.isArray(raw.RIWAYAT_NOTIFIKASI)
      ? raw.RIWAYAT_NOTIFIKASI.filter(Boolean)
      : [],
    PENGATURAN: mergedSettings,
    RIWAYAT_AKTIVITAS: Array.isArray(raw.RIWAYAT_AKTIVITAS)
      ? raw.RIWAYAT_AKTIVITAS.filter(Boolean)
      : [],
  };
}

function ensureLocalDbDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readLocalState(): SheetsDatabaseState {
  ensureLocalDbDir();
  if (!fs.existsSync(LOCAL_DB_PATH)) {
    const empty = createEmptyState();
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
  try {
    const content = fs.readFileSync(LOCAL_DB_PATH, 'utf8');
    return normalizeState(JSON.parse(content) as Partial<SheetsDatabaseState>);
  } catch {
    const empty = createEmptyState();
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
}

function writeLocalState(state: SheetsDatabaseState): void {
  ensureLocalDbDir();
  const tmpPath = `${LOCAL_DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, LOCAL_DB_PATH);
}

export function getGasConfig(): {
  url: string;
  secret: string;
  configured: boolean;
} {
  const url = (process.env.GAS_WEB_APP_URL || '').trim();
  const secret = (process.env.GAS_API_SECRET || '').trim();
  if (!url) {
    return { url: '', secret, configured: false };
  }
  const check = validateGoogleAppsScriptUrl(url);
  return {
    url: check.valid && check.url ? check.url.toString() : '',
    secret,
    configured: check.valid,
  };
}

async function callGasApi<T>(
  urlStr: string,
  secret: string,
  action: string,
  extraPayload: Record<string, unknown> = {}
): Promise<T> {
  const check = validateGoogleAppsScriptUrl(urlStr);
  if (!check.valid || !check.url) {
    throw new Error(check.error || 'URL Google Apps Script tidak valid.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(check.url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        apiSecret: secret,
        ...extraPayload,
      }),
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Google Apps Script mengembalikan status HTTP ${res.status}.`);
    }

    const text = await res.text();
    let parsed: { ok?: boolean; error?: string; data?: T } & Record<string, unknown>;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(
        'Respons Google Apps Script bukan JSON valid. Pastikan Web App di-deploy dengan akses "Anyone".'
      );
    }
    if (!parsed.ok) {
      throw new Error(parsed.error || 'Permintaan Google Apps Script gagal.');
    }
    return parsed as unknown as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function testGasConnection(
  candidateUrl?: string,
  candidateSecret?: string
): Promise<{
  ok: boolean;
  spreadsheetName?: string;
  sheets?: string[];
  message: string;
}> {
  const active = getGasConfig();
  const url = (candidateUrl || active.url || '').trim();
  const secret = candidateSecret !== undefined && candidateSecret !== '' ? candidateSecret : active.secret;

  const check = validateGoogleAppsScriptUrl(url);
  if (!check.valid) {
    return { ok: false, message: check.error || 'URL tidak valid.' };
  }

  const result = await callGasApi<{
    ok: boolean;
    spreadsheetName?: string;
    sheets?: string[];
  }>(url, secret, 'ping');

  return {
    ok: true,
    spreadsheetName: result.spreadsheetName,
    sheets: result.sheets,
    message: `Berhasil terhubung ke Google Sheets${
      result.spreadsheetName ? ` (${result.spreadsheetName})` : ''
    }.`,
  };
}

let mutationQueue: Promise<unknown> = Promise.resolve();

export async function readDatabase(): Promise<{
  state: SheetsDatabaseState;
  storageMode: 'NEON_POSTGRES' | 'GOOGLE_SHEETS' | 'LOCAL_SERVER';
}> {
  const neon = getNeonConfig();
  if (neon.configured) {
    const state = await readNeonState();
    return { state, storageMode: 'NEON_POSTGRES' };
  }
  const gas = getGasConfig();
  if (gas.configured) {
    const resp = await callGasApi<{ ok: boolean; data: Partial<SheetsDatabaseState> }>(
      gas.url,
      gas.secret,
      'readAll'
    );
    const normalized = normalizeState(resp.data);
    // Pastikan 13 kelas dasar selalu tersedia
    if (normalized.DATA_KELAS.length === 0) {
      normalized.DATA_KELAS = DEFAULT_CLASSES.map((c) => ({ ...c }));
    }
    return { state: normalized, storageMode: 'GOOGLE_SHEETS' };
  }
  return { state: readLocalState(), storageMode: 'LOCAL_SERVER' };
}

export function mutateDatabase<T>(
  mutator: (state: SheetsDatabaseState) => T | Promise<T>
): Promise<T> {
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
      const resp = await callGasApi<{ ok: boolean; data: Partial<SheetsDatabaseState> }>(
        gas.url,
        gas.secret,
        'readAll'
      );
      const state = normalizeState(resp.data);
      const result = await mutator(state);
      await callGasApi(gas.url, gas.secret, 'writeAll', { data: state });
      return result;
    } else {
      const state = readLocalState();
      const result = await mutator(state);
      writeLocalState(state);
      return result;
    }
  });
  mutationQueue = job.catch(() => {});
  return job;
}

export function appendActivity(
  state: SheetsDatabaseState,
  aktor: string,
  role: UserRole,
  aksi: string,
  detail: string
): void {
  const log: ActivityLogRecord = {
    id: generateId('LOG'),
    waktu: new Date().toISOString(),
    aktor,
    role,
    aksi,
    detail,
  };
  state.RIWAYAT_AKTIVITAS.unshift(log);
  if (state.RIWAYAT_AKTIVITAS.length > 500) {
    state.RIWAYAT_AKTIVITAS = state.RIWAYAT_AKTIVITAS.slice(0, 500);
  }
}

export async function pushLocalToGoogleSheets(): Promise<{
  ok: boolean;
  message: string;
}> {
  const gas = getGasConfig();
  if (!gas.configured) {
    throw new Error('GAS_WEB_APP_URL belum dikonfigurasi pada environment server.');
  }
  const local = readLocalState();
  await callGasApi(gas.url, gas.secret, 'writeAll', { data: local });
  return {
    ok: true,
    message: 'Seluruh data berhasil disinkronkan ke Google Sheets.',
  };
}

export async function pushLocalToNeon(): Promise<{
  ok: boolean;
  message: string;
}> {
  const neon = getNeonConfig();
  if (!neon.configured) {
    throw new Error('DATABASE_URL belum dikonfigurasi pada environment server.');
  }
  const local = readLocalState();
  await writeNeonState(local);
  return {
    ok: true,
    message: 'Seluruh data lokal berhasil disinkronkan ke Neon PostgreSQL.',
  };
}

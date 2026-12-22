import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  RefreshCw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { api, ApiError } from '../../lib/api.ts';
import { downloadTextFile } from '../../lib/excel.ts';
import { formatDateTimeID } from '../../shared/constants.ts';
import type { ActivityLogRecord, SystemSettings } from '../../shared/types.ts';
import { InlineAlert, PageHeader, Panel } from '../../components/UI.tsx';

interface SettingsViewProps {
  onSettingsUpdated: (settings: SystemSettings) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function SettingsView({ onSettingsUpdated, onToast }: SettingsViewProps) {
  const [tab, setTab] = useState<'SISTEM' | 'NEON' | 'SHEETS' | 'LOG'>('SISTEM');
  const [form, setForm] = useState<Omit<SystemSettings, 'updatedAt'>>({
    namaSekolah: 'SDIT Cahaya Qurani',
    namaLayananLaundry: 'Laundry Digital SDIT Cahaya Qurani',
    alamatSekolah: '',
    nomorTeleponSekolah: '',
    tarifPerKg: 8000,
    jenisLayananDefault: 'Cuci dan kering',
    footerNota: '',
  });
  const [storageMode, setStorageMode] = useState<
    'NEON_POSTGRES' | 'GOOGLE_SHEETS' | 'LOCAL_SERVER'
  >('LOCAL_SERVER');
  const [neonConnected, setNeonConnected] = useState(false);
  const [neonHostLabel, setNeonHostLabel] = useState('');
  const [sheetsConnected, setSheetsConnected] = useState(false);
  const [gasSecretConfigured, setGasSecretConfigured] = useState(false);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [saving, setSaving] = useState(false);

  // Neon SQL viewer
  const [neonSql, setNeonSql] = useState('');
  const [copiedSql, setCopiedSql] = useState(false);
  const [neonBusy, setNeonBusy] = useState<null | 'test' | 'init' | 'sync'>(null);
  const [neonFeedback, setNeonFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  // Apps Script code viewer
  const [gasScript, setGasScript] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);

  // Test connection
  const [testUrl, setTestUrl] = useState('');
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await api.adminSettings();
        setForm({
          namaSekolah: res.pengaturan.namaSekolah,
          namaLayananLaundry: res.pengaturan.namaLayananLaundry,
          alamatSekolah: res.pengaturan.alamatSekolah,
          nomorTeleponSekolah: res.pengaturan.nomorTeleponSekolah,
          tarifPerKg: res.pengaturan.tarifPerKg,
          jenisLayananDefault: res.pengaturan.jenisLayananDefault,
          footerNota: res.pengaturan.footerNota,
        });
        setStorageMode(res.storageMode);
        setNeonConnected(res.neonConnected);
        setNeonHostLabel(res.neonHostLabel || '');
        setSheetsConnected(res.sheetsConnected);
        setGasSecretConfigured(res.gasSecretConfigured);
        setLogs(res.aktivitas);

        const [scriptRes, sqlRes] = await Promise.allSettled([
          api.adminGasScript(),
          api.adminNeonSchema(),
        ]);
        if (scriptRes.status === 'fulfilled') setGasScript(scriptRes.value.content);
        if (sqlRes.status === 'fulfilled') setNeonSql(sqlRes.value.content);
      } catch (err) {
        onToast(err instanceof ApiError ? err.message : 'Gagal memuat pengaturan.', 'error');
      }
    })();
  }, [onToast]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.adminUpdateSettings(form);
      onSettingsUpdated(updated);
      onToast('Pengaturan dan tarif laundry berhasil disimpan.', 'success');
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestGas = async () => {
    setTesting(true);
    setTestFeedback(null);
    try {
      const res = await api.adminTestGas(testUrl.trim() ? { url: testUrl.trim() } : undefined);
      setTestFeedback({ ok: res.ok, message: res.message });
    } catch (err) {
      setTestFeedback({
        ok: false,
        message: err instanceof ApiError ? err.message : 'Koneksi Google Apps Script gagal.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSyncGas = async () => {
    setSyncing(true);
    setTestFeedback(null);
    try {
      const res = await api.adminSyncGas();
      setTestFeedback({ ok: res.ok, message: res.message });
      onToast(res.message, 'success');
    } catch (err) {
      setTestFeedback({
        ok: false,
        message: err instanceof ApiError ? err.message : 'Sinkronisasi gagal.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(gasScript);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
      onToast('Kode Google Apps Script berhasil disalin.', 'info');
    } catch {
      onToast('Gagal menyalin otomatis. Gunakan tombol Unduh Code.gs.', 'error');
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(neonSql);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
      onToast('Skema SQL Neon berhasil disalin.', 'info');
    } catch {
      onToast('Gagal menyalin otomatis. Gunakan tombol Unduh SQL.', 'error');
    }
  };

  const handleNeonAction = async (kind: 'test' | 'init' | 'sync') => {
    setNeonBusy(kind);
    setNeonFeedback(null);
    try {
      const res =
        kind === 'test'
          ? await api.adminTestNeon()
          : kind === 'init'
          ? await api.adminInitNeon()
          : await api.adminSyncNeon();
      setNeonFeedback({ ok: res.ok, message: res.message });
      onToast(res.message, res.ok ? 'success' : 'error');
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Operasi database Neon gagal.';
      setNeonFeedback({ ok: false, message: msg });
      onToast(msg, 'error');
    } finally {
      setNeonBusy(null);
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Pengaturan Sistem"
        description="Atur tarif laundry per kg, identitas nota sekolah, integrasi Neon PostgreSQL / Google Sheets, dan log aktivitas admin."
      />

      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('SISTEM')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'SISTEM' ? 'bg-white text-[#0B1F4B] shadow-xs' : 'text-slate-600'
          }`}
        >
          Tarif &amp; Identitas Nota
        </button>
        <button
          type="button"
          onClick={() => setTab('NEON')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'NEON' ? 'bg-white text-[#0B1F4B] shadow-xs' : 'text-slate-600'
          }`}
        >
          Neon PostgreSQL
        </button>
        <button
          type="button"
          onClick={() => setTab('SHEETS')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'SHEETS' ? 'bg-white text-[#0B1F4B] shadow-xs' : 'text-slate-600'
          }`}
        >
          Google Sheets
        </button>
        <button
          type="button"
          onClick={() => setTab('LOG')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'LOG' ? 'bg-white text-[#0B1F4B] shadow-xs' : 'text-slate-600'
          }`}
        >
          Log Aktivitas Admin ({logs.length})
        </button>
      </div>

      {tab === 'NEON' && (
        <div className="space-y-6">
          <Panel className="p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#0B1F4B] text-[#FACC15] flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0B1F4B]">
                    Integrasi Neon Console (PostgreSQL)
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Mode penyimpanan aktif:{' '}
                    <strong>
                      {storageMode === 'NEON_POSTGRES'
                        ? `Neon PostgreSQL${neonHostLabel ? ` (${neonHostLabel})` : ''}`
                        : storageMode === 'GOOGLE_SHEETS'
                        ? 'Google Sheets'
                        : 'Server Lokal (Sementara)'}
                    </strong>{' '}
                    · Status DATABASE_URL:{' '}
                    <strong>{neonConnected ? 'Terpasang' : 'Belum diisi'}</strong>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={neonBusy !== null}
                  onClick={() => handleNeonAction('test')}
                  className="h-9 px-3.5 text-xs font-semibold text-[#0B1F4B] border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap disabled:opacity-60"
                >
                  {neonBusy === 'test' ? 'Menguji...' : 'Uji Koneksi'}
                </button>
                <button
                  type="button"
                  disabled={neonBusy !== null || !neonConnected}
                  onClick={() => handleNeonAction('init')}
                  className="h-9 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap disabled:opacity-50"
                >
                  {neonBusy === 'init' ? 'Membuat tabel...' : 'Inisialisasi Tabel'}
                </button>
                <button
                  type="button"
                  disabled={neonBusy !== null || !neonConnected}
                  onClick={() => handleNeonAction('sync')}
                  className="h-9 px-3.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${neonBusy === 'sync' ? 'animate-spin' : ''}`} />
                  Sinkronkan Data Lokal
                </button>
              </div>
            </div>

            <div className="p-4 bg-[#F5F7FB] border border-slate-200 rounded-lg text-xs text-slate-700 space-y-2 leading-relaxed">
              <p className="font-bold text-[#0B1F4B]">Langkah Menghubungkan Neon Console:</p>
              <ol className="list-decimal pl-4 space-y-1">
                <li>Buat project PostgreSQL di <strong>Neon Console</strong> (<code>console.neon.tech</code>).</li>
                <li>Salin <strong>Connection String</strong> (<code>postgresql://USER:PASSWORD@HOST/DB?sslmode=require</code>).</li>
                <li>Masukkan ke menu <strong>Settings → Secrets</strong> dengan nama variabel <code>DATABASE_URL</code>, lalu restart aplikasi.</li>
                <li>Klik tombol <strong>Inisialisasi Tabel</strong> di atas, atau tempel skema SQL di bawah ke <strong>Neon Console → SQL Editor</strong> lalu klik <strong>Run</strong>.</li>
                <li>Opsional: klik <strong>Sinkronkan Data Lokal</strong> untuk memindahkan data siswa/transaksi yang sudah tercatat ke Neon.</li>
              </ol>
            </div>

            {neonFeedback && (
              <InlineAlert
                type={neonFeedback.ok ? 'success' : 'error'}
                message={neonFeedback.message}
              />
            )}

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <code>DATABASE_URL</code> hanya dibaca di sisi server backend dengan query
                berparameter dan koneksi SSL penuh.
              </span>
            </div>
          </Panel>

          <Panel className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F4B]">
                  Skema SQL Neon (neon_schema.sql)
                </h3>
                <p className="text-xs text-slate-500">
                  Mencakup 9 tabel lengkap, constraint, indeks, 13 kelas resmi, dan tarif awal Rp8.000/kg.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="h-8 px-3 text-xs font-semibold text-[#0B1F4B] border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1.5"
                >
                  {copiedSql ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedSql ? 'Disalin' : 'Salin SQL'}
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile('neon_schema.sql', neonSql)}
                  className="h-8 px-3 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh SQL
                </button>
              </div>
            </div>
            <pre className="p-5 bg-[#06122C] text-slate-200 text-xs font-mono leading-relaxed overflow-auto max-h-96">
              {neonSql || 'Memuat skema SQL Neon PostgreSQL...'}
            </pre>
          </Panel>
        </div>
      )}

      {tab === 'SISTEM' && (
        <Panel className="p-6 max-w-2xl">
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tarif Laundry per Kilogram (Rp)
                </label>
                <input
                  type="number"
                  min={500}
                  step={1}
                  required
                  value={form.tarifPerKg}
                  onChange={(e) => setForm({ ...form, tarifPerKg: Number(e.target.value) })}
                  className="w-full h-11 px-3 text-base font-mono font-bold text-[#0B1F4B] border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Jenis Layanan Default
                </label>
                <input
                  type="text"
                  required
                  value={form.jenisLayananDefault}
                  onChange={(e) => setForm({ ...form, jenisLayananDefault: e.target.value })}
                  className="w-full h-11 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Sekolah
              </label>
              <input
                type="text"
                required
                value={form.namaSekolah}
                onChange={(e) => setForm({ ...form, namaSekolah: e.target.value })}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Unit Layanan (Header Nota)
              </label>
              <input
                type="text"
                required
                value={form.namaLayananLaundry}
                onChange={(e) => setForm({ ...form, namaLayananLaundry: e.target.value })}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Alamat Sekolah
                </label>
                <input
                  type="text"
                  value={form.alamatSekolah}
                  onChange={(e) => setForm({ ...form, alamatSekolah: e.target.value })}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Telepon Sekolah (Opsional)
                </label>
                <input
                  type="text"
                  value={form.nomorTeleponSekolah}
                  onChange={(e) => setForm({ ...form, nomorTeleponSekolah: e.target.value })}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Teks Penutup Nota
              </label>
              <textarea
                rows={2}
                value={form.footerNota}
                onChange={(e) => setForm({ ...form, footerNota: e.target.value })}
                className="w-full p-3 text-sm border border-slate-300 rounded-lg resize-none"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg flex items-center gap-2 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </div>
          </form>
        </Panel>
      )}

      {tab === 'SHEETS' && (
        <div className="space-y-6">
          <Panel className="p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#0B1F4B] text-[#FACC15] flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0B1F4B]">
                    Status Koneksi Google Sheets (Apps Script)
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Mode aktif:{' '}
                    <strong>
                      {storageMode === 'GOOGLE_SHEETS'
                        ? 'Google Sheets (Terhubung)'
                        : 'Penyimpanan Server Lokal (Menunggu konfigurasi Apps Script)'}
                    </strong>{' '}
                    · Kunci GAS_API_SECRET:{' '}
                    <strong>{gasSecretConfigured ? 'Terpasang' : 'Belum diisi'}</strong>
                  </p>
                </div>
              </div>
              {sheetsConnected && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleSyncGas}
                  className="h-9 px-3.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  Sinkronkan Data Lokal ke Sheets
                </button>
              )}
            </div>

            <div className="p-4 bg-[#F5F7FB] border border-slate-200 rounded-lg text-xs text-slate-700 space-y-2 leading-relaxed">
              <p className="font-bold text-[#0B1F4B]">Langkah Menghubungkan Google Sheets:</p>
              <ol className="list-decimal pl-4 space-y-1">
                <li>Buat Google Sheets baru milik sekolah (jangan bagikan link spreadsheet ke siswa).</li>
                <li>Buka menu <strong>Ekstensi → Apps Script</strong>, lalu tempel kode <code>Code.gs</code> di bawah ini.</li>
                <li>Di <strong>Project Settings → Script Properties</strong>, tambahkan <code>GAS_API_SECRET</code> berisi teks acak rahasia.</li>
                <li>Pilih fungsi <code>setupAwalSpreadsheet</code> lalu klik <strong>Run</strong> untuk membuat 8 sheet resmi + 13 kelas secara otomatis.</li>
                <li>Klik <strong>Deploy → New deployment → Web app</strong> (Execute as: <em>Me</em>, Who has access: <em>Anyone</em>).</li>
                <li>Masukkan URL Web App (<code>https://script.google.com/macros/s/.../exec</code>) ke environment server <code>GAS_WEB_APP_URL</code> dan samakan <code>GAS_API_SECRET</code>.</li>
              </ol>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={testUrl}
                onChange={(e) => setTestUrl(e.target.value)}
                placeholder="Tempel URL Web App Apps Script untuk uji koneksi (opsional jika env sudah diisi)"
                className="flex-1 h-10 px-3 text-xs font-mono border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
              />
              <button
                type="button"
                disabled={testing}
                onClick={handleTestGas}
                className="h-10 px-4 text-xs font-semibold text-white bg-[#0B1F4B] hover:bg-[#132D69] rounded-lg whitespace-nowrap"
              >
                {testing ? 'Menguji...' : 'Uji Koneksi'}
              </button>
            </div>

            {testFeedback && (
              <InlineAlert
                type={testFeedback.ok ? 'success' : 'error'}
                message={testFeedback.message}
              />
            )}

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Kredensial dan URL Apps Script hanya diakses di sisi server backend — tidak pernah
                dibuka kepada browser siswa.
              </span>
            </div>
          </Panel>

          <Panel className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F4B]">Kode Google Apps Script (Code.gs)</h3>
                <p className="text-xs text-slate-500">
                  Mencakup 8 sheet utama: DATA_SISWA, DATA_KELAS, DATA_ADMIN, TRANSAKSI_LAUNDRY,
                  PEMBAYARAN, RIWAYAT_STATUS, RIWAYAT_NOTIFIKASI, PENGATURAN.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyScript}
                  className="h-8 px-3 text-xs font-semibold text-[#0B1F4B] border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1.5"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedScript ? 'Disalin' : 'Salin Kode'}
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile('Code.gs', gasScript)}
                  className="h-8 px-3 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh Code.gs
                </button>
              </div>
            </div>
            <pre className="p-5 bg-[#06122C] text-slate-200 text-xs font-mono leading-relaxed overflow-auto max-h-96">
              {gasScript || 'Memuat kode Google Apps Script...'}
            </pre>
          </Panel>
        </div>
      )}

      {tab === 'LOG' && (
        <Panel className="overflow-hidden">
          {logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada catatan aktivitas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3">Waktu</th>
                    <th className="px-4 py-3">Aktor</th>
                    <th className="px-4 py-3">Aksi</th>
                    <th className="px-5 py-3">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {formatDateTimeID(l.waktu)}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-[#0B1F4B]">
                        {l.aktor} <span className="text-slate-400 font-normal">({l.role})</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#2563EB]">{l.aksi}</td>
                      <td className="px-5 py-3 text-xs text-slate-600">{l.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

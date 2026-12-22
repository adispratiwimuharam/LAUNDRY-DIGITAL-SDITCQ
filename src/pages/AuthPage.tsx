import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { BrandMark, SCHOOL_HERO_SRC } from '../components/BrandMark.tsx';
import { InlineAlert } from '../components/UI.tsx';
import { api, ApiError } from '../lib/api.ts';
import type { AuthStatusInfo, SessionUser } from '../shared/types.ts';

type AuthTab = 'student-login' | 'student-register' | 'admin-login';

interface AuthPageProps {
  authStatus: AuthStatusInfo;
  onAuthenticated: (token: string, user: SessionUser) => void;
  onStatusRefresh: () => void;
}

export function AuthPage({ authStatus, onAuthenticated, onStatusRefresh }: AuthPageProps) {
  const [tab, setTab] = useState<AuthTab>('admin-login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [heroFailed, setHeroFailed] = useState(false);

  // Admin Login
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // First-run Admin Setup
  const [setupNama, setSetupNama] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupJabatan, setSetupJabatan] = useState('Koordinator Laundry');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupPasswordConfirm, setSetupPasswordConfirm] = useState('');

  // Student Login
  const [loginNis, setLoginNis] = useState('');
  const [loginPin, setLoginPin] = useState('');

  // Student Registration (3 steps)
  const [regStep, setRegStep] = useState<1 | 2 | 3>(1);
  const [regNis, setRegNis] = useState('');
  const [lookupResult, setLookupResult] = useState<{
    nis: string;
    namaLengkap: string;
    kelas: string;
    alreadyRegistered: boolean;
    waMasked: string;
    hasKodeVerifikasi: boolean;
  } | null>(null);
  const [verifyValue, setVerifyValue] = useState('');
  const [regPin, setRegPin] = useState('');
  const [regPinConfirm, setRegPinConfirm] = useState('');

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setError('');
    setInfo('');
  };

  const handleAdminSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (setupPassword !== setupPasswordConfirm) {
      setError('Konfirmasi password tidak sama.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.adminSetup({
        nama: setupNama,
        email: setupEmail,
        jabatan: setupJabatan,
        password: setupPassword,
      });
      onStatusRefresh();
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal membuat akun admin.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.adminLogin({ email: adminEmail, password: adminPassword });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login admin gagal.');
    } finally {
      setLoading(false);
    }
  };

  const handleStudentLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.studentLogin({ nis: loginNis, pin: loginPin });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login siswa gagal.');
    } finally {
      setLoading(false);
    }
  };

  const handleLookupNis = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const result = await api.studentLookup(regNis);
      if (result.alreadyRegistered) {
        setError('NIS ini sudah terdaftar dan aktif. Silakan langsung masuk melalui tab Masuk Siswa.');
        return;
      }
      setLookupResult(result);
      setRegStep(2);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'NIS tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  };

  const handleProceedToPin = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (verifyValue.trim().length < 4) {
      setError('Masukkan 4 digit terakhir nomor WA orang tua atau kode verifikasi sekolah.');
      return;
    }
    setRegStep(3);
  };

  const handleCompleteRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!lookupResult) return;
    if (!/^\d{6}$/.test(regPin)) {
      setError('PIN harus terdiri dari tepat 6 angka.');
      return;
    }
    if (regPin !== regPinConfirm) {
      setError('Konfirmasi PIN tidak sama.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.studentRegister({
        nis: lookupResult.nis,
        verificationValue: verifyValue.trim(),
        pin: regPin,
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Registrasi gagal.';
      setError(msg);
      if (err instanceof ApiError && err.status === 401) {
        setRegStep(2);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex flex-col">
      {/* Main Split Container */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 items-stretch">
        {/* Left Visual Identity Panel */}
        <section className="relative bg-[#0B1F4B] text-white flex flex-col justify-between p-8 sm:p-12 lg:p-14 overflow-hidden min-h-[300px]">
          {!heroFailed && (
            <img
              src={SCHOOL_HERO_SRC}
              alt="Ruang Laundry Digital SDIT Cahaya Qurani"
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
              className="absolute inset-0 w-full h-full object-cover opacity-30"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-br from-[#06122C]/92 via-[#0B1F4B]/88 to-[#132D69]/80" />

          <div className="relative z-10 flex items-center gap-3.5">
            <BrandMark size="lg" className="p-1 bg-white" />
            <div>
              <p className="text-xs font-medium tracking-wide text-[#FACC15]">
                Sistem Internal Sekolah
              </p>
              <p className="text-lg font-bold tracking-tight text-white">
                SDIT Cahaya Qurani
              </p>
            </div>
          </div>

          <div className="relative z-10 my-10 lg:my-0 max-w-lg">
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold leading-[1.15] tracking-tight text-white">
              Laundry Digital <span className="text-[#FACC15]">SDIT Cahaya Qurani</span>
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-200 leading-relaxed">
              Kelola penerimaan cucian, perhitungan tarif otomatis, pelacakan status, pembayaran,
              pencetakan nota A4/thermal, hingga pemberitahuan WhatsApp orang tua secara tertib
              dan aman.
            </p>

            <div className="mt-8 grid grid-cols-3 gap-6 pt-6 border-t border-white/15">
              <div>
                <p className="text-xl font-bold font-mono tabular-nums text-white">13</p>
                <p className="mt-0.5 text-xs text-slate-300">Kelas Terdaftar</p>
              </div>
              <div>
                <p className="text-xl font-bold font-mono tabular-nums text-[#FACC15]">Rp8.000</p>
                <p className="mt-0.5 text-xs text-slate-300">Tarif Awal / kg</p>
              </div>
              <div>
                <p className="text-xl font-bold font-mono tabular-nums text-white">5 Tahap</p>
                <p className="mt-0.5 text-xs text-slate-300">Lacak Cucian</p>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
            <span>
              {authStatus.neonConnected
                ? 'Database Neon PostgreSQL'
                : 'Penyimpanan Google Sheets'}
            </span>
            <span aria-hidden="true">·</span>
            <span>WhatsApp Click to Chat</span>
            <span aria-hidden="true">·</span>
            <span>Nota A4 &amp; Thermal</span>
          </div>
        </section>

        {/* Right Interactive Auth Panel */}
        <section className="flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#F5F7FB]">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-[#0B1F4B]">
                {tab === 'admin-login'
                  ? authStatus.adminConfigured
                    ? 'Masuk Admin Laundry'
                    : 'Setup Akun Admin Pertama'
                  : tab === 'student-login'
                  ? 'Portal Masuk Siswa'
                  : 'Registrasi Akun Siswa'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {tab === 'admin-login'
                  ? authStatus.adminConfigured
                    ? 'Gunakan email dan password admin terdaftar.'
                    : 'Belum ada admin tersimpan. Buat akun admin utama untuk mulai mengoperasikan sistem.'
                  : tab === 'student-login'
                  ? 'Pantau status dan riwayat laundry milik ananda sendiri.'
                  : 'Gunakan NIS yang terdaftar beserta verifikasi identitas sekolah.'}
              </p>
            </div>

            {/* Segmented Navigation Tabs */}
            <div
              role="tablist"
              className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg mb-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'admin-login'}
                onClick={() => switchTab('admin-login')}
                className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
                  tab === 'admin-login'
                    ? 'bg-white text-[#0B1F4B] shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F4B]'
                }`}
              >
                Admin
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'student-login'}
                onClick={() => switchTab('student-login')}
                className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
                  tab === 'student-login'
                    ? 'bg-white text-[#0B1F4B] shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F4B]'
                }`}
              >
                Masuk Siswa
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'student-register'}
                onClick={() => switchTab('student-register')}
                className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
                  tab === 'student-register'
                    ? 'bg-white text-[#0B1F4B] shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F4B]'
                }`}
              >
                Daftar Siswa
              </button>
            </div>

            {error && (
              <div className="mb-4">
                <InlineAlert type="error" message={error} onClose={() => setError('')} />
              </div>
            )}
            {info && (
              <div className="mb-4">
                <InlineAlert type="info" message={info} onClose={() => setInfo('')} />
              </div>
            )}

            {/* ADMIN SETUP (FIRST RUN) */}
            {tab === 'admin-login' && !authStatus.adminConfigured && (
              <form onSubmit={handleAdminSetup} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Lengkap Petugas / Admin
                  </label>
                  <input
                    type="text"
                    required
                    value={setupNama}
                    onChange={(e) => setSetupNama(e.target.value)}
                    placeholder="Mis. Ustadzah Aisyah"
                    className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email Admin
                  </label>
                  <input
                    type="email"
                    required
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    placeholder="admin@sditcahayaqurani.sch.id"
                    className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Jabatan
                  </label>
                  <input
                    type="text"
                    value={setupJabatan}
                    onChange={(e) => setSetupJabatan(e.target.value)}
                    className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Password (min. 8 karakter)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Ulangi Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={setupPasswordConfirm}
                      onChange={(e) => setSetupPasswordConfirm(e.target.value)}
                      className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 px-4 text-sm font-semibold text-white bg-[#0B1F4B] hover:bg-[#132D69] rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {loading ? 'Menyimpan...' : 'Buat Akun Admin & Masuk'}
                </button>
              </form>
            )}

            {/* ADMIN LOGIN */}
            {tab === 'admin-login' && authStatus.adminConfigured && (
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email Admin
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@sditcahayaqurani.sch.id"
                      className="w-full h-11 pl-10 pr-3.5 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Masukkan password admin"
                      className="w-full h-11 pl-10 pr-3.5 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 px-4 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? 'Memverifikasi...' : 'Masuk ke Dashboard Admin'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {/* STUDENT LOGIN */}
            {tab === 'student-login' && (
              <form onSubmit={handleStudentLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nomor Induk Siswa (NIS)
                  </label>
                  <input
                    type="text"
                    required
                    value={loginNis}
                    onChange={(e) => setLoginNis(e.target.value)}
                    placeholder="Masukkan NIS siswa"
                    className="w-full h-11 px-3.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    PIN 6 Digit
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={loginPin}
                      onChange={(e) => setLoginPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full h-11 pl-10 pr-3.5 text-sm font-mono tracking-widest border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 px-4 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? 'Memeriksa...' : 'Masuk Portal Siswa'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <p className="text-center text-xs text-slate-500 pt-1">
                  Belum mengaktifkan akun?{' '}
                  <button
                    type="button"
                    onClick={() => switchTab('student-register')}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    Daftar dengan NIS
                  </button>
                </p>
              </form>
            )}

            {/* STUDENT REGISTRATION (3 STEPS) */}
            {tab === 'student-register' && (
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-4 pb-3 border-b border-slate-100">
                  <span className={regStep === 1 ? 'font-bold text-[#2563EB]' : ''}>1. Cek NIS</span>
                  <span aria-hidden="true">/</span>
                  <span className={regStep === 2 ? 'font-bold text-[#2563EB]' : ''}>
                    2. Verifikasi
                  </span>
                  <span aria-hidden="true">/</span>
                  <span className={regStep === 3 ? 'font-bold text-[#2563EB]' : ''}>
                    3. Buat PIN
                  </span>
                </div>

                {regStep === 1 && (
                  <form onSubmit={handleLookupNis} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Masukkan NIS Terdaftar
                      </label>
                      <input
                        type="text"
                        required
                        value={regNis}
                        onChange={(e) => setRegNis(e.target.value)}
                        placeholder="Contoh: 2026001"
                        className="w-full h-11 px-3.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full h-11 px-4 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {loading ? 'Memeriksa NIS...' : 'Periksa Data NIS'}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                )}

                {regStep === 2 && lookupResult && (
                  <form onSubmit={handleProceedToPin} className="space-y-4">
                    <div className="p-4 bg-[#F5F7FB] border border-slate-200 rounded-lg">
                      <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 mb-1">
                        <UserCheck className="w-4 h-4" />
                        <span>NIS ditemukan dalam database sekolah</span>
                      </div>
                      <p className="text-base font-bold text-[#0B1F4B]">
                        {lookupResult.namaLengkap}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5 font-mono">
                        NIS {lookupResult.nis} · {lookupResult.kelas}
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Verifikasi Identitas
                      </label>
                      <p className="text-xs text-slate-500 mb-2 leading-relaxed">
                        Masukkan 4 digit terakhir nomor WhatsApp orang tua (
                        <span className="font-mono">{lookupResult.waMasked}</span>)
                        {lookupResult.hasKodeVerifikasi
                          ? ' atau kode verifikasi sekolah dari admin.'
                          : '.'}
                      </p>
                      <input
                        type="text"
                        required
                        value={verifyValue}
                        onChange={(e) => setVerifyValue(e.target.value)}
                        placeholder="4 digit akhir WA atau kode verifikasi"
                        className="w-full h-11 px-3.5 text-sm font-mono border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRegStep(1);
                          setVerifyValue('');
                        }}
                        className="h-11 px-4 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Kembali
                      </button>
                      <button
                        type="submit"
                        className="flex-1 h-11 px-4 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg flex items-center justify-center gap-2"
                      >
                        Lanjut Buat PIN
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                )}

                {regStep === 3 && lookupResult && (
                  <form onSubmit={handleCompleteRegister} className="space-y-4">
                    <div className="p-3 bg-[#F5F7FB] border border-slate-200 rounded-lg text-xs text-slate-700">
                      Membuat akun untuk <strong>{lookupResult.namaLengkap}</strong> (
                      {lookupResult.kelas})
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Buat PIN Baru (6 angka)
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={regPin}
                        onChange={(e) => setRegPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Masukkan 6 angka"
                        className="w-full h-11 px-3.5 text-sm font-mono tracking-widest border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Ulangi PIN (6 angka)
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={regPinConfirm}
                        onChange={(e) =>
                          setRegPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="Ulangi 6 angka PIN"
                        className="w-full h-11 px-3.5 text-sm font-mono tracking-widest border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setRegStep(2)}
                        className="h-11 px-4 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Kembali
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="flex-1 h-11 px-4 text-sm font-semibold text-white bg-[#0B1F4B] hover:bg-[#132D69] rounded-lg flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        <UserPlus className="w-4 h-4" />
                        {loading ? 'Mengaktifkan...' : 'Aktifkan Akun'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>
                Basis data:{' '}
                <strong className="text-[#0B1F4B]">
                  {authStatus.storageMode === 'NEON_POSTGRES'
                    ? 'Neon PostgreSQL'
                    : authStatus.sheetsConnected
                    ? 'Google Sheets'
                    : 'Server Lokal'}
                </strong>
              </span>
              <span>Enkripsi kredensial aktif</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  Home,
  LogOut,
  Shirt,
  User,
} from 'lucide-react';
import { api, ApiError } from '../lib/api.ts';
import {
  formatDateTimeID,
  formatRupiah,
  formatWeight,
  LAUNDRY_STATUS_LABEL,
  LAUNDRY_STATUS_ORDER,
  PAYMENT_METHOD_LABEL,
  STUDENT_ACCOUNT_LABEL,
} from '../shared/constants.ts';
import type { SessionUser, StudentDashboardData } from '../shared/types.ts';
import { BrandMark } from '../components/BrandMark.tsx';
import {
  EmptyState,
  InlineAlert,
  Panel,
  PaymentText,
  SkeletonRows,
  StatusText,
} from '../components/UI.tsx';

type StudentTab = 'dashboard' | 'status' | 'riwayat' | 'pembayaran' | 'profil';

interface StudentPortalProps {
  user: SessionUser;
  onLogout: () => void;
}

export function StudentPortal({ user, onLogout }: StudentPortalProps) {
  const [tab, setTab] = useState<StudentTab>('dashboard');
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.studentDashboard();
        setData(res);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Gagal memuat data laundry Anda.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const navItems: Array<{ id: StudentTab; label: string; icon: typeof Home }> = [
    { id: 'dashboard', label: 'Beranda', icon: Home },
    { id: 'status', label: 'Status', icon: Shirt },
    { id: 'riwayat', label: 'Riwayat', icon: History },
    { id: 'pembayaran', label: 'Bayar', icon: CreditCard },
    { id: 'profil', label: 'Profil', icon: User },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex flex-col pb-20 md:pb-0">
      {/* Clean Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 md:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark size="sm" />
          <span className="font-display font-bold text-[#0B1F4B] truncate text-sm md:text-base">
            Laundry SDIT Cahaya Qurani
          </span>
        </div>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`py-1 whitespace-nowrap transition-colors border-b-2 ${
                tab === item.id
                  ? 'border-[#2563EB] text-[#0B1F4B] font-semibold'
                  : 'border-transparent hover:text-[#0B1F4B]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <button
          type="button"
          onClick={onLogout}
          className="h-9 px-3 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Keluar</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-8 py-6 space-y-6">
        {error && <InlineAlert type="error" message={error} />}

        {loading ? (
          <Panel className="p-6">
            <SkeletonRows rows={5} />
          </Panel>
        ) : !data ? null : (
          <>
            {/* Welcome Card */}
            {tab === 'dashboard' && (
              <div className="space-y-6 animate-view-enter">
                <section className="bg-[#0B1F4B] text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                  <div>
                    <p className="text-xs font-medium text-[#FACC15]">Assalamu&apos;alaikum</p>
                    <h1 className="mt-1 text-2xl sm:text-3xl font-bold">{data.profil.namaLengkap}</h1>
                    <p className="mt-1 text-sm text-slate-300 font-mono">
                      NIS {data.profil.nis} · {data.profil.kelas}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-4 shrink-0">
                    <div className="bg-white/10 rounded-xl px-4 py-3">
                      <p className="text-xs text-slate-300">Cucian Aktif</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-white">
                        {data.transaksiAktif.length}
                      </p>
                    </div>
                    <div className="bg-white/10 rounded-xl px-4 py-3">
                      <p className="text-xs text-slate-300">Siap Diambil</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-[#FACC15]">
                        {data.siapDiambilCount}
                      </p>
                    </div>
                  </div>
                </section>

                {data.siapDiambilCount > 0 && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-emerald-900">
                        Alhamdulillah, {data.siapDiambilCount} cucian sudah siap diambil!
                      </p>
                      <p className="text-xs text-emerald-800 mt-0.5">
                        Silakan mengambil cucian di bagian laundry sekolah.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Panel className="p-5">
                    <p className="text-xs text-slate-500">Total Tagihan Belum Dibayar</p>
                    <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0B1F4B]">
                      {formatRupiah(data.totalBelumDibayar)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab('pembayaran')}
                      className="mt-3 text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Lihat rincian pembayaran →
                    </button>
                  </Panel>
                  <Panel className="p-5">
                    <p className="text-xs text-slate-500">Total Riwayat Laundry</p>
                    <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0B1F4B]">
                      {data.riwayatTransaksi.length} transaksi
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab('riwayat')}
                      className="mt-3 text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Lihat semua riwayat →
                    </button>
                  </Panel>
                </div>

                {/* Active Preview */}
                <Panel className="overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#0B1F4B]">Status Laundry Aktif</h2>
                    <button
                      type="button"
                      onClick={() => setTab('status')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Detail status
                    </button>
                  </div>
                  {data.transaksiAktif.length === 0 ? (
                    <EmptyState
                      title="Tidak ada cucian aktif"
                      description="Saat Anda menyerahkan cucian ke laundry sekolah, progresnya akan tampil di sini."
                    />
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {data.transaksiAktif.map((t) => (
                        <div key={t.id} className="p-5 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-mono text-xs font-semibold text-[#0B1F4B]">
                              {t.nomorTransaksi}
                            </p>
                            <p className="text-sm font-semibold mt-0.5">
                              {formatWeight(t.beratKg)} kg · {formatRupiah(t.totalBiaya)}
                            </p>
                            <p className="text-xs text-slate-500">{formatDateTimeID(t.tanggalMasuk)}</p>
                          </div>
                          <div className="text-right space-y-1">
                            <StatusText status={t.statusLaundry} />
                            <div>
                              <PaymentText status={t.statusPembayaran} />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>
              </div>
            )}

            {/* Status Tracker Tab */}
            {tab === 'status' && (
              <div className="space-y-4 animate-view-enter">
                <h1 className="text-2xl font-bold text-[#0B1F4B]">Status Laundry Aktif</h1>
                {data.transaksiAktif.length === 0 ? (
                  <Panel>
                    <EmptyState
                      icon={<Clock className="w-6 h-6" />}
                      title="Semua cucian telah selesai diserahkan"
                      description="Belum ada cucian aktif yang sedang diproses untuk NIS Anda."
                    />
                  </Panel>
                ) : (
                  data.transaksiAktif.map((t) => {
                    const currentIdx = LAUNDRY_STATUS_ORDER.indexOf(t.statusLaundry);
                    return (
                      <Panel key={t.id} className="p-5 space-y-5">
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                          <div>
                            <p className="font-mono text-xs font-bold text-[#2563EB]">
                              {t.nomorTransaksi}
                            </p>
                            <p className="text-base font-bold text-[#0B1F4B] mt-0.5">
                              {t.layanan} · {formatWeight(t.beratKg)} kg
                            </p>
                            <p className="text-xs text-slate-500">
                              Masuk: {formatDateTimeID(t.tanggalMasuk)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono font-bold text-lg text-[#0B1F4B]">
                              {formatRupiah(t.totalBiaya)}
                            </p>
                            <PaymentText status={t.statusPembayaran} />
                          </div>
                        </div>

                        {/* 5-Stage Progress Steps */}
                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                          {LAUNDRY_STATUS_ORDER.map((stage, idx) => {
                            const done = idx <= currentIdx;
                            const current = idx === currentIdx;
                            return (
                              <div
                                key={stage}
                                className={`p-3 rounded-lg border text-xs ${
                                  current
                                    ? 'bg-[#0B1F4B] text-white border-[#0B1F4B]'
                                    : done
                                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                    : 'bg-slate-50 text-slate-400 border-slate-200'
                                }`}
                              >
                                <p className="font-mono font-semibold text-[10px] opacity-80">
                                  Tahap {idx + 1}
                                </p>
                                <p className="font-semibold mt-0.5 leading-snug">
                                  {LAUNDRY_STATUS_LABEL[stage]}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </Panel>
                    );
                  })
                )}
              </div>
            )}

            {/* Riwayat Tab */}
            {tab === 'riwayat' && (
              <div className="space-y-4 animate-view-enter">
                <h1 className="text-2xl font-bold text-[#0B1F4B]">Riwayat Laundry Saya</h1>
                <Panel className="overflow-hidden">
                  {data.riwayatTransaksi.length === 0 ? (
                    <EmptyState
                      title="Belum ada riwayat laundry"
                      description="Seluruh transaksi cucian Anda akan tampil lengkap di halaman ini."
                    />
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {data.riwayatTransaksi.map((t) => (
                        <div key={t.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <p className="font-mono text-xs font-bold text-[#0B1F4B]">
                              {t.nomorTransaksi}
                            </p>
                            <p className="text-sm font-semibold mt-0.5">
                              {formatWeight(t.beratKg)} kg · {t.layanan}
                            </p>
                            <p className="text-xs text-slate-500">{formatDateTimeID(t.tanggalMasuk)}</p>
                            {t.catatan && (
                              <p className="text-xs text-slate-500 mt-1">Catatan: {t.catatan}</p>
                            )}
                          </div>
                          <div className="text-right space-y-1">
                            <p className="font-mono font-bold text-[#0B1F4B]">
                              {formatRupiah(t.totalBiaya)}
                            </p>
                            <div className="flex flex-col sm:items-end gap-0.5">
                              <StatusText status={t.statusLaundry} />
                              <PaymentText status={t.statusPembayaran} />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>
              </div>
            )}

            {/* Informasi Pembayaran Tab */}
            {tab === 'pembayaran' && (
              <div className="space-y-4 animate-view-enter">
                <h1 className="text-2xl font-bold text-[#0B1F4B]">Informasi Pembayaran</h1>
                <Panel className="p-5">
                  <p className="text-xs text-slate-500">Total Tagihan Belum Lunas</p>
                  <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-[#0B1F4B]">
                    {formatRupiah(data.totalBelumDibayar)}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Pembayaran dapat dilakukan secara tunai atau transfer melalui bagian administrasi
                    laundry sekolah.
                  </p>
                </Panel>
                <Panel className="overflow-hidden">
                  {data.riwayatTransaksi.length === 0 ? (
                    <EmptyState
                      title="Belum ada tagihan atau riwayat pembayaran"
                      description="Informasi pembayaran akan muncul setelah cucian diterima."
                    />
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {data.riwayatTransaksi.map((t) => (
                        <div key={t.id} className="p-5 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-mono text-xs font-bold text-[#0B1F4B]">
                              {t.nomorTransaksi}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {formatDateTimeID(t.tanggalMasuk)}
                              {t.metodePembayaran
                                ? ` · ${PAYMENT_METHOD_LABEL[t.metodePembayaran]}`
                                : ''}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono font-bold text-[#0B1F4B]">
                              {formatRupiah(t.totalBiaya)}
                            </p>
                            <PaymentText status={t.statusPembayaran} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>
              </div>
            )}

            {/* Profil Tab */}
            {tab === 'profil' && (
              <div className="space-y-4 animate-view-enter max-w-xl">
                <h1 className="text-2xl font-bold text-[#0B1F4B]">Profil Siswa</h1>
                <Panel className="p-6 space-y-4 text-sm">
                  <div className="pb-4 border-b border-slate-100 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#0B1F4B] text-[#FACC15] flex items-center justify-center font-display font-bold text-lg">
                      {data.profil.namaLengkap.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-base font-bold text-[#0B1F4B]">{data.profil.namaLengkap}</p>
                      <p className="text-xs text-slate-500">{data.profil.kelas}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-slate-500">NIS</p>
                      <p className="font-mono font-semibold text-[#0B1F4B]">{data.profil.nis}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Kelas</p>
                      <p className="font-semibold text-[#0B1F4B]">{data.profil.kelas}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">No. WA Orang Tua (Disamarkan)</p>
                      <p className="font-mono text-slate-700">{data.profil.noWaMasked}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Status Akun</p>
                      <p className="font-semibold text-emerald-700">
                        {STUDENT_ACCOUNT_LABEL[data.profil.statusAkun]}
                      </p>
                    </div>
                  </div>
                  <div className="pt-4 border-t border-slate-100">
                    <p className="text-xs text-slate-500 mb-3">
                      Masuk sebagai <strong>{user.nama}</strong>. Untuk mengubah data atau reset PIN,
                      hubungi admin laundry sekolah.
                    </p>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="h-10 px-4 text-sm font-semibold text-red-700 border border-red-200 bg-red-50 rounded-lg hover:bg-red-100 flex items-center gap-2"
                    >
                      <LogOut className="w-4 h-4" />
                      Keluar dari Akun
                    </button>
                  </div>
                </Panel>
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Tab Navigation (<= 64px height) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                active ? 'text-[#2563EB]' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

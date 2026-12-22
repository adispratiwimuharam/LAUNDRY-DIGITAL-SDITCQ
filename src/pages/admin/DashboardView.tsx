import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MessageSquare, Plus, Printer, Search } from 'lucide-react';
import type { EnrichedTransaction } from '../../lib/api.ts';
import {
  formatDateTimeID,
  formatRupiah,
  formatWeight,
  LAUNDRY_STATUS_LABEL,
  LAUNDRY_STATUS_ORDER,
  localDayKey,
  PAYMENT_STATUS_LABEL,
} from '../../shared/constants.ts';
import type { DashboardSummary, NotificationType } from '../../shared/types.ts';
import {
  EmptyState,
  PageHeader,
  Panel,
  PaymentText,
  SkeletonRows,
  StatusText,
} from '../../components/UI.tsx';

interface DashboardViewProps {
  summary: DashboardSummary | null;
  allTransactions: EnrichedTransaction[];
  loading: boolean;
  onNavigateNewTransaction: () => void;
  onNavigateStudents: () => void;
  onOpenReceipt: (trx: EnrichedTransaction) => void;
  onOpenWhatsApp: (trx: EnrichedTransaction, type: NotificationType) => void;
}

export function DashboardView({
  summary,
  allTransactions,
  loading,
  onNavigateNewTransaction,
  onNavigateStudents,
  onOpenReceipt,
  onOpenWhatsApp,
}: DashboardViewProps) {
  const [search, setSearch] = useState('');
  const [filterKelas, setFilterKelas] = useState('SEMUA');
  const [filterStatus, setFilterStatus] = useState('SEMUA');
  const [filterPayment, setFilterPayment] = useState('SEMUA');
  const [filterTanggal, setFilterTanggal] = useState('');

  const filteredLatest = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTransactions
      .filter((t) => {
        if (filterKelas !== 'SEMUA' && t.kelas !== filterKelas) return false;
        if (filterStatus !== 'SEMUA' && t.statusLaundry !== filterStatus) return false;
        if (filterPayment !== 'SEMUA' && t.statusPembayaran !== filterPayment) return false;
        if (filterTanggal) {
          const day = localDayKey(t.tanggalMasuk);
          if (day !== filterTanggal) return false;
        }
        if (q) {
          return (
            t.namaSiswa.toLowerCase().includes(q) ||
            t.nis.toLowerCase().includes(q) ||
            t.nomorTransaksi.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .slice(0, 10);
  }, [allTransactions, search, filterKelas, filterStatus, filterPayment, filterTanggal]);

  if (loading || !summary) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Dashboard Laundry"
          description="Ringkasan operasional harian, pendapatan, dan antrean cucian."
        />
        <Panel className="p-6">
          <SkeletonRows rows={6} />
        </Panel>
      </div>
    );
  }

  const classOptions = summary.statistikPerKelas.map((k) => k.kelas);
  const waById = new Map(allTransactions.map((t) => [t.id, t]));

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Dashboard Laundry"
        description="Ringkasan operasional nyata berdasarkan data transaksi yang tersimpan."
        actions={
          <button
            type="button"
            onClick={onNavigateNewTransaction}
            className="h-10 px-4 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Transaksi Baru
          </button>
        }
      />

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Panel className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Siswa Terdaftar</p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-[#0B1F4B]">
            {summary.totalSiswa}
          </p>
          <p className="mt-1 text-xs text-slate-500">13 kelas aktif</p>
        </Panel>
        <Panel className="p-5">
          <p className="text-xs font-medium text-slate-500">Transaksi Hari Ini</p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-[#2563EB]">
            {summary.transaksiHariIni}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.jumlahTransaksiBulanIni} transaksi bulan ini
          </p>
        </Panel>
        <Panel className="p-5">
          <p className="text-xs font-medium text-slate-500">Sedang Diproses</p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-[#0B1F4B]">
            {summary.laundryDiproses}
          </p>
          <p className="mt-1 text-xs text-slate-500">Antrean, cuci, &amp; kering</p>
        </Panel>
        <Panel className="p-5 bg-[#0B1F4B] border-[#0B1F4B] text-white">
          <p className="text-xs font-medium text-slate-300">Siap Diambil</p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-[#FACC15]">
            {summary.laundrySiapDiambil}
          </p>
          <p className="mt-1 text-xs text-slate-300">Menunggu pengambilan siswa</p>
        </Panel>
      </div>

      {/* Revenue Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Panel className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Pendapatan Lunas</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {formatRupiah(summary.totalPendapatan)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Seluruh transaksi berstatus sudah dibayar</p>
        </Panel>
        <Panel className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Tagihan Belum Dibayar</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-red-700">
            {formatRupiah(summary.totalTagihanBelumDibayar)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.totalTagihanCount} transaksi belum lunas
          </p>
        </Panel>
        <Panel className="p-5">
          <p className="text-xs font-medium text-slate-500">Jumlah Transaksi Bulan Ini</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#0B1F4B]">
            {summary.jumlahTransaksiBulanIni}
          </p>
          <p className="mt-1 text-xs text-slate-500">Periode bulan berjalan</p>
        </Panel>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Panel className="p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-[#0B1F4B]">Transaksi Harian (7 Hari Terakhir)</h2>
            <p className="text-xs text-slate-500">Jumlah pesanan cucian masuk setiap hari.</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={summary.transaksiHarian} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value) => [`${value} transaksi`, 'Jumlah']}
                  contentStyle={{ borderRadius: 8, borderColor: '#CBD5E1', fontSize: 12 }}
                />
                <Bar dataKey="jumlah" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-[#0B1F4B]">Pendapatan Bulanan (6 Bulan Terakhir)</h2>
            <p className="text-xs text-slate-500">Total pembayaran lunas per bulan.</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={summary.pendapatanBulanan} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}rb` : String(v))}
                />
                <Tooltip
                  formatter={(value) => [formatRupiah(Number(value || 0)), 'Pendapatan']}
                  contentStyle={{ borderRadius: 8, borderColor: '#CBD5E1', fontSize: 12 }}
                />
                <Line
                  type="monotone"
                  dataKey="pendapatan"
                  stroke="#0B1F4B"
                  strokeWidth={2.5}
                  dot={{ fill: '#FACC15', stroke: '#0B1F4B', strokeWidth: 2, r: 4 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Usage Per 13 Classes */}
      <Panel className="p-5">
        <div className="mb-4">
          <h2 className="text-base font-bold text-[#0B1F4B]">Statistik Penggunaan Laundry per Kelas</h2>
          <p className="text-xs text-slate-500">Distribusi transaksi di seluruh 13 kelas SDIT Cahaya Qurani.</p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={summary.statistikPerKelas} margin={{ top: 8, right: 8, left: -20, bottom: 28 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="singkat"
                tick={{ fontSize: 10, fill: '#475569' }}
                angle={-25}
                textAnchor="end"
                interval={0}
                axisLine={false}
                tickLine={false}
              />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(value, name) => [
                  name === 'jumlahTransaksi' ? `${value} transaksi` : `${value} siswa`,
                  name === 'jumlahTransaksi' ? 'Transaksi' : 'Siswa',
                ]}
                contentStyle={{ borderRadius: 8, borderColor: '#CBD5E1', fontSize: 12 }}
              />
              <Bar dataKey="jumlahTransaksi" fill="#2563EB" radius={[4, 4, 0, 0]} name="jumlahTransaksi" />
              <Bar dataKey="jumlahSiswa" fill="#FACC15" radius={[4, 4, 0, 0]} name="jumlahSiswa" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* Siap Diambil / Belum Diambil */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#0B1F4B]">Cucian Siap Diambil (Belum Diambil)</h2>
            <p className="text-xs text-slate-500">Daftar cucian selesai yang menunggu pengambilan.</p>
          </div>
          <span className="text-xs font-mono font-semibold text-[#0B1F4B] tabular-nums">
            {summary.belumDiambil.length} cucian
          </span>
        </div>
        {summary.belumDiambil.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-500">
            Belum ada cucian dalam status siap diambil saat ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">No. Transaksi</th>
                  <th className="px-4 py-3">Siswa &amp; Kelas</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Pembayaran</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.belumDiambil.map((trx) => {
                  const enriched = waById.get(trx.id) || { ...trx, noWaOrtu: '' };
                  return (
                    <tr key={trx.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-[#0B1F4B]">
                        {trx.nomorTransaksi}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0B1F4B]">{trx.namaSiswa}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {trx.nis} · {trx.kelas}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                        {formatRupiah(trx.totalBiaya)}
                      </td>
                      <td className="px-4 py-3">
                        <PaymentText status={trx.statusPembayaran} />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenWhatsApp(enriched, 'SIAP_DIAMBIL')}
                            className="h-8 px-2.5 text-xs font-semibold text-emerald-700 border border-emerald-200 rounded-md hover:bg-emerald-50 flex items-center gap-1 whitespace-nowrap"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Kabari WA
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(enriched)}
                            className="h-8 px-2.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-100 flex items-center gap-1 whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Nota
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Filterable Recent Transactions */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 space-y-3">
          <div>
            <h2 className="text-base font-bold text-[#0B1F4B]">Daftar Transaksi Terbaru</h2>
            <p className="text-xs text-slate-500">
              Cari dan filter berdasarkan nama, NIS, kelas, tanggal, status laundry, atau pembayaran.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nama / NIS / No. Transaksi"
                className="w-full h-9 pl-9 pr-3 text-xs border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <select
              value={filterKelas}
              onChange={(e) => setFilterKelas(e.target.value)}
              className="h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="SEMUA">Semua Kelas (13)</option>
              {classOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={filterTanggal}
              onChange={(e) => setFilterTanggal(e.target.value)}
              className="h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
            />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="SEMUA">Semua Status Laundry</option>
              {LAUNDRY_STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {LAUNDRY_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <select
              value={filterPayment}
              onChange={(e) => setFilterPayment(e.target.value)}
              className="h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="SEMUA">Semua Pembayaran</option>
              {(['BELUM_DIBAYAR', 'MENUNGGU_KONFIRMASI', 'SUDAH_DIBAYAR'] as const).map((p) => (
                <option key={p} value={p}>
                  {PAYMENT_STATUS_LABEL[p]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {allTransactions.length === 0 ? (
          <EmptyState
            title="Belum ada transaksi laundry"
            description="Tambahkan data siswa terlebih dahulu, lalu catat transaksi cucian pertama untuk melihat grafik dan ringkasan di sini."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={onNavigateStudents}
                  className="h-9 px-4 text-xs font-semibold text-[#0B1F4B] bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Kelola Data Siswa
                </button>
                <button
                  type="button"
                  onClick={onNavigateNewTransaction}
                  className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8]"
                >
                  Buat Transaksi Pertama
                </button>
              </div>
            }
          />
        ) : filteredLatest.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-500">
            Tidak ada transaksi yang sesuai dengan filter pencarian.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Transaksi</th>
                  <th className="px-4 py-3">Siswa</th>
                  <th className="px-4 py-3 text-right">Berat</th>
                  <th className="px-4 py-3 text-right">Biaya</th>
                  <th className="px-4 py-3">Status Laundry</th>
                  <th className="px-4 py-3">Pembayaran</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLatest.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <p className="font-mono text-xs font-semibold text-[#0B1F4B]">
                        {t.nomorTransaksi}
                      </p>
                      <p className="text-xs text-slate-500">{formatDateTimeID(t.tanggalMasuk)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0B1F4B]">{t.namaSiswa}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {t.nis} · {t.kelas}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {formatWeight(t.beratKg)} kg
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                      {formatRupiah(t.totalBiaya)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={t.statusLaundry} />
                    </td>
                    <td className="px-4 py-3">
                      <PaymentText status={t.statusPembayaran} />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(t)}
                          className="h-8 px-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-100"
                          title="Cetak Nota"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenWhatsApp(
                              t,
                              t.statusLaundry === 'SIAP_DIAMBIL'
                                ? 'SIAP_DIAMBIL'
                                : t.statusPembayaran === 'SUDAH_DIBAYAR'
                                ? 'PEMBAYARAN'
                                : 'CUCIAN_MASUK'
                            )
                          }
                          className="h-8 px-2 text-xs font-medium text-emerald-700 border border-emerald-200 rounded-md hover:bg-emerald-50"
                          title="WhatsApp Orang Tua"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

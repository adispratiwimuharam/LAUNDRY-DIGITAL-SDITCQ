import { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import type { EnrichedClass, EnrichedTransaction } from '../../lib/api.ts';
import { exportRowsToExcel } from '../../lib/excel.ts';
import {
  formatDateID,
  formatDateTimeID,
  formatRupiah,
  formatWeight,
  LAUNDRY_STATUS_LABEL,
  localDayKey,
  localMonthKey,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from '../../shared/constants.ts';
import type { PaymentRecord, SystemSettings } from '../../shared/types.ts';
import { BrandMark } from '../../components/BrandMark.tsx';
import { PageHeader, Panel } from '../../components/UI.tsx';

type ReportType =
  | 'HARIAN'
  | 'MINGGUAN'
  | 'BULANAN'
  | 'KELAS'
  | 'PEMBAYARAN'
  | 'TAGIHAN'
  | 'SIAP_DIAMBIL'
  | 'BELUM_DIAMBIL';

const REPORT_OPTIONS: Array<{ id: ReportType; label: string }> = [
  { id: 'HARIAN', label: 'Harian' },
  { id: 'MINGGUAN', label: 'Mingguan (7 Hari)' },
  { id: 'BULANAN', label: 'Bulanan' },
  { id: 'KELAS', label: 'Per Kelas' },
  { id: 'PEMBAYARAN', label: 'Pembayaran' },
  { id: 'TAGIHAN', label: 'Tagihan' },
  { id: 'SIAP_DIAMBIL', label: 'Siap Diambil' },
  { id: 'BELUM_DIAMBIL', label: 'Belum Diambil' },
];

interface ReportsViewProps {
  transactions: EnrichedTransaction[];
  payments: PaymentRecord[];
  classes: EnrichedClass[];
  settings: SystemSettings;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function ReportsView({
  transactions,
  payments,
  classes,
  settings,
  onToast,
}: ReportsViewProps) {
  const [reportType, setReportType] = useState<ReportType>('HARIAN');
  const [selectedDate, setSelectedDate] = useState(() => localDayKey(new Date()));
  const [selectedMonth, setSelectedMonth] = useState(() => localMonthKey(new Date()));
  const [selectedClass, setSelectedClass] = useState('SEMUA');

  const computed = useMemo(() => {
    const today = new Date(`${selectedDate}T00:00:00`);
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - 6);
    const weekStartKey = localDayKey(weekStart);

    let title = '';
    let subtitle = '';
    let filteredTrx: EnrichedTransaction[] = [];

    if (reportType === 'HARIAN') {
      title = 'Laporan Transaksi Harian';
      subtitle = formatDateID(today.toISOString());
      filteredTrx = transactions.filter((t) => localDayKey(t.tanggalMasuk) === selectedDate);
    } else if (reportType === 'MINGGUAN') {
      title = 'Laporan Transaksi Mingguan';
      subtitle = `${formatDateID(weekStart.toISOString())} s/d ${formatDateID(today.toISOString())}`;
      filteredTrx = transactions.filter((t) => {
        const d = localDayKey(t.tanggalMasuk);
        return d >= weekStartKey && d <= selectedDate;
      });
    } else if (reportType === 'BULANAN') {
      title = 'Laporan Transaksi Bulanan';
      subtitle = `Periode bulan ${selectedMonth}`;
      filteredTrx = transactions.filter((t) => localMonthKey(t.tanggalMasuk) === selectedMonth);
    } else if (reportType === 'KELAS') {
      title = 'Laporan Berdasarkan Kelas';
      subtitle = selectedClass === 'SEMUA' ? 'Seluruh 13 kelas' : selectedClass;
      filteredTrx =
        selectedClass === 'SEMUA'
          ? transactions
          : transactions.filter((t) => t.kelas === selectedClass);
    } else if (reportType === 'PEMBAYARAN') {
      title = 'Laporan Pembayaran';
      subtitle = 'Daftar seluruh pencatatan pembayaran tunai & transfer';
      filteredTrx = transactions.filter((t) => t.statusPembayaran === 'SUDAH_DIBAYAR');
    } else if (reportType === 'TAGIHAN') {
      title = 'Laporan Tagihan Belum Dibayar';
      subtitle = 'Daftar transaksi belum lunas & menunggu konfirmasi';
      filteredTrx = transactions.filter((t) => t.statusPembayaran !== 'SUDAH_DIBAYAR');
    } else if (reportType === 'SIAP_DIAMBIL') {
      title = 'Daftar Cucian Siap Diambil';
      subtitle = 'Cucian selesai yang siap diambil siswa';
      filteredTrx = transactions.filter((t) => t.statusLaundry === 'SIAP_DIAMBIL');
    } else {
      title = 'Daftar Cucian Belum Diambil';
      subtitle = 'Seluruh cucian yang belum diserahkan kembali kepada siswa';
      filteredTrx = transactions.filter((t) => t.statusLaundry !== 'SUDAH_DISERAHKAN');
    }

    const totalKg = filteredTrx.reduce((s, t) => s + t.beratKg, 0);
    const totalNilai = filteredTrx.reduce((s, t) => s + t.totalBiaya, 0);
    const totalLunas = filteredTrx
      .filter((t) => t.statusPembayaran === 'SUDAH_DIBAYAR')
      .reduce((s, t) => s + t.totalBiaya, 0);

    return { title, subtitle, rows: filteredTrx, totalKg, totalNilai, totalLunas };
  }, [reportType, selectedDate, selectedMonth, selectedClass, transactions]);

  const handleExportExcel = () => {
    if (reportType === 'PEMBAYARAN' && payments.length > 0) {
      const excelRows = payments.map((p) => ({
        'Tanggal Bayar': formatDateTimeID(p.tanggalBayar),
        'No. Transaksi': p.nomorTransaksi,
        NIS: p.nis,
        'Nama Siswa': p.namaSiswa,
        Kelas: p.kelas,
        Metode: PAYMENT_METHOD_LABEL[p.metode],
        Status: PAYMENT_STATUS_LABEL[p.status],
        Referensi: p.referensiTransfer,
        Jumlah: p.jumlah,
        Petugas: p.namaAdmin,
      }));
      exportRowsToExcel(`Laporan_Pembayaran_${selectedMonth}.xlsx`, 'Pembayaran', excelRows);
    } else {
      const excelRows = computed.rows.map((t) => ({
        'No. Transaksi': t.nomorTransaksi,
        'Tanggal Masuk': formatDateTimeID(t.tanggalMasuk),
        NIS: t.nis,
        'Nama Siswa': t.namaSiswa,
        Kelas: t.kelas,
        'Berat (kg)': t.beratKg,
        'Tarif / kg': t.tarifPerKg,
        'Total Biaya': t.totalBiaya,
        'Status Laundry': LAUNDRY_STATUS_LABEL[t.statusLaundry],
        'Status Pembayaran': PAYMENT_STATUS_LABEL[t.statusPembayaran],
        Metode: t.metodePembayaran ? PAYMENT_METHOD_LABEL[t.metodePembayaran] : '-',
        Petugas: t.namaAdmin,
      }));
      exportRowsToExcel(
        `Laporan_${reportType}_${selectedDate}.xlsx`,
        reportType,
        excelRows.length > 0 ? excelRows : [{ Keterangan: 'Belum ada data untuk periode ini' }]
      );
    }
    onToast('Laporan Excel (.xlsx) berhasil diunduh.', 'success');
  };

  const handlePrintPdf = () => {
    document.documentElement.setAttribute('data-print-mode', 'a4');
    setTimeout(() => {
      window.print();
    }, 80);
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="no-print space-y-6">
        <PageHeader
          title="Laporan & Ekspor"
          description="Cetak laporan resmi dalam format PDF (A4) atau unduh sebagai spreadsheet Excel (.xlsx)."
          actions={
            <>
              <button
                type="button"
                onClick={handleExportExcel}
                className="h-10 px-4 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg flex items-center gap-2 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Ekspor Excel
              </button>
              <button
                type="button"
                onClick={handlePrintPdf}
                className="h-10 px-4 text-sm font-semibold text-white bg-[#0B1F4B] hover:bg-[#132D69] rounded-lg flex items-center gap-2 whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Cetak / Simpan PDF
              </button>
            </>
          }
        />

        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg">
          {REPORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setReportType(opt.id)}
              className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                reportType === opt.id
                  ? 'bg-white text-[#0B1F4B] shadow-xs'
                  : 'text-slate-600 hover:text-[#0B1F4B]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <Panel className="p-4 flex flex-wrap items-center gap-3">
          {(reportType === 'HARIAN' || reportType === 'MINGGUAN') && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">
                {reportType === 'MINGGUAN' ? 'Tanggal Akhir:' : 'Tanggal:'}
              </label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>
          )}
          {reportType === 'BULANAN' && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">Bulan:</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>
          )}
          {reportType === 'KELAS' && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">Pilih Kelas:</label>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="SEMUA">Semua 13 Kelas</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.namaKelas}>
                    {c.namaKelas}
                  </option>
                ))}
              </select>
            </div>
          )}
          <p className="text-xs text-slate-500 ml-auto">
            Menampilkan <strong className="font-mono">{computed.rows.length}</strong> baris data
          </p>
        </Panel>
      </div>

      {/* Printable Report Sheet */}
      <div className="print-only-container">
        <Panel className="print-paper p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-4 pb-5 border-b-2 border-[#0B1F4B]">
            <div className="flex items-center gap-3.5">
              <BrandMark size="lg" />
              <div>
                <h2 className="text-lg font-bold text-[#0B1F4B]">{settings.namaLayananLaundry}</h2>
                <p className="text-xs text-slate-600">{settings.alamatSekolah}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-base font-bold text-[#0B1F4B]">{computed.title}</p>
              <p className="text-xs text-slate-600">{computed.subtitle}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 pb-4 border-b border-slate-200 text-xs">
            <div>
              <p className="text-slate-500">Jumlah Transaksi</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#0B1F4B]">
                {computed.rows.length}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Total Berat Cucian</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#0B1F4B]">
                {formatWeight(computed.totalKg)} kg
              </p>
            </div>
            <div>
              <p className="text-slate-500">Total Nilai</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#2563EB]">
                {formatRupiah(computed.totalNilai)}
              </p>
            </div>
          </div>

          {computed.rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Tidak ada data untuk periode laporan ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-300 text-left text-slate-600">
                    <th className="py-2 pr-3 font-semibold">No. Transaksi</th>
                    <th className="py-2 pr-3 font-semibold">Tanggal</th>
                    <th className="py-2 pr-3 font-semibold">Siswa</th>
                    <th className="py-2 pr-3 font-semibold">Kelas</th>
                    <th className="py-2 pr-3 text-right font-semibold">Berat</th>
                    <th className="py-2 pr-3 text-right font-semibold">Biaya</th>
                    <th className="py-2 pr-3 font-semibold">Laundry</th>
                    <th className="py-2 font-semibold">Pembayaran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {computed.rows.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold">{t.nomorTransaksi}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        {formatDateTimeID(t.tanggalMasuk)}
                      </td>
                      <td className="py-2.5 pr-3 font-medium">
                        {t.namaSiswa} <span className="text-slate-400 font-mono">({t.nis})</span>
                      </td>
                      <td className="py-2.5 pr-3">{t.kelas}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {formatWeight(t.beratKg)} kg
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold">
                        {formatRupiah(t.totalBiaya)}
                      </td>
                      <td className="py-2.5 pr-3">{LAUNDRY_STATUS_LABEL[t.statusLaundry]}</td>
                      <td className="py-2.5">{PAYMENT_STATUS_LABEL[t.statusPembayaran]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>Dicetak pada {formatDateTimeID(new Date().toISOString())}</span>
            <span>Total Lunas: {formatRupiah(computed.totalLunas)}</span>
          </div>
        </Panel>
      </div>
    </div>
  );
}

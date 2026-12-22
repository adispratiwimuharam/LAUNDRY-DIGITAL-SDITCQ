import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Eye,
  MessageSquare,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { api, ApiError, type EnrichedClass, type EnrichedTransaction } from '../../lib/api.ts';
import {
  formatDateTimeID,
  formatRupiah,
  formatWeight,
  LAUNDRY_STATUS_LABEL,
  LAUNDRY_STATUS_ORDER,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from '../../shared/constants.ts';
import type {
  NotificationRecord,
  NotificationType,
  PaymentRecord,
  PublicStudentDTO,
  StatusHistoryRecord,
  SystemSettings,
} from '../../shared/types.ts';
import {
  ConfirmDialog,
  EmptyState,
  InlineAlert,
  Modal,
  PageHeader,
  Panel,
  PaymentText,
  SkeletonRows,
  StatusText,
} from '../../components/UI.tsx';

interface TransactionsViewProps {
  transactions: EnrichedTransaction[];
  students: PublicStudentDTO[];
  classes: EnrichedClass[];
  settings: SystemSettings;
  loading: boolean;
  openCreateOnMount?: boolean;
  onConsumeOpenCreate?: () => void;
  onRefresh: () => Promise<void>;
  onOpenReceipt: (trx: EnrichedTransaction) => void;
  onOpenWhatsApp: (trx: EnrichedTransaction, type: NotificationType) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function TransactionsView({
  transactions,
  students,
  classes,
  settings,
  loading,
  openCreateOnMount,
  onConsumeOpenCreate,
  onRefresh,
  onOpenReceipt,
  onOpenWhatsApp,
  onToast,
}: TransactionsViewProps) {
  const [search, setSearch] = useState('');
  const [filterKelas, setFilterKelas] = useState('SEMUA');
  const [filterStatus, setFilterStatus] = useState('SEMUA');
  const [filterPayment, setFilterPayment] = useState('SEMUA');

  // Create transaction state
  const [createOpen, setCreateOpen] = useState(Boolean(openCreateOnMount));
  useEffect(() => {
    if (openCreateOnMount && onConsumeOpenCreate) {
      setCreateOpen(true);
      onConsumeOpenCreate();
    }
  }, [openCreateOnMount, onConsumeOpenCreate]);
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<PublicStudentDTO | null>(null);
  const [beratInput, setBeratInput] = useState('');
  const [catatan, setCatatan] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [lastCreated, setLastCreated] = useState<EnrichedTransaction | null>(null);

  // Detail modal
  const [detailData, setDetailData] = useState<{
    transaksi: EnrichedTransaction;
    riwayatStatus: StatusHistoryRecord[];
    pembayaran: PaymentRecord[];
    riwayatNotifikasi: NotificationRecord[];
  } | null>(null);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<EnrichedTransaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const matchingStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return students.slice(0, 6);
    return students
      .filter(
        (s) =>
          s.nis.toLowerCase().includes(q) ||
          s.namaLengkap.toLowerCase().includes(q) ||
          s.kelas.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [students, studentQuery]);

  const parsedBerat = Number(beratInput.replace(',', '.'));
  const validBerat = Number.isFinite(parsedBerat) && parsedBerat > 0;
  const computedTotal = validBerat ? Math.round(parsedBerat * settings.tarifPerKg) : 0;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (filterKelas !== 'SEMUA' && t.kelas !== filterKelas) return false;
      if (filterStatus !== 'SEMUA' && t.statusLaundry !== filterStatus) return false;
      if (filterPayment !== 'SEMUA' && t.statusPembayaran !== filterPayment) return false;
      if (q) {
        return (
          t.nomorTransaksi.toLowerCase().includes(q) ||
          t.namaSiswa.toLowerCase().includes(q) ||
          t.nis.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, search, filterKelas, filterStatus, filterPayment]);

  const openCreateModal = () => {
    setSelectedStudent(null);
    setStudentQuery('');
    setBeratInput('');
    setCatatan('');
    setFormError('');
    setLastCreated(null);
    setCreateOpen(true);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!selectedStudent) {
      setFormError('Cari dan pilih siswa terlebih dahulu.');
      return;
    }
    if (!validBerat || parsedBerat > 500) {
      setFormError('Masukkan berat cucian yang valid (lebih dari 0 kg, maksimal 500 kg).');
      return;
    }
    setSaving(true);
    try {
      const created = await api.adminCreateTransaction({
        nis: selectedStudent.nis,
        beratKg: parsedBerat,
        catatan: catatan.trim() || undefined,
      });
      setLastCreated(created);
      onToast(`Transaksi ${created.nomorTransaksi} berhasil disimpan.`, 'success');
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (trx: EnrichedTransaction) => {
    try {
      const data = await api.adminTransactionDetail(trx.id);
      setDetailData(data);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Gagal memuat detail.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.adminDeleteTransaction(deleteTarget.id);
      onToast(`Transaksi ${deleteTarget.nomorTransaksi} telah dihapus.`, 'success');
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Gagal menghapus transaksi.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Transaksi Laundry"
        description={`Tarif aktif saat ini: ${formatRupiah(settings.tarifPerKg)} / kg · Layanan: ${
          settings.jenisLayananDefault
        }.`}
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="h-10 px-4 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Transaksi Baru
          </button>
        }
      />

      <Panel className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="No. transaksi / nama / NIS..."
              className="w-full h-9 pl-9 pr-3 text-xs border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <select
            value={filterKelas}
            onChange={(e) => setFilterKelas(e.target.value)}
            className="h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="SEMUA">Semua Kelas (13)</option>
            {classes.map((c) => (
              <option key={c.id} value={c.namaKelas}>
                {c.namaKelas}
              </option>
            ))}
          </select>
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

        {loading ? (
          <div className="px-5">
            <SkeletonRows rows={5} />
          </div>
        ) : transactions.length === 0 ? (
          <EmptyState
            title="Belum ada transaksi laundry"
            description="Catat penerimaan cucian siswa baru untuk menghasilkan nomor transaksi unik, nota cetak, dan pesan WhatsApp otomatis."
            action={
              <button
                type="button"
                onClick={openCreateModal}
                className="h-10 px-4 text-sm font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8]"
              >
                Catat Transaksi Pertama
              </button>
            }
          />
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Tidak ada transaksi yang cocok dengan filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">No. Transaksi</th>
                  <th className="px-4 py-3">Siswa</th>
                  <th className="px-4 py-3 text-right">Berat</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pembayaran</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => (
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
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0B1F4B]">
                      {formatRupiah(t.totalBiaya)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={t.statusLaundry} />
                    </td>
                    <td className="px-4 py-3">
                      <PaymentText status={t.statusPembayaran} />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(t)}
                          className="h-8 w-8 flex items-center justify-center rounded-md text-slate-600 hover:text-[#0B1F4B] hover:bg-slate-100"
                          title="Detail & riwayat"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(t)}
                          className="h-8 w-8 flex items-center justify-center rounded-md text-slate-600 hover:text-[#2563EB] hover:bg-blue-50"
                          title="Cetak nota"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenWhatsApp(t, 'CUCIAN_MASUK')}
                          className="h-8 w-8 flex items-center justify-center rounded-md text-emerald-700 hover:bg-emerald-50"
                          title="WhatsApp orang tua"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(t)}
                          className="h-8 w-8 flex items-center justify-center rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50"
                          title="Hapus transaksi"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* New Transaction Modal */}
      <Modal
        open={createOpen}
        title={lastCreated ? 'Transaksi Berhasil Disimpan' : 'Catat Transaksi Laundry Baru'}
        subtitle={
          lastCreated
            ? `Nomor transaksi: ${lastCreated.nomorTransaksi}`
            : `Tarif: ${formatRupiah(settings.tarifPerKg)} / kg (${settings.jenisLayananDefault})`
        }
        onClose={() => setCreateOpen(false)}
        maxWidth="max-w-xl"
      >
        {lastCreated ? (
          <div className="space-y-5">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-900">
              <p className="font-bold">Cucian diterima &amp; tercatat di sistem.</p>
              <p className="mt-1 font-mono text-xs">
                {lastCreated.nomorTransaksi} · {lastCreated.namaSiswa} ({lastCreated.kelas})
              </p>
              <p className="mt-1 font-mono font-bold">
                {formatWeight(lastCreated.beratKg)} kg × {formatRupiah(lastCreated.tarifPerKg)} ={' '}
                {formatRupiah(lastCreated.totalBiaya)}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  onOpenReceipt(lastCreated);
                }}
                className="h-11 px-4 text-sm font-semibold text-white bg-[#0B1F4B] hover:bg-[#132D69] rounded-lg flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                Cetak Nota Sekarang
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  onOpenWhatsApp(lastCreated, 'CUCIAN_MASUK');
                }}
                className="h-11 px-4 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                Kirim WA Cucian Masuk
              </button>
            </div>
            <div className="flex justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={openCreateModal}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                + Catat Transaksi Lain
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-xs font-medium text-slate-600 hover:text-[#0B1F4B]"
              >
                Selesai
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4">
            {formError && <InlineAlert type="error" message={formError} />}
            {students.length === 0 && (
              <InlineAlert
                type="info"
                message="Belum ada data siswa terdaftar. Silakan tambahkan siswa di menu Data Siswa terlebih dahulu."
              />
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                1. Cari Siswa (NIS atau Nama)
              </label>
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => {
                  setStudentQuery(e.target.value);
                  setSelectedStudent(null);
                }}
                placeholder="Ketik NIS atau nama siswa..."
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
              />
              {!selectedStudent && matchingStudents.length > 0 && (
                <div className="mt-2 border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-44 overflow-y-auto">
                  {matchingStudents.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedStudent(s);
                        setStudentQuery(`${s.nis} — ${s.namaLengkap}`);
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#0B1F4B]">{s.namaLengkap}</p>
                        <p className="text-slate-500 font-mono">{s.nis}</p>
                      </div>
                      <span className="text-slate-600">{s.kelas}</span>
                    </button>
                  ))}
                </div>
              )}
              {selectedStudent && (
                <div className="mt-2 p-3 bg-[#F5F7FB] border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#0B1F4B]">
                      {selectedStudent.namaLengkap}
                    </p>
                    <p className="text-xs text-slate-600 font-mono">
                      NIS {selectedStudent.nis} · {selectedStudent.kelas}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudent(null);
                      setStudentQuery('');
                    }}
                    className="text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    Ganti
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  2. Berat Cucian (kg)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="500"
                  required
                  value={beratInput}
                  onChange={(e) => setBeratInput(e.target.value)}
                  placeholder="Contoh: 2.5"
                  className="w-full h-11 px-3 text-base font-mono tabular-nums border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div className="p-3 bg-[#0B1F4B] text-white rounded-lg flex flex-col justify-center">
                <p className="text-[11px] text-slate-300">Estimasi Total Biaya</p>
                <p className="text-xl font-bold font-mono tabular-nums text-[#FACC15]">
                  {formatRupiah(computedTotal)}
                </p>
                <p className="text-[11px] text-slate-300 font-mono">
                  {validBerat ? `${formatWeight(parsedBerat)} kg × ${formatRupiah(settings.tarifPerKg)}` : 'Masukkan berat'}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                3. Catatan (Opsional)
              </label>
              <textarea
                rows={2}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Mis. pisahkan seragam putih, kantong warna biru..."
                className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-10 px-4 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || !selectedStudent || !validBerat}
                className="h-10 px-5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Transaction Detail Modal */}
      <Modal
        open={Boolean(detailData)}
        title={`Detail ${detailData?.transaksi.nomorTransaksi || ''}`}
        subtitle={
          detailData
            ? `${detailData.transaksi.namaSiswa} · ${detailData.transaksi.kelas}`
            : ''
        }
        onClose={() => setDetailData(null)}
        maxWidth="max-w-2xl"
      >
        {detailData && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Berat / Tarif</p>
                <p className="font-mono font-semibold tabular-nums">
                  {formatWeight(detailData.transaksi.beratKg)} kg ×{' '}
                  {formatRupiah(detailData.transaksi.tarifPerKg)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Biaya</p>
                <p className="font-mono font-bold text-[#0B1F4B] tabular-nums">
                  {formatRupiah(detailData.transaksi.totalBiaya)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Petugas</p>
                <p className="font-medium">{detailData.transaksi.namaAdmin}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status Laundry</p>
                <StatusText status={detailData.transaksi.statusLaundry} />
              </div>
              <div>
                <p className="text-xs text-slate-500">Pembayaran</p>
                <PaymentText status={detailData.transaksi.statusPembayaran} />
              </div>
              <div>
                <p className="text-xs text-slate-500">Catatan</p>
                <p className="text-slate-700">{detailData.transaksi.catatan || '-'}</p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-[#0B1F4B] mb-2">Riwayat Perubahan Status</h3>
              <div className="space-y-2 border border-slate-200 rounded-lg divide-y divide-slate-100">
                {detailData.riwayatStatus.map((h) => (
                  <div key={h.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#0B1F4B]">
                        {LAUNDRY_STATUS_LABEL[h.statusBaru]}
                      </p>
                      <p className="text-slate-500">
                        Oleh {h.diubahOleh}
                        {h.catatan ? ` · ${h.catatan}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-slate-500 whitespace-nowrap">
                      {formatDateTimeID(h.waktuPerubahan)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {detailData.pembayaran.length > 0 && (
              <div>
                <h3 className="text-xs font-bold text-[#0B1F4B] mb-2">Riwayat Pembayaran</h3>
                <div className="space-y-2 border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {detailData.pembayaran.map((p) => (
                    <div key={p.id} className="px-3.5 py-2.5 flex justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold">
                          {PAYMENT_METHOD_LABEL[p.metode]} · {PAYMENT_STATUS_LABEL[p.status]}
                        </p>
                        <p className="text-slate-500">
                          {p.referensiTransfer ? `Ref: ${p.referensiTransfer} · ` : ''}Oleh {p.namaAdmin}
                        </p>
                      </div>
                      <span className="font-mono font-semibold">{formatRupiah(p.jumlah)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  const t = detailData.transaksi;
                  setDetailData(null);
                  onOpenWhatsApp(t, 'CUCIAN_MASUK');
                }}
                className="h-9 px-3.5 text-xs font-semibold text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-50 flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => {
                  const t = detailData.transaksi;
                  setDetailData(null);
                  onOpenReceipt(t);
                }}
                className="h-9 px-3.5 text-xs font-semibold text-white bg-[#0B1F4B] rounded-lg hover:bg-[#132D69] flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Nota
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Transaksi"
        message={`Hapus transaksi ${deleteTarget?.nomorTransaksi} milik ${deleteTarget?.namaSiswa}? Riwayat status dan pembayaran terkait juga akan dihapus.`}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

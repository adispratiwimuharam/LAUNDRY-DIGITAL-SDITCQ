import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, CreditCard, MessageSquare, Printer } from 'lucide-react';
import { api, ApiError, type EnrichedTransaction } from '../../lib/api.ts';
import {
  formatDateTimeID,
  formatRupiah,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from '../../shared/constants.ts';
import type {
  NotificationType,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
} from '../../shared/types.ts';
import {
  EmptyState,
  Modal,
  PageHeader,
  Panel,
  PaymentText,
} from '../../components/UI.tsx';

interface PaymentsViewProps {
  transactions: EnrichedTransaction[];
  payments: PaymentRecord[];
  onRefresh: () => Promise<void>;
  onOpenReceipt: (trx: EnrichedTransaction) => void;
  onOpenWhatsApp: (trx: EnrichedTransaction, type: NotificationType) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function PaymentsView({
  transactions,
  payments,
  onRefresh,
  onOpenReceipt,
  onOpenWhatsApp,
  onToast,
}: PaymentsViewProps) {
  const [tab, setTab] = useState<'TAGIHAN' | 'LUNAS' | 'RIWAYAT'>('TAGIHAN');
  const [target, setTarget] = useState<EnrichedTransaction | null>(null);
  const [metode, setMetode] = useState<PaymentMethod>('TUNAI');
  const [status, setStatus] = useState<PaymentStatus>('SUDAH_DIBAYAR');
  const [referensi, setReferensi] = useState('');
  const [catatan, setCatatan] = useState('');
  const [saving, setSaving] = useState(false);

  const unpaid = useMemo(
    () => transactions.filter((t) => t.statusPembayaran !== 'SUDAH_DIBAYAR'),
    [transactions]
  );
  const paid = useMemo(
    () => transactions.filter((t) => t.statusPembayaran === 'SUDAH_DIBAYAR'),
    [transactions]
  );

  const totalPaid = paid.reduce((s, t) => s + t.totalBiaya, 0);
  const totalUnpaid = unpaid.reduce((s, t) => s + t.totalBiaya, 0);
  const waitingConfirm = transactions.filter(
    (t) => t.statusPembayaran === 'MENUNGGU_KONFIRMASI'
  ).length;

  const openPaymentModal = (trx: EnrichedTransaction) => {
    setTarget(trx);
    setMetode(trx.metodePembayaran || 'TUNAI');
    setStatus('SUDAH_DIBAYAR');
    setReferensi('');
    setCatatan('');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setSaving(true);
    try {
      const res = await api.adminRecordPayment({
        transaksiId: target.id,
        metode,
        status,
        referensiTransfer: metode === 'TRANSFER' ? referensi.trim() : '',
        catatan: catatan.trim(),
      });
      onToast(`Pembayaran ${target.nomorTransaksi} berhasil dicatat.`, 'success');
      const shouldPromptWa = status === 'SUDAH_DIBAYAR';
      setTarget(null);
      await onRefresh();
      if (shouldPromptWa) {
        onOpenWhatsApp(res.transaksi, 'PEMBAYARAN');
      }
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Gagal menyimpan pembayaran.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Pembayaran & Tagihan"
        description="Catat pembayaran tunai, verifikasi transfer, dan kelola rekap pendapatan laundry."
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Panel className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Pendapatan Lunas</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {formatRupiah(totalPaid)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">{paid.length} transaksi lunas</p>
        </Panel>
        <Panel className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Tagihan Belum Lunas</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-red-700">
            {formatRupiah(totalUnpaid)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {unpaid.length} transaksi perlu ditagih
          </p>
        </Panel>
        <Panel className="p-5">
          <p className="text-xs font-medium text-slate-500">Menunggu Konfirmasi Transfer</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {waitingConfirm}
          </p>
          <p className="mt-1 text-xs text-slate-500">Perlu verifikasi admin</p>
        </Panel>
      </div>

      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(
          [
            { id: 'TAGIHAN', label: `Daftar Tagihan (${unpaid.length})` },
            { id: 'LUNAS', label: `Sudah Dibayar (${paid.length})` },
            { id: 'RIWAYAT', label: `Log Pembayaran (${payments.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-white text-[#0B1F4B] shadow-xs'
                : 'text-slate-600 hover:text-[#0B1F4B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Panel className="overflow-hidden">
        {tab === 'RIWAYAT' ? (
          payments.length === 0 ? (
            <EmptyState
              title="Belum ada log pembayaran"
              description="Pencatatan dan verifikasi pembayaran tunai/transfer akan muncul di sini."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3">Waktu</th>
                    <th className="px-4 py-3">Transaksi</th>
                    <th className="px-4 py-3">Siswa</th>
                    <th className="px-4 py-3">Metode</th>
                    <th className="px-4 py-3 text-right">Jumlah</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3">Petugas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {formatDateTimeID(p.tanggalBayar)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0B1F4B]">
                        {p.nomorTransaksi}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0B1F4B]">{p.namaSiswa}</p>
                        <p className="text-xs text-slate-500">{p.kelas}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {PAYMENT_METHOD_LABEL[p.metode]}
                        {p.referensiTransfer && (
                          <p className="text-slate-500 font-mono">{p.referensiTransfer}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                        {formatRupiah(p.jumlah)}
                      </td>
                      <td className="px-4 py-3">
                        <PaymentText status={p.status} />
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600">{p.namaAdmin}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          (() => {
            const rows = tab === 'TAGIHAN' ? unpaid : paid;
            if (rows.length === 0) {
              return (
                <EmptyState
                  title={
                    tab === 'TAGIHAN'
                      ? 'Tidak ada tagihan belum dibayar'
                      : 'Belum ada transaksi yang lunas'
                  }
                  description={
                    tab === 'TAGIHAN'
                      ? 'Alhamdulillah, seluruh transaksi yang ada telah lunas.'
                      : 'Catat pembayaran siswa dari tab Daftar Tagihan.'
                  }
                />
              );
            }
            return (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-3">No. Transaksi</th>
                      <th className="px-4 py-3">Siswa</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3">Metode</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3">
                          <p className="font-mono text-xs font-semibold text-[#0B1F4B]">
                            {t.nomorTransaksi}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatDateTimeID(t.tanggalMasuk)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0B1F4B]">{t.namaSiswa}</p>
                          <p className="text-xs text-slate-500 font-mono">
                            {t.nis} · {t.kelas}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#0B1F4B]">
                          {formatRupiah(t.totalBiaya)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {t.metodePembayaran ? PAYMENT_METHOD_LABEL[t.metodePembayaran] : '-'}
                        </td>
                        <td className="px-4 py-3">
                          <PaymentText status={t.statusPembayaran} />
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {tab === 'TAGIHAN' ? (
                              <button
                                type="button"
                                onClick={() => openPaymentModal(t)}
                                className="h-8 px-3 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md flex items-center gap-1 whitespace-nowrap"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                Catat Bayar
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onOpenWhatsApp(t, 'PEMBAYARAN')}
                                  className="h-8 px-2.5 text-xs font-semibold text-emerald-700 border border-emerald-200 rounded-md hover:bg-emerald-50 flex items-center gap-1 whitespace-nowrap"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  Kirim WA
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenReceipt(t)}
                                  className="h-8 px-2.5 text-xs font-semibold text-[#0B1F4B] border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                  Bukti
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()
        )}
      </Panel>

      <Modal
        open={Boolean(target)}
        title="Catat / Verifikasi Pembayaran"
        subtitle={
          target
            ? `${target.nomorTransaksi} · ${target.namaSiswa} · ${formatRupiah(target.totalBiaya)}`
            : ''
        }
        onClose={() => setTarget(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Metode</label>
              <select
                value={metode}
                onChange={(e) => setMetode(e.target.value as PaymentMethod)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="TUNAI">Tunai</option>
                <option value="TRANSFER">Transfer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PaymentStatus)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="SUDAH_DIBAYAR">{PAYMENT_STATUS_LABEL.SUDAH_DIBAYAR}</option>
                <option value="MENUNGGU_KONFIRMASI">
                  {PAYMENT_STATUS_LABEL.MENUNGGU_KONFIRMASI}
                </option>
                <option value="BELUM_DIBAYAR">{PAYMENT_STATUS_LABEL.BELUM_DIBAYAR}</option>
              </select>
            </div>
          </div>
          {metode === 'TRANSFER' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nomor Referensi / Pengirim Transfer (Opsional)
              </label>
              <input
                type="text"
                value={referensi}
                onChange={(e) => setReferensi(e.target.value)}
                placeholder="Mis. BSI a/n Ayah ..."
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Catatan (Opsional)
            </label>
            <input
              type="text"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Keterangan tambahan..."
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setTarget(null)}
              className="h-9 px-4 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pembayaran'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

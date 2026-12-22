import { useMemo, useState } from 'react';
import { ArrowRight, MessageSquare } from 'lucide-react';
import { api, ApiError, type EnrichedTransaction } from '../../lib/api.ts';
import {
  formatDateTimeID,
  formatWeight,
  LAUNDRY_STATUS_LABEL,
  LAUNDRY_STATUS_ORDER,
} from '../../shared/constants.ts';
import type { LaundryStatus, NotificationType, StatusHistoryRecord } from '../../shared/types.ts';
import {
  EmptyState,
  Modal,
  PageHeader,
  Panel,
  StatusText,
} from '../../components/UI.tsx';

interface ProcessViewProps {
  transactions: EnrichedTransaction[];
  history: StatusHistoryRecord[];
  onRefresh: () => Promise<void>;
  onOpenWhatsApp: (trx: EnrichedTransaction, type: NotificationType) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function ProcessView({
  transactions,
  history,
  onRefresh,
  onOpenWhatsApp,
  onToast,
}: ProcessViewProps) {
  const [activeTab, setActiveTab] = useState<'ALL' | LaundryStatus | 'RIWAYAT'>('ALL');
  const [targetTrx, setTargetTrx] = useState<EnrichedTransaction | null>(null);
  const [nextStatus, setNextStatus] = useState<LaundryStatus>('SEDANG_DICUCI');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const counts = useMemo(() => {
    const map: Record<LaundryStatus, number> = {
      MENUNGGU_ANTREAN: 0,
      SEDANG_DICUCI: 0,
      PROSES_PENGERINGAN: 0,
      SIAP_DIAMBIL: 0,
      SUDAH_DISERAHKAN: 0,
    };
    for (const t of transactions) {
      map[t.statusLaundry] += 1;
    }
    return map;
  }, [transactions]);

  const displayed = useMemo(() => {
    if (activeTab === 'ALL' || activeTab === 'RIWAYAT') return transactions;
    return transactions.filter((t) => t.statusLaundry === activeTab);
  }, [transactions, activeTab]);

  const openUpdate = (trx: EnrichedTransaction, suggested?: LaundryStatus) => {
    const currentIdx = LAUNDRY_STATUS_ORDER.indexOf(trx.statusLaundry);
    const defaultNext =
      suggested || LAUNDRY_STATUS_ORDER[Math.min(currentIdx + 1, LAUNDRY_STATUS_ORDER.length - 1)];
    setTargetTrx(trx);
    setNextStatus(defaultNext);
    setNote('');
  };

  const handleSaveStatus = async () => {
    if (!targetTrx) return;
    setSaving(true);
    try {
      const updated = await api.adminUpdateTransactionStatus(targetTrx.id, {
        statusBaru: nextStatus,
        catatan: note.trim() || undefined,
      });
      onToast(
        `Status ${targetTrx.nomorTransaksi} diperbarui menjadi "${LAUNDRY_STATUS_LABEL[nextStatus]}".`,
        'success'
      );
      const shouldPromptWa = nextStatus === 'SIAP_DIAMBIL';
      const enrichedUpdated = updated.trx;
      setTargetTrx(null);
      await onRefresh();
      if (shouldPromptWa) {
        onOpenWhatsApp(enrichedUpdated, 'SIAP_DIAMBIL');
      }
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Gagal memperbarui status.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Proses Laundry"
        description="Perbarui tahapan pengerjaan cucian dari antrean hingga penyerahan kepada siswa."
      />

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg">
        <button
          type="button"
          onClick={() => setActiveTab('ALL')}
          className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'ALL'
              ? 'bg-white text-[#0B1F4B] shadow-xs'
              : 'text-slate-600 hover:text-[#0B1F4B]'
          }`}
        >
          Semua ({transactions.length})
        </button>
        {LAUNDRY_STATUS_ORDER.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setActiveTab(s)}
            className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === s
                ? 'bg-white text-[#0B1F4B] shadow-xs'
                : 'text-slate-600 hover:text-[#0B1F4B]'
            }`}
          >
            {LAUNDRY_STATUS_LABEL[s]} ({counts[s]})
          </button>
        ))}
        <button
          type="button"
          onClick={() => setActiveTab('RIWAYAT')}
          className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'RIWAYAT'
              ? 'bg-[#0B1F4B] text-white'
              : 'text-slate-600 hover:text-[#0B1F4B]'
          }`}
        >
          Riwayat Perubahan ({history.length})
        </button>
      </div>

      {activeTab === 'RIWAYAT' ? (
        <Panel className="overflow-hidden">
          {history.length === 0 ? (
            <EmptyState
              title="Belum ada riwayat perubahan status"
              description="Setiap pembaruan status cucian akan tercatat lengkap dengan waktu dan nama petugas."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3">Waktu</th>
                    <th className="px-4 py-3">No. Transaksi</th>
                    <th className="px-4 py-3">Perubahan Status</th>
                    <th className="px-4 py-3">Petugas</th>
                    <th className="px-5 py-3">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {formatDateTimeID(h.waktuPerubahan)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0B1F4B]">
                        {h.nomorTransaksi}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {h.statusSebelumnya
                          ? `${LAUNDRY_STATUS_LABEL[h.statusSebelumnya]} → `
                          : ''}
                        <strong className="text-[#0B1F4B]">
                          {LAUNDRY_STATUS_LABEL[h.statusBaru]}
                        </strong>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">{h.diubahOleh}</td>
                      <td className="px-5 py-3 text-xs text-slate-500">{h.catatan || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : (
        <Panel className="overflow-hidden">
          {displayed.length === 0 ? (
            <EmptyState
              title="Tidak ada cucian pada tahap ini"
              description="Data akan muncul otomatis saat transaksi dicatat atau status cucian diperbarui."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {displayed.map((trx) => {
                const currentIdx = LAUNDRY_STATUS_ORDER.indexOf(trx.statusLaundry);
                const nextStage =
                  currentIdx < LAUNDRY_STATUS_ORDER.length - 1
                    ? LAUNDRY_STATUS_ORDER[currentIdx + 1]
                    : null;
                return (
                  <div
                    key={trx.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-bold text-[#0B1F4B]">
                          {trx.nomorTransaksi}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{formatWeight(trx.beratKg)} kg</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateTimeID(trx.tanggalMasuk)}</span>
                      </div>
                      <p className="text-base font-bold text-[#0B1F4B]">
                        {trx.namaSiswa}{' '}
                        <span className="text-sm font-normal text-slate-500">({trx.kelas})</span>
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <StatusText status={trx.statusLaundry} />
                        {trx.catatan && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-xs text-slate-500">{trx.catatan}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {trx.statusLaundry === 'SIAP_DIAMBIL' && (
                        <button
                          type="button"
                          onClick={() => onOpenWhatsApp(trx, 'SIAP_DIAMBIL')}
                          className="h-9 px-3 text-xs font-semibold text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-50 flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Kabari Siap Diambil
                        </button>
                      )}
                      {nextStage && (
                        <button
                          type="button"
                          onClick={() => openUpdate(trx, nextStage)}
                          className="h-9 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                        >
                          {LAUNDRY_STATUS_LABEL[nextStage]}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openUpdate(trx)}
                        className="h-9 px-3 text-xs font-semibold text-[#0B1F4B] border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                      >
                        Ubah Status
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      )}

      <Modal
        open={Boolean(targetTrx)}
        title="Perbarui Status Cucian"
        subtitle={
          targetTrx ? `${targetTrx.nomorTransaksi} · ${targetTrx.namaSiswa} (${targetTrx.kelas})` : ''
        }
        onClose={() => setTargetTrx(null)}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Pilih Status Baru
            </label>
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value as LaundryStatus)}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {LAUNDRY_STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {LAUNDRY_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Catatan Proses (Opsional)
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Mis. sudah dilipat rapi di rak kelas 3..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg resize-none"
            />
          </div>
          {nextStatus === 'SIAP_DIAMBIL' && (
            <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              Setelah disimpan, jendela WhatsApp Click to Chat akan dibuka agar Anda dapat langsung
              mengabari orang tua.
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTargetTrx(null)}
              className="h-9 px-4 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveStatus}
              className="h-9 px-4 text-sm font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8]"
            >
              {saving ? 'Menyimpan...' : 'Simpan Status'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

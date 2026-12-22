import { useState } from 'react';
import { CheckCircle2, MessageSquare } from 'lucide-react';
import { api, ApiError, type EnrichedTransaction } from '../../lib/api.ts';
import { formatDateTimeID, NOTIFICATION_TYPE_LABEL } from '../../shared/constants.ts';
import type { NotificationRecord, NotificationType } from '../../shared/types.ts';
import { EmptyState, PageHeader, Panel } from '../../components/UI.tsx';

interface WhatsAppHistoryViewProps {
  transactions: EnrichedTransaction[];
  notifications: NotificationRecord[];
  onRefresh: () => Promise<void>;
  onOpenWhatsApp: (trx: EnrichedTransaction, type: NotificationType) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function WhatsAppHistoryView({
  transactions,
  notifications,
  onRefresh,
  onOpenWhatsApp,
  onToast,
}: WhatsAppHistoryViewProps) {
  const [tab, setTab] = useState<'KIRIM' | 'RIWAYAT'>('KIRIM');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const handleMarkSent = async (n: NotificationRecord) => {
    setUpdatingId(n.id);
    try {
      await api.adminUpdateNotificationStatus(n.id, 'DITANDAI_TERKIRIM_ADMIN');
      onToast('Notifikasi ditandai telah dikirim oleh admin.', 'success');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Gagal memperbarui status.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Notifikasi WhatsApp"
        description="Menggunakan tautan resmi WhatsApp Click to Chat (https://wa.me/) tanpa API berbayar atau pengiriman otomatis."
      />

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('KIRIM')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'KIRIM' ? 'bg-white text-[#0B1F4B] shadow-xs' : 'text-slate-600'
          }`}
        >
          Siapkan Pesan Transaksi ({transactions.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('RIWAYAT')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'RIWAYAT' ? 'bg-white text-[#0B1F4B] shadow-xs' : 'text-slate-600'
          }`}
        >
          Riwayat Notifikasi ({notifications.length})
        </button>
      </div>

      <Panel className="overflow-hidden">
        {tab === 'KIRIM' ? (
          transactions.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="w-6 h-6" />}
              title="Belum ada transaksi untuk dikirimi notifikasi"
              description="Catat transaksi cucian terlebih dahulu untuk menyiapkan pesan WhatsApp ke orang tua siswa."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3">No. Transaksi</th>
                    <th className="px-4 py-3">Siswa</th>
                    <th className="px-4 py-3">No. WA Ortu</th>
                    <th className="px-5 py-3 text-right">Pilih Jenis Pesan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-[#0B1F4B]">
                        {t.nomorTransaksi}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0B1F4B]">{t.namaSiswa}</p>
                        <p className="text-xs text-slate-500">{t.kelas}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {t.noWaOrtu || '-'}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenWhatsApp(t, 'CUCIAN_MASUK')}
                            className="h-8 px-2.5 text-xs font-semibold text-[#2563EB] border border-blue-200 rounded-md hover:bg-blue-50 whitespace-nowrap"
                          >
                            Masuk
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenWhatsApp(t, 'SIAP_DIAMBIL')}
                            className="h-8 px-2.5 text-xs font-semibold text-emerald-700 border border-emerald-200 rounded-md hover:bg-emerald-50 whitespace-nowrap"
                          >
                            Siap Diambil
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenWhatsApp(t, 'PEMBAYARAN')}
                            className="h-8 px-2.5 text-xs font-semibold text-[#0B1F4B] border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                          >
                            Lunas
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : notifications.length === 0 ? (
          <EmptyState
            title="Belum ada riwayat notifikasi"
            description="Setiap pesan WhatsApp yang disiapkan admin akan tercatat di sini secara jujur tanpa klaim pengiriman otomatis."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Tanggal Dibuat</th>
                  <th className="px-4 py-3">Siswa &amp; Tujuan</th>
                  <th className="px-4 py-3">Jenis Pesan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {notifications.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTimeID(n.tanggalDibuat)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0B1F4B]">{n.namaSiswa}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {n.nomorTujuan} · {n.nomorTransaksi}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">
                      {NOTIFICATION_TYPE_LABEL[n.jenisPesan]}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {n.status === 'DITANDAI_TERKIRIM_ADMIN' ? (
                        <span className="font-semibold text-emerald-700">
                          Ditandai telah dikirim oleh admin
                        </span>
                      ) : (
                        <span className="font-semibold text-amber-700">
                          Disiapkan oleh admin
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {n.status !== 'DITANDAI_TERKIRIM_ADMIN' ? (
                        <button
                          type="button"
                          disabled={updatingId === n.id}
                          onClick={() => handleMarkSent(n)}
                          className="h-8 px-3 text-xs font-semibold text-[#0B1F4B] border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Tandai Terkirim
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400 font-mono">
                          {formatDateTimeID(n.tanggalDitandaiKirim)}
                        </span>
                      )}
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

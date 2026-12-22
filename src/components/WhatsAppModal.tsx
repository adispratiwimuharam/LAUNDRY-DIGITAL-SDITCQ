import { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, MessageSquare } from 'lucide-react';
import { api, ApiError, type EnrichedTransaction } from '../lib/api.ts';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  NOTIFICATION_TYPE_LABEL,
} from '../shared/constants.ts';
import type { NotificationType } from '../shared/types.ts';
import { InlineAlert, Modal } from './UI.tsx';

interface WhatsAppModalProps {
  transaction: EnrichedTransaction | null;
  defaultType?: NotificationType;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const TYPES: NotificationType[] = ['CUCIAN_MASUK', 'SIAP_DIAMBIL', 'PEMBAYARAN'];

export function WhatsAppModal({
  transaction,
  defaultType = 'CUCIAN_MASUK',
  onClose,
  onSaved,
}: WhatsAppModalProps) {
  const [selectedType, setSelectedType] = useState<NotificationType>(defaultType);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [preparedRecordId, setPreparedRecordId] = useState<string | null>(null);
  const [markedSent, setMarkedSent] = useState(false);

  const preview = useMemo(() => {
    if (!transaction) return { message: '', wa: { valid: false, url: '', phone: '', error: '' } };
    const message = buildWhatsAppMessage(selectedType, transaction);
    const wa = buildWhatsAppUrl(transaction.noWaOrtu, message);
    return { message, wa };
  }, [transaction, selectedType]);

  if (!transaction) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(preview.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Gagal menyalin pesan otomatis. Silakan blok teks pesan lalu salin manual.');
    }
  };

  const handleRecordPrepared = async () => {
    setError('');
    setSaving(true);
    try {
      const res = await api.adminCreateNotification({
        transaksiId: transaction.id,
        jenisPesan: selectedType,
        tandaiTerkirim: false,
      });
      setPreparedRecordId(res.record.id);
      setMarkedSent(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mencatat riwayat notifikasi.');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkSent = async () => {
    setError('');
    setSaving(true);
    try {
      if (preparedRecordId) {
        await api.adminUpdateNotificationStatus(preparedRecordId, 'DITANDAI_TERKIRIM_ADMIN');
      } else {
        await api.adminCreateNotification({
          transaksiId: transaction.id,
          jenisPesan: selectedType,
          tandaiTerkirim: true,
        });
      }
      setMarkedSent(true);
      onSaved('Riwayat notifikasi ditandai telah dikirim oleh admin.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menandai status notifikasi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(transaction)}
      title="Kirim Notifikasi WhatsApp"
      subtitle={`${transaction.nomorTransaksi} · ${transaction.namaSiswa} (${transaction.kelas})`}
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setSelectedType(t);
                setPreparedRecordId(null);
                setMarkedSent(false);
                setError('');
              }}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                selectedType === t
                  ? 'bg-white text-[#0B1F4B] shadow-xs'
                  : 'text-slate-600 hover:text-[#0B1F4B]'
              }`}
            >
              {NOTIFICATION_TYPE_LABEL[t]}
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <span>
            Nomor tujuan (format 62):{' '}
            <strong className="font-mono text-[#0B1F4B]">
              {preview.wa.valid ? preview.wa.phone : transaction.noWaOrtu || 'Belum diisi'}
            </strong>
          </span>
          <span className="text-slate-500">WhatsApp Click to Chat (https://wa.me)</span>
        </div>

        {!preview.wa.valid && (
          <InlineAlert
            type="error"
            message={preview.wa.error || 'Nomor WhatsApp orang tua tidak valid.'}
          />
        )}
        {error && <InlineAlert type="error" message={error} onClose={() => setError('')} />}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Pratinjau Pesan Otomatis
          </label>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800 bg-[#F5F7FB] border border-slate-200 rounded-lg p-4">
            {preview.message}
          </pre>
        </div>

        <div className="text-xs text-slate-500 leading-relaxed bg-blue-50/70 border border-blue-100 rounded-lg px-3.5 py-2.5">
          Tautan resmi WhatsApp akan membuka aplikasi dengan pesan terisi otomatis. Admin tetap
          wajib menekan tombol <strong>Kirim</strong> di WhatsApp secara manual.
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          {preview.wa.valid ? (
            <a
              href={preview.wa.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleRecordPrepared}
              className="flex-1 min-w-[200px] h-11 px-4 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <MessageSquare className="w-4 h-4" />
              Buka WhatsApp
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="flex-1 min-w-[200px] h-11 px-4 text-sm font-semibold text-slate-400 bg-slate-100 rounded-lg cursor-not-allowed flex items-center justify-center gap-2"
            >
              <MessageSquare className="w-4 h-4" />
              Nomor WA Belum Valid
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="h-11 px-4 text-sm font-semibold text-[#0B1F4B] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Disalin' : 'Salin Pesan'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-200">
          <div className="text-xs text-slate-500">
            {markedSent
              ? 'Status tercatat: ditandai telah dikirim oleh admin.'
              : preparedRecordId
              ? 'Status tercatat: disiapkan oleh admin.'
              : 'Klik "Tandai Telah Dikirim" setelah menekan kirim di WhatsApp.'}
          </div>
          <button
            type="button"
            disabled={saving || markedSent || !preview.wa.valid}
            onClick={handleMarkSent}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1F4B] hover:bg-[#132D69] rounded-lg disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {markedSent ? 'Sudah Ditandai' : 'Tandai Telah Dikirim'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

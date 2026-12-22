import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import {
  formatDateTimeID,
  formatRupiah,
  formatWeight,
  LAUNDRY_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from '../shared/constants.ts';
import type { LaundryTransaction, SystemSettings } from '../shared/types.ts';
import { BrandMark } from './BrandMark.tsx';

export type PrintPaperMode = 'a4' | 'thermal80' | 'thermal58';

interface ReceiptModalProps {
  transaction: LaundryTransaction | null;
  settings: SystemSettings;
  onClose: () => void;
}

export function ReceiptModal({ transaction, settings, onClose }: ReceiptModalProps) {
  const [paperMode, setPaperMode] = useState<PrintPaperMode>('thermal80');

  if (!transaction) return null;

  const handlePrint = () => {
    document.documentElement.setAttribute('data-print-mode', paperMode);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const isThermal = paperMode === 'thermal80' || paperMode === 'thermal58';

  return (
    <div className="fixed inset-0 z-50 bg-[#06122C]/55 flex flex-col items-center justify-center p-4 overflow-y-auto">
      {/* Toolbar (hidden during print) */}
      <div className="no-print w-full max-w-3xl bg-white border border-slate-200 rounded-xl px-5 py-3.5 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-bold text-[#0B1F4B]">Format Cetak Nota:</span>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'a4', label: 'Kertas A4' },
                { id: 'thermal80', label: 'Thermal 80 mm' },
                { id: 'thermal58', label: 'Thermal 58 mm' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPaperMode(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  paperMode === opt.id
                    ? 'bg-white text-[#0B1F4B] shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F4B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Nota
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
            aria-label="Tutup pratinjau nota"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Receipt Preview & Print Target */}
      <div className="print-only-container w-full flex justify-center">
        <article
          className={`print-paper bg-white border border-slate-300 rounded-lg text-slate-900 ${
            paperMode === 'a4'
              ? 'w-full max-w-[680px] p-10 text-sm'
              : paperMode === 'thermal80'
              ? 'w-[302px] p-4 text-xs font-mono'
              : 'w-[220px] p-3 text-[11px] font-mono'
          }`}
        >
          {/* Header */}
          <div
            className={`flex ${
              isThermal
                ? 'flex-col items-center text-center pb-3 border-b border-dashed border-slate-400'
                : 'items-center justify-between pb-5 border-b-2 border-[#0B1F4B]'
            }`}
          >
            <div className={`flex ${isThermal ? 'flex-col items-center gap-1.5' : 'items-center gap-4'}`}>
              <BrandMark size={isThermal ? 'md' : 'lg'} />
              <div>
                <h1
                  className={`font-bold text-[#0B1F4B] ${
                    isThermal ? 'text-sm leading-tight' : 'text-xl'
                  }`}
                >
                  {settings.namaLayananLaundry}
                </h1>
                <p className="text-[11px] text-slate-600 mt-0.5">{settings.alamatSekolah}</p>
                {settings.nomorTeleponSekolah && (
                  <p className="text-[11px] text-slate-600">Telp: {settings.nomorTeleponSekolah}</p>
                )}
              </div>
            </div>
            {!isThermal && (
              <div className="text-right">
                <p className="text-xs font-semibold text-slate-500">NOTA TRANSAKSI LAUNDRY</p>
                <p className="text-base font-bold font-mono text-[#0B1F4B] mt-0.5">
                  {transaction.nomorTransaksi}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {formatDateTimeID(transaction.tanggalMasuk)}
                </p>
              </div>
            )}
          </div>

          {isThermal && (
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1">
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">No:</span>
                <span className="font-bold text-right">{transaction.nomorTransaksi}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Tgl:</span>
                <span className="text-right">{formatDateTimeID(transaction.tanggalMasuk)}</span>
              </div>
            </div>
          )}

          {/* Student Info */}
          <div
            className={`${
              isThermal
                ? 'py-2.5 border-b border-dashed border-slate-400 space-y-1'
                : 'grid grid-cols-2 gap-4 py-5 border-b border-slate-200'
            }`}
          >
            {isThermal ? (
              <>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">Nama:</span>
                  <span className="font-bold text-right">{transaction.namaSiswa}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">NIS:</span>
                  <span className="text-right">{transaction.nis}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">Kelas:</span>
                  <span className="text-right">{transaction.kelas}</span>
                </div>
              </>
            ) : (
              <>
                <div>
                  <p className="text-xs text-slate-500">Data Siswa</p>
                  <p className="text-base font-bold text-[#0B1F4B] mt-0.5">
                    {transaction.namaSiswa}
                  </p>
                  <p className="text-xs text-slate-600 font-mono mt-0.5">
                    NIS: {transaction.nis}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{transaction.kelas}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Status Layanan</p>
                  <p className="text-sm font-bold text-[#0B1F4B] mt-0.5">
                    {LAUNDRY_STATUS_LABEL[transaction.statusLaundry]}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    Pembayaran:{' '}
                    <strong>{PAYMENT_STATUS_LABEL[transaction.statusPembayaran]}</strong>
                  </p>
                  {transaction.metodePembayaran && (
                    <p className="text-xs text-slate-600 mt-0.5">
                      Metode: {PAYMENT_METHOD_LABEL[transaction.metodePembayaran]}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Line Item */}
          {isThermal ? (
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1.5">
              <p className="font-bold">{transaction.layanan}</p>
              <div className="flex justify-between gap-2 tabular-nums">
                <span>
                  {formatWeight(transaction.beratKg)} kg x {formatRupiah(transaction.tarifPerKg)}
                </span>
                <span className="font-bold">{formatRupiah(transaction.totalBiaya)}</span>
              </div>
              {transaction.catatan && (
                <p className="text-[10px] text-slate-600 pt-1">Catatan: {transaction.catatan}</p>
              )}
            </div>
          ) : (
            <div className="py-5">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-300 text-left text-xs text-slate-500">
                    <th className="py-2 font-semibold">Jenis Layanan</th>
                    <th className="py-2 text-right font-semibold">Berat</th>
                    <th className="py-2 text-right font-semibold">Tarif / kg</th>
                    <th className="py-2 text-right font-semibold">Total Biaya</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-200 tabular-nums">
                    <td className="py-3 font-medium">
                      {transaction.layanan}
                      {transaction.catatan && (
                        <p className="text-xs text-slate-500 mt-0.5">
                          Catatan: {transaction.catatan}
                        </p>
                      )}
                    </td>
                    <td className="py-3 text-right font-mono">
                      {formatWeight(transaction.beratKg)} kg
                    </td>
                    <td className="py-3 text-right font-mono">
                      {formatRupiah(transaction.tarifPerKg)}
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-[#0B1F4B]">
                      {formatRupiah(transaction.totalBiaya)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Totals */}
          <div
            className={`${
              isThermal
                ? 'py-2.5 border-b border-dashed border-slate-400 space-y-1'
                : 'flex justify-end pb-6 border-b border-slate-200'
            }`}
          >
            <div className={isThermal ? 'space-y-1' : 'w-64 space-y-1.5'}>
              <div className="flex justify-between font-bold text-[#0B1F4B] tabular-nums">
                <span>TOTAL BAYAR</span>
                <span className={isThermal ? 'text-sm' : 'text-lg font-mono'}>
                  {formatRupiah(transaction.totalBiaya)}
                </span>
              </div>
              {isThermal && (
                <>
                  <div className="flex justify-between text-[11px]">
                    <span>Pembayaran:</span>
                    <span className="font-bold">
                      {PAYMENT_STATUS_LABEL[transaction.statusPembayaran]}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span>Status:</span>
                    <span>{LAUNDRY_STATUS_LABEL[transaction.statusLaundry]}</span>
                  </div>
                  {transaction.metodePembayaran && (
                    <div className="flex justify-between text-[11px]">
                      <span>Metode:</span>
                      <span>{PAYMENT_METHOD_LABEL[transaction.metodePembayaran]}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Signature & Footer */}
          <div
            className={`${
              isThermal ? 'pt-3 text-center space-y-2' : 'pt-6 flex items-end justify-between'
            }`}
          >
            <div className={isThermal ? 'text-[10px] text-slate-600' : 'max-w-sm text-xs text-slate-600'}>
              <p>{settings.footerNota}</p>
              {isThermal && (
                <p className="mt-2">
                  Petugas: <strong className="text-slate-900">{transaction.namaAdmin}</strong>
                </p>
              )}
            </div>
            {!isThermal && (
              <div className="text-center min-w-[180px]">
                <p className="text-xs text-slate-500">Petugas Laundry</p>
                <div className="h-14 border-b border-slate-400 my-2" />
                <p className="text-sm font-semibold text-[#0B1F4B]">{transaction.namaAdmin}</p>
              </div>
            )}
          </div>
        </article>
      </div>
    </div>
  );
}

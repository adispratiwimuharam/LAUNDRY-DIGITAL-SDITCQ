import { useMemo, useState } from 'react';
import { Printer, Search } from 'lucide-react';
import type { EnrichedTransaction } from '../../lib/api.ts';
import {
  formatDateTimeID,
  formatRupiah,
  formatWeight,
} from '../../shared/constants.ts';
import {
  EmptyState,
  PageHeader,
  Panel,
  PaymentText,
  StatusText,
} from '../../components/UI.tsx';

interface PrintReceiptsViewProps {
  transactions: EnrichedTransaction[];
  onOpenReceipt: (trx: EnrichedTransaction) => void;
}

export function PrintReceiptsView({ transactions, onOpenReceipt }: PrintReceiptsViewProps) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter(
      (t) =>
        t.nomorTransaksi.toLowerCase().includes(q) ||
        t.namaSiswa.toLowerCase().includes(q) ||
        t.nis.toLowerCase().includes(q) ||
        t.kelas.toLowerCase().includes(q)
    );
  }, [transactions, search]);

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Cetak Nota Laundry"
        description="Pilih transaksi untuk dicetak dalam format Kertas A4, Thermal 80 mm, atau Thermal 58 mm."
      />

      <Panel className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor transaksi, nama, NIS, atau kelas..."
              className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        {transactions.length === 0 ? (
          <EmptyState
            icon={<Printer className="w-6 h-6" />}
            title="Belum ada transaksi untuk dicetak"
            description="Buat transaksi baru agar nota resmi siap dicetak di kertas A4 maupun printer thermal."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">No. Transaksi</th>
                  <th className="px-4 py-3">Siswa &amp; Kelas</th>
                  <th className="px-4 py-3 text-right">Berat</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pembayaran</th>
                  <th className="px-5 py-3 text-right">Cetak</th>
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
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      {formatRupiah(t.totalBiaya)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={t.statusLaundry} />
                    </td>
                    <td className="px-4 py-3">
                      <PaymentText status={t.statusPembayaran} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(t)}
                        className="h-9 px-3.5 text-xs font-semibold text-white bg-[#0B1F4B] hover:bg-[#132D69] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Buka Nota
                      </button>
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

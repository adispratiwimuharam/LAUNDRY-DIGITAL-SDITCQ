import { useState, type FormEvent } from 'react';
import { Edit3 } from 'lucide-react';
import { api, ApiError, type EnrichedClass } from '../../lib/api.ts';
import { Modal, PageHeader, Panel, SkeletonRows } from '../../components/UI.tsx';

interface ClassesViewProps {
  classes: EnrichedClass[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  onFilterStudentsByClass: (className: string) => void;
}

export function ClassesView({
  classes,
  loading,
  onRefresh,
  onToast,
  onFilterStudentsByClass,
}: ClassesViewProps) {
  const [editing, setEditing] = useState<EnrichedClass | null>(null);
  const [waliKelas, setWaliKelas] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await api.adminUpdateClass(editing.id, waliKelas);
      onToast(`Wali kelas ${editing.namaKelas} diperbarui.`, 'success');
      setEditing(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Gagal memperbarui kelas.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Data 13 Kelas"
        description="Daftar resmi seluruh kelas SDIT Cahaya Qurani beserta jumlah siswa dan transaksi."
      />

      {loading ? (
        <Panel className="p-6">
          <SkeletonRows rows={6} />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {classes.map((cls) => (
            <Panel key={cls.id} className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      Tingkat {cls.tingkat} · {cls.id}
                    </p>
                    <h3 className="mt-1 text-lg font-bold text-[#0B1F4B]">{cls.namaKelas}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(cls);
                      setWaliKelas(cls.waliKelas || '');
                    }}
                    className="h-8 w-8 flex items-center justify-center rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50"
                    title="Atur wali kelas"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Wali kelas:{' '}
                  <strong className="text-slate-700">{cls.waliKelas || 'Belum ditentukan'}</strong>
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs">
                  <div>
                    <p className="text-slate-500">Siswa</p>
                    <p className="font-mono font-bold text-base text-[#0B1F4B] tabular-nums">
                      {cls.jumlahSiswa}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Akun Aktif</p>
                    <p className="font-mono font-bold text-base text-emerald-700 tabular-nums">
                      {cls.akunAktif}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Transaksi</p>
                    <p className="font-mono font-bold text-base text-[#2563EB] tabular-nums">
                      {cls.jumlahTransaksi}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onFilterStudentsByClass(cls.namaKelas)}
                  className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                >
                  Lihat siswa
                </button>
              </div>
            </Panel>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        title={`Atur Wali Kelas — ${editing?.namaKelas || ''}`}
        onClose={() => setEditing(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Wali Kelas
            </label>
            <input
              type="text"
              value={waliKelas}
              onChange={(e) => setWaliKelas(e.target.value)}
              placeholder="Mis. Ustadzah Fatimah"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="h-9 px-4 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 text-sm font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8]"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

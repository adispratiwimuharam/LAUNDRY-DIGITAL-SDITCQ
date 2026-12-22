import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  Edit3,
  KeyRound,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { api, ApiError, type EnrichedClass } from '../../lib/api.ts';
import { downloadStudentTemplateExcel, parseStudentsFile } from '../../lib/excel.ts';
import { STUDENT_ACCOUNT_LABEL } from '../../shared/constants.ts';
import type { PublicStudentDTO } from '../../shared/types.ts';
import {
  ConfirmDialog,
  EmptyState,
  InlineAlert,
  Modal,
  PageHeader,
  Panel,
  SkeletonRows,
} from '../../components/UI.tsx';

interface StudentsViewProps {
  students: PublicStudentDTO[];
  classes: EnrichedClass[];
  loading: boolean;
  initialClassFilter?: string;
  onRefresh: () => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function StudentsView({
  students,
  classes,
  loading,
  initialClassFilter,
  onRefresh,
  onToast,
}: StudentsViewProps) {
  const [search, setSearch] = useState('');
  const [filterKelas, setFilterKelas] = useState(initialClassFilter || 'SEMUA');

  useEffect(() => {
    if (initialClassFilter) {
      setFilterKelas(initialClassFilter);
    }
  }, [initialClassFilter]);

  // Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PublicStudentDTO | null>(null);
  const [nis, setNis] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('');
  const [kelas, setKelas] = useState(classes[0]?.namaKelas || 'Kelas 1 Al-Fatih');
  const [noWaOrtu, setNoWaOrtu] = useState('');
  const [kodeVerifikasi, setKodeVerifikasi] = useState('');
  const [statusAkun, setStatusAkun] = useState<'BELUM_AKTIF' | 'AKTIF' | 'NONAKTIF'>('BELUM_AKTIF');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<PublicStudentDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Import Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    added: number;
    skipped: number;
    errors: string[];
  } | null>(null);
  const [importError, setImportError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (filterKelas !== 'SEMUA' && s.kelas !== filterKelas) return false;
      if (q) {
        return (
          s.nis.toLowerCase().includes(q) ||
          s.namaLengkap.toLowerCase().includes(q) ||
          s.kelas.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [students, search, filterKelas]);

  const openCreate = () => {
    setEditing(null);
    setNis('');
    setNamaLengkap('');
    setKelas(classes[0]?.namaKelas || 'Kelas 1 Al-Fatih');
    setNoWaOrtu('');
    setKodeVerifikasi('');
    setStatusAkun('BELUM_AKTIF');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (s: PublicStudentDTO) => {
    setEditing(s);
    setNis(s.nis);
    setNamaLengkap(s.namaLengkap);
    setKelas(s.kelas);
    setNoWaOrtu(s.noWaOrtu);
    setKodeVerifikasi(s.kodeVerifikasi);
    setStatusAkun(s.statusAkun);
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editing) {
        await api.adminUpdateStudent(editing.id, {
          nis,
          namaLengkap,
          kelas,
          noWaOrtu,
          kodeVerifikasi,
          statusAkun,
        });
        onToast('Data siswa berhasil diperbarui.', 'success');
      } else {
        await api.adminCreateStudent({
          nis,
          namaLengkap,
          kelas,
          noWaOrtu,
          kodeVerifikasi: kodeVerifikasi || undefined,
        });
        onToast('Siswa baru berhasil ditambahkan.', 'success');
      }
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPin = async (s: PublicStudentDTO) => {
    try {
      await api.adminUpdateStudent(s.id, { resetPin: true });
      onToast(`PIN akun ${s.namaLengkap} telah direset. Kode verifikasi baru dibuat.`, 'info');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Gagal mereset PIN.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.adminDeleteStudent(deleteTarget.id);
      onToast(`Siswa ${deleteTarget.namaLengkap} berhasil dihapus.`, 'success');
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Gagal menghapus siswa.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    setImportSummary(null);
    setImporting(true);
    try {
      const rows = await parseStudentsFile(file);
      if (rows.length === 0) {
        setImportError('Tidak ditemukan baris data siswa pada file tersebut.');
        return;
      }
      const res = await api.adminImportStudents(rows);
      setImportSummary(res);
      await onRefresh();
      onToast(`${res.added} siswa berhasil diimpor.`, 'success');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal membaca file Excel/CSV.');
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Data Siswa"
        description={`Total ${students.length} siswa terdaftar di 13 kelas SDIT Cahaya Qurani.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setImportSummary(null);
                setImportError('');
                setImportOpen(true);
              }}
              className="h-10 px-4 text-sm font-semibold text-[#0B1F4B] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              Impor Excel/CSV
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="h-10 px-4 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Tambah Siswa
            </button>
          </>
        }
      />

      <Panel className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa atau NIS..."
              className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <select
            value={filterKelas}
            onChange={(e) => setFilterKelas(e.target.value)}
            className="h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white sm:w-64"
          >
            <option value="SEMUA">Semua Kelas (13)</option>
            {classes.map((c) => (
              <option key={c.id} value={c.namaKelas}>
                {c.namaKelas} ({c.jumlahSiswa})
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="px-5">
            <SkeletonRows rows={5} />
          </div>
        ) : students.length === 0 ? (
          <EmptyState
            icon={<Users className="w-6 h-6" />}
            title="Belum ada data siswa"
            description="Tambahkan siswa satu per satu atau unggah file Excel/CSV menggunakan template sekolah."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={downloadStudentTemplateExcel}
                  className="h-9 px-4 text-xs font-semibold text-[#0B1F4B] border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh Template Excel
                </button>
                <button
                  type="button"
                  onClick={openCreate}
                  className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8]"
                >
                  Tambah Siswa Pertama
                </button>
              </div>
            }
          />
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Tidak ditemukan siswa dengan pencarian atau filter kelas tersebut.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">NIS</th>
                  <th className="px-4 py-3">Nama Lengkap</th>
                  <th className="px-4 py-3">Kelas</th>
                  <th className="px-4 py-3">No. WA Orang Tua</th>
                  <th className="px-4 py-3">Kode Verifikasi</th>
                  <th className="px-4 py-3">Status Akun</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-[#0B1F4B] tabular-nums">
                      {s.nis}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#0B1F4B]">{s.namaLengkap}</td>
                    <td className="px-4 py-3 text-slate-600">{s.kelas}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                      {s.noWaOrtu}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#2563EB] font-semibold">
                      {s.kodeVerifikasi || '-'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold ${
                          s.statusAkun === 'AKTIF'
                            ? 'text-emerald-700'
                            : s.statusAkun === 'NONAKTIF'
                            ? 'text-red-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {STUDENT_ACCOUNT_LABEL[s.statusAkun]}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="h-8 w-8 flex items-center justify-center rounded-md text-slate-600 hover:text-[#2563EB] hover:bg-blue-50"
                          title="Edit siswa"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {s.statusAkun === 'AKTIF' && (
                          <button
                            type="button"
                            onClick={() => handleResetPin(s)}
                            className="h-8 w-8 flex items-center justify-center rounded-md text-slate-600 hover:text-amber-700 hover:bg-amber-50"
                            title="Reset PIN akun siswa"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          className="h-8 w-8 flex items-center justify-center rounded-md text-slate-600 hover:text-red-600 hover:bg-red-50"
                          title="Hapus siswa"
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

      {/* Add/Edit Student Modal */}
      <Modal
        open={formOpen}
        title={editing ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
        subtitle="Pastikan NIS unik dan nomor WhatsApp orang tua aktif."
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <InlineAlert type="error" message={formError} />}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">NIS</label>
              <input
                type="text"
                required
                value={nis}
                onChange={(e) => setNis(e.target.value)}
                placeholder="Contoh: 2026001"
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kelas</label>
              <select
                value={kelas}
                onChange={(e) => setKelas(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.namaKelas}>
                    {c.namaKelas}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Lengkap Siswa
            </label>
            <input
              type="text"
              required
              value={namaLengkap}
              onChange={(e) => setNamaLengkap(e.target.value)}
              placeholder="Nama lengkap sesuai data sekolah"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nomor WhatsApp Orang Tua
              </label>
              <input
                type="tel"
                required
                value={noWaOrtu}
                onChange={(e) => setNoWaOrtu(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kode Verifikasi (Opsional)
              </label>
              <input
                type="text"
                value={kodeVerifikasi}
                onChange={(e) => setKodeVerifikasi(e.target.value.toUpperCase())}
                placeholder="Otomatis jika kosong"
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>
          {editing && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Status Akun Siswa
              </label>
              <select
                value={statusAkun}
                onChange={(e) =>
                  setStatusAkun(e.target.value as 'BELUM_AKTIF' | 'AKTIF' | 'NONAKTIF')
                }
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="BELUM_AKTIF">Belum aktif</option>
                <option value="AKTIF">Aktif</option>
                <option value="NONAKTIF">Nonaktif</option>
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="h-10 px-4 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Siswa'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Import Modal */}
      <Modal
        open={importOpen}
        title="Impor Data Siswa (Excel / CSV)"
        subtitle="Gunakan kolom: NIS, Nama Lengkap, Kelas, No WA Ortu, Kode Verifikasi (opsional)."
        onClose={() => setImportOpen(false)}
      >
        <div className="space-y-4">
          <div className="p-4 bg-[#F5F7FB] border border-slate-200 rounded-lg text-xs text-slate-600 space-y-2">
            <p className="font-semibold text-[#0B1F4B]">Petunjuk Impor:</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>Format didukung: .xlsx, .xls, dan .csv.</li>
              <li>Nama kelas harus sesuai dengan salah satu dari 13 kelas resmi sekolah.</li>
              <li>NIS ganda otomatis dilewati agar data tidak terduplikasi.</li>
            </ul>
            <button
              type="button"
              onClick={downloadStudentTemplateExcel}
              className="mt-2 inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:underline"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Template Excel (.xlsx)
            </button>
          </div>

          {importError && <InlineAlert type="error" message={importError} />}
          {importSummary && (
            <div className="space-y-2">
              <InlineAlert
                type="success"
                message={`Selesai: ${importSummary.added} siswa ditambahkan, ${importSummary.skipped} baris dilewati.`}
              />
              {importSummary.errors.length > 0 && (
                <div className="max-h-36 overflow-y-auto bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600 space-y-1">
                  {importSummary.errors.map((errText, i) => (
                    <p key={i}>{errText}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportFile}
              disabled={importing}
              className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#0B1F4B] file:text-white hover:file:bg-[#132D69] cursor-pointer"
            />
            {importing && <p className="mt-2 text-xs text-slate-500">Memproses file siswa...</p>}
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="h-9 px-4 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Tutup
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Data Siswa"
        message={`Apakah Anda yakin ingin menghapus ${deleteTarget?.namaLengkap} (NIS ${deleteTarget?.nis})? Tindakan ini tidak dapat dibatalkan.`}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

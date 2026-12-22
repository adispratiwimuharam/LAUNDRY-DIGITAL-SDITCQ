import * as XLSX from 'xlsx';

export interface ParsedStudentRow {
  nis: string;
  namaLengkap: string;
  kelas: string;
  noWaOrtu: string;
  kodeVerifikasi?: string;
}

function normalizeHeader(h: string): string {
  return String(h || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export async function parseStudentsFile(file: File): Promise<ParsedStudentRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('File Excel/CSV tidak memiliki sheet data.');
  }
  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  return rawRows
    .map((row) => {
      const normalized: Record<string, string> = {};
      Object.entries(row).forEach(([k, v]) => {
        normalized[normalizeHeader(k)] = String(v ?? '').trim();
      });

      const nis =
        normalized.nis ||
        normalized.nomorinduk ||
        normalized.nomorinduksiswa ||
        normalized.nisn ||
        normalized.id ||
        '';
      const namaLengkap =
        normalized.namalengkap ||
        normalized.nama ||
        normalized.namasiswa ||
        normalized.namamurid ||
        normalized.siswa ||
        normalized.murid ||
        '';
      const kelas =
        normalized.kelas ||
        normalized.namakelas ||
        normalized.kelassiswa ||
        normalized.rombel ||
        '';
      const noWaOrtu =
        normalized.nowaortu ||
        normalized.nowa ||
        normalized.whatsapp ||
        normalized.nowhatsapp ||
        normalized.nowhatsapporangtua ||
        normalized.nowhatsapportu ||
        normalized.nomorwa ||
        normalized.nomorwhatsapp ||
        normalized.hportu ||
        normalized.nohp ||
        normalized.nohportu ||
        normalized.telportu ||
        normalized.telepon ||
        '';
      const kodeVerifikasi =
        normalized.kodeverifikasi ||
        normalized.kode ||
        normalized.kodesekolah ||
        '';

      return {
        nis,
        namaLengkap,
        kelas,
        noWaOrtu,
        kodeVerifikasi: kodeVerifikasi || undefined,
      };
    })
    .filter((r) => r.nis || r.namaLengkap);
}

export function downloadStudentTemplateExcel(): void {
  const rows = [
    {
      NIS: '2026001',
      'Nama Lengkap': 'Contoh Nama Siswa',
      Kelas: 'Kelas 1 Al-Fatih',
      'No WA Ortu': '081234567890',
      'Kode Verifikasi': 'CQ2026',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{ wch: 14 }, { wch: 28 }, { wch: 22 }, { wch: 18 }, { wch: 16 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Siswa');
  XLSX.writeFile(wb, 'Template_Impor_Siswa_SDIT_Cahaya_Qurani.xlsx');
}

export function exportRowsToExcel(
  filename: string,
  sheetName: string,
  rows: Array<Record<string, string | number>>
): void {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(wb, safeName);
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

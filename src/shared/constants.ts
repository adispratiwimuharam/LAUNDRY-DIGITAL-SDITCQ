import type {
  LaundryStatus,
  LaundryTransaction,
  NotificationType,
  PaymentMethod,
  PaymentStatus,
  SchoolClass,
  StudentAccountStatus,
  SystemSettings,
} from './types.ts';

export const DEFAULT_CLASSES: SchoolClass[] = [
  { id: 'KLS-01', namaKelas: 'Kelas 1 Al-Fatih', tingkat: 1, waliKelas: '', urutan: 1 },
  { id: 'KLS-02', namaKelas: 'Kelas 1 An-Nur', tingkat: 1, waliKelas: '', urutan: 2 },
  { id: 'KLS-03', namaKelas: 'Kelas 2 Al-Falah', tingkat: 2, waliKelas: '', urutan: 3 },
  { id: 'KLS-04', namaKelas: 'Kelas 2 Ar-Rahman', tingkat: 2, waliKelas: '', urutan: 4 },
  { id: 'KLS-05', namaKelas: 'Kelas 3 Al-Kautsar', tingkat: 3, waliKelas: '', urutan: 5 },
  { id: 'KLS-06', namaKelas: 'Kelas 3 Al-Ikhlas', tingkat: 3, waliKelas: '', urutan: 6 },
  { id: 'KLS-07', namaKelas: 'Kelas 4 Al-Azhar', tingkat: 4, waliKelas: '', urutan: 7 },
  { id: 'KLS-08', namaKelas: 'Kelas 4 As-Salam', tingkat: 4, waliKelas: '', urutan: 8 },
  { id: 'KLS-09', namaKelas: 'Kelas 5 Al-Hikmah', tingkat: 5, waliKelas: '', urutan: 9 },
  { id: 'KLS-10', namaKelas: 'Kelas 5 Al-Bayan', tingkat: 5, waliKelas: '', urutan: 10 },
  { id: 'KLS-11', namaKelas: 'Kelas 5 Al-Madinah', tingkat: 5, waliKelas: '', urutan: 11 },
  { id: 'KLS-12', namaKelas: 'Kelas 6 Al-Aqsha', tingkat: 6, waliKelas: '', urutan: 12 },
  { id: 'KLS-13', namaKelas: 'Kelas 6 Al-Furqan', tingkat: 6, waliKelas: '', urutan: 13 },
];

export const DEFAULT_SETTINGS: SystemSettings = {
  namaSekolah: 'SDIT Cahaya Qurani',
  namaLayananLaundry: 'Laundry Digital SDIT Cahaya Qurani',
  alamatSekolah: 'Lingkungan Kampus SDIT Cahaya Qurani',
  nomorTeleponSekolah: '',
  tarifPerKg: 8000,
  jenisLayananDefault: 'Cuci dan kering',
  footerNota: 'Terima kasih telah menggunakan layanan Laundry SDIT Cahaya Qurani.',
  updatedAt: new Date().toISOString(),
};

export const LAUNDRY_STATUS_ORDER: LaundryStatus[] = [
  'MENUNGGU_ANTREAN',
  'SEDANG_DICUCI',
  'PROSES_PENGERINGAN',
  'SIAP_DIAMBIL',
  'SUDAH_DISERAHKAN',
];

export const LAUNDRY_STATUS_LABEL: Record<LaundryStatus, string> = {
  MENUNGGU_ANTREAN: 'Menunggu antrean',
  SEDANG_DICUCI: 'Sedang dicuci',
  PROSES_PENGERINGAN: 'Proses pengeringan',
  SIAP_DIAMBIL: 'Siap diambil',
  SUDAH_DISERAHKAN: 'Sudah diserahkan',
};

export const LAUNDRY_STATUS_COLOR: Record<LaundryStatus, string> = {
  MENUNGGU_ANTREAN: 'text-slate-700',
  SEDANG_DICUCI: 'text-[#2563EB]',
  PROSES_PENGERINGAN: 'text-amber-700',
  SIAP_DIAMBIL: 'text-emerald-700',
  SUDAH_DISERAHKAN: 'text-[#0B1F4B]',
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  BELUM_DIBAYAR: 'Belum dibayar',
  MENUNGGU_KONFIRMASI: 'Menunggu konfirmasi',
  SUDAH_DIBAYAR: 'Sudah dibayar',
};

export const PAYMENT_STATUS_COLOR: Record<PaymentStatus, string> = {
  BELUM_DIBAYAR: 'text-red-700',
  MENUNGGU_KONFIRMASI: 'text-amber-700',
  SUDAH_DIBAYAR: 'text-emerald-700',
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  TUNAI: 'Tunai',
  TRANSFER: 'Transfer',
};

export const STUDENT_ACCOUNT_LABEL: Record<StudentAccountStatus, string> = {
  BELUM_AKTIF: 'Belum aktif',
  AKTIF: 'Aktif',
  NONAKTIF: 'Nonaktif',
};

export const NOTIFICATION_TYPE_LABEL: Record<NotificationType, string> = {
  CUCIAN_MASUK: 'Cucian Masuk',
  SIAP_DIAMBIL: 'Cucian Siap Diambil',
  PEMBAYARAN: 'Konfirmasi Pembayaran',
};

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatWeight(kg: number): string {
  const safe = Number.isFinite(kg) ? kg : 0;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatDateTimeID(iso: string): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateID(iso: string): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function shortClassName(namaKelas: string): string {
  return namaKelas.replace(/^Kelas\s+/i, '');
}

export function localDayKey(input: string | Date): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function localMonthKey(input: string | Date): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function normalizeClassKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/^kelas\s*/i, '')
    .replace(/[^a-z0-9]/g, '');
}

function stripArabicArticle(key: string): string {
  return key.replace(/^([1-6])(al|an|ar|as)/, '$1');
}

export function matchOfficialClass(rawKelas: string, classes: SchoolClass[]): string | undefined {
  const key = normalizeClassKey(rawKelas);
  if (!key) return undefined;
  for (const c of classes) {
    if (normalizeClassKey(c.namaKelas) === key) {
      return c.namaKelas;
    }
  }
  const stripped = stripArabicArticle(key);
  const candidates = classes.filter(
    (c) => stripArabicArticle(normalizeClassKey(c.namaKelas)) === stripped
  );
  return candidates.length === 1 ? candidates[0].namaKelas : undefined;
}

/**
 * Validasi & konversi nomor telepon Indonesia ke format internasional 62xxxxxxxxxx
 */
export function normalizeIndonesianPhone(raw: string): {
  valid: boolean;
  formatted: string;
  error?: string;
} {
  let digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) {
    return { valid: false, formatted: '', error: 'Nomor WhatsApp kosong.' };
  }

  // Tangani kasus umum penulisan 0062...
  if (digits.startsWith('0062')) {
    digits = digits.slice(2);
  }

  let normalized = digits;
  if (normalized.startsWith('0')) {
    normalized = `62${normalized.slice(1)}`;
  } else if (normalized.startsWith('8')) {
    normalized = `62${normalized}`;
  } else if (!normalized.startsWith('62')) {
    return {
      valid: false,
      formatted: '',
      error: 'Format nomor Indonesia harus diawali 08, 8, +62, atau 62.',
    };
  }

  if (normalized.length < 10 || normalized.length > 15) {
    return {
      valid: false,
      formatted: '',
      error: 'Panjang nomor WhatsApp tidak valid (10-15 digit).',
    };
  }

  return { valid: true, formatted: normalized };
}

export function maskPhoneNumber(raw: string): string {
  const norm = normalizeIndonesianPhone(raw);
  const target = norm.valid ? norm.formatted : String(raw || '').replace(/[^\d]/g, '');
  if (target.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, target.length - 4))}${target.slice(-4)}`;
}

export function buildWhatsAppMessage(
  type: NotificationType,
  trx: Pick<LaundryTransaction, 'namaSiswa' | 'kelas' | 'nomorTransaksi' | 'beratKg' | 'totalBiaya'>
): string {
  const totalFormatted = formatRupiah(trx.totalBiaya);
  const beratFormatted = formatWeight(trx.beratKg);

  if (type === 'CUCIAN_MASUK') {
    return `Assalamu'alaikum Ayah/Bunda.

Kami informasikan bahwa cucian ananda ${trx.namaSiswa} kelas ${trx.kelas} telah diterima oleh Laundry SDIT Cahaya Qurani.

Nomor transaksi: ${trx.nomorTransaksi}
Berat cucian: ${beratFormatted} kg
Total biaya: ${totalFormatted}

Terima kasih.`;
  }

  if (type === 'SIAP_DIAMBIL') {
    return `Assalamu'alaikum Ayah/Bunda.

Alhamdulillah, cucian ananda ${trx.namaSiswa} kelas ${trx.kelas} sudah siap diambil.

Nomor transaksi: ${trx.nomorTransaksi}
Total biaya: ${totalFormatted}

Silakan melakukan pengambilan di bagian laundry sekolah.

Terima kasih.`;
  }

  return `Assalamu'alaikum Ayah/Bunda.

Pembayaran laundry ananda ${trx.namaSiswa} kelas ${trx.kelas} telah kami terima.

Nomor transaksi: ${trx.nomorTransaksi}
Total pembayaran: ${totalFormatted}
Status: LUNAS

Terima kasih.`;
}

export function buildWhatsAppUrl(phoneRaw: string, message: string): {
  valid: boolean;
  url: string;
  phone: string;
  error?: string;
} {
  const normalized = normalizeIndonesianPhone(phoneRaw);
  if (!normalized.valid) {
    return {
      valid: false,
      url: '',
      phone: '',
      error: normalized.error || 'Nomor WhatsApp tidak valid.',
    };
  }
  const encoded = encodeURIComponent(message);
  return {
    valid: true,
    phone: normalized.formatted,
    url: `https://wa.me/${normalized.formatted}?text=${encoded}`,
  };
}

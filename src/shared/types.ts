export type UserRole = 'ADMIN' | 'STUDENT';

export type LaundryStatus =
  | 'MENUNGGU_ANTREAN'
  | 'SEDANG_DICUCI'
  | 'PROSES_PENGERINGAN'
  | 'SIAP_DIAMBIL'
  | 'SUDAH_DISERAHKAN';

export type PaymentStatus =
  | 'BELUM_DIBAYAR'
  | 'MENUNGGU_KONFIRMASI'
  | 'SUDAH_DIBAYAR';

export type PaymentMethod = 'TUNAI' | 'TRANSFER';

export type StudentAccountStatus = 'BELUM_AKTIF' | 'AKTIF' | 'NONAKTIF';

export type NotificationType = 'CUCIAN_MASUK' | 'SIAP_DIAMBIL' | 'PEMBAYARAN';

export type NotificationStatus =
  | 'DISIAPKAN_ADMIN'
  | 'DITANDAI_TERKIRIM_ADMIN';

export interface SchoolClass {
  id: string;
  namaKelas: string;
  tingkat: number;
  waliKelas: string;
  urutan: number;
}

export interface StudentRecord {
  id: string;
  nis: string;
  namaLengkap: string;
  kelas: string;
  noWaOrtu: string;
  kodeVerifikasi: string;
  statusAkun: StudentAccountStatus;
  pinHash?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicStudentDTO {
  id: string;
  nis: string;
  namaLengkap: string;
  kelas: string;
  noWaOrtu: string;
  kodeVerifikasi: string;
  statusAkun: StudentAccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StudentSelfProfile {
  nis: string;
  namaLengkap: string;
  kelas: string;
  noWaMasked: string;
  statusAkun: StudentAccountStatus;
  createdAt: string;
}

export interface AdminAccount {
  id: string;
  nama: string;
  email: string;
  passwordHash: string;
  jabatan: string;
  createdAt: string;
  updatedAt: string;
}

export interface LaundryTransaction {
  id: string;
  nomorTransaksi: string;
  tanggalMasuk: string;
  siswaId: string;
  nis: string;
  namaSiswa: string;
  kelas: string;
  layanan: string;
  beratKg: number;
  tarifPerKg: number;
  totalBiaya: number;
  statusPembayaran: PaymentStatus;
  metodePembayaran: PaymentMethod | '';
  statusLaundry: LaundryStatus;
  namaAdmin: string;
  catatan: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  transaksiId: string;
  nomorTransaksi: string;
  nis: string;
  namaSiswa: string;
  kelas: string;
  jumlah: number;
  metode: PaymentMethod;
  status: PaymentStatus;
  referensiTransfer: string;
  namaAdmin: string;
  catatan: string;
  tanggalBayar: string;
  verifiedAt: string;
  createdAt: string;
}

export interface StatusHistoryRecord {
  id: string;
  transaksiId: string;
  nomorTransaksi: string;
  statusSebelumnya: LaundryStatus | '';
  statusBaru: LaundryStatus;
  diubahOleh: string;
  catatan: string;
  waktuPerubahan: string;
}

export interface NotificationRecord {
  id: string;
  transaksiId: string;
  nomorTransaksi: string;
  nis: string;
  namaSiswa: string;
  kelas: string;
  nomorTujuan: string;
  jenisPesan: NotificationType;
  isiPesan: string;
  status: NotificationStatus;
  dibuatOleh: string;
  tanggalDibuat: string;
  tanggalDitandaiKirim: string;
}

export interface SystemSettings {
  namaSekolah: string;
  namaLayananLaundry: string;
  alamatSekolah: string;
  nomorTeleponSekolah: string;
  tarifPerKg: number;
  jenisLayananDefault: string;
  footerNota: string;
  updatedAt: string;
}

export interface ActivityLogRecord {
  id: string;
  waktu: string;
  aktor: string;
  role: UserRole;
  aksi: string;
  detail: string;
}

export interface AuthStatusInfo {
  adminConfigured: boolean;
  adminEnvManaged: boolean;
  storageMode: 'NEON_POSTGRES' | 'GOOGLE_SHEETS' | 'LOCAL_SERVER';
  neonConnected: boolean;
  sheetsConnected: boolean;
  namaSekolah: string;
  namaLayananLaundry: string;
}

export interface SessionUser {
  role: UserRole;
  id: string;
  nama: string;
  email?: string;
  nis?: string;
  kelas?: string;
}

export interface DashboardSummary {
  totalSiswa: number;
  transaksiHariIni: number;
  laundryDiproses: number;
  laundrySiapDiambil: number;
  totalPendapatan: number;
  totalTagihanBelumDibayar: number;
  jumlahTransaksiBulanIni: number;
  transaksiHarian: Array<{ tanggal: string; label: string; jumlah: number; beratKg: number }>;
  pendapatanBulanan: Array<{ bulan: string; label: string; pendapatan: number; transaksi: number }>;
  statistikPerKelas: Array<{ kelas: string; singkat: string; jumlahTransaksi: number; jumlahSiswa: number; totalKg: number }>;
  transaksiTerbaru: LaundryTransaction[];
  belumDiambil: LaundryTransaction[];
  totalTagihanCount: number;
}

export interface StudentDashboardData {
  profil: StudentSelfProfile;
  transaksiAktif: LaundryTransaction[];
  riwayatTransaksi: LaundryTransaction[];
  riwayatStatus: StatusHistoryRecord[];
  siapDiambilCount: number;
  totalBelumDibayar: number;
}

export interface SheetsDatabaseState {
  DATA_KELAS: SchoolClass[];
  DATA_SISWA: StudentRecord[];
  DATA_ADMIN: AdminAccount[];
  TRANSAKSI_LAUNDRY: LaundryTransaction[];
  PEMBAYARAN: PaymentRecord[];
  RIWAYAT_STATUS: StatusHistoryRecord[];
  RIWAYAT_NOTIFIKASI: NotificationRecord[];
  PENGATURAN: SystemSettings;
  RIWAYAT_AKTIVITAS: ActivityLogRecord[];
}

import type {
  ActivityLogRecord,
  AuthStatusInfo,
  DashboardSummary,
  LaundryStatus,
  LaundryTransaction,
  NotificationRecord,
  NotificationType,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  PublicStudentDTO,
  SchoolClass,
  SessionUser,
  StatusHistoryRecord,
  StudentDashboardData,
  SystemSettings,
} from '../shared/types.ts';

// Token sesi disimpan HANYA di memori JavaScript (tidak pernah di localStorage / sessionStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda.', 0);
  }

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (!res.ok) {
        throw new ApiError(`Terjadi kesalahan server (HTTP ${res.status}).`, res.status);
      }
    }
  }

  if (!res.ok) {
    const message =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Permintaan gagal (HTTP ${res.status}).`;
    throw new ApiError(message, res.status);
  }

  return data as unknown as T;
}

export interface EnrichedTransaction extends LaundryTransaction {
  noWaOrtu: string;
}

export interface EnrichedClass extends SchoolClass {
  jumlahSiswa: number;
  akunAktif: number;
  jumlahTransaksi: number;
}

export const api = {
  // Public & Auth
  authStatus: () => request<AuthStatusInfo>('/api/auth/status'),
  adminSetup: (payload: { nama: string; email: string; password: string; jabatan?: string }) =>
    request<{ token: string; expiresAt: number; user: SessionUser }>('/api/auth/admin/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminLogin: (payload: { email: string; password: string }) =>
    request<{ token: string; expiresAt: number; user: SessionUser }>('/api/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  studentLookup: (nis: string) =>
    request<{
      nis: string;
      namaLengkap: string;
      kelas: string;
      alreadyRegistered: boolean;
      waMasked: string;
      hasKodeVerifikasi: boolean;
    }>('/api/auth/student/lookup', {
      method: 'POST',
      body: JSON.stringify({ nis }),
    }),
  studentRegister: (payload: { nis: string; verificationValue: string; pin: string }) =>
    request<{ token: string; expiresAt: number; user: SessionUser }>('/api/auth/student/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  studentLogin: (payload: { nis: string; pin: string }) =>
    request<{ token: string; expiresAt: number; user: SessionUser }>('/api/auth/student/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => request<{ user: SessionUser }>('/api/auth/me'),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Admin
  adminDashboard: () => request<DashboardSummary>('/api/admin/dashboard'),
  adminClasses: () => request<EnrichedClass[]>('/api/admin/classes'),
  adminUpdateClass: (id: string, waliKelas: string) =>
    request<SchoolClass>(`/api/admin/classes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ waliKelas }),
    }),

  adminStudents: (params?: { q?: string; kelas?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.kelas && params.kelas !== 'SEMUA') qs.set('kelas', params.kelas);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<PublicStudentDTO[]>(`/api/admin/students${suffix}`);
  },
  adminCreateStudent: (payload: {
    nis: string;
    namaLengkap: string;
    kelas: string;
    noWaOrtu: string;
    kodeVerifikasi?: string;
  }) =>
    request<PublicStudentDTO>('/api/admin/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateStudent: (
    id: string,
    payload: Partial<{
      nis: string;
      namaLengkap: string;
      kelas: string;
      noWaOrtu: string;
      kodeVerifikasi: string;
      statusAkun: 'BELUM_AKTIF' | 'AKTIF' | 'NONAKTIF';
      resetPin: boolean;
    }>
  ) =>
    request<PublicStudentDTO>(`/api/admin/students/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  adminDeleteStudent: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/students/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  adminImportStudents: (
    rows: Array<{
      nis: string;
      namaLengkap: string;
      kelas: string;
      noWaOrtu: string;
      kodeVerifikasi?: string;
    }>
  ) =>
    request<{ added: number; skipped: number; errors: string[] }>('/api/admin/students/import', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    }),

  adminTransactions: (params?: {
    q?: string;
    kelas?: string;
    statusLaundry?: string;
    statusPembayaran?: string;
    tanggal?: string;
    dari?: string;
    sampai?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.kelas && params.kelas !== 'SEMUA') qs.set('kelas', params.kelas);
    if (params?.statusLaundry && params.statusLaundry !== 'SEMUA') {
      qs.set('statusLaundry', params.statusLaundry);
    }
    if (params?.statusPembayaran && params.statusPembayaran !== 'SEMUA') {
      qs.set('statusPembayaran', params.statusPembayaran);
    }
    if (params?.tanggal) qs.set('tanggal', params.tanggal);
    if (params?.dari) qs.set('dari', params.dari);
    if (params?.sampai) qs.set('sampai', params.sampai);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<EnrichedTransaction[]>(`/api/admin/transactions${suffix}`);
  },
  adminTransactionDetail: (id: string) =>
    request<{
      transaksi: EnrichedTransaction;
      riwayatStatus: StatusHistoryRecord[];
      pembayaran: PaymentRecord[];
      riwayatNotifikasi: NotificationRecord[];
      pengaturan: SystemSettings;
    }>(`/api/admin/transactions/${encodeURIComponent(id)}/detail`),
  adminCreateTransaction: (payload: {
    nis: string;
    beratKg: number;
    catatan?: string;
    layanan?: string;
  }) =>
    request<EnrichedTransaction>('/api/admin/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateTransactionStatus: (
    id: string,
    payload: { statusBaru: LaundryStatus; catatan?: string }
  ) =>
    request<{ trx: EnrichedTransaction; history: StatusHistoryRecord }>(
      `/api/admin/transactions/${encodeURIComponent(id)}/status`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),
  adminDeleteTransaction: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/transactions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  adminPayments: () => request<PaymentRecord[]>('/api/admin/payments'),
  adminRecordPayment: (payload: {
    transaksiId: string;
    metode: PaymentMethod;
    status: PaymentStatus;
    referensiTransfer?: string;
    catatan?: string;
  }) =>
    request<{ payment: PaymentRecord; transaksi: EnrichedTransaction }>('/api/admin/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminNotifications: () => request<NotificationRecord[]>('/api/admin/notifications'),
  adminCreateNotification: (payload: {
    transaksiId: string;
    jenisPesan: NotificationType;
    tandaiTerkirim?: boolean;
  }) =>
    request<{ record: NotificationRecord; waUrl: string }>('/api/admin/notifications', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateNotificationStatus: (
    id: string,
    status: 'DISIAPKAN_ADMIN' | 'DITANDAI_TERKIRIM_ADMIN'
  ) =>
    request<NotificationRecord>(`/api/admin/notifications/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  adminStatusHistory: () => request<StatusHistoryRecord[]>('/api/admin/status-history'),

  adminSettings: () =>
    request<{
      pengaturan: SystemSettings;
      storageMode: 'NEON_POSTGRES' | 'GOOGLE_SHEETS' | 'LOCAL_SERVER';
      neonConnected: boolean;
      neonHostLabel: string;
      sheetsConnected: boolean;
      gasSecretConfigured: boolean;
      aktivitas: ActivityLogRecord[];
    }>('/api/admin/settings'),
  adminUpdateSettings: (payload: Omit<SystemSettings, 'updatedAt'>) =>
    request<SystemSettings>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  adminGasScript: () => request<{ filename: string; content: string }>('/api/admin/gas-script'),
  adminTestGas: (payload?: { url?: string; secret?: string }) =>
    request<{ ok: boolean; spreadsheetName?: string; sheets?: string[]; message: string }>(
      '/api/admin/settings/test-gas',
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }
    ),
  adminSyncGas: () =>
    request<{ ok: boolean; message: string }>('/api/admin/settings/sync-gas', {
      method: 'POST',
    }),
  adminNeonSchema: () => request<{ filename: string; content: string }>('/api/admin/neon-schema'),
  adminTestNeon: () =>
    request<{ ok: boolean; databaseName?: string; tables?: string[]; message: string }>(
      '/api/admin/settings/test-neon',
      { method: 'POST' }
    ),
  adminInitNeon: () =>
    request<{ ok: boolean; message: string }>('/api/admin/settings/init-neon', {
      method: 'POST',
    }),
  adminSyncNeon: () =>
    request<{ ok: boolean; message: string }>('/api/admin/settings/sync-neon', {
      method: 'POST',
    }),

  // Student
  studentDashboard: () => request<StudentDashboardData>('/api/student/dashboard'),
};

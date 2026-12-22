import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Printer,
  ReceiptText,
  RefreshCw,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { BrandMark } from './components/BrandMark.tsx';
import { ReceiptModal } from './components/ReceiptModal.tsx';
import { Toast } from './components/UI.tsx';
import { WhatsAppModal } from './components/WhatsAppModal.tsx';
import {
  api,
  ApiError,
  setAuthToken,
  type EnrichedClass,
  type EnrichedTransaction,
} from './lib/api.ts';
import { AuthPage } from './pages/AuthPage.tsx';
import { StudentPortal } from './pages/StudentPortal.tsx';
import { ClassesView } from './pages/admin/ClassesView.tsx';
import { DashboardView } from './pages/admin/DashboardView.tsx';
import { PaymentsView } from './pages/admin/PaymentsView.tsx';
import { PrintReceiptsView } from './pages/admin/PrintReceiptsView.tsx';
import { ProcessView } from './pages/admin/ProcessView.tsx';
import { ReportsView } from './pages/admin/ReportsView.tsx';
import { SettingsView } from './pages/admin/SettingsView.tsx';
import { StudentsView } from './pages/admin/StudentsView.tsx';
import { TransactionsView } from './pages/admin/TransactionsView.tsx';
import { WhatsAppHistoryView } from './pages/admin/WhatsAppHistoryView.tsx';
import { DEFAULT_SETTINGS } from './shared/constants.ts';
import type {
  AuthStatusInfo,
  DashboardSummary,
  NotificationRecord,
  NotificationType,
  PaymentRecord,
  PublicStudentDTO,
  SessionUser,
  StatusHistoryRecord,
  SystemSettings,
} from './shared/types.ts';

type AdminPage =
  | 'dashboard'
  | 'students'
  | 'classes'
  | 'transactions'
  | 'process'
  | 'payments'
  | 'whatsapp'
  | 'receipts'
  | 'reports'
  | 'settings';

const ADMIN_NAV: Array<{ id: AdminPage; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Data Siswa', icon: Users },
  { id: 'classes', label: 'Data Kelas', icon: GraduationCap },
  { id: 'transactions', label: 'Transaksi Laundry', icon: ReceiptText },
  { id: 'process', label: 'Proses Laundry', icon: RefreshCw },
  { id: 'payments', label: 'Pembayaran', icon: CreditCard },
  { id: 'whatsapp', label: 'Notifikasi WhatsApp', icon: MessageSquare },
  { id: 'receipts', label: 'Cetak Nota', icon: Printer },
  { id: 'reports', label: 'Laporan', icon: BarChart3 },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatusInfo | null>(null);
  const [authError, setAuthError] = useState('');
  const [user, setUser] = useState<SessionUser | null>(null);

  // Admin state
  const [page, setPage] = useState<AdminPage>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [students, setStudents] = useState<PublicStudentDTO[]>([]);
  const [classes, setClasses] = useState<EnrichedClass[]>([]);
  const [transactions, setTransactions] = useState<EnrichedTransaction[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [statusHistory, setStatusHistory] = useState<StatusHistoryRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [openCreateTrxFlag, setOpenCreateTrxFlag] = useState(false);
  const [studentClassFilter, setStudentClassFilter] = useState<string>('SEMUA');

  // Modals
  const [receiptTrx, setReceiptTrx] = useState<EnrichedTransaction | null>(null);
  const [waState, setWaState] = useState<{
    trx: EnrichedTransaction;
    type: NotificationType;
  } | null>(null);

  // Toast
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(
    null
  );

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      setToast({ message, type });
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 3500);
    },
    []
  );

  const fetchAuthStatus = useCallback(async () => {
    try {
      const status = await api.authStatus();
      setAuthStatus(status);
      setAuthError('');
    } catch (err) {
      setAuthError(
        err instanceof ApiError ? err.message : 'Gagal menghubungi server aplikasi.'
      );
    }
  }, []);

  useEffect(() => {
    void fetchAuthStatus();
  }, [fetchAuthStatus]);

  const loadAdminData = useCallback(async () => {
    setLoadingAdmin(true);
    try {
      const results = await Promise.allSettled([
        api.adminDashboard(),
        api.adminClasses(),
        api.adminStudents(),
        api.adminTransactions(),
        api.adminPayments(),
        api.adminStatusHistory(),
        api.adminNotifications(),
        api.adminSettings(),
      ]);

      const firstUnauthorized = results.find(
        (r) =>
          r.status === 'rejected' &&
          r.reason instanceof ApiError &&
          r.reason.status === 401
      );
      if (firstUnauthorized) {
        setAuthToken(null);
        setUser(null);
        showToast('Sesi admin telah berakhir. Silakan masuk kembali.', 'error');
        return;
      }

      if (results[0].status === 'fulfilled') setSummary(results[0].value);
      if (results[1].status === 'fulfilled') setClasses(results[1].value);
      if (results[2].status === 'fulfilled') setStudents(results[2].value);
      if (results[3].status === 'fulfilled') setTransactions(results[3].value);
      if (results[4].status === 'fulfilled') setPayments(results[4].value);
      if (results[5].status === 'fulfilled') setStatusHistory(results[5].value);
      if (results[6].status === 'fulfilled') setNotifications(results[6].value);
      if (results[7].status === 'fulfilled') setSettings(results[7].value.pengaturan);

      const failedCount = results.filter((r) => r.status === 'rejected').length;
      if (failedCount > 0) {
        const firstErr = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
        const msg =
          firstErr.reason instanceof ApiError
            ? firstErr.reason.message
            : 'Sebagian data gagal dimuat.';
        showToast(msg, 'error');
      }
    } finally {
      setLoadingAdmin(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      void loadAdminData();
    }
  }, [user, loadAdminData]);

  const handleAuthenticated = (token: string, loggedUser: SessionUser) => {
    setAuthToken(token);
    setUser(loggedUser);
    setPage('dashboard');
    showToast(`Selamat datang, ${loggedUser.nama}.`, 'success');
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Abaikan error logout jaringan
    }
    setAuthToken(null);
    setUser(null);
    setSummary(null);
    setStudents([]);
    setTransactions([]);
    setPayments([]);
    setStatusHistory([]);
    setNotifications([]);
    void fetchAuthStatus();
  };

  if (!authStatus) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB] p-6">
        <div className="text-center space-y-3 max-w-sm">
          <BrandMark size="lg" className="mx-auto" />
          <p className="text-sm font-semibold text-[#0B1F4B]">
            Laundry Digital SDIT Cahaya Qurani
          </p>
          {authError ? (
            <div className="space-y-2">
              <p className="text-xs text-red-600">{authError}</p>
              <button
                type="button"
                onClick={fetchAuthStatus}
                className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] rounded-lg"
              >
                Coba Lagi
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Memuat sistem...</p>
          )}
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPage
        authStatus={authStatus}
        onAuthenticated={handleAuthenticated}
        onStatusRefresh={fetchAuthStatus}
      />
    );
  }

  if (user.role === 'STUDENT') {
    return <StudentPortal user={user} onLogout={handleLogout} />;
  }

  const currentNavLabel = ADMIN_NAV.find((n) => n.id === page)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#06122C]/50 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Admin Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-[#0B1F4B] text-white flex flex-col shrink-0 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark size="sm" className="p-0.5 bg-white" />
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight truncate">SDIT Cahaya Qurani</p>
              <p className="text-[11px] text-[#FACC15] truncate">Laundry Digital</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-300 hover:text-white"
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPage(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full h-10 px-3 rounded-lg text-sm flex items-center gap-3 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2563EB] text-white font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-white/10 font-medium'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="px-2">
            <p className="text-xs font-semibold text-white truncate">{user.nama}</p>
            <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-9 px-3 rounded-lg text-xs font-semibold text-slate-200 hover:text-white hover:bg-white/10 flex items-center justify-center gap-2 transition-colors border border-white/15"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 text-[#0B1F4B]"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="text-sm font-medium text-slate-500 truncate">
              Admin <span className="mx-1.5 text-slate-300">/</span>
              <span className="font-bold text-[#0B1F4B]">{currentNavLabel}</span>
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                void loadAdminData();
                showToast('Data diperbarui.', 'info');
              }}
              className="h-9 px-3 text-xs font-semibold text-[#0B1F4B] border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingAdmin ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {page === 'dashboard' && (
            <DashboardView
              summary={summary}
              allTransactions={transactions}
              loading={loadingAdmin && !summary}
              onNavigateNewTransaction={() => {
                setOpenCreateTrxFlag(true);
                setPage('transactions');
              }}
              onNavigateStudents={() => setPage('students')}
              onOpenReceipt={(t) => setReceiptTrx(t)}
              onOpenWhatsApp={(trx, type) => setWaState({ trx, type })}
            />
          )}

          {page === 'students' && (
            <StudentsView
              students={students}
              classes={classes}
              loading={loadingAdmin && students.length === 0}
              initialClassFilter={studentClassFilter}
              onRefresh={loadAdminData}
              onToast={showToast}
            />
          )}

          {page === 'classes' && (
            <ClassesView
              classes={classes}
              loading={loadingAdmin && classes.length === 0}
              onRefresh={loadAdminData}
              onToast={showToast}
              onFilterStudentsByClass={(className) => {
                setStudentClassFilter(className);
                setPage('students');
              }}
            />
          )}

          {page === 'transactions' && (
            <TransactionsView
              transactions={transactions}
              students={students}
              classes={classes}
              settings={settings}
              loading={loadingAdmin && transactions.length === 0}
              openCreateOnMount={openCreateTrxFlag}
              onConsumeOpenCreate={() => setOpenCreateTrxFlag(false)}
              onRefresh={loadAdminData}
              onOpenReceipt={(t) => setReceiptTrx(t)}
              onOpenWhatsApp={(trx, type) => setWaState({ trx, type })}
              onToast={showToast}
            />
          )}

          {page === 'process' && (
            <ProcessView
              transactions={transactions}
              history={statusHistory}
              onRefresh={loadAdminData}
              onOpenWhatsApp={(trx, type) => setWaState({ trx, type })}
              onToast={showToast}
            />
          )}

          {page === 'payments' && (
            <PaymentsView
              transactions={transactions}
              payments={payments}
              onRefresh={loadAdminData}
              onOpenReceipt={(t) => setReceiptTrx(t)}
              onOpenWhatsApp={(trx, type) => setWaState({ trx, type })}
              onToast={showToast}
            />
          )}

          {page === 'whatsapp' && (
            <WhatsAppHistoryView
              transactions={transactions}
              notifications={notifications}
              onRefresh={loadAdminData}
              onOpenWhatsApp={(trx, type) => setWaState({ trx, type })}
              onToast={showToast}
            />
          )}

          {page === 'receipts' && (
            <PrintReceiptsView
              transactions={transactions}
              onOpenReceipt={(t) => setReceiptTrx(t)}
            />
          )}

          {page === 'reports' && (
            <ReportsView
              transactions={transactions}
              payments={payments}
              classes={classes}
              settings={settings}
              onToast={showToast}
            />
          )}

          {page === 'settings' && (
            <SettingsView
              onSettingsUpdated={(s) => setSettings(s)}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Shared Receipt & WhatsApp Modals */}
      <ReceiptModal
        transaction={receiptTrx}
        settings={settings}
        onClose={() => setReceiptTrx(null)}
      />

      <WhatsAppModal
        transaction={waState?.trx || null}
        defaultType={waState?.type || 'CUCIAN_MASUK'}
        onClose={() => setWaState(null)}
        onSaved={(msg) => {
          showToast(msg, 'success');
          void loadAdminData();
        }}
      />

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}

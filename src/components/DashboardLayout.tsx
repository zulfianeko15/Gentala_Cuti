import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  ClipboardCheck,
  Stamp,
  ListChecks,
  Users,
  FileSpreadsheet,
  Sliders,
  LogOut,
  RefreshCw,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type {
  AuthSession,
  Pegawai,
  PengajuanCuti,
  PengaturanSistem,
  UserAccount,
} from '../types/cuti.ts';
import { ApprovalWorkspace } from './ApprovalWorkspace.tsx';
import { PegawaiManager } from './PegawaiManager.tsx';
import { LaporanModule } from './LaporanModule.tsx';
import { SystemSettingsModule } from './SystemSettingsModule.tsx';

interface DashboardLayoutProps {
  session: AuthSession;
  pegawai: Pegawai[];
  pengajuan: PengajuanCuti[];
  users: UserAccount[];
  pengaturan: PengaturanSistem;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
  onPrintSurat: (item: PengajuanCuti) => void;
}

type DashTabId =
  | 'ringkasan'
  | 'verifikasi_ktu'
  | 'persetujuan_kepsek'
  | 'monitoring'
  | 'pegawai'
  | 'laporan'
  | 'pengaturan';

const BACKGROUND_IMAGE_URL = '/assets/aistudio/Dokumen_ADELIA_NUR_AFIFAH_Izin_01f2fe0d.png';

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  session,
  pegawai,
  pengajuan,
  users,
  pengaturan,
  loading,
  onRefresh,
  onLogout,
  onPrintSurat,
}) => {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth >= 768 && window.innerWidth < 1024;
  });

  const perms = useMemo(() => {
    const liveRolePerms = pengaturan.hak_akses_role[session.user.Role] || session.permissions;
    if (session.user.Role === 'Admin') {
      return { ...liveRolePerms, pengaturan_sistem: true };
    }
    return liveRolePerms;
  }, [pengaturan.hak_akses_role, session.permissions, session.user.Role]);

  const navItems = useMemo(() => {
    const items: Array<{ id: DashTabId; label: string; icon: React.ReactNode; visible: boolean }> = [
      {
        id: 'ringkasan',
        label: 'Ringkasan Statistik',
        icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
        visible: true,
      },
      {
        id: 'verifikasi_ktu',
        label: 'Verifikasi Tahap 1 (KTU)',
        icon: <ClipboardCheck className="w-4 h-4 shrink-0" />,
        visible: perms.verifikasi_tahap_1,
      },
      {
        id: 'persetujuan_kepsek',
        label: 'Persetujuan Kepsek',
        icon: <Stamp className="w-4 h-4 shrink-0" />,
        visible: perms.persetujuan_tahap_2,
      },
      {
        id: 'monitoring',
        label: 'Monitoring & Override',
        icon: <ListChecks className="w-4 h-4 shrink-0" />,
        visible: session.user.Role === 'Admin' || perms.override_persetujuan || perms.cetak_surat,
      },
      {
        id: 'pegawai',
        label: 'Data Master Pegawai',
        icon: <Users className="w-4 h-4 shrink-0" />,
        visible: perms.kelola_pegawai,
      },
      {
        id: 'laporan',
        label: 'Laporan Rekapitulasi',
        icon: <FileSpreadsheet className="w-4 h-4 shrink-0" />,
        visible: perms.cetak_laporan,
      },
      {
        id: 'pengaturan',
        label: 'Pengaturan & RBAC',
        icon: <Sliders className="w-4 h-4 shrink-0" />,
        visible: perms.pengaturan_sistem,
      },
    ];
    return items.filter((i) => i.visible);
  }, [perms, session.user.Role]);

  const defaultTab: DashTabId = useMemo(() => {
    if (session.user.Role === 'Kepala TU' && perms.verifikasi_tahap_1) return 'verifikasi_ktu';
    if (session.user.Role === 'Kepala Sekolah' && perms.persetujuan_tahap_2)
      return 'persetujuan_kepsek';
    return 'ringkasan';
  }, [session.user.Role, perms]);

  const [activeTab, setActiveTab] = useState<DashTabId>(defaultTab);
  const currentTabItem = navItems.find((i) => i.id === activeTab) || navItems[0];

  const logoUrl =
    pengaturan.logo_kiri_url ||
    pengaturan.kop_surat_url ||
    '/src/assets/images/logo_smpn4_jambi_1794892406851.jpg';

  const handleSelectTab = (tabId: DashTabId) => {
    setActiveTab(tabId);
    setMobileDrawerOpen(false);
  };

  const renderSidebarBody = (isCompact: boolean, isMobileOverlay: boolean) => (
    <div className="flex flex-col h-full">
      <div className={`p-4 border-b border-slate-800 flex items-center ${isCompact ? 'justify-center' : 'justify-between gap-2'}`}>
        <div className={`flex items-center gap-2.5 min-w-0 ${isCompact ? 'justify-center' : ''}`}>
          <img
            src={logoUrl}
            alt="Logo Instansi"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg bg-white p-1 object-contain shrink-0"
          />
          {!isCompact && (
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-white truncate">
                {pengaturan.nama_instansi}
              </div>
              <div className="text-[11px] text-teal-400 font-medium truncate">
                Portal {session.user.Role}
              </div>
            </div>
          )}
        </div>

        {isMobileOverlay ? (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Tutup menu sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        ) : !isCompact ? (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(true)}
            title="Ciutkan Sidebar"
            className="hidden md:flex w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 items-center justify-center shrink-0 cursor-pointer"
            aria-label="Ciutkan sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        ) : null}
      </div>

      {isCompact && !isMobileOverlay && (
        <div className="px-2 pt-3 flex justify-center">
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            title="Perluas Sidebar"
            className="w-10 h-9 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="Perluas sidebar"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      <nav className="flex-1 p-2.5 space-y-1 text-xs overflow-y-auto">
        {navItems.map((item) => {
          const active = currentTabItem.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              title={isCompact ? item.label : undefined}
              className={`w-full px-3 py-2.5 rounded-lg flex items-center ${
                isCompact ? 'justify-center' : 'gap-3 text-left'
              } transition-colors cursor-pointer ${
                active
                  ? 'bg-teal-700 text-white font-semibold'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {item.icon}
              {!isCompact && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-800 space-y-2.5">
        {!isCompact && (
          <div className="text-xs px-1">
            <div className="font-semibold text-white truncate">{session.user.Nama_Lengkap}</div>
            <div className="text-slate-400 font-mono-tabular text-[11px] truncate">
              NIP {session.user.NIP}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onLogout}
          title={isCompact ? 'Keluar' : undefined}
          className="w-full px-3 py-2 bg-slate-800 hover:bg-red-900/70 text-slate-200 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!isCompact && <span>Keluar</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen flex bg-slate-50/70 text-slate-900">
      {/* Fixed Background Photo with 75% Transparency (opacity-25) */}
      <img
        src={BACKGROUND_IMAGE_URL}
        alt=""
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover object-center opacity-25 pointer-events-none select-none z-0 no-print"
      />

      {/* Mobile Slide-Over Drawer Backdrop (< md: Android & iPhone) */}
      {mobileDrawerOpen && (
        <div
          onClick={() => setMobileDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs md:hidden no-print"
        />
      )}

      {/* Mobile Drawer Sidebar (< md) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-slate-900 text-slate-100 shadow-2xl transform transition-transform duration-200 md:hidden no-print ${
          mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {renderSidebarBody(false, true)}
      </aside>

      {/* Tablet / iPad & Desktop Adaptive Sticky Sidebar (md+) */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-slate-900 text-slate-100 sticky top-0 h-screen z-20 transition-all duration-200 no-print ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderSidebarBody(sidebarCollapsed, false)}
      </aside>

      {/* Main Viewport */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white/90 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            {/* Hamburger trigger for Android / iPhone (< md) */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              <div className="text-[11px] text-slate-500 truncate">
                {pengaturan.nama_instansi} / {session.user.Role}
              </div>
              <h2 className="font-display font-bold text-sm sm:text-lg text-slate-900 truncate">
                {currentTabItem.label}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="px-3 sm:px-3.5 py-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Muat Ulang</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 overflow-x-auto">
          {(currentTabItem.id === 'ringkasan' ||
            currentTabItem.id === 'verifikasi_ktu' ||
            currentTabItem.id === 'persetujuan_kepsek' ||
            currentTabItem.id === 'monitoring') && (
            <ApprovalWorkspace
              mode={currentTabItem.id}
              pengajuan={pengajuan}
              pegawai={pegawai}
              permissions={perms}
              onRefresh={onRefresh}
              onPrintSurat={onPrintSurat}
            />
          )}

          {currentTabItem.id === 'pegawai' && (
            <PegawaiManager pegawai={pegawai} permissions={perms} onRefresh={onRefresh} />
          )}

          {currentTabItem.id === 'laporan' && (
            <LaporanModule pengajuan={pengajuan} pengaturan={pengaturan} />
          )}

          {currentTabItem.id === 'pengaturan' && (
            <SystemSettingsModule
              pengaturan={pengaturan}
              users={users}
              onRefresh={onRefresh}
            />
          )}
        </main>
      </div>
    </div>
  );
};

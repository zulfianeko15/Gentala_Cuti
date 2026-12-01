/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import type {
  AuthSession,
  Pegawai,
  PengajuanCuti,
  PengaturanSistem,
  PublicBootstrapData,
  UserAccount,
} from './types/cuti.ts';
import { LandingPage } from './components/LandingPage.tsx';
import { LeaveAccessGateModal } from './components/LeaveAccessGateModal.tsx';
import { LeaveRequestModal } from './components/LeaveRequestModal.tsx';
import { LoginModal } from './components/LoginModal.tsx';
import { DashboardLayout } from './components/DashboardLayout.tsx';
import { PrintSuratCutiModal } from './components/PrintSuratCutiModal.tsx';

export default function App() {
  const [bootstrap, setBootstrap] = useState<PublicBootstrapData | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [dashboardData, setDashboardData] = useState<{
    pegawai: Pegawai[];
    pengajuan: PengajuanCuti[];
    users: UserAccount[];
    pengaturan: PengaturanSistem;
  } | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);

  const [showAccessGateModal, setShowAccessGateModal] = useState(false);
  const [verifiedPegawai, setVerifiedPegawai] = useState<Pegawai | null>(null);
  const [showPengajuanModal, setShowPengajuanModal] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [printSuratTarget, setPrintSuratTarget] = useState<PengajuanCuti | null>(null);

  const loadBootstrap = useCallback(async () => {
    const res = await fetch('/api/public/bootstrap');
    if (res.ok) {
      const data = (await res.json()) as PublicBootstrapData;
      setBootstrap(data);
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoadingDash(true);
    try {
      const res = await fetch('/api/dashboard/data');
      if (res.ok) {
        const data = (await res.json()) as {
          pegawai: Pegawai[];
          pengajuan: PengajuanCuti[];
          users: UserAccount[];
          pengaturan: PengaturanSistem;
        };
        setDashboardData(data);
        setBootstrap({ pegawai: data.pegawai, pengaturan: data.pengaturan });
      }
    } finally {
      setLoadingDash(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const handleLoginSuccess = async (nextSession: AuthSession) => {
    setSession(nextSession);
    await loadDashboard();
  };

  const handleLogout = () => {
    setSession(null);
    setDashboardData(null);
    loadBootstrap();
  };

  if (!bootstrap) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-4 text-sm text-slate-600">
          Memuat sistem pengajuan cuti SMP Negeri 004 Jambi...
        </div>
      </div>
    );
  }

  return (
    <>
      {!session ? (
        <LandingPage
          pengaturan={bootstrap.pengaturan}
          onOpenPengajuan={() => {
            setVerifiedPegawai(null);
            setShowPengajuanModal(false);
            setShowAccessGateModal(true);
          }}
          onOpenLogin={() => setShowLoginModal(true)}
          onPrintSurat={(item) => setPrintSuratTarget(item)}
        />
      ) : (
        <DashboardLayout
          session={session}
          pegawai={dashboardData?.pegawai || bootstrap.pegawai}
          pengajuan={dashboardData?.pengajuan || []}
          users={dashboardData?.users || []}
          pengaturan={dashboardData?.pengaturan || bootstrap.pengaturan}
          loading={loadingDash}
          onRefresh={loadDashboard}
          onLogout={handleLogout}
          onPrintSurat={(item) => setPrintSuratTarget(item)}
        />
      )}

      <LeaveAccessGateModal
        isOpen={showAccessGateModal}
        onClose={() => setShowAccessGateModal(false)}
        pegawaiList={bootstrap.pegawai}
        pengaturan={bootstrap.pengaturan}
        onVerified={(pegawai) => {
          setVerifiedPegawai(pegawai);
          setShowAccessGateModal(false);
          setShowPengajuanModal(true);
        }}
      />

      <LeaveRequestModal
        isOpen={showPengajuanModal}
        onClose={() => {
          setShowPengajuanModal(false);
          setVerifiedPegawai(null);
        }}
        pegawaiList={bootstrap.pegawai}
        verifiedPegawai={verifiedPegawai}
        pengaturan={bootstrap.pengaturan}
        onSubmitted={loadBootstrap}
      />

      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onSuccess={handleLoginSuccess}
      />

      <PrintSuratCutiModal
        pengajuan={printSuratTarget}
        pengaturan={dashboardData?.pengaturan || bootstrap.pengaturan}
        onClose={() => setPrintSuratTarget(null)}
      />
    </>
  );
}

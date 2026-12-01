import React, { useEffect, useState } from 'react';
import { X, Lock, Eye, EyeOff, KeyRound, AlertTriangle, Clock, ShieldCheck } from 'lucide-react';
import type { Pegawai, PengaturanSistem } from '../types/cuti.ts';

interface LeaveAccessGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  pegawaiList: Pegawai[];
  pengaturan: PengaturanSistem;
  onVerified: (pegawai: Pegawai) => void;
}

interface GateStorageState {
  failedAttempts: number;
  lockedUntil: number | null;
}

const GATE_STORAGE_KEY = 'gentala_cuti_nip_gate_v1';
const MAX_ATTEMPTS = 3;
const LOCKOUT_DURATION_MS = 60 * 60 * 1000; // 60 menit

function readGateState(): GateStorageState {
  try {
    const raw = window.localStorage.getItem(GATE_STORAGE_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntil: null };
    const parsed = JSON.parse(raw) as Partial<GateStorageState>;
    const failedAttempts = Math.min(MAX_ATTEMPTS, Math.max(0, Number(parsed.failedAttempts) || 0));
    const lockedUntil = typeof parsed.lockedUntil === 'number' && parsed.lockedUntil > 0 ? parsed.lockedUntil : null;

    if (lockedUntil && Date.now() >= lockedUntil) {
      window.localStorage.removeItem(GATE_STORAGE_KEY);
      return { failedAttempts: 0, lockedUntil: null };
    }
    return { failedAttempts, lockedUntil };
  } catch {
    return { failedAttempts: 0, lockedUntil: null };
  }
}

function writeGateState(state: GateStorageState): void {
  try {
    if (state.failedAttempts === 0 && !state.lockedUntil) {
      window.localStorage.removeItem(GATE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(GATE_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Abaikan jika storage diblokir browser
  }
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export const LeaveAccessGateModal: React.FC<LeaveAccessGateModalProps> = ({
  isOpen,
  onClose,
  pegawaiList,
  pengaturan,
  onVerified,
}) => {
  const [accessCode, setAccessCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const saved = readGateState();
    setFailedAttempts(saved.failedAttempts);
    setLockedUntil(saved.lockedUntil);
    setRemainingMs(saved.lockedUntil ? Math.max(0, saved.lockedUntil - Date.now()) : 0);
    setAccessCode('');
    setShowCode(false);
    setErrorMsg('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !lockedUntil) return;

    const tick = () => {
      const diff = lockedUntil - Date.now();
      if (diff <= 0) {
        setLockedUntil(null);
        setFailedAttempts(0);
        setRemainingMs(0);
        setErrorMsg('');
        writeGateState({ failedAttempts: 0, lockedUntil: null });
      } else {
        setRemainingMs(diff);
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, lockedUntil]);

  if (!isOpen) return null;

  const isLocked = Boolean(lockedUntil && remainingMs > 0);
  const remainingAttempts = Math.max(0, MAX_ATTEMPTS - failedAttempts);

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;

    const cleanNip = accessCode.trim();
    if (!cleanNip) {
      setErrorMsg('Masukkan NIP Guru atau Pegawai sebagai kode akses.');
      return;
    }

    const matched = pegawaiList.find((p) => String(p.NIP || '').trim() === cleanNip);
    if (matched) {
      writeGateState({ failedAttempts: 0, lockedUntil: null });
      setFailedAttempts(0);
      setLockedUntil(null);
      setErrorMsg('');
      setAccessCode('');
      onVerified(matched);
      return;
    }

    const nextAttempts = failedAttempts + 1;
    if (nextAttempts >= MAX_ATTEMPTS) {
      const nextLockUntil = Date.now() + LOCKOUT_DURATION_MS;
      const nextState: GateStorageState = {
        failedAttempts: MAX_ATTEMPTS,
        lockedUntil: nextLockUntil,
      };
      writeGateState(nextState);
      setFailedAttempts(MAX_ATTEMPTS);
      setLockedUntil(nextLockUntil);
      setRemainingMs(LOCKOUT_DURATION_MS);
      setAccessCode('');
      setErrorMsg(
        'Anda telah salah memasukkan kode akses sebanyak 3 kali. Silakan menunggu 60 menit untuk mencoba kembali.'
      );
      return;
    }

    writeGateState({ failedAttempts: nextAttempts, lockedUntil: null });
    setFailedAttempts(nextAttempts);
    setAccessCode('');
    setErrorMsg(
      `Kode akses (NIP) tidak terdaftar. Tampilan pengajuan cuti tidak dapat dibuka. Sisa percobaan: ${MAX_ATTEMPTS - nextAttempts} kali lagi.`
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
              {isLocked ? <Clock className="w-5 h-5 text-red-600" /> : <Lock className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                Kode Akses Pengajuan Cuti
              </h3>
              <p className="text-xs text-slate-500 truncate">{pengaturan.nama_instansi}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Tutup verifikasi kode akses"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {isLocked ? (
            <div className="space-y-4">
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-red-700 font-semibold text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Akses Pengajuan Cuti Ditangguhkan Sementara</span>
                </div>
                <p className="text-xs text-red-700 leading-relaxed">
                  Anda telah melewati batas maksimal 3 kali kesalahan memasukkan kode akses NIP. Demi keamanan data kepegawaian, Anda harus menunggu 60 menit sebelum dapat mencoba kembali.
                </p>
                <div className="pt-2 border-t border-red-200/80 flex items-center justify-between text-xs">
                  <span className="text-red-700 font-medium">Sisa waktu tunggu</span>
                  <span className="font-mono-tabular text-base font-bold text-red-800">
                    {formatCountdown(remainingMs)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Kembali ke Beranda
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Masukkan password / kode akses menggunakan <strong>NIP Guru atau Pegawai</strong> yang telah terdata di sistem untuk membuka formulir pengajuan cuti.
              </p>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="nip-access-code" className="block text-xs font-semibold text-slate-700">
                    Password / Kode Akses (NIP Terdaftar) <span className="text-red-600">*</span>
                  </label>
                  <span className="text-xs font-mono-tabular text-slate-500">
                    Sisa percobaan: {remainingAttempts}/{MAX_ATTEMPTS}
                  </span>
                </div>

                <div className="relative">
                  <input
                    id="nip-access-code"
                    type={showCode ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="off"
                    autoFocus
                    required
                    value={accessCode}
                    onChange={(e) => {
                      setAccessCode(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="Masukkan NIP terdaftar Anda..."
                    className="w-full pl-3.5 pr-11 py-2.5 border border-slate-300 rounded-lg text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCode((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                    aria-label={showCode ? 'Sembunyikan kode akses' : 'Tampilkan kode akses'}
                  >
                    {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-red-700 leading-relaxed"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-slate-600">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Maksimal 3 kali percobaan. Gagal 3 kali akan mengunci akses selama 60 menit.</span>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Buka Formulir Cuti</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

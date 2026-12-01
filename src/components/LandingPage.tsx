import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  FileSignature,
  ShieldCheck,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  XCircle,
  Printer,
  Menu,
  X,
} from 'lucide-react';
import Swal from 'sweetalert2';
import type { PengajuanCuti, PengaturanSistem } from '../types/cuti.ts';
import { formatTanggalIndonesia } from '../utils/dateUtils.ts';
import { resolveLandingMedia } from '../utils/mediaUtils.ts';

interface LandingPageProps {
  pengaturan: PengaturanSistem;
  onOpenPengajuan: () => void;
  onOpenLogin: () => void;
  onPrintSurat: (item: PengajuanCuti) => void;
}

const BACKGROUND_IMAGE_URL = '/assets/aistudio/Dokumen_ADELIA_NUR_AFIFAH_Izin_01f2fe0d.png';

export const LandingPage: React.FC<LandingPageProps> = ({
  pengaturan,
  onOpenPengajuan,
  onOpenLogin,
  onPrintSurat,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PengajuanCuti[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [logoError, setLogoError] = useState(false);
  const [heroError, setHeroError] = useState(false);
  const [driveIframeFallback, setDriveIframeFallback] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);

  const logoLeftUrl =
    pengaturan.logo_kiri_url ||
    pengaturan.kop_surat_url ||
    '/src/assets/images/logo_smpn4_jambi_1794892406851.jpg';
  const landingMediaType = pengaturan.landing_media_tipe || 'gambar';
  const rawLandingMediaUrl =
    pengaturan.gambar_landing_url ||
    (landingMediaType === 'video' ? '' : '/src/assets/images/campus_smpn4_jambi_1794892421776.jpg');
  const resolvedHeroMedia = resolveLandingMedia(rawLandingMediaUrl, landingMediaType);

  useEffect(() => {
    setLogoError(false);
  }, [logoLeftUrl]);

  useEffect(() => {
    setHeroError(false);
    setDriveIframeFallback(false);
  }, [rawLandingMediaUrl, landingMediaType]);

  useEffect(() => {
    const el = heroVideoRef.current;
    if (!el) return;
    el.muted = true;
    el.play().catch(() => {});
  }, [rawLandingMediaUrl, landingMediaType, driveIframeFallback]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setSearchError('');
    try {
      const res = await fetch(`/api/public/status?query=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error('Gagal mencari status pengajuan.');
      const data = (await res.json()) as PengajuanCuti[];
      setSearchResults(data);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Terjadi kesalahan saat melacak data.');
    } finally {
      setSearching(false);
    }
  };

  const handleCetakDariCekStatus = async (item: PengajuanCuti) => {
    const result = await Swal.fire({
      icon: 'info',
      title: 'Surat Siap Dicetak',
      text: 'Surat silakan dicetak, kemudian laporkan ke Kepala Tata Usaha untuk ditindaklanjuti.',
      confirmButtonText: 'Lanjutkan Cetak Surat',
      confirmButtonColor: '#0f766e',
      showCancelButton: true,
      cancelButtonText: 'Tutup',
    });
    if (result.isConfirmed) {
      onPrintSurat(item);
    }
  };

  const renderStatusIcon = (status: PengajuanCuti['Status_Akhir']) => {
    if (status === 'Disetujui') return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    if (status === 'Ditolak') return <XCircle className="w-4 h-4 text-red-600 shrink-0" />;
    return <Clock className="w-4 h-4 text-amber-600 shrink-0" />;
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-slate-50/75 text-slate-900 no-print">
      {/* Background Photo with 75% Transparency (opacity-25) */}
      <img
        src={BACKGROUND_IMAGE_URL}
        alt=""
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover object-center opacity-25 pointer-events-none select-none z-0"
      />

      {/* Top Bar Contract: 3 zones */}
      <header className="bg-white/90 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Menu navigasi"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <a
              href="#beranda"
              className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 truncate"
            >
              GENTALA CUTI
            </a>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#beranda" className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0">
              Beranda
            </a>
            <a href="#layanan-utama" className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0">
              Layanan
            </a>
            <a href="#cek-status" className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0">
              Cek Status
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenLogin}
              className="px-3.5 sm:px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Akses Login
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer (< md) */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 text-sm font-medium text-slate-700">
            <a
              href="#beranda"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-slate-100"
            >
              Beranda
            </a>
            <a
              href="#layanan-utama"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-slate-100"
            >
              Layanan
            </a>
            <a
              href="#cek-status"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-slate-100"
            >
              Cek Status
            </a>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section
        id="beranda"
        className="relative z-10 bg-white/75 backdrop-blur-[2px] border-b border-slate-200/80"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14 grid lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center gap-4">
                {!logoError ? (
                  <img
                    src={logoLeftUrl}
                    alt={`Logo Sekolah ${pengaturan.nama_instansi}`}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className="w-16 h-16 object-contain rounded-xl border border-slate-200 bg-white p-1.5 shrink-0 shadow-xs"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl border border-slate-200 bg-white flex items-center justify-center shrink-0">
                    <Building2 className="w-7 h-7 text-teal-700" />
                  </div>
                )}
                <div className="text-xs text-slate-600 leading-relaxed">
                  <div className="font-semibold text-slate-800">
                    {pengaturan.pemerintah_daerah} · {pengaturan.dinas_induk}
                  </div>
                  <div className="font-semibold text-teal-700">
                    {(pengaturan.nama_instansi || 'SMP NEGERI 004 JAMBI').toUpperCase()}
                  </div>
                </div>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 tracking-tight leading-[1.15] max-w-2xl">
                <span className="block">GENTALA CUTI</span>
                <span className="block text-xl sm:text-2xl lg:text-[1.75rem] font-semibold text-slate-800 mt-1">
                  (Gerbang Elektronik Layanan Cuti)
                </span>
                <span className="block text-teal-700 mt-1">
                  {(pengaturan.nama_instansi || 'SMP NEGERI 004 JAMBI').toUpperCase()}
                </span>
              </h1>

              <p className="text-slate-700 text-base leading-relaxed max-w-2xl">
                Sistem informasi pengajuan izin cuti guru dan pegawai secara daring dengan validasi kuota otomatis, unggahan dokumen pendukung, serta verifikasi berjenjang oleh Kepala Tata Usaha dan Kepala Sekolah.
              </p>
            </div>

            {/* Quick Status Widget */}
            <div id="cek-status" className="bg-white/90 backdrop-blur-xs border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display font-semibold text-sm text-slate-900">
                  Cek Status Pengajuan Cepat
                </h2>
                <span className="text-xs text-slate-500">
                  Gunakan NIP atau ID Pengajuan (contoh: CT-20261110-001)
                </span>
              </div>

              <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Masukkan NIP, Nama Pegawai, atau ID Pengajuan..."
                  className="flex-1 min-w-0 px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="px-4 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>{searching ? 'Mencari...' : 'Lacak Status'}</span>
                </button>
              </form>

              {searchError && <p className="text-xs text-red-600">{searchError}</p>}

              {searchResults !== null && (
                <div className="pt-2 border-t border-slate-200 space-y-2.5 max-h-72 overflow-y-auto">
                  {searchResults.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      Tidak ada riwayat pengajuan cuti yang cocok dengan pencarian tersebut.
                    </p>
                  ) : (
                    searchResults.map((item) => (
                      <div
                        key={item.ID_Pengajuan}
                        className="bg-white border border-slate-200 rounded-lg p-3.5 text-xs space-y-2"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono-tabular font-semibold text-teal-700">
                            {item.ID_Pengajuan}
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                            {renderStatusIcon(item.Status_Akhir)}
                            {item.Status_Akhir}
                          </span>
                        </div>

                        <div className="text-slate-900 font-semibold">
                          {item.Nama_Pegawai} · {item.Jenis_Cuti} ({item.Lama_Hari} hari kerja)
                        </div>

                        <div className="text-slate-700">
                          <span className="font-medium text-slate-500">Alasan:</span> {item.Alasan_Cuti || '-'}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                          <div className="text-slate-500 flex flex-wrap gap-x-2.5 gap-y-1">
                            <span>
                              Periode: {formatTanggalIndonesia(item.Tanggal_Mulai)} s/d{' '}
                              {formatTanggalIndonesia(item.Tanggal_Selesai)}
                            </span>
                            <span>·</span>
                            <span>KTU: {item.Status_KTU}</span>
                            <span>·</span>
                            <span>Kepsek: {item.Status_Kepsek}</span>
                          </div>

                          {item.Status_Akhir === 'Disetujui' && (
                            <button
                              type="button"
                              onClick={() => handleCetakDariCekStatus(item)}
                              className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Cetak Surat</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* School Campus Visual / Video — auto-fits container dimensions */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="relative w-full aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[360px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-xs flex flex-col">
              {!heroError && resolvedHeroMedia.kind === 'image' ? (
                <>
                  <img
                    src={resolvedHeroMedia.srcUrl}
                    alt={`Lingkungan ${pengaturan.nama_instansi}`}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroError(true)}
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-5 text-white">
                    <div className="text-xs font-medium text-slate-200">{pengaturan.alamat_sekolah}</div>
                  </div>
                </>
              ) : !heroError && resolvedHeroMedia.kind === 'youtube' ? (
                <>
                  <div className="relative flex-1 min-h-[240px] w-full bg-slate-950">
                    <iframe
                      src={resolvedHeroMedia.autoplayEmbedUrl}
                      title={`Video ${pengaturan.nama_instansi}`}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  </div>
                  <div className="px-4 py-2.5 bg-slate-900 border-t border-slate-800 text-xs font-medium text-slate-200">
                    {pengaturan.alamat_sekolah}
                  </div>
                </>
              ) : !heroError && resolvedHeroMedia.kind === 'drive_video' ? (
                <>
                  <div className="relative flex-1 min-h-[240px] w-full bg-slate-950">
                    {!driveIframeFallback ? (
                      <video
                        ref={heroVideoRef}
                        key={resolvedHeroMedia.streamUrl}
                        src={resolvedHeroMedia.streamUrl}
                        autoPlay
                        muted
                        loop
                        controls
                        playsInline
                        preload="auto"
                        onCanPlay={(e) => {
                          if (e.currentTarget.paused) {
                            e.currentTarget.muted = true;
                            e.currentTarget.play().catch(() => {});
                          }
                        }}
                        onError={() => setDriveIframeFallback(true)}
                        className="w-full h-full object-contain bg-slate-950"
                      />
                    ) : (
                      <iframe
                        src={resolvedHeroMedia.embedUrl}
                        title={`Video ${pengaturan.nama_instansi}`}
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                      />
                    )}
                  </div>
                  <div className="px-4 py-2.5 bg-slate-900 border-t border-slate-800 text-xs font-medium text-slate-200">
                    {pengaturan.alamat_sekolah}
                  </div>
                </>
              ) : !heroError && resolvedHeroMedia.kind === 'video_file' ? (
                <>
                  <div className="relative flex-1 min-h-[240px] w-full bg-slate-950">
                    <video
                      ref={heroVideoRef}
                      key={resolvedHeroMedia.srcUrl}
                      src={resolvedHeroMedia.srcUrl}
                      autoPlay
                      muted
                      loop
                      controls
                      playsInline
                      preload="auto"
                      onCanPlay={(e) => {
                        if (e.currentTarget.paused) {
                          e.currentTarget.muted = true;
                          e.currentTarget.play().catch(() => {});
                        }
                      }}
                      onError={() => setHeroError(true)}
                      className="w-full h-full object-contain bg-slate-950"
                    />
                  </div>
                  <div className="px-4 py-2.5 bg-slate-900 border-t border-slate-800 text-xs font-medium text-slate-200">
                    {pengaturan.alamat_sekolah}
                  </div>
                </>
              ) : (
                <>
                  <div className="w-full flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500">
                    <Building2 className="w-12 h-12 text-slate-400 mb-3" />
                    <p className="font-display font-semibold text-slate-700">{pengaturan.nama_instansi}</p>
                    <p className="text-xs mt-1">{pengaturan.alamat_sekolah}</p>
                  </div>
                  <div className="px-4 py-2.5 bg-slate-900/90 text-xs font-medium text-slate-200">
                    {pengaturan.alamat_sekolah}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2 Main Central Cards */}
      <main id="layanan-utama" className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-12">
        <div className="text-center max-w-xl mx-auto mb-8">
          <h2 className="font-display text-2xl font-bold text-slate-900">Pilih Layanan Portal Cuti</h2>
          <p className="text-sm text-slate-700 mt-1.5">
            Pilih kartu di bawah untuk mengajukan permohonan cuti baru atau masuk ke dasbor verifikasi pejabat.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Kartu 1: Ingin Cuti?? */}
          <button
            type="button"
            onClick={onOpenPengajuan}
            className="group text-left bg-white/92 backdrop-blur-xs border border-slate-200 hover:border-teal-600 rounded-2xl p-8 transition-all hover:shadow-md flex flex-col justify-between gap-6 cursor-pointer"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
                <FileSignature className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900 group-hover:text-teal-700 transition-colors">
                  Ingin Cuti??
                </h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Layanan pengajuan cuti mandiri untuk guru dan pegawai menggunakan kode akses NIP terdaftar. Hitung hari kerja otomatis dan unggah dokumen pendukung.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between pt-4 border-t border-slate-100 text-sm font-semibold text-teal-700">
              <span>Buka Formulir Pengajuan</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>

          {/* Kartu 2: Akses Login */}
          <button
            type="button"
            onClick={onOpenLogin}
            className="group text-left bg-white/92 backdrop-blur-xs border border-slate-200 hover:border-slate-900 rounded-2xl p-8 transition-all hover:shadow-md flex flex-col justify-between gap-6 cursor-pointer"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900">Akses Login</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Portal khusus Kepala Tata Usaha, Kepala Sekolah, dan Admin Kepegawaian untuk verifikasi berjenjang, manajemen kuota cuti pegawai, cetak surat izin cuti, dan laporan rekapitulasi.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between pt-4 border-t border-slate-100 text-sm font-semibold text-slate-900">
              <span>Masuk ke Dasbor Pejabat</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>
        </div>

        {/* Alur Verifikasi */}
        <section className="mt-12 pt-10 border-t border-slate-200/80">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
            <h3 className="font-display text-lg font-bold text-slate-900">Alur Verifikasi &amp; Persetujuan</h3>
          </div>
          <div className="grid sm:grid-cols-3 gap-5 text-sm">
            <div className="bg-white/90 backdrop-blur-xs border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="font-mono-tabular text-xs font-semibold text-teal-700">01. Pengajuan Pegawai</div>
              <p className="font-semibold text-slate-900">Validasi Kuota &amp; Hari Kerja</p>
              <p className="text-slate-600 text-xs leading-relaxed">
                Sistem menghitung hari kerja efektif di luar akhir pekan dan hari libur nasional serta memeriksa sisa cuti tahunan.
              </p>
            </div>
            <div className="bg-white/90 backdrop-blur-xs border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="font-mono-tabular text-xs font-semibold text-teal-700">02. Verifikasi Kepala TU</div>
              <p className="font-semibold text-slate-900">Pemeriksaan Tahap 1</p>
              <p className="text-slate-600 text-xs leading-relaxed">
                Kepala Tata Usaha memeriksa berkas lampiran pendukung serta memberikan catatan sebelum diteruskan ke Kepala Sekolah.
              </p>
            </div>
            <div className="bg-white/90 backdrop-blur-xs border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="font-mono-tabular text-xs font-semibold text-teal-700">03. Persetujuan Kepala Sekolah</div>
              <p className="font-semibold text-slate-900">Keputusan Final &amp; Surat Resmi</p>
              <p className="text-slate-600 text-xs leading-relaxed">
                Persetujuan final otomatis memotong kuota cuti tahunan pegawai dan membuka blangko Surat Izin Cuti siap cetak.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 bg-white/90 backdrop-blur-xs border-t border-slate-200/80 py-5 px-4 text-center text-xs text-slate-600">
        {pengaturan.nama_instansi} · Sistem Pengajuan Cuti Guru &amp; Pegawai
      </footer>
    </div>
  );
};

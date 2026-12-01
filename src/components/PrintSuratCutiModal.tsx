import React, { useEffect, useState } from 'react';
import { Printer, Download, X } from 'lucide-react';
import type { PengajuanCuti, PengaturanSistem } from '../types/cuti.ts';
import { formatTanggalIndonesia, toIsoDateLocal } from '../utils/dateUtils.ts';
import { downloadSuratIzinCutiPdf } from '../utils/pdfGenerator.ts';
import {
  formatNomorSuratCuti,
  generateSuratQrDataUrl,
  isSuratQrVerified,
  triggerPrintWithFallback,
} from '../utils/suratCutiHelper.ts';

interface PrintSuratCutiModalProps {
  pengajuan: PengajuanCuti | null;
  pengaturan: PengaturanSistem;
  onClose: () => void;
}

export const PrintSuratCutiModal: React.FC<PrintSuratCutiModalProps> = ({
  pengajuan,
  pengaturan,
  onClose,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!pengajuan) {
      setQrDataUrl('');
      return () => {
        active = false;
      };
    }
    generateSuratQrDataUrl(pengajuan, pengaturan)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [pengajuan, pengaturan]);

  if (!pengajuan) return null;

  const todayFormatted = formatTanggalIndonesia(toIsoDateLocal(new Date()));
  const nomorSurat = formatNomorSuratCuti(pengaturan, pengajuan);
  const qrVerified = isSuratQrVerified(pengajuan);
  const leftLogo =
    pengaturan.logo_kiri_url ||
    pengaturan.kop_surat_url ||
    '/src/assets/images/logo_smpn4_jambi_1794892406851.jpg';
  const rightLogo = pengaturan.logo_kanan_url || '';

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadSuratIzinCutiPdf(pengajuan, pengaturan);
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintDirect = async () => {
    setPrinting(true);
    try {
      await triggerPrintWithFallback(() => downloadSuratIzinCutiPdf(pengajuan, pengaturan));
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl print-sheet">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50 sticky top-0 z-10 no-print">
          <h3 className="font-display font-bold text-sm text-slate-900">
            Pratinjau Blangko Surat Izin Cuti Resmi — {pengajuan.ID_Pengajuan}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? 'Menyiapkan PDF...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintDirect}
              disabled={printing || downloading}
              className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{printing ? 'Menyiapkan Cetak...' : 'Cetak Langsung'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-8 sm:p-10 text-black font-serif text-[13px] leading-relaxed">
          {/* Kop Surat Resmi dengan Logo Kiri dan Logo Kanan */}
          <div className="grid grid-cols-[80px_1fr_80px] items-center gap-4 border-b-4 border-double border-black pb-3 mb-6">
            <div className="flex items-center justify-center">
              {leftLogo ? (
                <img
                  src={leftLogo}
                  alt="Logo Kiri Instansi"
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 object-contain"
                />
              ) : null}
            </div>
            <div className="text-center">
              <div className="text-sm font-bold tracking-wide">{pengaturan.pemerintah_daerah}</div>
              <div className="text-sm font-bold tracking-wide">{pengaturan.dinas_induk}</div>
              <div className="text-lg font-bold tracking-wide uppercase">{pengaturan.nama_instansi}</div>
              <div className="text-[11px]">{pengaturan.alamat_sekolah}</div>
            </div>
            <div className="flex items-center justify-center">
              {rightLogo ? (
                <img
                  src={rightLogo}
                  alt="Logo Kanan Instansi"
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 object-contain"
                />
              ) : null}
            </div>
          </div>

          <div className="text-center mb-6">
            <div className="text-base font-bold underline tracking-wide">SURAT IZIN CUTI PEGAWAI</div>
            <div className="text-xs mt-0.5">
              Nomor: {nomorSurat}
            </div>
          </div>

          <p className="mb-3">
            Yang bertanda tangan di bawah ini Kepala {pengaturan.nama_instansi}, dengan ini memberikan izin cuti kepada Guru / Pegawai:
          </p>

          <table className="w-full border-collapse mb-5">
            <tbody>
              <tr>
                <td className="w-48 py-1 align-top">Nama Lengkap</td>
                <td className="w-4 py-1 align-top">:</td>
                <td className="py-1 font-bold">{pengajuan.Nama_Pegawai}</td>
              </tr>
              <tr>
                <td className="py-1 align-top">NIP</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">{pengajuan.NIP}</td>
              </tr>
              <tr>
                <td className="py-1 align-top">Pangkat / Golongan</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">{pengajuan.Pangkat_Golongan || '-'}</td>
              </tr>
              <tr>
                <td className="py-1 align-top">Jabatan</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">{pengajuan.Jabatan || '-'}</td>
              </tr>
              <tr>
                <td className="py-1 align-top">Unit Kerja</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">{pengajuan.Unit_Kerja || pengaturan.nama_instansi}</td>
              </tr>
              <tr>
                <td className="py-1 align-top">Jenis Cuti yang Diajukan</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1 font-bold">{pengajuan.Jenis_Cuti}</td>
              </tr>
              <tr>
                <td className="py-1 align-top">Alasan Cuti</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">{pengajuan.Alasan_Cuti}</td>
              </tr>
              <tr>
                <td className="py-1 align-top">Lamanya Cuti</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">
                  <strong>{pengajuan.Lama_Hari} hari kerja</strong>, terhitung mulai tanggal{' '}
                  {formatTanggalIndonesia(pengajuan.Tanggal_Mulai)} sampai dengan{' '}
                  {formatTanggalIndonesia(pengajuan.Tanggal_Selesai)}
                </td>
              </tr>
              <tr>
                <td className="py-1 align-top">Alamat Selama Cuti</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">{pengajuan.Alamat_Selama_Cuti}</td>
              </tr>
              <tr>
                <td className="py-1 align-top">Status Persetujuan Akhir</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1 font-bold">{pengajuan.Status_Akhir}</td>
              </tr>
            </tbody>
          </table>

          <div className="border border-black p-3 mb-6 text-xs space-y-1">
            <div>
              <strong>Catatan Verifikasi Kepala Tata Usaha ({pengajuan.Status_KTU}):</strong>{' '}
              {pengajuan.Catatan_KTU || '-'}
            </div>
            <div>
              <strong>Keputusan Kepala Sekolah ({pengajuan.Status_Kepsek}):</strong>{' '}
              {pengajuan.Catatan_Kepsek || '-'}
            </div>
          </div>

          <p className="mb-8">
            Demikian surat izin cuti ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya, dengan ketentuan agar pegawai yang bersangkutan menyerahkan tugas kedinasan sebelum menjalankan cuti.
          </p>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-6 mt-6">
            <div>
              <div>Mengetahui / Verifikasi Tahap I,</div>
              <div>Kepala Tata Usaha</div>
              <div className="h-20" />
              <div className="font-bold underline">{pengaturan.nama_ktu}</div>
              <div>NIP. {pengaturan.nip_ktu}</div>
            </div>

            <div className="flex flex-col items-center justify-center px-2 sm:px-4 text-center">
              {qrVerified && qrDataUrl ? (
                <>
                  <img
                    src={qrDataUrl}
                    alt="QR Code Verifikasi Surat Cuti"
                    className="w-32 h-32 object-contain bg-white [image-rendering:pixelated]"
                  />
                  <span className="text-[9px] font-sans text-slate-600 mt-1 max-w-[128px] leading-tight">
                    Verifikasi QR Resmi
                  </span>
                </>
              ) : (
                <div className="w-28 h-24 border border-dashed border-slate-300 bg-slate-50 rounded flex items-center justify-center p-2 text-[9px] font-sans text-slate-500 leading-tight">
                  {pengajuan.Status_Akhir === 'Ditolak'
                    ? 'Pengajuan ditolak (QR tidak aktif)'
                    : 'QR aktif setelah disetujui Kepala TU & Kepala Sekolah'}
                </div>
              )}
            </div>

            <div className="pl-2 sm:pl-4">
              <div>Jambi, {todayFormatted}</div>
              <div>Kepala {pengaturan.nama_instansi}</div>
              <div className="h-20" />
              <div className="font-bold underline">{pengaturan.nama_kepsek}</div>
              <div>NIP. {pengaturan.nip_kepsek}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

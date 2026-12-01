import QRCode from 'qrcode';
import Swal from 'sweetalert2';
import type { PengajuanCuti, PengaturanSistem } from '../types/cuti.ts';
import { formatTanggalIndonesia } from './dateUtils.ts';

export function formatNomorSuratCuti(
  pengaturan: PengaturanSistem,
  pengajuan: PengajuanCuti
): string {
  const prefix = String(pengaturan.prefix_nomor_surat || '800/SMPN04').trim();
  const tahun = String(pengaturan.tahun_anggaran_aktif || new Date().getFullYear()).trim();
  return `${prefix}/${pengajuan.ID_Pengajuan}/${tahun}`;
}

export function isSuratQrVerified(pengajuan: PengajuanCuti): boolean {
  return (
    pengajuan.Status_KTU === 'Disetujui' &&
    pengajuan.Status_Kepsek === 'Disetujui' &&
    pengajuan.Status_Akhir === 'Disetujui'
  );
}

function clampQrField(raw: string | undefined, maxLen = 65): string {
  const clean = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '-';
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3).trimEnd()}...`;
}

export function buildSuratQrPayload(
  pengajuan: PengajuanCuti,
  pengaturan: PengaturanSistem
): string {
  const nomorSurat = formatNomorSuratCuti(pengaturan, pengajuan);

  return [
    `SURAT IZIN CUTI RESMI - ${(pengaturan.nama_instansi || 'SMP NEGERI 004 JAMBI').toUpperCase()}`,
    `No. Surat: ${nomorSurat}`,
    `Nama: ${pengajuan.Nama_Pegawai}`,
    `Jabatan: ${clampQrField(pengajuan.Jabatan, 55)}`,
    `Unit Kerja: ${clampQrField(pengajuan.Unit_Kerja || pengaturan.nama_instansi, 55)}`,
    `Jenis Cuti: ${pengajuan.Jenis_Cuti}`,
    `Alasan: ${clampQrField(pengajuan.Alasan_Cuti, 65)}`,
    `Lama Cuti: ${pengajuan.Lama_Hari} hari kerja (${formatTanggalIndonesia(
      pengajuan.Tanggal_Mulai
    )} s/d ${formatTanggalIndonesia(pengajuan.Tanggal_Selesai)})`,
    `Alamat Cuti: ${clampQrField(pengajuan.Alamat_Selama_Cuti, 65)}`,
    `Keterangan: Dokumen ini SUDAH DISETUJUI oleh Kepala Tata Usaha dan Kepala Sekolah`,
  ].join('\n');
}

export async function generateSuratQrDataUrl(
  pengajuan: PengajuanCuti,
  pengaturan: PengaturanSistem
): Promise<string> {
  if (!isSuratQrVerified(pengajuan)) {
    return '';
  }
  const payload = buildSuratQrPayload(pengajuan, pengaturan);
  return QRCode.toDataURL(payload, {
    scale: 8,
    margin: 4,
    errorCorrectionLevel: 'L',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });
}

export async function triggerPrintWithFallback(
  onFallbackPdfDownload: () => Promise<void>
): Promise<void> {
  let printStarted = false;
  const markStarted = () => {
    printStarted = true;
  };

  window.addEventListener('beforeprint', markStarted, { once: true });
  const mql = typeof window.matchMedia === 'function' ? window.matchMedia('print') : null;
  const onMqlChange = (e: MediaQueryListEvent) => {
    if (e.matches) printStarted = true;
  };
  mql?.addEventListener?.('change', onMqlChange);

  try {
    window.print();
  } catch {
    // Blocked by iframe sandbox
  }

  await new Promise<void>((resolve) => {
    window.setTimeout(async () => {
      window.removeEventListener('beforeprint', markStarted);
      mql?.removeEventListener?.('change', onMqlChange);

      if (!printStarted) {
        try {
          await onFallbackPdfDownload();
          await Swal.fire({
            icon: 'info',
            title: 'PDF Siap Cetak Diunduh',
            text: 'Mode pratinjau aplikasi membatasi dialog cetak langsung browser. File PDF siap cetak otomatis diunduh agar dapat langsung dicetak (atau buka tautan aplikasi di tab penuh setelah dipublish).',
            confirmButtonColor: '#0f766e',
          });
        } catch (err) {
          await Swal.fire(
            'Gagal Mencetak',
            err instanceof Error ? err.message : 'Tidak dapat memicu cetak atau unduhan PDF.',
            'error'
          );
        }
      }
      resolve();
    }, 450);
  });
}

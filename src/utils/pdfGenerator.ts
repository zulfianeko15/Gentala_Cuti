import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { PengajuanCuti, PengaturanSistem } from '../types/cuti.ts';
import { formatTanggalIndonesia, toIsoDateLocal } from './dateUtils.ts';
import {
  formatNomorSuratCuti,
  generateSuratQrDataUrl,
  isSuratQrVerified,
} from './suratCutiHelper.ts';

function resolvePdfImageUrl(rawUrl: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (s.startsWith('/api/drive-image/')) return s;
  const lh3 = s.match(/lh3\.googleusercontent\.com\/d\/([-\w]{10,})/);
  if (lh3) return `/api/drive-image/${lh3[1]}`;
  const fileD = s.match(/drive\.google\.com\/file\/d\/([-\w]{10,})/);
  if (fileD) return `/api/drive-image/${fileD[1]}`;
  const idParam = s.match(/drive\.google\.com\/.*[?&]id=([-\w]{10,})/);
  if (idParam) return `/api/drive-image/${idParam[1]}`;
  return s;
}

async function loadImageAsDataUrl(url: string): Promise<{ dataUrl: string; format: string } | null> {
  const resolved = resolvePdfImageUrl(url);
  if (!resolved) return null;
  try {
    const res = await fetch(resolved);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to convert image'));
      reader.readAsDataURL(blob);
    });
    const format = dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
    return { dataUrl, format };
  } catch {
    return null;
  }
}

async function drawKopSuratPdf(
  doc: jsPDF,
  pengaturan: PengaturanSistem,
  pageWidth: number
): Promise<number> {
  const leftUrl =
    pengaturan.logo_kiri_url ||
    pengaturan.kop_surat_url ||
    '/src/assets/images/logo_smpn4_jambi_1794892406851.jpg';
  const rightUrl = pengaturan.logo_kanan_url || '';

  const [leftImg, rightImg] = await Promise.all([
    loadImageAsDataUrl(leftUrl),
    loadImageAsDataUrl(rightUrl),
  ]);

  const marginX = 14;
  if (leftImg) {
    doc.addImage(leftImg.dataUrl, leftImg.format, marginX, 12, 20, 20);
  }
  if (rightImg) {
    doc.addImage(rightImg.dataUrl, rightImg.format, pageWidth - marginX - 20, 12, 20, 20);
  }

  const centerX = pageWidth / 2;
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.text(String(pengaturan.pemerintah_daerah || 'PEMERINTAH KOTA JAMBI'), centerX, 16, {
    align: 'center',
  });
  doc.setFontSize(11);
  doc.text(String(pengaturan.dinas_induk || 'DINAS PENDIDIKAN'), centerX, 21, {
    align: 'center',
  });
  doc.setFontSize(14);
  doc.text(String(pengaturan.nama_instansi || 'SMP NEGERI 004 JAMBI').toUpperCase(), centerX, 27, {
    align: 'center',
  });
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.text(String(pengaturan.alamat_sekolah || ''), centerX, 32, {
    align: 'center',
    maxWidth: pageWidth - 68,
  });

  doc.setLineWidth(0.8);
  doc.line(marginX, 36, pageWidth - marginX, 36);
  doc.setLineWidth(0.25);
  doc.line(marginX, 37.2, pageWidth - marginX, 37.2);

  return 44;
}

export async function downloadLaporanRekapPdf(
  rows: PengajuanCuti[],
  pengaturan: PengaturanSistem,
  periodeLabel: string,
  totalHari: number,
  fileName: string
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = await drawKopSuratPdf(doc, pengaturan, pageWidth);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('LAPORAN REKAPITULASI PENGAJUAN CUTI GURU & PEGAWAI', pageWidth / 2, y, {
    align: 'center',
  });
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Periode: ${periodeLabel}  |  Total Pengajuan: ${rows.length}  |  Total Hari Kerja: ${totalHari} hari`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 5;

  const tableRows = rows.map((row, idx) => [
    String(idx + 1),
    row.ID_Pengajuan,
    row.NIP,
    row.Nama_Pegawai,
    row.Jenis_Cuti,
    `${row.Tanggal_Mulai} s/d ${row.Tanggal_Selesai}`,
    String(row.Lama_Hari),
    row.Status_Akhir,
  ]);

  autoTable(doc, {
    startY: y,
    head: [['No', 'ID Pengajuan', 'NIP', 'Nama Pegawai', 'Jenis Cuti', 'Tanggal Cuti', 'Hari', 'Status Akhir']],
    body:
      tableRows.length > 0
        ? tableRows
        : [['-', '-', '-', 'Tidak ada data pada periode filter yang dipilih.', '-', '-', '-', '-']],
    styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 27 },
      2: { cellWidth: 30 },
      6: { halign: 'right', cellWidth: 13 },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 20;
  let sigY = finalY + 12;
  if (sigY > 250) {
    doc.addPage();
    sigY = 20;
  }

  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  const todayStr = formatTanggalIndonesia(toIsoDateLocal(new Date()));

  doc.text('Mengetahui,', 18, sigY);
  doc.text('Kepala Tata Usaha', 18, sigY + 5);
  doc.setFont('times', 'bold');
  doc.text(pengaturan.nama_ktu, 18, sigY + 24);
  doc.setFont('times', 'normal');
  doc.text(`NIP. ${pengaturan.nip_ktu}`, 18, sigY + 29);

  const rightColX = pageWidth - 78;
  doc.text(`Jambi, ${todayStr}`, rightColX, sigY);
  doc.text(`Kepala ${pengaturan.nama_instansi}`, rightColX, sigY + 5);
  doc.setFont('times', 'bold');
  doc.text(pengaturan.nama_kepsek, rightColX, sigY + 24);
  doc.setFont('times', 'normal');
  doc.text(`NIP. ${pengaturan.nip_kepsek}`, rightColX, sigY + 29);

  doc.save(fileName);
}

export async function downloadSuratIzinCutiPdf(
  pengajuan: PengajuanCuti,
  pengaturan: PengaturanSistem
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = await drawKopSuratPdf(doc, pengaturan, pageWidth);

  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text('SURAT IZIN CUTI PEGAWAI', pageWidth / 2, y, { align: 'center' });
  y += 5;
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Nomor: ${formatNomorSuratCuti(pengaturan, pengajuan)}`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 9;

  doc.text(
    `Yang bertanda tangan di bawah ini Kepala ${pengaturan.nama_instansi}, dengan ini memberikan izin cuti kepada Guru / Pegawai:`,
    14,
    y,
    { maxWidth: pageWidth - 28 }
  );
  y += 10;

  const details: Array<[string, string, boolean?]> = [
    ['Nama Lengkap', pengajuan.Nama_Pegawai, true],
    ['NIP', pengajuan.NIP],
    ['Pangkat / Golongan', pengajuan.Pangkat_Golongan || '-'],
    ['Jabatan', pengajuan.Jabatan || '-'],
    ['Unit Kerja', pengajuan.Unit_Kerja || pengaturan.nama_instansi],
    ['Jenis Cuti yang Diajukan', pengajuan.Jenis_Cuti, true],
    ['Alasan Cuti', pengajuan.Alasan_Cuti || '-'],
    [
      'Lamanya Cuti',
      `${pengajuan.Lama_Hari} hari kerja, terhitung mulai tanggal ${formatTanggalIndonesia(
        pengajuan.Tanggal_Mulai
      )} s/d ${formatTanggalIndonesia(pengajuan.Tanggal_Selesai)}`,
    ],
    ['Alamat Selama Cuti', pengajuan.Alamat_Selama_Cuti || '-'],
    ['Status Akhir', pengajuan.Status_Akhir, true],
  ];

  const labelX = 14;
  const colonX = 60;
  const valueX = 64;
  const valueMaxWidth = pageWidth - 14 - valueX;
  const lineHeight = 4.8;

  doc.setFontSize(10);
  for (const [label, value, boldVal] of details) {
    doc.setFont('times', 'normal');
    doc.text(label, labelX, y);
    doc.text(':', colonX, y);
    doc.setFont('times', boldVal ? 'bold' : 'normal');
    const wrapped = doc.splitTextToSize(String(value || '-'), valueMaxWidth) as string[];
    doc.text(wrapped, valueX, y);
    y += Math.max(1, wrapped.length) * lineHeight + 1.4;
  }

  let nextY = y + 3;

  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  const ktuNote = doc.splitTextToSize(
    `Catatan Kepala Tata Usaha (${pengajuan.Status_KTU}): ${pengajuan.Catatan_KTU || '-'}`,
    pageWidth - 34
  ) as string[];
  const kepsekNote = doc.splitTextToSize(
    `Keputusan Kepala Sekolah (${pengajuan.Status_Kepsek}): ${pengajuan.Catatan_Kepsek || '-'}`,
    pageWidth - 34
  ) as string[];
  const boxHeight = Math.max(16, (ktuNote.length + kepsekNote.length) * 4.6 + 7);

  doc.setDrawColor(0);
  doc.rect(14, nextY, pageWidth - 28, boxHeight);
  doc.text(ktuNote, 17, nextY + 5.5);
  doc.text(kepsekNote, 17, nextY + 5.5 + ktuNote.length * 4.6 + 2);

  nextY += boxHeight + 7;
  doc.setFontSize(10);
  const closingLines = doc.splitTextToSize(
    'Demikian surat izin cuti ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya, dengan ketentuan agar pegawai yang bersangkutan menyerahkan tugas kedinasan sebelum menjalankan cuti.',
    pageWidth - 28
  ) as string[];
  doc.text(closingLines, 14, nextY);

  let sigY = nextY + closingLines.length * 4.8 + 8;
  if (sigY > 245) {
    doc.addPage();
    sigY = 20;
  }
  const todayStr = formatTanggalIndonesia(toIsoDateLocal(new Date()));

  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text('Mengetahui / Verifikasi Tahap I,', 14, sigY);
  doc.text('Kepala Tata Usaha', 14, sigY + 5);
  doc.setFont('times', 'bold');
  doc.text(pengaturan.nama_ktu, 14, sigY + 28);
  doc.setFont('times', 'normal');
  doc.text(`NIP. ${pengaturan.nip_ktu}`, 14, sigY + 33);

  const qrVerified = isSuratQrVerified(pengajuan);
  if (qrVerified) {
    try {
      const qrDataUrl = await generateSuratQrDataUrl(pengajuan, pengaturan);
      if (qrDataUrl) {
        const qrSize = 32;
        const qrX = (pageWidth - qrSize) / 2;
        const qrY = sigY;
        doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.text('Verifikasi QR Resmi', pageWidth / 2, qrY + qrSize + 3.5, { align: 'center' });
        doc.setFont('times', 'normal');
        doc.setFontSize(10);
      }
    } catch {
      // Abaikan jika generator QR gagal
    }
  } else {
    const boxW = 30;
    const boxH = 22;
    const boxX = (pageWidth - boxW) / 2;
    const boxY = sigY + 3;
    doc.setDrawColor(148, 163, 184);
    doc.rect(boxX, boxY, boxW, boxH);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    const pendingLabel =
      pengajuan.Status_Akhir === 'Ditolak'
        ? 'Pengajuan Ditolak\n(QR Tidak Aktif)'
        : 'QR Aktif Setelah\nDisetujui KTU &\nKepala Sekolah';
    doc.text(pendingLabel, pageWidth / 2, boxY + 8, { align: 'center' });
    doc.setTextColor(0, 0, 0);
    doc.setDrawColor(0, 0, 0);
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
  }

  const rightColX = pageWidth - 74;
  doc.text(`Jambi, ${todayStr}`, rightColX, sigY);
  doc.text(`Kepala ${pengaturan.nama_instansi}`, rightColX, sigY + 5);
  doc.setFont('times', 'bold');
  doc.text(pengaturan.nama_kepsek, rightColX, sigY + 28);
  doc.setFont('times', 'normal');
  doc.text(`NIP. ${pengaturan.nip_kepsek}`, rightColX, sigY + 33);

  doc.save(`Surat_Izin_Cuti_${pengajuan.ID_Pengajuan}.pdf`);
}

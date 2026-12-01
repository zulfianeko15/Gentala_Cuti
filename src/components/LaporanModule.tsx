import React, { useMemo, useState } from 'react';
import { Printer, FileSpreadsheet, Download } from 'lucide-react';
import Swal from 'sweetalert2';
import type { PengajuanCuti, PengaturanSistem } from '../types/cuti.ts';
import { formatTanggalIndonesia, getNamaBulan, toIsoDateLocal } from '../utils/dateUtils.ts';
import { downloadLaporanRekapPdf } from '../utils/pdfGenerator.ts';
import { triggerPrintWithFallback } from '../utils/suratCutiHelper.ts';

interface LaporanModuleProps {
  pengajuan: PengajuanCuti[];
  pengaturan: PengaturanSistem;
}

export const LaporanModule: React.FC<LaporanModuleProps> = ({ pengajuan, pengaturan }) => {
  const [bulan, setBulan] = useState<string>('ALL');
  const [tahun, setTahun] = useState<string>(pengaturan.tahun_anggaran_aktif || '2026');
  const [jenisCuti, setJenisCuti] = useState<string>('ALL');
  const [statusAkhir, setStatusAkhir] = useState<string>('ALL');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const filteredRows = useMemo(() => {
    return pengajuan.filter((row) => {
      const tgl = row.Tanggal_Mulai || row.Tanggal_Pengajuan || '';
      const matchTahun = !tahun || tgl.startsWith(tahun);
      const matchBulan = bulan === 'ALL' || tgl.slice(5, 7) === bulan;
      const matchJenis = jenisCuti === 'ALL' || row.Jenis_Cuti === jenisCuti;
      const matchStatus = statusAkhir === 'ALL' || row.Status_Akhir === statusAkhir;
      return matchTahun && matchBulan && matchJenis && matchStatus;
    });
  }, [pengajuan, bulan, tahun, jenisCuti, statusAkhir]);

  const totalHari = useMemo(
    () => filteredRows.reduce((acc, r) => acc + (Number(r.Lama_Hari) || 0), 0),
    [filteredRows]
  );

  const periodeLabel =
    bulan === 'ALL' ? `Semua Bulan Tahun ${tahun}` : `Bulan ${getNamaBulan(Number(bulan))} ${tahun}`;

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await downloadLaporanRekapPdf(
        filteredRows,
        pengaturan,
        periodeLabel,
        totalHari,
        `Rekap_Cuti_SMPN004_Jambi_${tahun}_${bulan}.pdf`
      );
    } catch (err) {
      await Swal.fire(
        'Gagal Membuat PDF',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mengekspor PDF.',
        'error'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'ID_Pengajuan',
      'Tanggal_Pengajuan',
      'NIP',
      'Nama_Pegawai',
      'Jenis_Cuti',
      'Tanggal_Mulai',
      'Tanggal_Selesai',
      'Lama_Hari',
      'Status_KTU',
      'Status_Kepsek',
      'Status_Akhir',
    ];
    const csvLines = [
      headers.join(','),
      ...filteredRows.map((row) =>
        headers
          .map((h) => {
            const val = String((row as unknown as Record<string, unknown>)[h] ?? '');
            return `"${val.replace(/"/g, '""')}"`;
          })
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Rekap_Cuti_SMPN004_Jambi_${tahun}_${bulan}.csv`;
    a.click();
  };

  const leftLogo =
    pengaturan.logo_kiri_url ||
    pengaturan.kop_surat_url ||
    '/src/assets/images/logo_smpn4_jambi_1794892406851.jpg';
  const rightLogo = pengaturan.logo_kanan_url || '';

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-end gap-4 no-print">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Filter Bulan</label>
          <select
            value={bulan}
            onChange={(e) => setBulan(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="ALL">Semua Bulan</option>
            {Array.from({ length: 12 }, (_, idx) => {
              const num = String(idx + 1).padStart(2, '0');
              return (
                <option key={num} value={num}>
                  {getNamaBulan(idx + 1)}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun</label>
          <input
            type="number"
            value={tahun}
            onChange={(e) => setTahun(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-2 text-xs w-28 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Cuti</label>
          <select
            value={jenisCuti}
            onChange={(e) => setJenisCuti(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="ALL">Semua Jenis Cuti</option>
            {pengaturan.komponen_cuti.map((k) => (
              <option key={k.id} value={k.nama}>
                {k.nama}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Status Akhir</label>
          <select
            value={statusAkhir}
            onChange={(e) => setStatusAkhir(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="ALL">Semua Status</option>
            <option value="Disetujui">Disetujui</option>
            <option value="Ditolak">Ditolak</option>
            <option value="Menunggu Verifikasi TU">Menunggu Verifikasi TU</option>
            <option value="Menunggu Persetujuan Kepsek">Menunggu Persetujuan Kepsek</option>
          </select>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Export Excel / CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{downloadingPdf ? 'Mengunduh...' : 'Download PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => triggerPrintWithFallback(handleDownloadPdf)}
            disabled={downloadingPdf}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak</span>
          </button>
        </div>
      </div>

      {/* Printable Report Sheet */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 print-sheet">
        <div className="grid grid-cols-[64px_1fr_64px] items-center gap-4 border-b-2 border-slate-900 pb-4 mb-5">
          <div className="flex items-center justify-center">
            {leftLogo ? (
              <img
                src={leftLogo}
                alt="Logo Kiri Sekolah"
                referrerPolicy="no-referrer"
                className="w-16 h-16 object-contain"
              />
            ) : null}
          </div>
          <div className="text-center">
            <div className="text-xs font-bold text-slate-700">
              {pengaturan.pemerintah_daerah} · {pengaturan.dinas_induk}
            </div>
            <h3 className="font-display font-bold text-base text-slate-900 uppercase">
              LAPORAN REKAPITULASI CUTI GURU & PEGAWAI — {pengaturan.nama_instansi}
            </h3>
            <div className="text-xs text-slate-600 mt-0.5">{pengaturan.alamat_sekolah}</div>
            <div className="text-xs text-slate-700 font-medium mt-1">
              Periode: {periodeLabel} · Total Pengajuan: {filteredRows.length} · Total Hari Kerja:{' '}
              {totalHari} hari
            </div>
          </div>
          <div className="flex items-center justify-center">
            {rightLogo ? (
              <img
                src={rightLogo}
                alt="Logo Kanan Sekolah"
                referrerPolicy="no-referrer"
                className="w-16 h-16 object-contain"
              />
            ) : null}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 border border-slate-300 text-slate-800">
                <th className="border border-slate-300 px-3 py-2 text-center w-10">No</th>
                <th className="border border-slate-300 px-3 py-2">ID Pengajuan</th>
                <th className="border border-slate-300 px-3 py-2">NIP</th>
                <th className="border border-slate-300 px-3 py-2">Nama Pegawai</th>
                <th className="border border-slate-300 px-3 py-2">Jenis Cuti</th>
                <th className="border border-slate-300 px-3 py-2">Tanggal Cuti</th>
                <th className="border border-slate-300 px-3 py-2 text-right">Hari</th>
                <th className="border border-slate-300 px-3 py-2">Status Akhir</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="border border-slate-300 px-4 py-6 text-center text-slate-500">
                    Tidak ada data cuti pada periode filter yang dipilih.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => (
                  <tr key={row.ID_Pengajuan} className="hover:bg-slate-50">
                    <td className="border border-slate-300 px-3 py-2 text-center font-mono-tabular">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
                      {row.ID_Pengajuan}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 font-mono-tabular">{row.NIP}</td>
                    <td className="border border-slate-300 px-3 py-2 font-medium">{row.Nama_Pegawai}</td>
                    <td className="border border-slate-300 px-3 py-2">{row.Jenis_Cuti}</td>
                    <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
                      {row.Tanggal_Mulai} s/d {row.Tanggal_Selesai}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono-tabular">
                      {row.Lama_Hari}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 font-semibold">{row.Status_Akhir}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-2 gap-8 mt-8 text-xs">
          <div>
            <div>Mengetahui,</div>
            <div>Kepala Tata Usaha</div>
            <div className="h-16" />
            <div className="font-bold underline">{pengaturan.nama_ktu}</div>
            <div className="font-mono-tabular">NIP. {pengaturan.nip_ktu}</div>
          </div>
          <div>
            <div>Jambi, {formatTanggalIndonesia(toIsoDateLocal(new Date()))}</div>
            <div>Kepala {pengaturan.nama_instansi}</div>
            <div className="h-16" />
            <div className="font-bold underline">{pengaturan.nama_kepsek}</div>
            <div className="font-mono-tabular">NIP. {pengaturan.nip_kepsek}</div>
          </div>
        </div>
      </div>
    </div>
  );
};

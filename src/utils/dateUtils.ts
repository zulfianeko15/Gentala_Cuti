export function hitungHariKerja(
  tanggalMulai: string,
  tanggalSelesai: string,
  aturanAkhirPekan: 'sabtu_minggu' | 'minggu_saja',
  daftarHariLibur: string[] = []
): number {
  if (!tanggalMulai || !tanggalSelesai) return 0;
  const start = new Date(tanggalMulai + 'T00:00:00');
  const end = new Date(tanggalSelesai + 'T00:00:00');
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return 0;

  const holidaySet = new Set(daftarHariLibur);
  let count = 0;
  const current = new Date(start);

  while (current <= end) {
    const day = current.getDay(); // 0 = Minggu, 6 = Sabtu
    const iso = toIsoDateLocal(current);
    const isWeekend =
      aturanAkhirPekan === 'sabtu_minggu' ? day === 0 || day === 6 : day === 0;
    if (!isWeekend && !holidaySet.has(iso)) {
      count++;
    }
    current.setDate(current.getDate() + 1);
  }
  return count;
}

export function toIsoDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatTanggalIndonesia(isoDate: string): string {
  if (!isoDate) return '-';
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  const monthIdx = parseInt(month, 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${parseInt(day, 10)} ${BULAN_ID[monthIdx]} ${year}`;
}

export function getNamaBulan(bulanIndex1Based: number): string {
  return BULAN_ID[bulanIndex1Based - 1] || '';
}

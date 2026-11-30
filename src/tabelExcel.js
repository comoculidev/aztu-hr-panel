// Tabelin Excel-i: HR-in nümunəsi ilə eyni görünüş, A4 albom, hər ay ayrı vərəq. İmza yerləri boşdur, əllə doldurulur.
import ExcelJS from 'exceljs';
import { MEZUNIYYET_NOVLERI } from './mezuniyyet.js';

const NAZIK = { style: 'thin' };
const CERCIVE = { top: NAZIK, left: NAZIK, bottom: NAZIK, right: NAZIK };
const ORTA = { horizontal: 'center', vertical: 'middle', wrapText: true };
const srift = (size, elave = {}) => ({ name: 'Arial', size, ...elave });
const gun = (t) => Number(t.slice(8));

export async function tabelExcel(tabel, { istifadeci }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = `AzTU HR paneli (${istifadeci})`;
  for (const ay of tabel.aylar) {
    const n = ay.gunler.length;
    const sonSutun = n + 4;
    const ws = wb.addWorksheet(ay.basliq.replace(',', ''), {
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '6:7',
        margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
      views: [{ state: 'frozen', xSplit: 3, ySplit: 7 }],
    });
    ws.columns = [{ width: 5 }, { width: 28 }, { width: 22 }, ...ay.gunler.map(() => ({ width: 4.2 })), { width: 11 }];

    const basliq = (r, metn, font) => {
      ws.mergeCells(r, 1, r, sonSutun);
      Object.assign(ws.getCell(r, 1), { value: metn, font, alignment: ORTA });
    };
    const tamAy = n === new Date(Date.UTC(Number(ay.ay.slice(0, 4)), Number(ay.ay.slice(5)), 0)).getUTCDate();
    const gunAraligi = n === 1 ? gun(ay.gunler[0]) : `${gun(ay.gunler[0])}–${gun(ay.gunler.at(-1))}`;
    basliq(1, tabel.sobe.ad, srift(12, { bold: true, underline: true }));
    basliq(2, '(Şöbənin adı)', srift(9, { bold: true }));
    basliq(4, 'İş vaxtından istifadənin uçotu cədvəli', srift(12, { bold: true }));
    basliq(5, tamAy ? ay.basliq : `${ay.basliq} (${gunAraligi})`, srift(12, { bold: true }));
    ws.getRow(1).height = 20;

    for (const [c, metn] of [[1, '№'], [2, 'Soyadı, adı, atasının adı'], [3, 'Vəzifəsi'], [sonSutun, 'İşə çıxdığı günlərin sayı']]) {
      ws.mergeCells(6, c, 7, c);
      ws.getCell(6, c).value = metn;
    }
    if (n > 1) ws.mergeCells(6, 4, 6, n + 3);
    ws.getCell(6, 4).value = n > 4 ? 'Ayın günləri' : 'Gün';
    ay.gunler.forEach((t, i) => { ws.getCell(7, 4 + i).value = gun(t); });
    for (const r of [6, 7]) {
      for (let c = 1; c <= sonSutun; c += 1) Object.assign(ws.getCell(r, c), { font: srift(9, { bold: true }), alignment: ORTA, border: CERCIVE });
    }
    ws.getRow(6).height = 26;
    ws.getRow(7).height = 20;

    ay.setirler.forEach((s, i) => {
      const r = 8 + i;
      const row = ws.getRow(r);
      row.values = [i + 1, `${s.soyad} ${s.ad}`.trim(), s.vezife, ...s.xanalar.map((x) => (x.deyer === '' ? null : x.deyer))];
      // düstur: HR xananı əl ilə dəyişəndə say özü yenilənir (saat yazılan günlər + ezamiyyət)
      const gunlerX = `${ws.getCell(r, 4).address}:${ws.getCell(r, n + 3).address}`;
      row.getCell(sonSutun).value = { result: s.isGunu,
        formula: `COUNTIF(${gunlerX},">0")+COUNTIF(${gunlerX},"${MEZUNIYYET_NOVLERI.ezamiyyet.kod}")` };
      for (let c = 1; c <= sonSutun; c += 1) {
        Object.assign(row.getCell(c), { font: srift(10), border: CERCIVE,
          alignment: c === 2 || c === 3 ? { vertical: 'middle', wrapText: true } : ORTA });
      }
      row.height = 28;
    });

    // imza yerləri; qısa aralıqda cədvəl dar olur, imza sahəsi onun sağına keçə bilər
    let r = 8 + ay.setirler.length + 2;
    for (const metn of ['Rəhbər (şöbə müdiri)', 'Cədvəlin aparılmasına görə məsul şəxs']) {
      Object.assign(ws.getCell(r, 2), { value: metn, font: srift(10), alignment: { horizontal: 'right', vertical: 'bottom', wrapText: true } });
      ws.getRow(r).height = 30;
      ws.getCell(r, 3).border = { bottom: NAZIK };
      Object.assign(ws.getCell(r + 1, 3), { value: '(adı, soyadı)', font: srift(8), alignment: ORTA });
      ws.mergeCells(r, 5, r, 10);
      ws.mergeCells(r + 1, 5, r + 1, 10);
      for (let c = 5; c <= 10; c += 1) ws.getCell(r, c).border = { bottom: NAZIK };
      Object.assign(ws.getCell(r + 1, 5), { value: 'imza', font: srift(8), alignment: ORTA });
      r += 3;
    }
  }
  return wb.xlsx.writeBuffer();
}

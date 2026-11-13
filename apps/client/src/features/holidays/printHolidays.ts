import { hoursLabel, type HolidayRecord } from '@ems/shared';

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const displayDate = (iso: string) => iso.split('-').reverse().join('-');

/** Opens a printable page (college logo on top, holidays in a table). Choose "Save as PDF" in the print dialog. */
export function printHolidays(year: number, holidays: HolidayRecord[]) {
  const logo = new URL(`${import.meta.env.BASE_URL}college-logo.svg`, window.location.origin).href;
  const rows = holidays
    .map(
      (h, i) =>
        `<tr><td>${i + 1}</td><td>${displayDate(h.date)}</td><td>${escapeHtml(h.day)}</td><td>${escapeHtml(h.nature)}</td><td>${escapeHtml(hoursLabel(h))}</td></tr>`,
    )
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Holidays ${year}</title>
<style>
  @page { size: A4; margin: 15mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; }
  header { text-align: center; margin-bottom: 14px; }
  header img { height: 80px; }
  h1 { font-size: 20px; margin: 6px 0 0; }
  h2 { font-size: 15px; font-weight: normal; margin: 4px 0 0; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border: 1px solid #444; padding: 5px 8px; text-align: left; }
  th { background: #e5e7eb; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
</style></head><body>
<header><img id="logo" src="${logo}" alt="College logo"><h1>List of Holidays</h1><h2>Year ${year}</h2></header>
<table><thead><tr><th>S.No</th><th>Date</th><th>Day</th><th>Nature</th><th>Hours</th></tr></thead><tbody>${rows}</tbody></table>
</body></html>`;

  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentWindow?.document;
  if (!doc || !frame.contentWindow) return frame.remove();
  doc.open();
  doc.write(html);
  doc.close();
  const win = frame.contentWindow;
  const go = () => {
    win.focus();
    win.print();
    setTimeout(() => frame.remove(), 1000);
  };
  const img = doc.getElementById('logo') as HTMLImageElement;
  if (img.complete) go();
  else {
    img.onload = go;
    img.onerror = go;
  }
}

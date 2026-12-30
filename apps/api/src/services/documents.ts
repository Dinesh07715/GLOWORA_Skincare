import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import type { Response } from 'express';
import { rupees } from '../lib/money.js';
import { getSettings } from './settings.js';

const money = (p: number) => 'Rs. ' + (p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (d?: Date) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');
/** The built-in PDF font covers Latin-1 only. */
const t = (s: unknown) => String(s ?? '').replace(/₹/g, 'Rs. ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[^\x20-\xff\n]/g, '?');
const pdf = (res: Response, name: string) => { const d = new PDFDocument({ size: 'A4', margin: 40, info: { Title: name } }); res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `inline; filename="${name.replace(/[^\w.-]/g, '-')}.pdf"`); return d; };
/** Resolves once the whole file is sent, so an error midway cannot be followed by a second response. */
const finish = (d: PDFKit.PDFDocument, res: Response) => new Promise<void>((ok, no) => { const parts: Buffer[] = []; d.on('data', (b) => parts.push(b)); d.on('error', no); d.on('end', () => { res.end(Buffer.concat(parts)); ok(); }); d.end(); });
const addr = (a: any) => [a.name, a.line1, a.line2, a.landmark, `${a.city}, ${a.state} ${a.pincode}`, `Phone: ${a.phone}`].filter(Boolean).map(t).join('\n');

function table(d: PDFKit.PDFDocument, cols: { label: string; w: number; right?: boolean }[], rows: string[][]) {
  const line = (cells: string[], bold = false) => {
    d.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5);
    const h = Math.max(...cells.map((c, i) => d.heightOfString(t(c), { width: cols[i]!.w - 6 }))) + 8;
    if (d.y + h > d.page.height - 60) d.addPage();
    const y = d.y; let x = 40;
    cells.forEach((c, i) => { d.text(t(c), x + 3, y + 4, { width: cols[i]!.w - 6, align: cols[i]!.right ? 'right' : 'left' }); x += cols[i]!.w; });
    d.moveTo(40, y + h).lineTo(x, y + h).lineWidth(0.5).strokeColor('#cccccc').stroke(); d.x = 40; d.y = y + h;
  };
  line(cols.map((c) => c.label), true); rows.forEach((r) => line(r));
}
export async function invoicePdf(res: Response, o: any) {
  const s = await getSettings(), d = pdf(res, `Invoice ${o.invoiceNumber ?? o.number}`), seller = s.store;
  d.font('Helvetica-Bold').fontSize(18).text(t(seller.legalName || seller.name)).font('Helvetica').fontSize(9).text(t([seller.address, `${seller.city} ${seller.state} ${seller.pincode}`, s.tax.gstin && `GSTIN: ${s.tax.gstin}`, seller.email, seller.phone].filter(Boolean).join('\n')));
  d.font('Helvetica-Bold').fontSize(13).text(o.invoiceNumber ? (s.tax.gstin ? 'TAX INVOICE' : 'INVOICE') : 'PROFORMA (not yet invoiced)', 300, 40, { width: 255, align: 'right' }).font('Helvetica').fontSize(9).text(t(`${o.invoiceNumber ? `Invoice: ${o.invoiceNumber}\nDate: ${day(o.invoicedAt)}\n` : ''}Order: ${o.number}\nOrder date: ${day(o.placedAt ?? o.createdAt)}\nPayment: ${{ cod: 'Cash on delivery', online: 'Paid online', wallet: 'Wallet' }[o.paymentMethod as string]}`), { width: 255, align: 'right' });
  if (o.isTest) d.fillColor('#b00020').text('TEST ORDER - no money was collected', { width: 255, align: 'right' }).fillColor('black');
  d.y = Math.max(d.y, 130) + 12; const y = d.y;
  d.font('Helvetica-Bold').text('Bill to', 40, y).font('Helvetica').text(addr(o.billingAddress ?? o.address) + (o.gstin ? `\nGSTIN: ${o.gstin}` : ''), { width: 240 }); const y1 = d.y;
  d.font('Helvetica-Bold').text('Ship to', 300, y).font('Helvetica').text(addr(o.address), { width: 240 }); d.x = 40; d.y = Math.max(y1, d.y) + 14;
  table(d, [{ label: 'Item', w: 175 }, { label: 'HSN', w: 50 }, { label: 'Qty', w: 30, right: true }, { label: 'Price', w: 60, right: true }, { label: 'Discount', w: 55, right: true }, { label: 'Taxable', w: 60, right: true }, { label: 'GST', w: 60, right: true }, { label: 'Total', w: 65, right: true }],
    o.items.map((i: any) => [`${i.name}${i.variantTitle ? ` - ${i.variantTitle}` : ''}${i.gift ? ' (free gift)' : ''}\n${i.sku}`, i.hsn || '-', String(i.qty), rupees(i.unitPrice), rupees(i.discount), rupees(i.taxable), `${rupees(i.tax)}\n(${i.gstRate}%)`, rupees(i.total)]));
  d.moveDown(0.8);
  const row = (k: string, v: string, bold = false) => { if (d.y > d.page.height - 70) d.addPage(); const yy = d.y; d.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5).text(k, 320, yy, { width: 130 }).text(v, 450, yy, { width: 105, align: 'right' }); d.y = yy + 15; };
  row('Items', money(o.subtotal)); if (o.discountTotal) row('Discount', '- ' + money(o.discountTotal)); row('Delivery', o.shippingFee ? money(o.shippingFee) : 'Free'); if (o.codFee) row('Cash on delivery fee', money(o.codFee));
  if (o.taxSplit?.igst) row(`IGST${o.taxInclusive ? ' (included)' : ''}`, money(o.taxSplit.igst)); else { row(`CGST${o.taxInclusive ? ' (included)' : ''}`, money(o.taxSplit?.cgst ?? 0)); row(`SGST${o.taxInclusive ? ' (included)' : ''}`, money(o.taxSplit?.sgst ?? 0)); }
  row('Total', money(o.total), true); if (o.walletUsed) { row('Paid from wallet', '- ' + money(o.walletUsed)); row(o.paymentMethod === 'cod' ? 'To collect' : 'Paid', money(o.amountDue), true); }
  d.moveDown(2).font('Helvetica').fontSize(8).fillColor('#666666').text(t(s.invoice.footer), 40, d.y, { width: 515, align: 'center' }); await finish(d, res);
}
export async function packingSlipPdf(res: Response, o: any, ship?: any) {
  const s = await getSettings(), d = pdf(res, `Packing slip ${o.number}`);
  d.font('Helvetica-Bold').fontSize(18).text(t(s.store.name)).fontSize(13).text(`Packing slip: ${o.number}`).font('Helvetica').fontSize(10).text(`Ordered ${day(o.placedAt ?? o.createdAt)}${ship?.awb ? `   Courier: ${t(ship.courier)}   Tracking: ${t(ship.awb)}` : ''}`).moveDown();
  d.font('Helvetica-Bold').fontSize(12).text('Deliver to').font('Helvetica').text(addr(o.address)).moveDown();
  d.font('Helvetica-Bold').text(o.paymentMethod === 'cod' ? `CASH ON DELIVERY - collect ${money(o.amountDue)}` : 'PREPAID - collect nothing').moveDown();
  table(d, [{ label: 'Packed', w: 50 }, { label: 'Item', w: 285 }, { label: 'SKU', w: 130 }, { label: 'Qty', w: 50, right: true }], o.items.map((i: any) => ['[   ]', `${i.name}${i.variantTitle ? ` - ${i.variantTitle}` : ''}${i.gift ? ' (free gift)' : ''}`, i.sku, String(i.qty)]));
  if (o.customerNote) d.moveDown().font('Helvetica-Bold').text('Customer note').font('Helvetica').text(t(o.customerNote)); await finish(d, res);
}

export interface Column { key: string; label: string; type?: 'money' | 'date' | 'number' | 'percent' }
export interface Sheet { title: string; columns: Column[]; rows: Record<string, any>[]; note?: string }
const cell = (c: Column, v: any) => (v == null ? '' : c.type === 'money' ? rupees(v) : c.type === 'date' ? new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : String(v));
/** A leading = + - @ would run as a formula when staff open the file. */
const safeCell = (v: string) => (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? "'" + v : v);
export const toCsv = (s: Sheet) => '\ufeff' + [s.columns.map((c) => c.label), ...s.rows.map((r) => s.columns.map((c) => safeCell(cell(c, r[c.key]))))].map((r) => r.map((v) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\r\n');
export async function sendSheet(res: Response, s: Sheet, format: 'csv' | 'xlsx') {
  const name = `${s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.${format}`;
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  if (format === 'csv') { res.type('text/csv; charset=utf-8').send(toCsv(s)); return; }
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(s.title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  ws.columns = s.columns.map((c) => ({ header: c.label, key: c.key, width: Math.max(12, c.label.length + 4), style: c.type === 'money' ? { numFmt: '#,##0.00' } : c.type === 'date' ? { numFmt: 'dd-mmm-yyyy hh:mm' } : {} }));
  for (const r of s.rows) ws.addRow(Object.fromEntries(s.columns.map((c) => { const v = r[c.key]; return [c.key, v == null ? '' : c.type === 'money' ? v / 100 : c.type === 'date' ? new Date(new Date(v).getTime() + 330 * 60_000) : typeof v === 'object' ? String(v) : typeof v === 'string' ? safeCell(v) : v]; })));
  ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }];
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(Buffer.from(await wb.xlsx.writeBuffer()));
}

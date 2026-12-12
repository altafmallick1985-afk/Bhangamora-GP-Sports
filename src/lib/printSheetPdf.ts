import { jsPDF } from 'jspdf';

export interface TablePdfColumn {
  label: string;
  width: number;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
}

export interface OfficialTablePdfOptions {
  brandTitle?: string;
  sheetTitle: string;
  subtitle: string;
  columns: TablePdfColumn[];
  rows: string[][];
  leftSignature?: string;
  rightSignature?: string;
  fileName: string;
}

function fitCellText(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = text.trim();
  if (!clean) return '—';
  if (doc.getTextWidth(clean) <= maxWidth) return clean;
  let truncated = clean;
  while (truncated.length > 1 && doc.getTextWidth(`${truncated}…`) > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}…`;
}

export function downloadOfficialTablePdf(options: OfficialTablePdfOptions): void {
  const {
    brandTitle = 'BHANGAMORA GP SPORTS',
    sheetTitle,
    subtitle,
    columns,
    rows,
    leftSignature = 'Event Judge / Teacher-in-Charge',
    rightSignature = 'Convener / Secretary Signature',
    fileName,
  } = options;

  if (rows.length === 0) return;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 297;
  const pageH = 210;
  const marginX = 10;
  const contentW = pageW - marginX * 2; // 277mm

  // Scale column widths proportionally to fill exact contentW
  const rawTotalW = columns.reduce((sum, c) => sum + c.width, 0) || contentW;
  const scaledCols = columns.map((c) => ({
    ...c,
    width: (c.width / rawTotalW) * contentW,
  }));

  const todayStr = (() => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  })();

  const drawHeader = (pageNumber: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(brandTitle, pageW / 2, 13.5, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(180, 83, 9);
    doc.text(sheetTitle.toUpperCase(), pageW / 2, 19.5, { align: 'center' });

    // Metadata strip
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.rect(marginX, 23, contentW, 9.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(fitCellText(doc, subtitle, contentW - 76), marginX + 2.5, 28.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Total: ${rows.length}   |   Date: ${todayStr}   |   Page ${pageNumber}`,
      marginX + contentW - 2.5,
      28.8,
      { align: 'right' },
    );
  };

  const drawTableHeader = (y: number): number => {
    const headerH = 8;
    doc.setFillColor(30, 41, 59);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentW, headerH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);

    let x = marginX;
    for (const col of scaledCols) {
      if (x > marginX) {
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.28);
        doc.line(x, y, x, y + headerH);
      }
      const label = fitCellText(doc, col.label, col.width - 3);
      if (col.align === 'center') {
        doc.text(label, x + col.width / 2, y + 5.2, { align: 'center' });
      } else if (col.align === 'right') {
        doc.text(label, x + col.width - 2, y + 5.2, { align: 'right' });
      } else {
        doc.text(label, x + 2, y + 5.2);
      }
      x += col.width;
    }

    return y + headerH;
  };

  let pageNumber = 1;
  drawHeader(pageNumber);
  let y = drawTableHeader(35.5);
  const rowH = 7.6;
  const maxBodyY = pageH - 26;

  rows.forEach((rowValues, rowIdx) => {
    if (y + rowH > maxBodyY) {
      doc.addPage('a4', 'landscape');
      pageNumber += 1;
      drawHeader(pageNumber);
      y = drawTableHeader(35.5);
    }

    if (rowIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y, contentW, rowH, 'F');
    }

    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentW, rowH);

    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);

    let x = marginX;
    scaledCols.forEach((col, colIdx) => {
      if (x > marginX) {
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.3);
        doc.line(x, y, x, y + rowH);
      }

      const rawVal = rowValues[colIdx] ?? '';
      const display = rawVal === '' ? '' : fitCellText(doc, rawVal, col.width - 3.5);
      if (display) {
        doc.setFont('helvetica', col.bold ? 'bold' : 'normal');
        if (col.align === 'center') {
          doc.text(display, x + col.width / 2, y + 5, { align: 'center' });
        } else if (col.align === 'right') {
          doc.text(display, x + col.width - 2, y + 5, { align: 'right' });
        } else {
          doc.text(display, x + 2, y + 5);
        }
      }
      x += col.width;
    });

    y += rowH;
  });

  // Signature Footer on the final page
  const sigY = Math.max(y + 15, pageH - 16);
  const finalSigY = sigY > pageH - 11 ? (doc.addPage('a4', 'landscape'), pageH - 20) : sigY;

  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.3);
  doc.line(marginX + 4, finalSigY, marginX + 70, finalSigY);
  doc.line(pageW - marginX - 70, finalSigY, pageW - marginX - 4, finalSigY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  doc.text(leftSignature, marginX + 37, finalSigY + 4.5, { align: 'center' });
  doc.text(rightSignature, pageW - marginX - 37, finalSigY + 4.5, { align: 'center' });

  doc.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
}

/**
 * Triggers native browser printing (`window.print()`). If running inside a restricted
 * embedded iframe where `window.print()` is silently blocked, automatically falls back
 * to downloading a crisp, print-ready Landscape A4 PDF.
 */
export function triggerPrintWithPdfFallback(
  onFallbackPdf: () => void,
): 'printed' | 'pdf_fallback' {
  let beforePrintFired = false;
  const onBeforePrint = () => {
    beforePrintFired = true;
  };
  window.addEventListener('beforeprint', onBeforePrint, { once: true });

  const startedAt = Date.now();
  try {
    window.print();
  } catch {
    beforePrintFired = false;
  } finally {
    window.removeEventListener('beforeprint', onBeforePrint);
  }

  const elapsedMs = Date.now() - startedAt;
  if (!beforePrintFired && elapsedMs < 120) {
    onFallbackPdf();
    return 'pdf_fallback';
  }
  return 'printed';
}

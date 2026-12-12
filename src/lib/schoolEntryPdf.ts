import { jsPDF } from 'jspdf';
import { SPORTS_EVENTS } from '../data/events';
import type { AgeGroup, EventId, Gender } from '../types/sports';

export interface SchoolEntryPdfRow {
  participantName: string;
  fatherName: string;
  dob: string;
  studentClass: string;
  gender: Gender;
  group: AgeGroup;
  event: EventId;
}

function sanitizeFileSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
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

export function downloadSchoolEntryPdf(params: {
  schoolName: string;
  udiseCode: string;
  submissionId?: string;
  entries: SchoolEntryPdfRow[];
}): void {
  const { schoolName, udiseCode, submissionId, entries } = params;
  if (entries.length === 0) return;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 297;
  const pageH = 210;
  const marginX = 12;
  const contentW = pageW - marginX * 2; // 273mm

  const columns = [
    { key: 'sl', label: 'SL', width: 11, align: 'center' as const },
    { key: 'name', label: "PARTICIPANT'S NAME", width: 52, align: 'left' as const },
    { key: 'father', label: "FATHER'S NAME", width: 50, align: 'left' as const },
    { key: 'dob', label: 'D.O.B', width: 25, align: 'center' as const },
    { key: 'cls', label: 'CLASS', width: 16, align: 'center' as const },
    { key: 'gender', label: 'BOYS/GIRLS', width: 24, align: 'center' as const },
    { key: 'group', label: 'GROUP', width: 17, align: 'center' as const },
    { key: 'event', label: 'EVENT', width: 38, align: 'left' as const },
    { key: 'remarks', label: 'REMARKS', width: 40, align: 'left' as const },
  ];

  const todayStr = (() => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  })();

  const drawHeader = (pageNumber: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text('BHANGAMORA GP SPORTS', pageW / 2, 15, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(180, 83, 9);
    doc.text('PRIMARY SCHOOL SPORTS – SUBMITTED SCHOOL ENTRY SHEET', pageW / 2, 21.5, {
      align: 'center',
    });

    // School info strip
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.rect(marginX, 25, contentW, 13, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`School Name: ${schoolName}`, marginX + 3, 30.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const metaRight = `U-DISE: ${udiseCode}   |   Total Entries: ${entries.length}   |   Date: ${todayStr}   |   Page ${pageNumber}`;
    doc.text(metaRight, marginX + contentW - 3, 30.5, { align: 'right' });

    if (submissionId) {
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`Submission Ref: ${submissionId}   ·   Status: Final Submitted (Locked)`, marginX + 3, 35.5);
    }
  };

  const drawTableHeader = (y: number): number => {
    const headerH = 8.5;
    doc.setFillColor(30, 41, 59);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentW, headerH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);

    let x = marginX;
    for (const col of columns) {
      if (x > marginX) {
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.28);
        doc.line(x, y, x, y + headerH);
      }
      if (col.align === 'center') {
        doc.text(col.label, x + col.width / 2, y + 5.6, { align: 'center' });
      } else {
        doc.text(col.label, x + 2.2, y + 5.6);
      }
      x += col.width;
    }
    return y + headerH;
  };

  let pageNumber = 1;
  drawHeader(pageNumber);
  let y = drawTableHeader(42);
  const rowH = 8;
  const maxBodyY = pageH - 28;

  entries.forEach((row, index) => {
    if (y + rowH > maxBodyY) {
      doc.addPage('a4', 'landscape');
      pageNumber += 1;
      drawHeader(pageNumber);
      y = drawTableHeader(42);
    }

    // Zebra striping
    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y, contentW, rowH, 'F');
    }

    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentW, rowH);

    const values: Record<string, string> = {
      sl: String(index + 1),
      name: row.participantName,
      father: row.fatherName,
      dob: row.dob || '—',
      cls: row.studentClass || '—',
      gender: row.gender === 'boys' ? 'BOYS' : 'GIRLS',
      group: row.group,
      event: SPORTS_EVENTS[row.event]?.nameEn ?? row.event,
      remarks: '',
    };

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);

    let x = marginX;
    for (const col of columns) {
      if (x > marginX) {
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.3);
        doc.line(x, y, x, y + rowH);
      }
      const rawText = values[col.key] ?? '';
      const display = col.key === 'remarks' ? '' : fitCellText(doc, rawText, col.width - 4);
      if (display) {
        if (col.key === 'name') {
          doc.setFont('helvetica', 'bold');
        } else {
          doc.setFont('helvetica', 'normal');
        }
        if (col.align === 'center') {
          doc.text(display, x + col.width / 2, y + 5.3, { align: 'center' });
        } else {
          doc.text(display, x + 2.2, y + 5.3);
        }
      }
      x += col.width;
    }

    y += rowH;
  });

  // Signature Footer on the last page
  const sigY = Math.max(y + 16, pageH - 18);
  const finalSigY = sigY > pageH - 12 ? (doc.addPage('a4', 'landscape'), pageH - 22) : sigY;

  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.3);
  doc.line(marginX + 4, finalSigY, marginX + 68, finalSigY);
  doc.line(pageW - marginX - 74, finalSigY, pageW - marginX - 4, finalSigY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Date & School Seal', marginX + 36, finalSigY + 4.5, { align: 'center' });
  doc.text(
    'Signature of Head Teacher / Teacher-in-Charge',
    pageW - marginX - 39,
    finalSigY + 4.5,
    { align: 'center' },
  );

  const fileSlug = sanitizeFileSlug(schoolName) || udiseCode;
  doc.save(`School_Entry_${fileSlug}_${udiseCode}.pdf`);
}

import { jsPDF } from 'jspdf';
import type { CertificateRecordItem } from '../components/CertificateSheet';
import { SPORTS_EVENTS } from '../data/events';

const POSITION_TEXT: Record<'1st' | '2nd' | '3rd', string> = {
  '1st': 'First (1st)',
  '2nd': 'Second (2nd)',
  '3rd': 'Third (3rd)',
};

function formatSchoolForBody(schoolName: string): { text: string; needsSchoolSuffix: boolean } {
  const trimmed = schoolName.trim();
  if (!trimmed) {
    return { text: '', needsSchoolSuffix: true };
  }
  const endsWithSchool = /\bschool\.?$/i.test(trimmed);
  return { text: trimmed, needsSchoolSuffix: !endsWithSchool };
}

interface RichSegment {
  text: string;
  bold?: boolean;
  underlineDotted?: boolean;
  minWidth?: number;
}

function drawDottedLine(doc: jsPDF, x1: number, y: number, x2: number, color: [number, number, number]) {
  doc.setDrawColor(color[0], color[1], color[2]);
  doc.setLineWidth(0.28);
  const step = 1.4;
  for (let x = x1; x < x2; x += step) {
    doc.line(x, y, Math.min(x + 0.55, x2), y);
  }
}

function drawFieldWithDottedLine(
  doc: jsPDF,
  label: string,
  value: string,
  x: number,
  y: number,
  totalWidth: number,
  fontSize = 11.5,
) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fontSize);
  doc.setTextColor(15, 23, 42);
  doc.text(label, x, y);

  const labelW = doc.getTextWidth(label) + 2;
  const lineStartX = x + labelW;
  const lineEndX = x + totalWidth;
  const availW = Math.max(20, lineEndX - lineStartX);

  drawDottedLine(doc, lineStartX, y + 1.2, lineEndX, [51, 65, 85]);

  if (value) {
    doc.setFont('helvetica', 'bold');
    let valueFontSize = fontSize;
    doc.setFontSize(valueFontSize);
    while (valueFontSize > 8 && doc.getTextWidth(value) > availW - 3) {
      valueFontSize -= 0.5;
      doc.setFontSize(valueFontSize);
    }
    doc.setTextColor(2, 6, 23);
    doc.text(value, lineStartX + 2, y);
  }
}

function drawRichParagraph(
  doc: jsPDF,
  segments: RichSegment[],
  startX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  fontSize = 11.5,
): number {
  interface Token {
    text: string;
    bold: boolean;
    underlineDotted: boolean;
    width: number;
    isSpace: boolean;
  }

  const tokens: Token[] = [];
  for (const seg of segments) {
    if (seg.underlineDotted) {
      doc.setFont('helvetica', seg.bold ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
      const displayText = seg.text.trim();
      const textW = displayText ? doc.getTextWidth(displayText) + 5 : 0;
      const w = Math.min(maxWidth, Math.max(seg.minWidth ?? 24, textW));
      tokens.push({
        text: displayText,
        bold: Boolean(seg.bold),
        underlineDotted: true,
        width: w,
        isSpace: false,
      });
    } else {
      const parts = seg.text.split(/(\s+)/);
      for (const part of parts) {
        if (!part) continue;
        doc.setFont('helvetica', seg.bold ? 'bold' : 'normal');
        doc.setFontSize(fontSize);
        tokens.push({
          text: part,
          bold: Boolean(seg.bold),
          underlineDotted: false,
          width: doc.getTextWidth(part),
          isSpace: /^\s+$/.test(part),
        });
      }
    }
  }

  const lines: Token[][] = [];
  let currentLine: Token[] = [];
  let currentWidth = 0;

  for (const tok of tokens) {
    if (currentLine.length === 0 && tok.isSpace) {
      continue;
    }
    if (currentLine.length > 0 && currentWidth + tok.width > maxWidth) {
      while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
        currentLine.pop();
      }
      lines.push(currentLine);
      currentLine = tok.isSpace ? [] : [tok];
      currentWidth = tok.isSpace ? 0 : tok.width;
    } else {
      currentLine.push(tok);
      currentWidth += tok.width;
    }
  }
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }

  let y = startY;
  for (const line of lines) {
    let x = startX;
    for (const tok of line) {
      doc.setFont('helvetica', tok.bold ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
      if (tok.underlineDotted) {
        drawDottedLine(doc, x, y + 1.2, x + tok.width, [51, 65, 85]);
        if (tok.text) {
          let fitSize = fontSize;
          doc.setFontSize(fitSize);
          while (fitSize > 8 && doc.getTextWidth(tok.text) > tok.width - 2) {
            fitSize -= 0.5;
            doc.setFontSize(fitSize);
          }
          doc.setTextColor(2, 6, 23);
          doc.text(tok.text, x + tok.width / 2, y, { align: 'center' });
        }
      } else {
        doc.setTextColor(tok.bold ? 2 : 15, tok.bold ? 6 : 23, tok.bold ? 23 : 42);
        doc.text(tok.text, x, y);
      }
      x += tok.width;
    }
    y += lineHeight;
  }

  return y;
}

function renderCertificatePage(
  doc: jsPDF,
  record: CertificateRecordItem,
  venue: string,
  eventDate: string,
  year: string,
) {
  const pageW = 297;
  const pageH = 210;
  const centerX = pageW / 2;

  const trimmedYear = year.trim() || '2026';
  const trimmedVenue = venue.trim();
  const trimmedDate = eventDate.trim();
  const studentName = record.studentName.trim();
  const fatherName = record.fatherName.trim();
  const studentClass = record.studentClass.trim();
  const schoolRaw = record.schoolName.trim();
  const schoolBody = formatSchoolForBody(schoolRaw);
  const positionDisplay = POSITION_TEXT[record.position];
  const categoryDisplay = `Group ${record.group} (${record.gender === 'boys' ? 'Boys' : 'Girls'})`;
  const eventDisplay = SPORTS_EVENTS[record.eventId]?.nameEn ?? record.eventId;

  // White background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Double gold/ochre official border frame
  doc.setDrawColor(156, 111, 11);
  doc.setLineWidth(0.85);
  doc.rect(10, 10, pageW - 20, pageH - 20);
  doc.setLineWidth(0.45);
  doc.rect(12, 12, pageW - 24, pageH - 24);

  // Header: BHANGAMORA GRAM PANCHAYAT
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(142, 91, 0);
  const title1 = 'BHANGAMORA GRAM PANCHAYAT';
  doc.text(title1, centerX, 27, { align: 'center' });
  const t1w = doc.getTextWidth(title1);
  doc.setDrawColor(142, 91, 0);
  doc.setLineWidth(0.55);
  doc.line(centerX - t1w / 2, 28.8, centerX + t1w / 2, 28.8);

  // ANNUAL SPORTS COMPETITION -YEAR
  doc.setFontSize(15.5);
  doc.setTextColor(15, 52, 92);
  doc.text(`ANNUAL SPORTS COMPETITION -${trimmedYear}`, centerX, 36.5, { align: 'center' });

  // CERTIFICATE OF ACHIEVEMENT
  doc.setFontSize(14);
  doc.setTextColor(168, 108, 0);
  const title3 = 'CERTIFICATE OF ACHIEVEMENT';
  doc.text(title3, centerX, 44, { align: 'center' });
  const t3w = doc.getTextWidth(title3);
  doc.setDrawColor(168, 108, 0);
  doc.setLineWidth(0.45);
  doc.line(centerX - t3w / 2, 45.6, centerX + t3w / 2, 45.6);

  // Subtitle
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    '(For the Students of Primary and Junior Basic Schools and Shishu Shiksha Kendras',
    centerX,
    51.8,
    { align: 'center' },
  );
  doc.text(
    'under Bhangamora Gram Panchayat, including Children with Special Needs)',
    centerX,
    56.4,
    { align: 'center' },
  );

  // Venue & Date Gold Box
  const boxX = 24;
  const boxY = 61;
  const boxW = pageW - 48;
  const boxH = 10.5;
  doc.setDrawColor(179, 130, 28);
  doc.setLineWidth(0.35);
  doc.rect(boxX, boxY, boxW, boxH);
  doc.line(centerX, boxY, centerX, boxY + boxH);

  // Venue inside left box
  const boxTextY = boxY + 6.9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(97, 66, 0);
  doc.text('Venue:', boxX + 8, boxTextY);
  const venueLineStart = boxX + 23;
  const venueLineEnd = centerX - 8;
  drawDottedLine(doc, venueLineStart, boxTextY + 1, venueLineEnd, [92, 61, 0]);
  if (trimmedVenue) {
    let vSize = 10.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(vSize);
    while (vSize > 7.5 && doc.getTextWidth(trimmedVenue) > venueLineEnd - venueLineStart - 2) {
      vSize -= 0.5;
      doc.setFontSize(vSize);
    }
    doc.setTextColor(15, 23, 42);
    doc.text(trimmedVenue, (venueLineStart + venueLineEnd) / 2, boxTextY, { align: 'center' });
  }

  // Date inside right box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(97, 66, 0);
  doc.text('Date:', centerX + 12, boxTextY);
  const dateLineStart = centerX + 24;
  const dateLineEnd = boxX + boxW - 12;
  drawDottedLine(doc, dateLineStart, boxTextY + 1, dateLineEnd, [92, 61, 0]);
  if (trimmedDate) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(trimmedDate, (dateLineStart + dateLineEnd) / 2, boxTextY, { align: 'center' });
  }

  // CERTIFICATE Heading
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 52, 92);
  doc.text('CERTIFICATE', centerX, 83, { align: 'center' });

  // 2x2 Student Details
  const leftColX = 26;
  const rightColX = 155;
  const colW = 116;
  drawFieldWithDottedLine(doc, 'Mr. / Miss:', studentName, leftColX, 94.5, colW);
  drawFieldWithDottedLine(doc, "Father's Name:", fatherName, rightColX, 94.5, colW);
  drawFieldWithDottedLine(doc, 'School:', schoolRaw, leftColX, 105.5, colW);
  drawFieldWithDottedLine(doc, 'Class:', studentClass, rightColX, 105.5, colW);

  // Citation Paragraph 1
  const bodyX = 26;
  const bodyW = pageW - 52;
  const afterP1Y = drawRichParagraph(
    doc,
    [
      { text: 'This is to certify that the student of Class ' },
      { text: studentClass, bold: true, underlineDotted: true, minWidth: 18 },
      { text: ', studying at ' },
      { text: schoolBody.text, bold: true, underlineDotted: true, minWidth: 58 },
      {
        text: `${schoolBody.needsSchoolSuffix ? ' School,' : ','} participated in the Annual Sports Competition held on `,
      },
      { text: trimmedDate, bold: true, underlineDotted: true, minWidth: 26 },
      { text: ' (Date) at ' },
      { text: trimmedVenue, bold: true, underlineDotted: true, minWidth: 52 },
      { text: ' (Venue) under the Pursurah North Circle.' },
    ],
    bodyX,
    120,
    bodyW,
    8.2,
    11.2,
  );

  // Citation Paragraph 2
  const afterP2Y = drawRichParagraph(
    doc,
    [
      { text: 'He / She secured ' },
      { text: positionDisplay, bold: true, underlineDotted: true, minWidth: 28 },
      { text: ' ' },
      { text: 'position', bold: true },
      { text: ' in the ' },
      { text: categoryDisplay, bold: true, underlineDotted: true, minWidth: 36 },
      { text: ' ' },
      { text: 'category (Boys / Girls)', bold: true },
      { text: ' in the event of ' },
      { text: eventDisplay, bold: true, underlineDotted: true, minWidth: 44 },
      { text: '.' },
    ],
    bodyX,
    afterP1Y + 4,
    bodyW,
    8.2,
    11.2,
  );

  // Recognition Italic Line
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);
  doc.text(
    'Therefore, this certificate is hereby awarded in recognition of his / her achievement.',
    centerX,
    Math.min(afterP2Y + 6.5, 165),
    { align: 'center' },
  );

  // Three-Column Signature Block
  const sigLineY = 180;
  const columns = [
    {
      cx: 65,
      lineW: 48,
      title: 'Secretary',
      subtitle: 'Bhangamora Panchayat Sports Committee',
    },
    {
      cx: centerX,
      lineW: 48,
      title: 'Working President',
      subtitle: 'Bhangamora Panchayat Sports Committee',
    },
    {
      cx: 232,
      lineW: 54,
      title: 'Pradhan, Bhangamora Gram Panchayat',
      subtitle: 'President, Panchayat Sports Committee',
    },
  ];

  for (const col of columns) {
    drawDottedLine(doc, col.cx - col.lineW / 2, sigLineY, col.cx + col.lineW / 2, [51, 65, 85]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 52, 92);
    doc.text(col.title, col.cx, sigLineY + 5.2, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(col.subtitle, col.cx, sigLineY + 9.5, { align: 'center' });
  }
}

function sanitizeFileSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export function downloadCertificatesPdf(
  records: CertificateRecordItem[],
  options: { venue: string; eventDate: string; year: string; fileName?: string },
): void {
  if (records.length === 0) return;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  records.forEach((record, index) => {
    if (index > 0) {
      doc.addPage('a4', 'landscape');
    }
    renderCertificatePage(doc, record, options.venue, options.eventDate, options.year);
  });

  const defaultName =
    records.length === 1
      ? `Certificate_${sanitizeFileSlug(records[0].studentName)}_${records[0].group}_${records[0].position}.pdf`
      : `Final_Certificates_${options.year.trim() || '2026'}_${records.length}_Winners.pdf`;

  doc.save(options.fileName ?? defaultName);
}

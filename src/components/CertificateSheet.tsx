import { SPORTS_EVENTS } from '../data/events';
import type { AgeGroup, EventId, Gender } from '../types/sports';

export interface CertificateRecordItem {
  key: string;
  chestNo: number;
  studentName: string;
  fatherName: string;
  studentClass: string;
  schoolName: string;
  udiseCode: string;
  group: AgeGroup;
  gender: Gender;
  eventId: EventId;
  position: '1st' | '2nd' | '3rd';
}

interface CertificateSheetProps {
  record?: CertificateRecordItem | null;
  venue: string;
  eventDate: string;
  year?: string;
}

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

export function CertificateSheet({
  record,
  venue,
  eventDate,
  year = '2026',
}: CertificateSheetProps) {
  const trimmedYear = year.trim() || '2026';
  const trimmedVenue = venue.trim();
  const trimmedDate = eventDate.trim();
  const studentName = record?.studentName.trim() ?? '';
  const fatherName = record?.fatherName.trim() ?? '';
  const studentClass = record?.studentClass.trim() ?? '';
  const schoolRaw = record?.schoolName.trim() ?? '';
  const schoolBody = formatSchoolForBody(schoolRaw);

  const positionDisplay = record ? POSITION_TEXT[record.position] : '';
  const categoryDisplay = record
    ? `Group ${record.group} (${record.gender === 'boys' ? 'Boys' : 'Girls'})`
    : '';
  const eventDisplay = record ? (SPORTS_EVENTS[record.eventId]?.nameEn ?? record.eventId) : '';

  return (
    <article
      className="certificate-print-sheet bg-white text-slate-900 w-full min-w-[780px] max-w-[1060px] aspect-[297/210] mx-auto p-3 sm:p-4 shadow-sm flex flex-col print:aspect-auto print:min-w-0 print:max-w-none print:shadow-none print:m-0"
      aria-label={
        record
          ? `Certificate of Achievement for ${record.studentName}`
          : 'Official Certificate of Achievement Format'
      }
    >
      {/* Double gold/ochre official border frame filling Landscape A4 cleanly */}
      <div className="flex-1 flex flex-col border-[2.5px] border-[#9c6f0b] p-[4px] bg-white">
        <div className="flex-1 flex flex-col justify-between border-[1.5px] border-[#9c6f0b] px-8 sm:px-12 py-6 sm:py-8 print:px-12 print:py-8">
          {/* Top Section: Header + Venue/Date Bar */}
          <div>
            <header className="text-center">
              <h1 className="text-2xl sm:text-[28px] print:text-[28px] font-extrabold uppercase tracking-wide text-[#8e5b00] underline decoration-[#8e5b00] decoration-2 underline-offset-4">
                BHANGAMORA GRAM PANCHAYAT
              </h1>
              <p className="mt-2 text-lg sm:text-[20px] print:text-[20px] font-extrabold uppercase tracking-wide text-[#0f345c]">
                ANNUAL SPORTS COMPETITION -{trimmedYear}
              </p>
              <p className="mt-1.5 text-base sm:text-[18px] print:text-[18px] font-extrabold uppercase tracking-wide text-[#a86c00] underline decoration-[#a86c00] decoration-[1.5px] underline-offset-4">
                CERTIFICATE OF ACHIEVEMENT
              </p>
              <p className="mt-2 text-xs sm:text-[13px] print:text-[13px] text-slate-600 leading-relaxed max-w-2xl mx-auto">
                (For the Students of Primary and Junior Basic Schools and Shishu Shiksha Kendras
                <br /> under Bhangamora Gram Panchayat, including Children with Special Needs)
              </p>
            </header>

            {/* Venue & Date Gold Box */}
            <div className="mt-4 border border-[#b3821c] grid grid-cols-2 divide-x divide-[#b3821c]">
              <div className="px-4 py-2 flex items-baseline justify-center gap-2 text-xs sm:text-sm print:text-sm">
                <span className="font-bold text-[#614200] shrink-0">Venue:</span>
                <span className="inline-block min-w-[180px] sm:min-w-[230px] border-b border-dotted border-[#5c3d00] px-2 text-center font-semibold text-slate-900">
                  {trimmedVenue || '\u00A0'}
                </span>
              </div>
              <div className="px-4 py-2 flex items-baseline justify-center gap-2 text-xs sm:text-sm print:text-sm">
                <span className="font-bold text-[#614200] shrink-0">Date:</span>
                <span className="inline-block min-w-[150px] sm:min-w-[190px] border-b border-dotted border-[#5c3d00] px-2 text-center font-semibold text-slate-900">
                  {trimmedDate || '\u00A0'}
                </span>
              </div>
            </div>
          </div>

          {/* Middle Section: Certificate Heading + 2x2 Fields + Citation Body */}
          <div className="my-auto py-3">
            <div className="text-center">
              <h2 className="text-base sm:text-lg print:text-lg font-extrabold uppercase tracking-wider text-[#0f345c]">
                CERTIFICATE
              </h2>
            </div>

            {/* 2x2 Student Details Row */}
            <div className="mt-4 grid grid-cols-2 gap-x-10 gap-y-3.5 text-sm sm:text-[15px] print:text-[15px] text-slate-900 px-3">
              <div className="flex items-baseline gap-2">
                <span className="shrink-0 font-normal">Mr. / Miss:</span>
                <span className="flex-1 border-b border-dotted border-slate-700 px-2 font-semibold text-slate-950 min-h-[22px]">
                  {studentName || '\u00A0'}
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="shrink-0 font-normal">Father&apos;s Name:</span>
                <span className="flex-1 border-b border-dotted border-slate-700 px-2 font-semibold text-slate-950 min-h-[22px]">
                  {fatherName || '\u00A0'}
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="shrink-0 font-normal">School:</span>
                <span className="flex-1 border-b border-dotted border-slate-700 px-2 font-semibold text-slate-950 min-h-[22px]">
                  {schoolRaw || '\u00A0'}
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="shrink-0 font-normal">Class:</span>
                <span className="flex-1 border-b border-dotted border-slate-700 px-2 font-semibold text-slate-950 min-h-[22px]">
                  {studentClass || '\u00A0'}
                </span>
              </div>
            </div>

            {/* Official Citation Body */}
            <div className="mt-5 space-y-3.5 text-sm sm:text-[15px] print:text-[15px] leading-[1.85] text-slate-900 px-3">
              <p>
                This is to certify that the student of Class{' '}
                <span className="inline-block min-w-[70px] border-b border-dotted border-slate-700 px-2 text-center font-semibold text-slate-950">
                  {studentClass || '\u00A0'}
                </span>
                , studying at{' '}
                <span className="inline-block min-w-[220px] border-b border-dotted border-slate-700 px-2 text-center font-semibold text-slate-950">
                  {schoolBody.text || '\u00A0'}
                </span>
                {schoolBody.needsSchoolSuffix ? ' School,' : ','} participated in the Annual Sports
                Competition held on{' '}
                <span className="inline-block min-w-[96px] border-b border-dotted border-slate-700 px-2 text-center font-semibold text-slate-950">
                  {trimmedDate || '\u00A0'}
                </span>
                (Date) at{' '}
                <span className="inline-block min-w-[200px] border-b border-dotted border-slate-700 px-2 text-center font-semibold text-slate-950">
                  {trimmedVenue || '\u00A0'}
                </span>
                (Venue) under the Pursurah North Circle .
              </p>

              <p>
                He / She secured{' '}
                <span className="inline-block min-w-[96px] border-b border-dotted border-slate-900 px-2 text-center font-bold text-slate-950">
                  {positionDisplay || '\u00A0'}
                </span>{' '}
                <strong className="font-bold text-slate-950">position</strong> in the{' '}
                <span className="inline-block min-w-[125px] border-b border-dotted border-slate-900 px-2 text-center font-bold text-slate-950">
                  {categoryDisplay || '\u00A0'}
                </span>{' '}
                <strong className="font-bold text-slate-950">category (Boys / Girls)</strong> in the
                event of{' '}
                <span className="inline-block min-w-[165px] border-b border-dotted border-slate-900 px-2 text-center font-bold text-slate-950">
                  {eventDisplay || '\u00A0'}
                </span>
                .
              </p>

              <p className="pt-1 text-center italic text-xs sm:text-[14px] print:text-[14px] text-slate-800">
                Therefore, this certificate is hereby awarded in recognition of his / her
                achievement.
              </p>
            </div>
          </div>

          {/* Bottom Section: Three-Column Signature Block */}
          <footer className="pt-8 grid grid-cols-3 gap-6 sm:gap-8 text-center px-3">
            <div className="flex flex-col items-center">
              <div className="w-full max-w-[190px] border-b border-dotted border-slate-700 h-4" />
              <p className="mt-2 text-xs sm:text-[13px] print:text-[13px] font-bold text-[#0f345c]">
                Secretary
              </p>
              <p className="mt-0.5 text-[10px] sm:text-[11px] print:text-[11px] text-slate-600 leading-snug">
                Bhangamora Panchayat Sports Committee
              </p>
            </div>

            <div className="flex flex-col items-center">
              <div className="w-full max-w-[190px] border-b border-dotted border-slate-700 h-4" />
              <p className="mt-2 text-xs sm:text-[13px] print:text-[13px] font-bold text-[#0f345c]">
                Working President
              </p>
              <p className="mt-0.5 text-[10px] sm:text-[11px] print:text-[11px] text-slate-600 leading-snug">
                Bhangamora Panchayat Sports Committee
              </p>
            </div>

            <div className="flex flex-col items-center">
              <div className="w-full max-w-[215px] border-b border-dotted border-slate-700 h-4" />
              <p className="mt-2 text-xs sm:text-[13px] print:text-[13px] font-bold text-[#0f345c]">
                Pradhan, Bhangamora Gram Panchayat
              </p>
              <p className="mt-0.5 text-[10px] sm:text-[11px] print:text-[11px] text-slate-600 leading-snug">
                President, Panchayat Sports Committee
              </p>
            </div>
          </footer>
        </div>
      </div>
    </article>
  );
}

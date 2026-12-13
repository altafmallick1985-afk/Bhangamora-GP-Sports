import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export type CertificateThemeId =
  | 'classic-gold'
  | 'royal-navy'
  | 'emerald-crest'
  | 'maroon-heritage';

export interface CertificateTemplateConfig {
  organizationTitle: string;
  competitionTitle: string;
  certificateTitle: string;
  subtitleLine1: string;
  subtitleLine2: string;
  sectionHeading: string;
  circleName: string;
  recognitionLine: string;
  signatory1Title: string;
  signatory1Subtitle: string;
  signatory2Title: string;
  signatory2Subtitle: string;
  signatory3Title: string;
  signatory3Subtitle: string;
  theme: CertificateThemeId;
}

export interface CertificateThemePalette {
  id: CertificateThemeId;
  label: string;
  description: string;
  borderHex: string;
  borderRgb: [number, number, number];
  orgTitleHex: string;
  orgTitleRgb: [number, number, number];
  headingHex: string;
  headingRgb: [number, number, number];
  accentHex: string;
  accentRgb: [number, number, number];
  boxBorderHex: string;
  boxBorderRgb: [number, number, number];
  boxLabelHex: string;
  boxLabelRgb: [number, number, number];
  dottedHex: string;
  dottedRgb: [number, number, number];
}

export const CERTIFICATE_THEMES: Record<CertificateThemeId, CertificateThemePalette> = {
  'classic-gold': {
    id: 'classic-gold',
    label: 'Classic Gold',
    description: 'Traditional ochre gold border with navy headings',
    borderHex: '#9c6f0b',
    borderRgb: [156, 111, 11],
    orgTitleHex: '#8e5b00',
    orgTitleRgb: [142, 91, 0],
    headingHex: '#0f345c',
    headingRgb: [15, 52, 92],
    accentHex: '#a86c00',
    accentRgb: [168, 108, 0],
    boxBorderHex: '#b3821c',
    boxBorderRgb: [179, 130, 28],
    boxLabelHex: '#614200',
    boxLabelRgb: [97, 66, 0],
    dottedHex: '#5c3d00',
    dottedRgb: [92, 61, 0],
  },
  'royal-navy': {
    id: 'royal-navy',
    label: 'Royal Navy',
    description: 'Deep ceremonial blue frame with warm bronze accents',
    borderHex: '#1e3a8a',
    borderRgb: [30, 58, 138],
    orgTitleHex: '#1e3a8a',
    orgTitleRgb: [30, 58, 138],
    headingHex: '#0f172a',
    headingRgb: [15, 23, 42],
    accentHex: '#b45309',
    accentRgb: [180, 83, 9],
    boxBorderHex: '#2563eb',
    boxBorderRgb: [37, 99, 235],
    boxLabelHex: '#1e3a8a',
    boxLabelRgb: [30, 58, 138],
    dottedHex: '#1e40af',
    dottedRgb: [30, 64, 175],
  },
  'emerald-crest': {
    id: 'emerald-crest',
    label: 'Emerald Crest',
    description: 'Forest emerald border with deep navy & gold accents',
    borderHex: '#065f46',
    borderRgb: [6, 95, 70],
    orgTitleHex: '#065f46',
    orgTitleRgb: [6, 95, 70],
    headingHex: '#0f345c',
    headingRgb: [15, 52, 92],
    accentHex: '#9a6700',
    accentRgb: [154, 103, 0],
    boxBorderHex: '#047857',
    boxBorderRgb: [4, 120, 87],
    boxLabelHex: '#065f46',
    boxLabelRgb: [6, 95, 70],
    dottedHex: '#064e3b',
    dottedRgb: [6, 78, 59],
  },
  'maroon-heritage': {
    id: 'maroon-heritage',
    label: 'Maroon Heritage',
    description: 'Academic crimson frame with slate & gold detailing',
    borderHex: '#7f1d1d',
    borderRgb: [127, 29, 29],
    orgTitleHex: '#7f1d1d',
    orgTitleRgb: [127, 29, 29],
    headingHex: '#1e293b',
    headingRgb: [30, 41, 59],
    accentHex: '#9a6700',
    accentRgb: [154, 103, 0],
    boxBorderHex: '#991b1b',
    boxBorderRgb: [153, 27, 27],
    boxLabelHex: '#7f1d1d',
    boxLabelRgb: [127, 29, 29],
    dottedHex: '#7f1d1d',
    dottedRgb: [127, 29, 29],
  },
};

export const CERTIFICATE_THEME_LIST: CertificateThemePalette[] = [
  CERTIFICATE_THEMES['classic-gold'],
  CERTIFICATE_THEMES['royal-navy'],
  CERTIFICATE_THEMES['emerald-crest'],
  CERTIFICATE_THEMES['maroon-heritage'],
];

export const DEFAULT_CERTIFICATE_TEMPLATE: CertificateTemplateConfig = {
  organizationTitle: 'BHANGAMORA GRAM PANCHAYAT',
  competitionTitle: 'ANNUAL SPORTS COMPETITION',
  certificateTitle: 'CERTIFICATE OF ACHIEVEMENT',
  subtitleLine1:
    '(For the Students of Primary and Junior Basic Schools and Shishu Shiksha Kendras',
  subtitleLine2: 'under Bhangamora Gram Panchayat, including Children with Special Needs)',
  sectionHeading: 'CERTIFICATE',
  circleName: 'Pursurah North Circle',
  recognitionLine:
    'Therefore, this certificate is hereby awarded in recognition of his / her achievement.',
  signatory1Title: 'Secretary',
  signatory1Subtitle: 'Bhangamora Panchayat Sports Committee',
  signatory2Title: 'Working President',
  signatory2Subtitle: 'Bhangamora Panchayat Sports Committee',
  signatory3Title: 'Pradhan, Bhangamora Gram Panchayat',
  signatory3Subtitle: 'President, Panchayat Sports Committee',
  theme: 'classic-gold',
};

const VALID_THEME_IDS: CertificateThemeId[] = [
  'classic-gold',
  'royal-navy',
  'emerald-crest',
  'maroon-heritage',
];

function clampStr(value: unknown, fallback: string, maxLen: number, allowEmpty = false): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, maxLen);
  if (!trimmed && !allowEmpty) return fallback;
  return trimmed;
}

export function normalizeCertificateTemplate(
  raw?: Partial<Record<keyof CertificateTemplateConfig, unknown>> | null,
): CertificateTemplateConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CERTIFICATE_TEMPLATE };
  }
  const themeVal =
    typeof raw.theme === 'string' && VALID_THEME_IDS.includes(raw.theme as CertificateThemeId)
      ? (raw.theme as CertificateThemeId)
      : DEFAULT_CERTIFICATE_TEMPLATE.theme;

  return {
    organizationTitle: clampStr(
      raw.organizationTitle,
      DEFAULT_CERTIFICATE_TEMPLATE.organizationTitle,
      140,
      false,
    ),
    competitionTitle: clampStr(
      raw.competitionTitle,
      DEFAULT_CERTIFICATE_TEMPLATE.competitionTitle,
      140,
      false,
    ),
    certificateTitle: clampStr(
      raw.certificateTitle,
      DEFAULT_CERTIFICATE_TEMPLATE.certificateTitle,
      120,
      false,
    ),
    subtitleLine1: clampStr(
      raw.subtitleLine1,
      DEFAULT_CERTIFICATE_TEMPLATE.subtitleLine1,
      180,
      true,
    ),
    subtitleLine2: clampStr(
      raw.subtitleLine2,
      DEFAULT_CERTIFICATE_TEMPLATE.subtitleLine2,
      180,
      true,
    ),
    sectionHeading: clampStr(
      raw.sectionHeading,
      DEFAULT_CERTIFICATE_TEMPLATE.sectionHeading,
      64,
      false,
    ),
    circleName: clampStr(raw.circleName, DEFAULT_CERTIFICATE_TEMPLATE.circleName, 120, true),
    recognitionLine: clampStr(
      raw.recognitionLine,
      DEFAULT_CERTIFICATE_TEMPLATE.recognitionLine,
      220,
      true,
    ),
    signatory1Title: clampStr(
      raw.signatory1Title,
      DEFAULT_CERTIFICATE_TEMPLATE.signatory1Title,
      100,
      true,
    ),
    signatory1Subtitle: clampStr(
      raw.signatory1Subtitle,
      DEFAULT_CERTIFICATE_TEMPLATE.signatory1Subtitle,
      120,
      true,
    ),
    signatory2Title: clampStr(
      raw.signatory2Title,
      DEFAULT_CERTIFICATE_TEMPLATE.signatory2Title,
      100,
      true,
    ),
    signatory2Subtitle: clampStr(
      raw.signatory2Subtitle,
      DEFAULT_CERTIFICATE_TEMPLATE.signatory2Subtitle,
      120,
      true,
    ),
    signatory3Title: clampStr(
      raw.signatory3Title,
      DEFAULT_CERTIFICATE_TEMPLATE.signatory3Title,
      100,
      true,
    ),
    signatory3Subtitle: clampStr(
      raw.signatory3Subtitle,
      DEFAULT_CERTIFICATE_TEMPLATE.signatory3Subtitle,
      120,
      true,
    ),
    theme: themeVal,
  };
}

export function getCertificateTheme(themeId?: CertificateThemeId): CertificateThemePalette {
  return CERTIFICATE_THEMES[themeId ?? 'classic-gold'] ?? CERTIFICATE_THEMES['classic-gold'];
}

export function templatesAreEqual(
  a: CertificateTemplateConfig,
  b: CertificateTemplateConfig,
): boolean {
  return (
    a.organizationTitle.trim() === b.organizationTitle.trim() &&
    a.competitionTitle.trim() === b.competitionTitle.trim() &&
    a.certificateTitle.trim() === b.certificateTitle.trim() &&
    a.subtitleLine1.trim() === b.subtitleLine1.trim() &&
    a.subtitleLine2.trim() === b.subtitleLine2.trim() &&
    a.sectionHeading.trim() === b.sectionHeading.trim() &&
    a.circleName.trim() === b.circleName.trim() &&
    a.recognitionLine.trim() === b.recognitionLine.trim() &&
    a.signatory1Title.trim() === b.signatory1Title.trim() &&
    a.signatory1Subtitle.trim() === b.signatory1Subtitle.trim() &&
    a.signatory2Title.trim() === b.signatory2Title.trim() &&
    a.signatory2Subtitle.trim() === b.signatory2Subtitle.trim() &&
    a.signatory3Title.trim() === b.signatory3Title.trim() &&
    a.signatory3Subtitle.trim() === b.signatory3Subtitle.trim() &&
    a.theme === b.theme
  );
}

const TEMPLATE_DOC_PATH = 'certificate_templates/default';

export async function loadCertificateTemplate(): Promise<CertificateTemplateConfig> {
  try {
    const snap = await getDoc(doc(db, 'certificate_templates', 'default'));
    if (!snap.exists()) {
      return { ...DEFAULT_CERTIFICATE_TEMPLATE };
    }
    return normalizeCertificateTemplate(
      snap.data() as Partial<Record<keyof CertificateTemplateConfig, unknown>>,
    );
  } catch (error) {
    console.warn('Could not load custom certificate template, using defaults:', error);
    return { ...DEFAULT_CERTIFICATE_TEMPLATE };
  }
}

export async function saveCertificateTemplate(
  template: CertificateTemplateConfig,
  uid: string,
): Promise<CertificateTemplateConfig> {
  const clean = normalizeCertificateTemplate(template);
  try {
    await setDoc(doc(db, 'certificate_templates', 'default'), {
      ...clean,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, TEMPLATE_DOC_PATH);
    throw error;
  }
}

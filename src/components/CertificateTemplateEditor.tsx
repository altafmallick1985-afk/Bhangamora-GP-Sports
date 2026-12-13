import { Check, Palette, RotateCcw, X } from 'lucide-react';
import {
  CERTIFICATE_THEME_LIST,
  DEFAULT_CERTIFICATE_TEMPLATE,
  type CertificateTemplateConfig,
} from '../lib/certificateTemplate';

interface CertificateTemplateEditorProps {
  value: CertificateTemplateConfig;
  hasUnsavedChanges: boolean;
  saving: boolean;
  onChange: (next: CertificateTemplateConfig) => void;
  onSave: () => Promise<void>;
  onResetDefaults: () => void;
  onClose: () => void;
}

export function CertificateTemplateEditor({
  value,
  hasUnsavedChanges,
  saving,
  onChange,
  onSave,
  onResetDefaults,
  onClose,
}: CertificateTemplateEditorProps) {
  const updateField = <K extends keyof CertificateTemplateConfig>(
    key: K,
    nextVal: CertificateTemplateConfig[K],
  ) => {
    onChange({ ...value, [key]: nextVal });
  };

  return (
    <section className="bg-white border border-orange-200 rounded-xl overflow-hidden shadow-sm print:hidden">
      <div className="px-6 py-4 bg-orange-50/70 border-b border-orange-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0 mt-0.5">
            <Palette className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900">Edit Certificate Template</h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Customize headings, circle name, closing line, signatories, and border theme. Changes
              update the live preview below and apply to all PDF downloads and prints.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors self-start sm:self-center shrink-0"
        >
          <X className="w-3.5 h-3.5" />
          <span>Close Editor</span>
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onSave();
        }}
        className="p-6 space-y-6"
      >
        {/* 1. Theme Palette */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            1. Border &amp; Color Theme
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {CERTIFICATE_THEME_LIST.map((theme) => {
              const selected = value.theme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => updateField('theme', theme.id)}
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    selected
                      ? 'border-orange-600 bg-orange-50/60 ring-2 ring-orange-500/20'
                      : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">{theme.label}</span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-black/10"
                        style={{ backgroundColor: theme.borderHex }}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-black/10"
                        style={{ backgroundColor: theme.headingHex }}
                      />
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 leading-snug">
                    {theme.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Header & Headings */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            2. Header &amp; Titles
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="tpl-org-title"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Organization / Panchayat Title
              </label>
              <input
                id="tpl-org-title"
                type="text"
                required
                maxLength={140}
                value={value.organizationTitle}
                onChange={(e) => updateField('organizationTitle', e.target.value)}
                placeholder={DEFAULT_CERTIFICATE_TEMPLATE.organizationTitle}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="tpl-comp-title"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Competition Title (Year appends automatically)
              </label>
              <input
                id="tpl-comp-title"
                type="text"
                required
                maxLength={140}
                value={value.competitionTitle}
                onChange={(e) => updateField('competitionTitle', e.target.value)}
                placeholder={DEFAULT_CERTIFICATE_TEMPLATE.competitionTitle}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="tpl-cert-title"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Certificate Banner Title
              </label>
              <input
                id="tpl-cert-title"
                type="text"
                required
                maxLength={120}
                value={value.certificateTitle}
                onChange={(e) => updateField('certificateTitle', e.target.value)}
                placeholder={DEFAULT_CERTIFICATE_TEMPLATE.certificateTitle}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="tpl-section-heading"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Middle Section Heading
              </label>
              <input
                id="tpl-section-heading"
                type="text"
                required
                maxLength={64}
                value={value.sectionHeading}
                onChange={(e) => updateField('sectionHeading', e.target.value)}
                placeholder={DEFAULT_CERTIFICATE_TEMPLATE.sectionHeading}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="tpl-sub-1"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Subtitle Line 1
              </label>
              <input
                id="tpl-sub-1"
                type="text"
                maxLength={180}
                value={value.subtitleLine1}
                onChange={(e) => updateField('subtitleLine1', e.target.value)}
                placeholder={DEFAULT_CERTIFICATE_TEMPLATE.subtitleLine1}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="tpl-sub-2"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Subtitle Line 2
              </label>
              <input
                id="tpl-sub-2"
                type="text"
                maxLength={180}
                value={value.subtitleLine2}
                onChange={(e) => updateField('subtitleLine2', e.target.value)}
                placeholder={DEFAULT_CERTIFICATE_TEMPLATE.subtitleLine2}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>
          </div>
        </div>

        {/* 3. Body & Closing Line */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            3. Body Details &amp; Closing Statement
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="tpl-circle-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Circle / Authority Name
              </label>
              <input
                id="tpl-circle-name"
                type="text"
                maxLength={120}
                value={value.circleName}
                onChange={(e) => updateField('circleName', e.target.value)}
                placeholder={DEFAULT_CERTIFICATE_TEMPLATE.circleName}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="tpl-recognition-line"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Closing Recognition Line
              </label>
              <input
                id="tpl-recognition-line"
                type="text"
                maxLength={220}
                value={value.recognitionLine}
                onChange={(e) => updateField('recognitionLine', e.target.value)}
                placeholder={DEFAULT_CERTIFICATE_TEMPLATE.recognitionLine}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>
          </div>
        </div>

        {/* 4. Three-Column Signature Block */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            4. Signature Block (3 Signatories)
          </p>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">Left Signatory</p>
              <input
                type="text"
                maxLength={100}
                value={value.signatory1Title}
                onChange={(e) => updateField('signatory1Title', e.target.value)}
                placeholder="Title (e.g. Secretary)"
                aria-label="Left signatory title"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
              <input
                type="text"
                maxLength={120}
                value={value.signatory1Subtitle}
                onChange={(e) => updateField('signatory1Subtitle', e.target.value)}
                placeholder="Subtitle / Committee"
                aria-label="Left signatory subtitle"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">Center Signatory</p>
              <input
                type="text"
                maxLength={100}
                value={value.signatory2Title}
                onChange={(e) => updateField('signatory2Title', e.target.value)}
                placeholder="Title (e.g. Working President)"
                aria-label="Center signatory title"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
              <input
                type="text"
                maxLength={120}
                value={value.signatory2Subtitle}
                onChange={(e) => updateField('signatory2Subtitle', e.target.value)}
                placeholder="Subtitle / Committee"
                aria-label="Center signatory subtitle"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">Right Signatory</p>
              <input
                type="text"
                maxLength={100}
                value={value.signatory3Title}
                onChange={(e) => updateField('signatory3Title', e.target.value)}
                placeholder="Title (e.g. Pradhan)"
                aria-label="Right signatory title"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
              <input
                type="text"
                maxLength={120}
                value={value.signatory3Subtitle}
                onChange={(e) => updateField('signatory3Subtitle', e.target.value)}
                placeholder="Subtitle / Committee"
                aria-label="Right signatory subtitle"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={onResetDefaults}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Official Default</span>
            </button>
            <span className="text-xs text-slate-500">
              {hasUnsavedChanges ? 'Unsaved template changes' : 'Template saved'}
            </span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>{saving ? 'Saving Template...' : 'Save Template'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}

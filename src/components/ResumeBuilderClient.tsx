'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Sparkles,
  Upload,
  Printer,
  Save,
  Loader2,
  CheckCircle2,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { extractResumeText } from '@/lib/extractResumeText';

export interface ResumeExperience {
  role: string;
  company: string;
  location: string;
  dates: string;
  bullets: string[];
}

export interface ResumeEducation {
  degree: string;
  school: string;
  year: string;
}

export interface StructuredResume {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  summary: string;
  skills: string[];
  experience: ResumeExperience[];
  education: ResumeEducation[];
  certifications: string[];
}

const EMPTY_RESUME: StructuredResume = {
  fullName: '',
  headline: '',
  email: '',
  phone: '',
  location: '',
  linkedin: '',
  summary: '',
  skills: [],
  experience: [],
  education: [],
  certifications: [],
};

function resumeToPlainText(r: StructuredResume) {
  const parts = [
    r.fullName,
    r.headline,
    [r.email, r.phone, r.location, r.linkedin].filter(Boolean).join(' | '),
    r.summary,
    r.skills.length ? `Skills: ${r.skills.join(', ')}` : '',
    ...r.experience.map(
      (exp) =>
        `${exp.role} at ${exp.company} (${exp.dates})\n${exp.bullets.map((b) => `- ${b}`).join('\n')}`
    ),
    ...r.education.map((edu) => `${edu.degree} - ${edu.school} (${edu.year})`),
    r.certifications.length ? `Certifications: ${r.certifications.join(', ')}` : '',
  ];
  return parts.filter(Boolean).join('\n\n');
}

export default function ResumeBuilderClient({
  userId,
  defaultName,
  defaultEmail,
  initialResume,
  initialSourceText,
}: {
  userId: string | null;
  defaultName: string;
  defaultEmail: string;
  initialResume: StructuredResume | null;
  initialSourceText: string;
}) {
  const supabase = createClient();

  const [inputMode, setInputMode] = useState<'linkedin' | 'upload' | 'scratch'>('linkedin');
  const [sourceText, setSourceText] = useState(initialSourceText);
  const [targetRole, setTargetRole] = useState(initialResume?.headline || '');
  const [template, setTemplate] = useState<'modern' | 'executive'>('modern');
  const [extracting, setExtracting] = useState(false);
  const [importedName, setImportedName] = useState('');

  const [resume, setResume] = useState<StructuredResume>(
    initialResume || { ...EMPTY_RESUME, fullName: defaultName, email: defaultEmail }
  );
  const [hasResume, setHasResume] = useState(
    Boolean(initialResume?.fullName || initialResume?.summary)
  );
  const [editMode, setEditMode] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setNotice('');
    setExtracting(true);

    try {
      const text = await extractResumeText(file);
      setSourceText(text);
      setImportedName(file.name);
      setNotice(
        `Imported "${file.name}" (${text.length.toLocaleString()} characters). Click Generate Resume below.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to extract text from file.');
    } finally {
      setExtracting(false);
      e.target.value = '';
    }
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setGenerating(true);

    try {
      const res = await fetch('/api/ai-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'generate',
          sourceText,
          targetRole,
          tone: template,
          candidateName: defaultName,
          candidateEmail: defaultEmail,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Resume generation failed.');

      setResume(data.resume as StructuredResume);
      setHasResume(true);
      setNotice('ATS-ready resume generated! Review, tweak if needed, or click Download PDF.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveToProfile() {
    if (!userId) {
      setError('Sign in as a candidate first to save this resume to your TalentStack profile.');
      return;
    }

    setError('');
    setNotice('');
    setSaving(true);

    try {
      const plainText = resumeToPlainText(resume);
      const { error: saveErr } = await supabase
        .from('candidate_profiles')
        .upsert(
          {
            id: userId,
            headline: resume.headline || targetRole || null,
            summary: resume.summary || null,
            location: resume.location || null,
            linkedin_url: resume.linkedin || null,
            skills: resume.skills || [],
            resume_text: plainText,
            resume_data: resume,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );

      if (saveErr) throw saveErr;
      setNotice('Saved to your Candidate Portal! Your profile and skills are now synced.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save resume to profile.');
    } finally {
      setSaving(false);
    }
  }

  function handlePrintPdf() {
    window.print();
  }

  function updateExperience(idx: number, field: keyof ResumeExperience, value: string | string[]) {
    setResume((prev) => ({
      ...prev,
      experience: prev.experience.map((item, i) =>
        i === idx ? { ...item, [field]: value } : item
      ),
    }));
  }

  function addExperience() {
    setResume((prev) => ({
      ...prev,
      experience: [
        ...prev.experience,
        {
          role: 'Role Title',
          company: 'Company',
          location: '',
          dates: '2024 – Present',
          bullets: ['Key achievement...'],
        },
      ],
    }));
  }

  function removeExperience(idx: number) {
    setResume((prev) => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== idx),
    }));
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Screen-only Header */}
      <header className="no-print border-b border-slate-800/80 bg-slate-950/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <Link
            href={userId ? '/dashboard/candidate' : '/'}
            className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" />
            {userId ? 'Back to Candidate Portal' : 'Back to TalentStack'}
          </Link>

          <div className="flex items-center gap-2.5">
            {hasResume && (
              <>
                <button
                  type="button"
                  onClick={() => setEditMode((v) => !v)}
                  className="text-xs font-medium px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 transition cursor-pointer"
                >
                  {editMode ? 'Preview Sheet' : 'Edit Text'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveToProfile}
                  className="inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white transition cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save to Profile
                </button>
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Download / Print PDF
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 grid lg:grid-cols-[420px_1fr] gap-8 items-start">
        {/* LEFT COLUMN (Screen-Only): LinkedIn PDF Import / AI Builder Controls */}
        <section className="no-print p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              TalentStack AI Resume Writer
            </div>
            <h1 className="text-2xl font-bold text-white">Build Your Resume</h1>
            <p className="text-xs text-slate-400 mt-1">
              Import your LinkedIn PDF, upload an older resume, or paste rough notes—AI rewrites it
              into an ATS-ready sheet.
            </p>
          </div>

          {/* 3-Way Source Switcher */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => setInputMode('linkedin')}
              className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                inputMode === 'linkedin'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              LinkedIn PDF
            </button>
            <button
              type="button"
              onClick={() => setInputMode('upload')}
              className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                inputMode === 'upload'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Old Resume
            </button>
            <button
              type="button"
              onClick={() => setInputMode('scratch')}
              className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                inputMode === 'scratch'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              From Scratch
            </button>
          </div>

          {/* File Import Dropzone for LinkedIn PDF or Old Resume */}
          {inputMode !== 'scratch' && (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              {inputMode === 'linkedin' && (
                <div className="flex items-start gap-2.5 text-xs text-slate-300">
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                    className="w-4 h-4 text-sky-400 shrink-0 mt-0.5"
                  >
                    <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z" />
                  </svg>
                  <div>
                    <p className="font-semibold text-white">How to export your LinkedIn PDF:</p>
                    <p className="text-slate-400 mt-0.5">
                      Open your LinkedIn profile → click <strong>Resources / More</strong> → click{' '}
                      <strong>Save to PDF</strong>, then drop that file below.
                    </p>
                  </div>
                </div>
              )}

              <label className="w-full flex flex-col items-center justify-center gap-1.5 py-5 px-4 rounded-xl border border-dashed border-slate-700 hover:border-emerald-500/60 bg-slate-900/50 text-center transition cursor-pointer">
                {extracting ? (
                  <>
                    <Loader2 className="w-5 h-5 text-emerald-400 animate-spin" />
                    <span className="text-xs text-slate-300">Reading document text...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-5 h-5 text-emerald-400" />
                    <span className="text-xs font-medium text-white">
                      {importedName
                        ? `Loaded: ${importedName} (click to replace)`
                        : inputMode === 'linkedin'
                          ? 'Drop LinkedIn Profile.pdf here'
                          : 'Upload PDF or DOCX Resume'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Parsed locally in your browser (max 5 MB)
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  disabled={extracting}
                  onChange={handleFileImport}
                  className="hidden"
                />
              </label>
            </div>
          )}

          <form onSubmit={handleGenerate} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Target Job Title (optional)
              </label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Regional Operations Manager"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Template Style
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTemplate('modern')}
                  className={`py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                    template === 'modern'
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  Modern Clean
                </button>
                <button
                  type="button"
                  onClick={() => setTemplate('executive')}
                  className={`py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                    template === 'executive'
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  Executive Classic
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {inputMode === 'scratch'
                  ? 'Your Experience, Skills & Education Notes *'
                  : 'Imported / Pasted Background Text *'}
              </label>
              <textarea
                rows={7}
                required
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder={
                  inputMode === 'scratch'
                    ? 'Name, City, Email\n- 4 years Warehouse Supervisor at MetroFreight (managed 15 staff, cut shipping delays 22%)\n- 2 years Inventory Coordinator at East Coast Supply\n- Skills: SAP, Excel, OSHA, Fleet Dispatch\n- B.S. Business Admin, Rutgers University'
                    : 'Your imported LinkedIn PDF text will appear here automatically—or paste directly from LinkedIn...'
                }
                className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3.5 text-xs text-slate-200 leading-relaxed focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                {error}
              </div>
            )}

            {notice && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={generating}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Writing ATS Resume with AI...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Professional Resume
                </>
              )}
            </button>
          </form>
        </section>

        {/* RIGHT COLUMN: Live Printable Paper Sheet OR Inline Field Editor */}
        <section className="min-w-0">
          {!hasResume ? (
            <div className="no-print h-[680px] rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 flex flex-col items-center justify-center text-center p-10">
              <FileText className="w-12 h-12 text-slate-700 mb-4" />
              <h2 className="text-lg font-semibold text-white">Your Printable Resume Preview</h2>
              <p className="text-sm text-slate-400 max-w-md mt-2">
                Drop in your LinkedIn PDF or rough work history on the left and click{' '}
                <strong>Generate Professional Resume</strong>. You can edit every line and export a
                clean PDF in one click.
              </p>
            </div>
          ) : editMode ? (
            /* Quick Inline Editor */
            <div className="no-print p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Fine-Tune Your Resume</h2>
                <button
                  type="button"
                  onClick={() => setEditMode(false)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 cursor-pointer"
                >
                  Done Editing
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={resume.fullName}
                  onChange={(e) => setResume({ ...resume, fullName: e.target.value })}
                  placeholder="Full Name"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={resume.headline}
                  onChange={(e) => setResume({ ...resume, headline: e.target.value })}
                  placeholder="Headline / Target Role"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={resume.email}
                  onChange={(e) => setResume({ ...resume, email: e.target.value })}
                  placeholder="Email"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={resume.phone}
                  onChange={(e) => setResume({ ...resume, phone: e.target.value })}
                  placeholder="Phone"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={resume.location}
                  onChange={(e) => setResume({ ...resume, location: e.target.value })}
                  placeholder="Location"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={resume.linkedin}
                  onChange={(e) => setResume({ ...resume, linkedin: e.target.value })}
                  placeholder="LinkedIn URL"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Professional Summary</label>
                <textarea
                  rows={3}
                  value={resume.summary}
                  onChange={(e) => setResume({ ...resume, summary: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={resume.skills.join(', ')}
                  onChange={(e) =>
                    setResume({
                      ...resume,
                      skills: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Experience
                  </label>
                  <button
                    type="button"
                    onClick={addExperience}
                    className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Role
                  </button>
                </div>

                {resume.experience.map((exp, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5"
                  >
                    <div className="flex justify-between gap-2">
                      <div className="grid sm:grid-cols-2 gap-2 flex-1">
                        <input
                          type="text"
                          value={exp.role}
                          onChange={(e) => updateExperience(idx, 'role', e.target.value)}
                          placeholder="Job Title"
                          className="rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={exp.company}
                          onChange={(e) => updateExperience(idx, 'company', e.target.value)}
                          placeholder="Company"
                          className="rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={exp.location}
                          onChange={(e) => updateExperience(idx, 'location', e.target.value)}
                          placeholder="Location"
                          className="rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={exp.dates}
                          onChange={(e) => updateExperience(idx, 'dates', e.target.value)}
                          placeholder="Dates"
                          className="rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeExperience(idx)}
                        className="p-1.5 text-red-400 hover:text-red-300 self-start cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <textarea
                      rows={4}
                      value={(exp.bullets || []).join('\n')}
                      onChange={(e) =>
                        updateExperience(
                          idx,
                          'bullets',
                          e.target.value.split('\n').filter((line) => line.trim() !== '')
                        )
                      }
                      placeholder="One bullet point per line"
                      className="w-full rounded-lg bg-slate-900 border border-slate-800 p-2.5 text-xs leading-relaxed"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Printable ATS Resume Paper Sheet */
            <div
              id="resume-print-sheet"
              className={`bg-white text-slate-900 rounded-2xl shadow-2xl p-8 sm:p-12 max-w-[820px] mx-auto ${
                template === 'executive' ? 'font-serif' : 'font-sans'
              }`}
            >
              {/* Resume Header */}
              <header
                className={`pb-5 border-b-2 ${
                  template === 'modern'
                    ? 'border-emerald-600'
                    : 'border-slate-900 text-center'
                }`}
              >
                <h1 className="text-3xl font-bold tracking-tight text-slate-950">
                  {resume.fullName || 'Your Name'}
                </h1>
                {resume.headline && (
                  <p
                    className={`text-base font-medium mt-1 ${
                      template === 'modern' ? 'text-emerald-700' : 'text-slate-700'
                    }`}
                  >
                    {resume.headline}
                  </p>
                )}

                <div
                  className={`flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 mt-2.5 ${
                    template === 'executive' ? 'justify-center' : ''
                  }`}
                >
                  {resume.location && <span>{resume.location}</span>}
                  {resume.email && <span>{resume.email}</span>}
                  {resume.phone && <span>{resume.phone}</span>}
                  {resume.linkedin && <span>{resume.linkedin}</span>}
                </div>
              </header>

              {/* Summary */}
              {resume.summary && (
                <section className="mt-6">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">
                    Professional Summary
                  </h2>
                  <p className="text-sm text-slate-800 leading-relaxed">{resume.summary}</p>
                </section>
              )}

              {/* Skills */}
              {resume.skills.length > 0 && (
                <section className="mt-6">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">
                    Core Competencies
                  </h2>
                  {template === 'modern' ? (
                    <div className="flex flex-wrap gap-1.5">
                      {resume.skills.map((skill) => (
                        <span
                          key={skill}
                          className="text-xs px-2.5 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200 font-medium"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-800 leading-relaxed">
                      {resume.skills.join(' • ')}
                    </p>
                  )}
                </section>
              )}

              {/* Experience */}
              {resume.experience.length > 0 && (
                <section className="mt-6">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-3">
                    Professional Experience
                  </h2>
                  <div className="space-y-5">
                    {resume.experience.map((exp, idx) => (
                      <div key={idx}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-slate-950">{exp.role}</h3>
                            <p className="text-xs font-medium text-slate-600">
                              {exp.company}
                              {exp.location ? ` — ${exp.location}` : ''}
                            </p>
                          </div>
                          {exp.dates && (
                            <span className="text-xs font-medium text-slate-500">{exp.dates}</span>
                          )}
                        </div>

                        {exp.bullets && exp.bullets.length > 0 && (
                          <ul className="mt-2 space-y-1 list-disc list-outside ml-4 text-[13px] text-slate-800 leading-relaxed">
                            {exp.bullets.map((bullet, bIdx) => (
                              <li key={bIdx}>{bullet}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Education */}
              {resume.education.length > 0 && (
                <section className="mt-6">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">
                    Education
                  </h2>
                  <div className="space-y-2">
                    {resume.education.map((edu, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-baseline justify-between gap-2 text-sm"
                      >
                        <div>
                          <span className="font-bold text-slate-950">{edu.degree}</span>
                          {edu.school && <span className="text-slate-700"> — {edu.school}</span>}
                        </div>
                        {edu.year && <span className="text-xs text-slate-500">{edu.year}</span>}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Certifications */}
              {resume.certifications.length > 0 && (
                <section className="mt-6">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">
                    Certifications &amp; Licenses
                  </h2>
                  <p className="text-sm text-slate-800">{resume.certifications.join(' • ')}</p>
                </section>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

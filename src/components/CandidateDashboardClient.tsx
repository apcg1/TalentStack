'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileText,
  Upload,
  Sparkles,
  Download,
  Trash2,
  Plus,
  X,
  Save,
  Loader2,
  CheckCircle2,
  Briefcase,
  LogOut,
  ExternalLink,
  UserCheck,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { extractResumeText } from '@/lib/extractResumeText';

export interface CandidateProfileData {
  headline: string | null;
  summary: string | null;
  location: string | null;
  years_experience: number | null;
  skills: string[] | null;
  resume_url: string | null;
  resume_filename: string | null;
  resume_text: string | null;
  linkedin_url: string | null;
  open_to_work: boolean;
}

export interface CandidateApplicationItem {
  id: string;
  status: string;
  created_at: string;
  job_id: string;
  job_title: string;
  company_name: string;
  location: string;
}

export default function CandidateDashboardClient({
  userId,
  userEmail,
  fullName,
  initialProfile,
  initialApplications,
}: {
  userId: string;
  userEmail: string;
  fullName: string;
  initialProfile: CandidateProfileData | null;
  initialApplications: CandidateApplicationItem[];
}) {
  const router = useRouter();
  const supabase = createClient();

  const [activeTab, setActiveTab] = useState<'profile' | 'applications'>('profile');

  // Profile State
  const [headline, setHeadline] = useState(initialProfile?.headline || '');
  const [location, setLocation] = useState(initialProfile?.location || '');
  const [yearsExp, setYearsExp] = useState(
    initialProfile?.years_experience != null ? String(initialProfile.years_experience) : ''
  );
  const [linkedinUrl, setLinkedinUrl] = useState(initialProfile?.linkedin_url || '');
  const [summary, setSummary] = useState(initialProfile?.summary || '');
  const [skills, setSkills] = useState<string[]>(initialProfile?.skills || []);
  const [newSkill, setNewSkill] = useState('');
  const [openToWork, setOpenToWork] = useState(initialProfile?.open_to_work ?? true);

  // Resume Vault State
  const [resumePath, setResumePath] = useState(initialProfile?.resume_url || '');
  const [resumeFilename, setResumeFilename] = useState(initialProfile?.resume_filename || '');
  const [resumeText, setResumeText] = useState(initialProfile?.resume_text || '');
  const [uploading, setUploading] = useState(false);
  const [parsingAi, setParsingAi] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Save State
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  function addSkill(value: string) {
    const cleaned = value.trim();
    if (!cleaned) return;
    if (skills.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setNewSkill('');
      return;
    }
    setSkills((prev) => [...prev, cleaned]);
    setNewSkill('');
  }

  function removeSkill(target: string) {
    setSkills((prev) => prev.filter((s) => s !== target));
  }

  async function persistProfile(overrides?: Partial<CandidateProfileData>) {
    const parsedYears = yearsExp.trim() ? Number(yearsExp) : null;
    const payload = {
      id: userId,
      headline: (overrides?.headline ?? headline).trim() || null,
      location: (overrides?.location ?? location).trim() || null,
      years_experience:
        overrides?.years_experience !== undefined
          ? overrides.years_experience
          : parsedYears !== null && !Number.isNaN(parsedYears)
            ? parsedYears
            : null,
      linkedin_url: (overrides?.linkedin_url ?? linkedinUrl).trim() || null,
      summary: (overrides?.summary ?? summary).trim() || null,
      skills: overrides?.skills ?? skills,
      open_to_work: overrides?.open_to_work ?? openToWork,
      resume_url: overrides?.resume_url !== undefined ? overrides.resume_url : resumePath || null,
      resume_filename:
        overrides?.resume_filename !== undefined
          ? overrides.resume_filename
          : resumeFilename || null,
      resume_text:
        overrides?.resume_text !== undefined ? overrides.resume_text : resumeText || null,
      updated_at: new Date().toISOString(),
    };

    const { error: upsertError } = await supabase
      .from('candidate_profiles')
      .upsert(payload, { onConflict: 'id' });

    if (upsertError) throw upsertError;
  }

  async function handleResumeUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setNotice('');
    setUploading(true);

    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'pdf';
      const allowedExts = ['pdf', 'docx', 'doc', 'txt'];
      if (!allowedExts.includes(ext)) {
        throw new Error('Please upload a PDF, DOCX, DOC, or TXT resume file.');
      }

      if (file.size > 5 * 1024 * 1024) {
        throw new Error('File must be 5 MB or smaller.');
      }

      // 1. Upload file to user's private folder in Supabase Storage
      const storagePath = `${userId}/resume-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('resumes')
        .upload(storagePath, file, {
          cacheControl: '3600',
          upsert: true,
        });

      if (uploadError) throw uploadError;

      // Clean up old file if one existed
      if (resumePath && resumePath !== storagePath) {
        await supabase.storage.from('resumes').remove([resumePath]);
      }

      // 2. Extract readable text in-browser for AI matching & auto-fill
      let extracted = '';
      try {
        extracted = await extractResumeText(file);
      } catch {
        // File still uploads cleanly even if PDF is image-only
      }

      setResumePath(storagePath);
      setResumeFilename(file.name);
      if (extracted) setResumeText(extracted);

      // 3. Save path & extracted text to candidate_profiles
      await persistProfile({
        resume_url: storagePath,
        resume_filename: file.name,
        resume_text: extracted || resumeText || null,
      });

      // 4. Optional automatic AI profile fill if profile is mostly blank and text extracted
      if (extracted && (!headline || skills.length === 0)) {
        setParsingAi(true);
        try {
          const res = await fetch('/api/ai-resume', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: 'parse', sourceText: extracted }),
          });
          const data = await res.json();
          if (res.ok) {
            const nextHeadline = headline || data.headline || '';
            const nextLocation = location || data.location || '';
            const nextSummary = summary || data.summary || '';
            const nextSkills = skills.length > 0 ? skills : data.skills || [];
            const nextYears =
              yearsExp || (data.years_experience != null ? String(data.years_experience) : '');

            setHeadline(nextHeadline);
            setLocation(nextLocation);
            setSummary(nextSummary);
            setSkills(nextSkills);
            setYearsExp(nextYears);

            await persistProfile({
              headline: nextHeadline,
              location: nextLocation,
              summary: nextSummary,
              skills: nextSkills,
              years_experience: nextYears ? Number(nextYears) : null,
              resume_url: storagePath,
              resume_filename: file.name,
              resume_text: extracted,
            });
          }
        } finally {
          setParsingAi(false);
        }
      }

      setNotice(
        extracted
          ? 'Resume uploaded to your private vault and text indexed for AI job matching!'
          : 'Resume file uploaded to your private vault!'
      );
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Resume upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleDownloadResume() {
    if (!resumePath) return;
    setError('');
    setDownloading(true);

    try {
      const { data, error: urlError } = await supabase.storage
        .from('resumes')
        .createSignedUrl(resumePath, 60);

      if (urlError || !data?.signedUrl) {
        throw urlError || new Error('Could not generate secure download link.');
      }

      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloading(false);
    }
  }

  async function handleDeleteResume() {
    if (!resumePath) return;
    if (!window.confirm('Remove your uploaded resume file from TalentStack?')) return;

    setError('');
    setNotice('');
    try {
      await supabase.storage.from('resumes').remove([resumePath]);
      setResumePath('');
      setResumeFilename('');
      await persistProfile({ resume_url: null, resume_filename: null });
      setNotice('Uploaded resume file removed.');
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete resume file.');
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);

    try {
      await persistProfile();
      setNotice('Candidate profile saved!');
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.refresh();
    router.push('/');
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2 font-bold text-lg tracking-tight">
              <span className="bg-emerald-500 text-slate-950 px-2 py-0.5 rounded font-extrabold text-sm">
                TS
              </span>
              <span>TalentStack</span>
            </Link>
            <span className="hidden sm:inline-block text-xs px-2.5 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-slate-400">
              Job Seeker Portal
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/#jobs"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 transition"
            >
              Browse Jobs
            </Link>
            <Link
              href="/resume-builder"
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Resume Writer
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        {/* Header & Tab Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              Welcome, {fullName || 'Candidate'}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              {userEmail} — upload your resume, polish it with AI, and track your applications.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-900 p-1 border border-slate-800 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Resume &amp; Profile
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('applications')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'applications'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              Applications ({initialApplications.length})
            </button>
          </div>
        </div>

        {/* Status Alerts */}
        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {notice}
          </div>
        )}

        {activeTab === 'profile' ? (
          <div className="grid lg:grid-cols-[360px_1fr] gap-8 items-start">
            {/* Left Column: Private Resume Vault + AI Resume Writer CTA */}
            <div className="space-y-6">
              <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-white">Private Resume Vault</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Upload a PDF or DOCX (max 5 MB). Stored privately in Supabase Storage with
                    row-level security.
                  </p>
                </div>

                {resumePath ? (
                  <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-3">
                    <div className="flex items-start gap-3">
                      <FileText className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {resumeFilename || 'Uploaded Resume'}
                        </p>
                        <p className="text-[11px] text-emerald-400 mt-0.5">
                          {resumeText
                            ? `Indexed (${resumeText.length.toLocaleString()} chars ready for AI matching)`
                            : 'Stored securely in private vault'}
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={downloading}
                        onClick={handleDownloadResume}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition cursor-pointer"
                      >
                        {downloading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteResume}
                        className="px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-xs text-red-300 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-5 rounded-xl border border-dashed border-slate-700 bg-slate-950/60 text-center">
                    <Upload className="w-6 h-6 text-slate-500 mx-auto mb-2" />
                    <p className="text-xs text-slate-400">No resume uploaded yet</p>
                  </div>
                )}

                <label className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition cursor-pointer">
                  {uploading || parsingAi ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {parsingAi ? 'Auto-filling profile with AI...' : 'Uploading resume...'}
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      {resumePath ? 'Replace Resume (PDF / DOCX)' : 'Upload Resume (PDF / DOCX)'}
                    </>
                  )}
                  <input
                    type="file"
                    accept=".pdf,.docx,.doc,.txt"
                    disabled={uploading || parsingAi}
                    onChange={handleResumeUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* AI Resume Writer Promo Card */}
              <div className="p-6 rounded-2xl bg-gradient-to-br from-emerald-950/70 via-slate-900 to-slate-900 border border-emerald-500/20 space-y-3">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  LinkedIn PDF → Pro Resume
                </div>
                <h3 className="text-base font-bold text-white">Need a stronger resume?</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Import your LinkedIn PDF or rough notes and let TalentStack AI write an
                  ATS-ready resume you can export directly to PDF.
                </p>
                <Link
                  href="/resume-builder"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white hover:bg-slate-200 text-slate-950 font-semibold text-xs transition"
                >
                  Open AI Resume Writer
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Right Column: Editable Candidate Profile */}
            <form
              onSubmit={handleSaveProfile}
              className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
                <div>
                  <h2 className="text-lg font-bold text-white">Candidate Profile</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Keep your headline and skills sharp so hiring teams find you faster.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={openToWork}
                    onChange={(e) => setOpenToWork(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 rounded"
                  />
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Open to Work
                  </span>
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Professional Headline
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g. Logistics Operations Lead"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Location
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Newark, NJ or Remote"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Years of Experience
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={yearsExp}
                    onChange={(e) => setYearsExp(e.target.value)}
                    placeholder="e.g. 5"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    LinkedIn Profile URL
                  </label>
                  <input
                    type="text"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    placeholder="https://linkedin.com/in/yourname"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Professional Summary
                </label>
                <textarea
                  rows={4}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Briefly summarize your experience, key results, and the roles you are targeting..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3.5 text-sm text-slate-200 leading-relaxed focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {/* Skills Chip Builder */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Key Skills ({skills.length})
                </label>
                <div className="flex gap-2 mb-3">
                  <input
                    type="text"
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSkill(newSkill);
                      }
                    }}
                    placeholder="Add a skill (e.g. Excel, SQL, Fleet Dispatch)"
                    className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => addSkill(newSkill)}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-xs font-semibold transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {skills.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() => removeSkill(skill)}
                          className="text-emerald-300/70 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Candidate Profile
              </button>
            </form>
          </div>
        ) : (
          /* Applications Tracker Tab */
          <section className="space-y-4">
            {initialApplications.length === 0 ? (
              <div className="p-12 rounded-2xl bg-slate-900/50 border border-dashed border-slate-800 text-center">
                <Briefcase className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                <h2 className="text-lg font-semibold text-white">No applications submitted yet</h2>
                <p className="text-sm text-slate-400 mt-1">
                  Once your resume is uploaded, explore open roles and track your status here.
                </p>
                <Link
                  href="/#jobs"
                  className="inline-flex items-center gap-2 mt-6 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
                >
                  Browse Open Jobs
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {initialApplications.map((app) => (
                  <div
                    key={app.id}
                    className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <Link
                        href={`/jobs/${app.job_id}`}
                        className="font-semibold text-base text-white hover:text-emerald-400 transition"
                      >
                        {app.job_title}
                      </Link>
                      <p className="text-xs text-slate-400 mt-1">
                        {app.company_name} • {app.location} • Applied{' '}
                        {new Date(app.created_at).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </p>
                    </div>
                    <span className="text-xs font-semibold capitalize px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 self-start sm:self-center">
                      {app.status || 'submitted'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

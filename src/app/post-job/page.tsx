'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Sparkles, ArrowLeft, CheckCircle2, Loader2, Send } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function PostJobPage() {
  const supabase = createClient();

  const [roleTitle, setRoleTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [location, setLocation] = useState('');
  const [workMode, setWorkMode] = useState<'onsite' | 'hybrid' | 'remote'>('onsite');
  const [employmentType, setEmploymentType] = useState('FULL_TIME');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [salaryRange, setSalaryRange] = useState('');
  const [roughNotes, setRoughNotes] = useState('');

  const [generatedDescription, setGeneratedDescription] = useState('');
  const [generatedSkills, setGeneratedSkills] = useState<string[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishedJobId, setPublishedJobId] = useState<string | null>(null);
  const [error, setError] = useState('');

  function buildDisplaySalary() {
    if (salaryRange.trim()) return salaryRange.trim();
    const min = Number(salaryMin);
    const max = Number(salaryMax);
    if (min && max) return `$${min.toLocaleString()} – $${max.toLocaleString()} / yr`;
    if (min) return `From $${min.toLocaleString()} / yr`;
    if (max) return `Up to $${max.toLocaleString()} / yr`;
    return '';
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setIsGenerating(true);

    try {
      const res = await fetch('/api/generate-job', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roleTitle,
          companyName,
          location,
          salaryRange: buildDisplaySalary(),
          roughNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Generation failed');

      setRoleTitle(data.title || roleTitle);
      setGeneratedDescription(data.description || '');
      setGeneratedSkills(data.required_skills || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setIsGenerating(false);
    }
  }

  async function handlePublish() {
    setError('');
    setIsPublishing(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setError('Please sign in as an employer first to publish your listing.');
        setIsPublishing(false);
        return;
      }

      const parsedMin = salaryMin ? Number(salaryMin) : null;
      const parsedMax = salaryMax ? Number(salaryMax) : null;

      // Auto-link employer's company page if they already created one
      const { data: existingCompany } = await supabase
        .from('companies')
        .select('id')
        .eq('owner_id', user.id)
        .maybeSingle();

      const { data: inserted, error: insertError } = await supabase
        .from('jobs')
        .insert({
          employer_id: user.id,
          company_id: existingCompany?.id ?? null,
          title: roleTitle,
          company_name: companyName,
          location,
          work_mode: workMode,
          employment_type: employmentType,
          salary_min: parsedMin && !Number.isNaN(parsedMin) ? parsedMin : null,
          salary_max: parsedMax && !Number.isNaN(parsedMax) ? parsedMax : null,
          salary_range: buildDisplaySalary() || null,
          description: generatedDescription,
          required_skills: generatedSkills,
          status: 'open',
        })
        .select('id')
        .single();

      if (insertError) throw insertError;
      setPublishedJobId(inserted.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to publish job.');
    } finally {
      setIsPublishing(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm text-slate-400 hover:text-white">
            <ArrowLeft className="w-4 h-4" />
            Back to TalentStack
          </Link>
          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            Powered by Cloudflare Workers AI
          </span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-12 grid lg:grid-cols-2 gap-10">
        <div>
          <h1 className="text-3xl font-bold">Post a Job in 30 Seconds</h1>
          <p className="text-slate-400 text-sm mt-2">
            Drop in rough bullet points. TalentStack AI writes the listing and optimizes it for
            search filters and Google for Jobs.
          </p>

          <form onSubmit={handleGenerate} className="mt-8 space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Job Title *</label>
              <input
                type="text"
                required
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g. Operations Manager"
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Acme Logistics"
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Location *
                </label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Newark, NJ or Remote (US)"
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Work Mode
                </label>
                <select
                  value={workMode}
                  onChange={(e) =>
                    setWorkMode(e.target.value as 'onsite' | 'hybrid' | 'remote')
                  }
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                >
                  <option value="onsite">On-site</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="remote">100% Remote</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Employment Type
                </label>
                <select
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value)}
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                >
                  <option value="FULL_TIME">Full-Time</option>
                  <option value="PART_TIME">Part-Time</option>
                  <option value="CONTRACTOR">Contract</option>
                  <option value="TEMPORARY">Temporary</option>
                  <option value="INTERN">Internship</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Min Annual Salary (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                  placeholder="85000"
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Max Annual Salary (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                  placeholder="105000"
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Display Pay Label (optional — auto-fills from min/max if blank)
              </label>
              <input
                type="text"
                value={salaryRange}
                onChange={(e) => setSalaryRange(e.target.value)}
                placeholder="e.g. $85k – $105k + bonus"
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Rough Notes / Key Requirements *
              </label>
              <textarea
                rows={5}
                required
                value={roughNotes}
                onChange={(e) => setRoughNotes(e.target.value)}
                placeholder="- Manage 12 warehouse staff&#10;- 3+ years logistics or dispatch experience&#10;- Must know Excel and inventory software&#10;- Full health benefits + 401k"
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-3 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isGenerating}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating with Workers AI...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Job Post with AI
                </>
              )}
            </button>
          </form>
        </div>

        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between">
          {publishedJobId ? (
            <div className="my-auto text-center py-12">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-4" />
              <h2 className="text-xl font-bold">Job Published Live!</h2>
              <p className="text-sm text-slate-400 mt-2">
                Your listing is indexed for instant search and includes Google for Jobs markup.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  href={`/jobs/${publishedJobId}`}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-sm"
                >
                  View Live Job Page
                </Link>
                <Link
                  href="/#jobs"
                  className="px-5 py-2.5 rounded-xl bg-slate-800 text-white font-medium text-sm"
                >
                  Browse Job Board
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                    AI Preview &amp; Editor
                  </span>
                  {generatedSkills.length > 0 && (
                    <span className="text-xs text-emerald-400">
                      {generatedSkills.length} matching skills extracted
                    </span>
                  )}
                </div>

                {generatedDescription ? (
                  <div className="space-y-4">
                    <textarea
                      rows={14}
                      value={generatedDescription}
                      onChange={(e) => setGeneratedDescription(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-800 p-4 text-sm text-slate-200 leading-relaxed focus:border-emerald-500 focus:outline-none"
                    />

                    <div>
                      <p className="text-xs text-slate-400 mb-2">AI-Extracted Matching Tags:</p>
                      <div className="flex flex-wrap gap-2">
                        {generatedSkills.map((skill) => (
                          <span
                            key={skill}
                            className="text-xs px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-72 rounded-xl border border-dashed border-slate-800 flex items-center justify-center text-center p-6 text-sm text-slate-500">
                    Fill out the form on the left and click &ldquo;Generate Job Post with AI&rdquo;
                    to preview and edit your listing here.
                  </div>
                )}
              </div>

              {generatedDescription && (
                <button
                  onClick={handlePublish}
                  disabled={isPublishing}
                  className="mt-6 w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-white hover:bg-slate-200 text-slate-950 font-semibold text-sm transition cursor-pointer"
                >
                  {isPublishing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Publish Job to TalentStack
                </button>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

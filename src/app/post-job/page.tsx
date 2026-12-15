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
  const [salaryRange, setSalaryRange] = useState('');
  const [roughNotes, setRoughNotes] = useState('');

  const [generatedDescription, setGeneratedDescription] = useState('');
  const [generatedSkills, setGeneratedSkills] = useState<string[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [published, setPublished] = useState(false);
  const [error, setError] = useState('');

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
          salaryRange,
          roughNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Generation failed');

      setRoleTitle(data.title || roleTitle);
      setGeneratedDescription(data.description || '');
      setGeneratedSkills(data.required_skills || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsGenerating(false);
    }
  }

  async function handlePublish() {
    setError('');
    setIsPublishing(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        setError('Please sign in as an employer first to publish your listing.');
        setIsPublishing(false);
        return;
      }

      const { error: insertError } = await supabase.from('jobs').insert({
        employer_id: user.id,
        title: roleTitle,
        company_name: companyName,
        location,
        salary_range: salaryRange,
        description: generatedDescription,
        required_skills: generatedSkills,
        status: 'open',
      });

      if (insertError) throw insertError;
      setPublished(true);
    } catch (err: any) {
      setError(err.message);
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
            Drop in rough bullet points. TalentStack AI writes the job post and extracts matching skills automatically.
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
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Company Name *</label>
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
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Location *</label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Remote or Newark, NJ"
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Salary / Pay Range</label>
              <input
                type="text"
                value={salaryRange}
                onChange={(e) => setSalaryRange(e.target.value)}
                placeholder="e.g. $85,000 – $105,000 / yr"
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
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition"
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
          {published ? (
            <div className="my-auto text-center py-12">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-4" />
              <h2 className="text-xl font-bold">Job Published Live!</h2>
              <p className="text-sm text-slate-400 mt-2">
                Your listing is now live in Supabase and ready for AI candidate matching.
              </p>
              <Link
                href="/"
                className="inline-block mt-6 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-sm"
              >
                View Job Board
              </Link>
            </div>
          ) : (
            <>
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                    AI Preview & Editor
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
                      rows={12}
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
                    Fill out the form on the left and click &ldquo;Generate Job Post with AI&rdquo; to preview and edit your listing here.
                  </div>
                )}
              </div>

              {generatedDescription && (
                <button
                  onClick={handlePublish}
                  disabled={isPublishing}
                  className="mt-6 w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-white hover:bg-slate-200 text-slate-950 font-semibold text-sm transition"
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

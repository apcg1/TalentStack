'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export interface CompanyRecord {
  id?: string;
  name?: string;
  slug?: string;
  tagline?: string | null;
  industry?: string | null;
  company_size?: string | null;
  hq_location?: string | null;
  work_policy?: string | null;
  website_url?: string | null;
  logo_url?: string | null;
  banner_url?: string | null;
  why_work_here?: string | null;
  benefits?: string[];
  hiring_steps?: string[];
  verified?: boolean;
}

export default function CompanyBrandEditor({
  userId,
  initialCompany,
}: {
  userId: string;
  initialCompany: CompanyRecord | null;
}) {
  const [name, setName] = useState(initialCompany?.name || '');
  const [slug, setSlug] = useState(initialCompany?.slug || '');
  const [tagline, setTagline] = useState(initialCompany?.tagline || '');
  const [industry, setIndustry] = useState(initialCompany?.industry || 'Operations & Technology');
  const [companySize, setCompanySize] = useState(initialCompany?.company_size || '11–50 Employees');
  const [hqLocation, setHqLocation] = useState(initialCompany?.hq_location || 'Clark, NJ');
  const [workPolicy, setWorkPolicy] = useState(initialCompany?.work_policy || 'Onsite & Hybrid');
  const [websiteUrl, setWebsiteUrl] = useState(initialCompany?.website_url || '');
  const [logoUrl, setLogoUrl] = useState(initialCompany?.logo_url || '');
  const [bannerUrl, setBannerUrl] = useState(initialCompany?.banner_url || '');
  const [whyWorkHere, setWhyWorkHere] = useState(initialCompany?.why_work_here || '');
  const [benefitsText, setBenefitsText] = useState(
    (initialCompany?.benefits || [
      'Medical, Dental & Vision Coverage',
      '401(k) With Employer Match',
      'Paid Time Off & Paid Holidays',
      'Performance Bonuses & Growth Tracks',
    ]).join('\n')
  );
  const [stepsText, setStepsText] = useState(
    (initialCompany?.hiring_steps || [
      'Quick Online Application',
      '15-Minute Hiring Manager Intro',
      'Team Meet & Fast Offer Decision',
    ]).join('\n')
  );

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [writingStory, setWritingStory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedSlug, setSavedSlug] = useState(initialCompany?.slug || '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleFileUpload(file: File, kind: 'logo' | 'banner') {
    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be under 5 MB.');
      return;
    }
    if (kind === 'logo') setUploadingLogo(true);
    else setUploadingBanner(true);

    try {
      const supabase = createClient();
      const ext = (file.name.split('.').pop() || 'png').toLowerCase();
      const filePath = `${userId}/${kind}-${Date.now()}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from('company-media')
        .upload(filePath, file, { upsert: true, contentType: file.type });

      if (upErr) throw new Error(upErr.message);

      const { data: pub } = supabase.storage.from('company-media').getPublicUrl(filePath);
      if (kind === 'logo') setLogoUrl(pub.publicUrl);
      else setBannerUrl(pub.publicUrl);
      setMessage(
        `${kind === 'logo' ? 'Logo' : 'Banner'} uploaded! Click Save Company Profile below to publish.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingLogo(false);
      setUploadingBanner(false);
    }
  }

  async function handleGenerateStory() {
    setWritingStory(true);
    try {
      const res = await fetch('/api/ai/generate-assessment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'company_story',
          companyName: name || 'Our Company',
          industry,
          rawNotes: tagline || benefitsText.replace(/\n/g, ', '),
        }),
      });
      const data = await res.json();
      if (data.story) setWhyWorkHere(data.story);
    } finally {
      setWritingStory(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/companies/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          slug,
          tagline,
          industry,
          companySize,
          hqLocation,
          workPolicy,
          websiteUrl,
          logoUrl,
          bannerUrl,
          whyWorkHere,
          benefits: benefitsText.split('\n').map((s) => s.trim()).filter(Boolean),
          hiringSteps: stepsText.split('\n').map((s) => s.trim()).filter(Boolean),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save company profile.');
      setSavedSlug(data.company.slug);
      setSlug(data.company.slug);
      setMessage('Company profile published!');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="cobalt-card p-7 rounded-2xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-blue-400/25 pb-4">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-sky-300" />
            Company Profile, Logo &amp; Banner
          </h2>
          <p className="text-xs text-slate-200 mt-0.5">
            Customize your public employer page, brand assets, benefits, and hiring steps.
          </p>
        </div>
        {savedSlug && (
          <Link
            href={`/companies/${savedSlug}`}
            target="_blank"
            className="cobalt-btn px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            View Public Page
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-blue-600/25 border border-sky-400/45 text-white text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs">
          {error}
        </div>
      )}

      <div className="space-y-3">
        <div
          className="relative h-44 rounded-2xl overflow-hidden border border-blue-400/35 bg-gradient-to-r from-blue-950 via-blue-900/60 to-sky-900/50 flex items-end p-5"
          style={
            bannerUrl
              ? {
                  backgroundImage: `url(${bannerUrl})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : undefined
          }
        >
          <div className="absolute inset-0 bg-gradient-to-t from-[#060b19] via-[#060b19]/40 to-transparent" />
          <div className="relative z-10 flex items-center gap-4 w-full justify-between flex-wrap">
            <div className="flex items-center gap-3.5">
              {logoUrl ? (
                <div
                  role="img"
                  aria-label="Company Logo"
                  style={{ backgroundImage: `url(${logoUrl})` }}
                  className="w-16 h-16 rounded-2xl bg-cover bg-center border-2 border-sky-300 bg-slate-950 shadow-lg"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-blue-950 border-2 border-sky-300/60 flex items-center justify-center font-black text-sky-200 text-xl">
                  {(name || 'CO').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <div className="text-lg font-extrabold text-white">
                  {name || 'Your Company Name'}
                </div>
                <div className="text-xs text-sky-200">
                  {tagline || 'Verified Employer Profile'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="px-3.5 py-2 rounded-xl bg-[#060b19]/95 border border-sky-300/45 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-900">
                {uploadingLogo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-sky-300" />
                )}
                Upload Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileUpload(f, 'logo');
                  }}
                />
              </label>

              <label className="px-3.5 py-2 rounded-xl bg-[#060b19]/95 border border-sky-300/45 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-900">
                {uploadingBanner ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-sky-300" />
                )}
                Upload Banner
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileUpload(f, 'banner');
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-200 mb-1">
            Company Name *
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="AllPower Operations"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-200 mb-1">
            Profile URL Slug (/companies/...)
          </label>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="allpower-nj"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-200 mb-1">Tagline</label>
        <input
          type="text"
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder="Delivering dependable infrastructure & operations across NJ and NY"
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
        />
      </div>

      <div className="grid sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-200 mb-1">Industry</label>
          <input
            type="text"
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-200 mb-1">Team Size</label>
          <input
            type="text"
            value={companySize}
            onChange={(e) => setCompanySize(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-200 mb-1">HQ Location</label>
          <input
            type="text"
            value={hqLocation}
            onChange={(e) => setHqLocation(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-200 mb-1">Website URL</label>
          <input
            type="url"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            placeholder="https://..."
            className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-semibold text-slate-200">About Working With Us</label>
          <button
            type="button"
            disabled={writingStory}
            onClick={() => void handleGenerateStory()}
            className="text-xs font-bold text-sky-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            {writingStory ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Sparkles className="w-3 h-3" />
            )}
            Draft Overview
          </button>
        </div>
        <textarea
          rows={4}
          value={whyWorkHere}
          onChange={(e) => setWhyWorkHere(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
        />
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-200 mb-1">
            Perks &amp; Benefits (One per line)
          </label>
          <textarea
            rows={4}
            value={benefitsText}
            onChange={(e) => setBenefitsText(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-200 mb-1">
            Hiring Process Steps (One per line)
          </label>
          <textarea
            rows={4}
            value={stepsText}
            onChange={(e) => setStepsText(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="cobalt-btn px-6 py-3 rounded-xl font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
      >
        {saving && <Loader2 className="w-4 h-4 animate-spin" />}
        Save Company Profile
      </button>
    </form>
  );
}

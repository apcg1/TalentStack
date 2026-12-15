# TalentStack V2 Enterprise — Electric Cobalt & Autonomous AI Hunt Release

## 1. Run the Supabase Database & Storage Migration First
1. Open your Supabase project (`https://supabase.com/dashboard/project/njdwrexfhregijvovclf/sql/new`).
2. Paste the entire contents of **`supabase/migration_v2_enterprise.sql`** and click **Run**.
   - Sets free job credits to `0` and activates 30-day recurring job slots (`1` / `5` / `15`).
   - Creates the public **`company-media`** Storage bucket + RLS policies for Company Logo & Hero Banner uploads.
   - Creates `job_assessments`, `assessment_submissions`, `candidate_reviews`, `interview_kits`, `enterprise_inquiries`, `hunt_prospects`, `outreach_suppressions`, and `talent_pool_leads`.

## 2. Drop the Code Into Your Repository in One Commit
Extract this `.zip` directly into the root of your local `talentstack` repository (allowing it to overwrite existing files like `src/app/globals.css`, `src/components/Navbar.tsx`, `src/app/pricing/page.tsx`, etc.), then commit and push:

```bash
git add .
git commit -m "Launch TalentStack V2: 30-day recurring plans, Logic Assessments, 10x Company Hub & Autonomous AI Hunt"
git push origin main
```

## 3. Add Cloudflare Runtime Variables (`Workers & Pages -> talentstack -> Settings -> Variables and Secrets`)

### Required for Core Billing & Instant Email Alerts
- `SQUARE_APPLICATION_ID` (**Text**): Your Square Production Application ID (`sq0idp-...`) for embedded Card-on-File vaulting.
- `RESEND_API_KEY` (**Secret**): Free API key from `https://resend.com` (3,000 emails/mo free) for Instant Applicant Dossiers, Custom Enterprise Lead Alerts, and Autonomous Hunt outreach.
- `RESEND_FROM_EMAIL` (**Text**): Verified sender on your domain, e.g. `TalentStack AI <alerts@yourdomain.com>`.
- `ADMIN_ALERT_EMAIL` (**Text**): Your direct inbox where **Custom Enterprise** quote requests notify you immediately.

### Optional for External LinkedIn/Web Autonomous Hunt & Opt-In SMS
- `SERPER_API_KEY` (**Secret**): Free 2,500 Google X-Ray searches at `https://serper.dev` (discovers public LinkedIn `#opentowork` & layoff posts).
- `EXA_API_KEY` (**Secret**): Free $10/mo neural people & portfolio search credits at `https://exa.ai`.
- `TWILIO_ACCOUNT_SID` (**Text**), `TWILIO_AUTH_TOKEN` (**Secret**), `TWILIO_PHONE_NUMBER` (**Text**): Enables TCPA-compliant 2-way SMS for opted-in candidates (point Twilio's inbound webhook to `https://YOUR-DOMAIN/api/webhooks/twilio-sms` to honor all FCC 2026 `STOP`/`UNSUBSCRIBE` replies automatically).

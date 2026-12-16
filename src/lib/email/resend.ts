import type { RuntimeEnv } from '@/lib/env';

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
}

export async function sendTransactionalEmail(
  env: RuntimeEnv,
  input: SendEmailInput
): Promise<{ ok: boolean; id?: string; error?: string }> {
  if (!env.resendApiKey) {
    console.warn('RESEND_API_KEY not configured; skipping email:', input.subject);
    return { ok: false, error: 'RESEND_API_KEY missing in Cloudflare Variables and Secrets.' };
  }

  const recipients = (Array.isArray(input.to) ? input.to : [input.to])
    .map((e) => e.trim())
    .filter((e) => e.includes('@'));

  if (recipients.length === 0) {
    return { ok: false, error: 'No valid recipient email address.' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': 'TalentStack-Worker/2.1',
      },
      body: JSON.stringify({
        from: env.resendFromEmail,
        to: recipients,
        subject: input.subject,
        html: input.html,
        reply_to: input.replyTo || undefined,
      }),
    });

    const data = (await res.json()) as { id?: string; message?: string };
    if (!res.ok) {
      return { ok: false, error: data.message || `Resend HTTP ${res.status}` };
    }
    return { ok: true, id: data.id };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Email request failed.' };
  }
}

function wrapCobaltEmail(title: string, badge: string, bodyHtml: string, footerNote = ''): string {
  return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#060b19;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f8fafc;">
  <div style="max-width:600px;margin:0 auto;background:#0c142c;border:1px solid rgba(96,165,250,0.35);border-radius:16px;overflow:hidden;">
    <div style="padding:22px 26px;background:linear-gradient(135deg,#1e3a8a 0%,#2563eb 100%);">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#e0f2fe;">${badge}</div>
      <h1 style="margin:6px 0 0;font-size:20px;color:#ffffff;">${title}</h1>
    </div>
    <div style="padding:26px;font-size:14px;line-height:1.6;color:#f1f5f9;">
      ${bodyHtml}
    </div>
    <div style="padding:16px 26px;border-top:1px solid rgba(96,165,250,0.2);font-size:11px;color:#cbd5e1;">
      TalentStack Hiring Network ${footerNote ? `<br/>${footerNote}` : ''}
    </div>
  </div>
</body>
</html>`;
}

export function buildApplicantDossierEmail(params: {
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  sourceChannel: string;
  matchScore: number;
  knowledgeScore: number | null;
  logicScore: number | null;
  integrityFlag: string;
  briefBullets: string[];
  dashboardUrl: string;
}): string {
  const sourceBadge =
    params.sourceChannel === 'autonomous_hunt'
      ? 'Priority Shortlist Match • Qualified'
      : 'New Shortlist Candidate';

  const scorePills = [
    `<span style="display:inline-block;margin:4px 6px 4px 0;padding:6px 12px;border-radius:999px;background:#1e3a8a;color:#e0f2fe;font-weight:700;font-size:12px;">Fit: ${params.matchScore}%</span>`,
    params.knowledgeScore !== null
      ? `<span style="display:inline-block;margin:4px 6px 4px 0;padding:6px 12px;border-radius:999px;background:#1e3a8a;color:#e0f2fe;font-weight:700;font-size:12px;">Readiness: ${params.knowledgeScore}%</span>`
      : '',
    params.logicScore !== null
      ? `<span style="display:inline-block;margin:4px 6px 4px 0;padding:6px 12px;border-radius:999px;background:#1e3a8a;color:#e0f2fe;font-weight:700;font-size:12px;">Analytical: ${params.logicScore}%</span>`
      : '',
  ].join('');

  const bulletsHtml = params.briefBullets
    .map((b) => `<li style="margin-bottom:6px;">${b}</li>`)
    .join('');

  return wrapCobaltEmail(
    `${params.candidateName} → ${params.jobTitle}`,
    sourceBadge,
    `
      <div style="margin-bottom:16px;">${scorePills}</div>
      <p style="margin:0 0 10px;font-size:12px;color:#cbd5e1;">
        Contact: <a href="mailto:${params.candidateEmail}" style="color:#7dd3fc;">${params.candidateEmail}</a>
      </p>
      <div style="padding:14px 18px;border-radius:12px;background:#060b19;border:1px solid rgba(96,165,250,0.28);margin:16px 0;">
        <div style="font-size:12px;font-weight:700;color:#7dd3fc;margin-bottom:8px;">Candidate Summary</div>
        <ul style="margin:0;padding-left:18px;color:#e2e8f0;">${bulletsHtml}</ul>
      </div>
      <div style="margin-top:22px;">
        <a href="${params.dashboardUrl}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;">
          Review Candidate in Workspace &rarr;
        </a>
      </div>
    `
  );
}

export function buildEnterpriseOwnerAlertEmail(params: {
  companyName: string;
  contactName: string;
  workEmail: string;
  phone: string;
  targetSlots: string;
  notes: string;
}): string {
  return wrapCobaltEmail(
    `Enterprise Plan Request: ${params.companyName}`,
    'Priority Inquiry',
    `
      <p><strong>${params.contactName}</strong> requested a custom Enterprise plan on TalentStack.</p>
      <table style="width:100%;border-collapse:collapse;margin:14px 0;font-size:13px;">
        <tr><td style="padding:6px 0;color:#cbd5e1;">Company:</td><td style="padding:6px 0;color:#fff;font-weight:700;">${params.companyName}</td></tr>
        <tr><td style="padding:6px 0;color:#cbd5e1;">Contact:</td><td style="padding:6px 0;color:#fff;">${params.contactName}</td></tr>
        <tr><td style="padding:6px 0;color:#cbd5e1;">Work Email:</td><td style="padding:6px 0;"><a href="mailto:${params.workEmail}" style="color:#7dd3fc;">${params.workEmail}</a></td></tr>
        <tr><td style="padding:6px 0;color:#cbd5e1;">Phone:</td><td style="padding:6px 0;"><a href="tel:${params.phone}" style="color:#7dd3fc;">${params.phone || 'Not provided'}</a></td></tr>
        <tr><td style="padding:6px 0;color:#cbd5e1;">Open Roles:</td><td style="padding:6px 0;color:#7dd3fc;font-weight:700;">${params.targetSlots}</td></tr>
      </table>
      ${
        params.notes
          ? `<div style="padding:12px 16px;background:#060b19;border-radius:10px;border:1px solid rgba(96,165,250,0.25);"><strong>Notes:</strong><br/>${params.notes}</div>`
          : ''
      }
      <div style="margin-top:20px;">
        <a href="mailto:${params.workEmail}?subject=TalentStack%20Enterprise%20Plan%20—%20${encodeURIComponent(params.companyName)}" style="display:inline-block;padding:11px 18px;border-radius:10px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;">
          Reply to ${params.contactName}
        </a>
      </div>
    `
  );
}

export function buildHuntInviteEmail(params: {
  prospectName: string;
  jobTitle: string;
  companyName: string;
  location: string;
  salaryRange: string;
  personalizedMessage: string;
  inviteUrl: string;
  unsubscribeUrl: string;
  mailingAddress: string;
}): string {
  return wrapCobaltEmail(
    `Shortlist Invitation: ${params.jobTitle} at ${params.companyName}`,
    'Direct Hiring Invitation',
    `
      <p style="white-space:pre-line;">${params.personalizedMessage}</p>
      <div style="padding:14px 18px;border-radius:12px;background:#060b19;border:1px solid rgba(96,165,250,0.28);margin:16px 0;font-size:13px;">
        <div><strong>Role:</strong> ${params.jobTitle}</div>
        <div><strong>Company:</strong> ${params.companyName} (${params.location})</div>
        ${params.salaryRange ? `<div><strong>Compensation:</strong> ${params.salaryRange}</div>` : ''}
      </div>
      <div style="margin:22px 0;">
        <a href="${params.inviteUrl}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;">
          View Invitation &amp; Apply &rarr;
        </a>
      </div>
    `,
    `${params.mailingAddress} &bull; <a href="${params.unsubscribeUrl}" style="color:#7dd3fc;">Opt out of role invitations</a>`
  );
}

export function buildDunningAlertEmail(params: {
  companyName: string;
  planName: string;
  graceDeadline: string;
  billingUrl: string;
}): string {
  return wrapCobaltEmail(
    'Action Needed: Renewal Payment Declined (3-Day Grace Active)',
    'Billing Notice',
    `
      <p>Your 30-day renewal for <strong>${params.planName}</strong> could not be processed on your saved card.</p>
      <p>Your active open roles remain live through <strong>${params.graceDeadline}</strong>.</p>
      <div style="margin-top:20px;">
        <a href="${params.billingUrl}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;">
          Update Card &amp; Retry Renewal &rarr;
        </a>
      </div>
    `
  );
}

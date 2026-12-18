'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Brain,
  Briefcase,
  Building2,
  CheckCircle2,
  Copy,
  ExternalLink,
  Flag,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Rss,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  DEFAULT_AI_CONFIG,
  DEFAULT_GENERAL_SETTINGS,
  DEFAULT_LAUNCH_CHECKLIST,
  DEFAULT_SYNDICATION_CONFIG,
  type AiEngineConfig,
  type AiTaskType,
  type AiTrainingExample,
  type LaunchChecklistState,
  type PlatformGeneralSettings,
  type SyndicationConfig,
} from '@/lib/ai/config';
import type { AdminUserRecord } from '@/app/api/admin/users/route';
import type { DiagnosticCheckResult } from '@/app/api/admin/diagnostics/route';
import type { AdminModeratedJob } from '@/app/api/admin/jobs/route';
import type { AtsBoardDiagnostic } from '@/lib/jobs/ats';

interface Props {
  initialAuthenticated: boolean;
  initialIsAdmin: boolean;
  initialEmail: string;
  defaultOwnerEmail: string;
  initialV3Ready: boolean;
}

interface OpenJobOption {
  id: string;
  title: string;
  company_name: string;
  status: string;
  hunt_mode: string;
  logic_enabled: boolean;
}

export default function AdminCommandCenterClient({
  initialAuthenticated,
  initialIsAdmin,
  initialEmail,
  defaultOwnerEmail,
  initialV3Ready,
}: Props) {
  const [isAdmin, setIsAdmin] = useState(initialIsAdmin);
  const [adminEmail, setAdminEmail] = useState(initialEmail || defaultOwnerEmail);
  const [v3Ready, setV3Ready] = useState(initialV3Ready);

  // Admin Login / Master Key Bootstrap state
  const [gateMode, setGateMode] = useState<'signin' | 'bootstrap'>(
    initialAuthenticated && !initialIsAdmin ? 'bootstrap' : 'signin'
  );
  const [loginEmail, setLoginEmail] = useState(initialEmail || defaultOwnerEmail);
  const [loginPassword, setLoginPassword] = useState('');
  const [masterKey, setMasterKey] = useState('');
  const [ownerFullName, setOwnerFullName] = useState('Platform Admin');
  const [gateBusy, setGateBusy] = useState(false);
  const [gateError, setGateError] = useState('');
  const [gateMessage, setGateMessage] = useState('');

  // Active Console Tab
  const [activeTab, setActiveTab] = useState<'users' | 'moderation' | 'syndication' | 'ai' | 'diagnostics' | 'settings'>('syndication');
  const [toast, setToast] = useState('');
  const [errorBanner, setErrorBanner] = useState('');

  // TAB 1: USERS STATE
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [currentAdminId, setCurrentAdminId] = useState<string | null>(null);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'admin' | 'employer' | 'candidate' | 'active_sub'>('all');
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);

  // Selected User Edit State
  const [editFullName, setEditFullName] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editRole, setEditRole] = useState<'admin' | 'employer' | 'candidate'>('employer');
  const [editIsAdmin, setEditIsAdmin] = useState(false);
  const [editTier, setEditTier] = useState('none');
  const [editSubStatus, setEditSubStatus] = useState('inactive');
  const [editSlots, setEditSlots] = useState(0);
  const [editCredits, setEditCredits] = useState(0);
  const [editQuota, setEditQuota] = useState(0);
  const [editAutoRenew, setEditAutoRenew] = useState(true);
  const [editExtend30, setEditExtend30] = useState(false);
  const [newDirectPassword, setNewDirectPassword] = useState('');
  const [userWarnReason, setUserWarnReason] = useState('');
  const [generatedResetLink, setGeneratedResetLink] = useState('');
  const [userActionBusy, setUserActionBusy] = useState(false);

  // Create New User Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'employer' | 'candidate'>('employer');
  const [newSlots, setNewSlots] = useState(1);

  // TAB 2: AI LOGIC STUDIO STATE
  const [aiConfig, setAiConfig] = useState<AiEngineConfig>(DEFAULT_AI_CONFIG);
  const [examples, setExamples] = useState<AiTrainingExample[]>([]);
  const [openJobs, setOpenJobs] = useState<OpenJobOption[]>([]);
  const [hasWorkersAi, setHasWorkersAi] = useState(true);
  const [savingAiConfig, setSavingAiConfig] = useState(false);

  // Sandbox Test Bench
  const [sandboxTask, setSandboxTask] = useState<
    'resume_fit' | 'logic_assessment' | 'short_answer_grading'
  >('resume_fit');
  const [sbJobTitle, setSbJobTitle] = useState('Senior Operations Coordinator');
  const [sbSkills, setSbSkills] = useState('Dispatch, Fleet Logistics, Budgeting, Safety Compliance');
  const [sbJobDesc, setSbJobDesc] = useState(
    'Lead daily regional dispatch, coordinate 25+ routes, track on-time KPIs, and enforce DOT safety standards.'
  );
  const [sbCandidateName, setSbCandidateName] = useState('Jordan Taylor');
  const [sbResumeText, setSbResumeText] = useState(
    '7 years leading NJ/NY logistics & dispatch operations. Managed 32 drivers, cut route overtime by 18%, maintained 99.2% on-time delivery and spotless DOT compliance.'
  );
  const [sbForceLogic, setSbForceLogic] = useState(true);
  const [sbPrompt, setSbPrompt] = useState(
    'Describe a real operational bottleneck you diagnosed and the measurable result of your fix.'
  );
  const [sbRubric, setSbRubric] = useState(
    'Must include root-cause diagnosis, concrete action steps taken personally, and a quantified metric.'
  );
  const [sbAnswer, setSbAnswer] = useState(
    'Identified recurring morning dock delays caused by staggered manifest checks; standardized pre-shift staging and cut departure delays by 24 minutes per truck (19% faster turnaround).'
  );
  const [sandboxRunning, setSandboxRunning] = useState(false);
  const [sandboxOutput, setSandboxOutput] = useState<{
    latencyMs: number;
    modelUsed: string;
    result: unknown;
  } | null>(null);

  // Calibration Example Form
  const [exTaskType, setExTaskType] = useState<AiTaskType>('resume_fit');
  const [exRoleContext, setExRoleContext] = useState('Operations & Logistics Manager');
  const [exInputSample, setExInputSample] = useState('');
  const [exExpectedOutput, setExExpectedOutput] = useState('');
  const [exTargetScore, setExTargetScore] = useState<string>('88');
  const [exCoachingNote, setExCoachingNote] = useState('');
  const [savingExample, setSavingExample] = useState(false);

  // Live Batch Pipeline Runner
  const [batchJobId, setBatchJobId] = useState('');
  const [batchBusy, setBatchBusy] = useState<string | null>(null);
  const [batchReport, setBatchReport] = useState('');

  // TAB 3: DIAGNOSTICS STATE
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagCheckedAt, setDiagCheckedAt] = useState('');
  const [diagChecks, setDiagChecks] = useState<DiagnosticCheckResult[]>([]);
  const [diagMetrics, setDiagMetrics] = useState<{
    profiles: number;
    jobs: number;
    applications: number;
    orders: number;
    prospects: number;
    trainingExamples: number;
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [testEmailBusy, setTestEmailBusy] = useState(false);

  // TAB 4: PLATFORM SETTINGS & LAUNCH VAULT STATE
  const [generalSettings, setGeneralSettings] =
    useState<PlatformGeneralSettings>(DEFAULT_GENERAL_SETTINGS);
  const [launchChecklist, setLaunchChecklist] =
    useState<LaunchChecklistState>(DEFAULT_LAUNCH_CHECKLIST);
  const [syndicationConfig, setSyndicationConfig] =
    useState<SyndicationConfig>(DEFAULT_SYNDICATION_CONFIG);
  const [savingSyndication, setSavingSyndication] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [syncResultBanner, setSyncResultBanner] = useState('');

  // MODERATION TAB STATE
  const [modJobs, setModJobs] = useState<AdminModeratedJob[]>([]);
  const [modCounts, setModCounts] = useState({
    total: 0,
    directOpen: 0,
    externalOpen: 0,
    flagged: 0,
    warned: 0,
    removed: 0,
    nonUs: 0,
  });
  const [modLoading, setModLoading] = useState(false);
  const [modSearch, setModSearch] = useState('');
  const [modFilter, setModFilter] = useState<
    'all' | 'direct' | 'external' | 'flagged' | 'removed' | 'non_us'
  >('all');
  const [selectedModJob, setSelectedModJob] = useState<AdminModeratedJob | null>(null);
  const [modReason, setModReason] = useState('');
  const [modActionBusy, setModActionBusy] = useState(false);

  const [testingAts, setTestingAts] = useState(false);
  const [atsDiagnostics, setAtsDiagnostics] = useState<AtsBoardDiagnostic[]>([]);

  const [pushingIndexing, setPushingIndexing] = useState(false);
  const [indexingBanner, setIndexingBanner] = useState('');
  const [singleIndexTarget, setSingleIndexTarget] = useState('');
  const [singleIndexBusy, setSingleIndexBusy] = useState(false);
  const [singleIndexReport, setSingleIndexReport] = useState('');

  const [liveEnvFlags, setLiveEnvFlags] = useState<{
    hasSquareApplicationId: boolean;
    hasSquareAccessToken: boolean;
    hasResendApiKey: boolean;
    hasAdzunaKeys?: boolean;
    hasJoobleKey?: boolean;
    hasUsajobsKey?: boolean;
    hasCareerjetKey?: boolean;
    hasJsearchKey?: boolean;
    hasMuseKey?: boolean;
    hasTalentComFeed?: boolean;
    hasGoogleIndexing?: boolean;
    googleServiceEmail?: string | null;
    hasIndexNowKey?: boolean;
    resendFromEmail: string;
    siteUrl: string;
    isCustomDomain: boolean;
  } | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const res = await fetch('/api/admin/users', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to load users.');
      setUsers(data.users || []);
      setCurrentAdminId(data.currentAdminId || null);
      if (typeof data.v3SchemaReady === 'boolean') setV3Ready(data.v3SchemaReady);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed loading users.');
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const loadSettingsAndLaunch = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/settings', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) return;
      if (data.settings) setGeneralSettings(data.settings);
      if (data.aiConfig) setAiConfig(data.aiConfig);
      if (data.syndicationConfig) setSyndicationConfig(data.syndicationConfig);
      if (data.launchChecklist) setLaunchChecklist(data.launchChecklist);
      if (data.liveEnvFlags) setLiveEnvFlags(data.liveEnvFlags);
    } catch {
      // ignore initial settings load error
    }
  }, []);

  const loadModeratedJobs = useCallback(async () => {
    setModLoading(true);
    try {
      const res = await fetch('/api/admin/jobs', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) return;
      setModJobs(data.jobs || []);
      if (data.counts) setModCounts(data.counts);
    } catch {
      // ignore
    } finally {
      setModLoading(false);
    }
  }, []);

  const loadAiStudio = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/ai', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) return;
      setHasWorkersAi(Boolean(data.hasWorkersAi));
      if (data.config) setAiConfig(data.config);
      setExamples(data.examples || []);
      setOpenJobs(data.openJobs || []);
    } catch {
      // ignore
    }
  }, []);

  const runDiagnostics = useCallback(async () => {
    setDiagLoading(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/diagnostics', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Diagnostics failed.');
      setDiagChecks(data.checks || []);
      setDiagCheckedAt(data.checkedAt || new Date().toISOString());
      setDiagMetrics(data.metrics || null);
      setAuditLogs(data.auditLogs || []);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Diagnostics failed.');
    } finally {
      setDiagLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void loadUsers();
    void loadModeratedJobs();
    void loadSettingsAndLaunch();
    void loadAiStudio();
    void runDiagnostics();
  }, [isAdmin, loadUsers, loadModeratedJobs, loadSettingsAndLaunch, loadAiStudio, runDiagnostics]);

  // ADMIN SIGN-IN OR MASTER-KEY BOOTSTRAP
  async function handleAdminSignIn(e: React.FormEvent) {
    e.preventDefault();
    setGateError('');
    setGateMessage('');
    setGateBusy(true);

    try {
      const supabase = createClient();
      const { error: signErr } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (signErr) throw new Error(signErr.message);

      const meRes = await fetch('/api/admin/me', { cache: 'no-store' });
      const meData = (await meRes.json()) as {
        authenticated?: boolean;
        isAdmin?: boolean;
        email?: string;
      };

      if (!meData.isAdmin) {
        setGateMode('bootstrap');
        setGateMessage(
          'Signed in! Because this account is not yet flagged as Super-Admin, enter your Cloudflare SYNC_SECRET once below to elevate it permanently.'
        );
        return;
      }

      setAdminEmail(meData.email || loginEmail.trim());
      setIsAdmin(true);
    } catch (err: unknown) {
      setGateError(err instanceof Error ? err.message : 'Admin sign-in failed.');
    } finally {
      setGateBusy(false);
    }
  }

  async function handleMasterKeyBootstrap(e: React.FormEvent) {
    e.preventDefault();
    setGateError('');
    setGateMessage('');
    setGateBusy(true);

    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          masterKey,
          email: loginEmail.trim(),
          password: loginPassword,
          fullName: ownerFullName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bootstrap failed.');

      const supabase = createClient();
      const { error: signErr } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (signErr) throw new Error(signErr.message);

      setAdminEmail(loginEmail.trim());
      setIsAdmin(true);
    } catch (err: unknown) {
      setGateError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setGateBusy(false);
    }
  }

  function openUserEditor(u: AdminUserRecord) {
    setSelectedUser(u);
    setEditFullName(u.fullName);
    setEditCompany(u.billingCompany || u.companyName || '');
    setEditRole(u.role);
    setEditIsAdmin(u.isAdmin);
    setEditTier(u.subscriptionTier);
    setEditSubStatus(u.subscriptionStatus);
    setEditSlots(u.activeJobSlots);
    setEditCredits(u.jobCredits);
    setEditQuota(u.monthlyHuntQuota);
    setEditAutoRenew(u.autoRenew);
    setEditExtend30(false);
    setNewDirectPassword('');
    setUserWarnReason('');
    setGeneratedResetLink('');
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setUserActionBusy(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_user',
          email: newEmail,
          password: newPassword,
          fullName: newFullName,
          role: newRole,
          isAdmin: newRole === 'admin',
          activeJobSlots: newSlots,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create user.');

      setCreateModalOpen(false);
      setNewEmail('');
      setNewPassword('');
      setNewFullName('');
      setToast('New account created and email confirmed.');
      await loadUsers();
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Create user failed.');
    } finally {
      setUserActionBusy(false);
    }
  }

  async function handleSaveUserChanges(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedUser) return;
    setUserActionBusy(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_user',
          targetUserId: selectedUser.id,
          email: selectedUser.email,
          fullName: editFullName,
          billingCompany: editCompany,
          role: editRole,
          isAdmin: editIsAdmin || editRole === 'admin',
          subscriptionTier: editTier,
          subscriptionStatus: editSubStatus,
          activeJobSlots: editSlots,
          jobCredits: editCredits,
          monthlyHuntQuota: editQuota,
          autoRenew: editAutoRenew,
          extendThirtyDays: editExtend30,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed updating user.');

      setToast(`Saved settings for ${selectedUser.email}.`);
      setEditExtend30(false);
      await loadUsers();
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setUserActionBusy(false);
    }
  }

  async function handleDirectPasswordReset() {
    if (!selectedUser || !newDirectPassword) return;
    setUserActionBusy(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_password',
          targetUserId: selectedUser.id,
          email: selectedUser.email,
          password: newDirectPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Password reset failed.');
      setNewDirectPassword('');
      setToast(`Password immediately updated for ${selectedUser.email}.`);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Password update failed.');
    } finally {
      setUserActionBusy(false);
    }
  }

  async function handleSendResetLink() {
    if (!selectedUser) return;
    setUserActionBusy(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_reset_link',
          targetUserId: selectedUser.id,
          email: selectedUser.email,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate reset link.');

      setGeneratedResetLink(data.recoveryLink || '');
      setToast(
        data.emailed
          ? `Recovery link emailed to ${selectedUser.email} (and ready to copy below).`
          : 'One-time recovery link generated! Copy it below to share directly.'
      );
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Recovery link failed.');
    } finally {
      setUserActionBusy(false);
    }
  }

  async function handleToggleBan(ban: boolean) {
    if (!selectedUser) return;
    setUserActionBusy(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle_ban',
          targetUserId: selectedUser.id,
          email: selectedUser.email,
          ban,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update suspension state.');
      setToast(`${selectedUser.email} ${ban ? 'suspended' : 'reactivated'}.`);
      setSelectedUser({ ...selectedUser, isBanned: ban });
      await loadUsers();
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Suspension update failed.');
    } finally {
      setUserActionBusy(false);
    }
  }

  async function handleWarnUserAccount() {
    if (!selectedUser || userWarnReason.trim().length < 4) return;
    setUserActionBusy(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'warn_user',
          targetUserId: selectedUser.id,
          email: selectedUser.email,
          warningReason: userWarnReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to issue warning.');
      setUserWarnReason('');
      setToast(
        data.emailed
          ? `Recorded warning #${data.warningCount} and emailed ${selectedUser.email}.`
          : `Recorded warning #${data.warningCount} on ${selectedUser.email}.`
      );
      await loadUsers();
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Account warning failed.');
    } finally {
      setUserActionBusy(false);
    }
  }

  async function handleSaveSyndicationConfig() {
    setSavingSyndication(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syndicationConfig }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save syndication settings.');
      if (data.syndicationConfig) setSyndicationConfig(data.syndicationConfig);
      setToast('USA-only syndication sources and outbound XML rules saved.');
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Save syndication failed.');
    } finally {
      setSavingSyndication(false);
    }
  }

  async function handleSyncUsJobsNow() {
    setSyncingNow(true);
    setSyncResultBanner('');
    setErrorBanner('');
    try {
      await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syndicationConfig }),
      });

      const res = await fetch('/api/sync-jobs', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Job sync failed.');

      const bySrc = Object.entries((data.insertedBySource || {}) as Record<string, number>)
        .map(([k, v]) => `${k}: +${v}`)
        .join(' • ');

      setSyncResultBanner(
        `US Sync Complete — Added ${data.inserted ?? 0} verified US role(s)${bySrc ? ` (${bySrc})` : ''} • Blocked ${data.rejectedNonUsCount ?? 0} non-US feed item(s) • Purged ${data.purgedNonUsCount ?? 0} existing non-US listing(s).`
      );
      await loadModeratedJobs();
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSyncingNow(false);
    }
  }

  async function handlePushSearchIndexingNow() {
    setPushingIndexing(true);
    setIndexingBanner('');
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/indexing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'push_open_jobs' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search indexing push failed.');

      const parts = [
        `Checked ${data.eligibleDirectJobs ?? 0} open direct job(s)`,
        data.googleSkipped
          ? 'Google Indexing: Add key in Cloudflare to enable'
          : `Google Indexing: ${data.googlePushed ?? 0} notified${data.googleError ? ` (${data.googleError})` : ''}`,
        data.indexNowSkipped
          ? 'IndexNow: Add INDEXNOW_API_KEY to enable'
          : `IndexNow: ${data.indexNowPushed ?? 0} notified`,
      ];
      setIndexingBanner(parts.join(' • '));
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Indexing push failed.');
    } finally {
      setPushingIndexing(false);
    }
  }

  async function handleTestAtsBoardsLive() {
    setTestingAts(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/ats-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enableGreenhouseUs: syndicationConfig.enableGreenhouseUs,
          greenhouseBoardsCsv: syndicationConfig.greenhouseBoardsCsv,
          enableLeverUs: syndicationConfig.enableLeverUs,
          leverSitesCsv: syndicationConfig.leverSitesCsv,
          enableAshbyUs: syndicationConfig.enableAshbyUs,
          ashbyBoardsCsv: syndicationConfig.ashbyBoardsCsv,
          allowUsRemote: syndicationConfig.allowUsRemote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ATS board probe failed.');
      setAtsDiagnostics((data.diagnostics || []) as AtsBoardDiagnostic[]);
      setToast(
        `Verified ${data.healthyBoards ?? 0}/${data.totalBoardsChecked ?? 0} Greenhouse/Lever/Ashby boards (${data.totalUsEligible ?? 0} live U.S. roles ready).`
      );
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'ATS board test failed.');
    } finally {
      setTestingAts(false);
    }
  }

  async function handleSingleJobIndexing(
    mode: 'push_update' | 'push_delete' | 'inspect_metadata'
  ) {
    if (!singleIndexTarget.trim()) return;
    setSingleIndexBusy(true);
    setSingleIndexReport('');
    setErrorBanner('');
    try {
      const payload =
        mode === 'inspect_metadata'
          ? { action: 'inspect_metadata', jobIdOrUrl: singleIndexTarget.trim() }
          : {
              action: 'push_single_job',
              jobIdOrUrl: singleIndexTarget.trim(),
              notificationType: mode === 'push_delete' ? 'URL_DELETED' : 'URL_UPDATED',
            };

      const res = await fetch('/api/admin/indexing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google Indexing call failed.');

      if (mode === 'inspect_metadata') {
        const upd = data.metadata?.latestUpdate?.notifyTime;
        const rem = data.metadata?.latestRemove?.notifyTime;
        setSingleIndexReport(
          data.metadata?.ok
            ? `Metadata for ${data.url} — Latest Update: ${upd || 'None recorded'} • Latest Delete: ${rem || 'None recorded'}`
            : `Google Metadata Response: ${data.error || 'No prior notification recorded yet.'}`
        );
      } else {
        const gOk = data.google?.ok;
        const gMsg = gOk
          ? `Google Indexing ${data.notificationType} accepted (${data.google?.notifyTime || 'OK'})`
          : `Google: ${data.google?.error || 'Skipped'}`;
        setSingleIndexReport(`${data.url} → ${gMsg}`);
      }
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Indexing verification failed.');
    } finally {
      setSingleIndexBusy(false);
    }
  }

  async function handleModerationAction(
    action:
      | 'flag_job'
      | 'unflag_job'
      | 'warn_job'
      | 'remove_job'
      | 'restore_job'
      | 'delete_job'
      | 'purge_non_us_external',
    targetJobId?: string
  ) {
    if (
      action === 'delete_job' &&
      !window.confirm('Permanently delete this job posting from the database?')
    ) {
      return;
    }
    setModActionBusy(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          jobId: targetJobId || selectedModJob?.id,
          reason: modReason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Moderation action failed.');

      if (action === 'purge_non_us_external') {
        setToast(`Purged ${data.purged ?? 0} non-USA external job posting(s).`);
      } else if (action === 'delete_job') {
        setToast('Job posting permanently deleted.');
        setSelectedModJob(null);
      } else if (action === 'warn_job') {
        setToast(
          data.emailedEmployer
            ? 'Warning recorded and formal compliance email sent to employer.'
            : 'Warning recorded on posting & employer profile.'
        );
      } else if (action === 'remove_job') {
        setToast('Posting unpublished and locked against employer re-opening.');
      } else {
        setToast('Posting moderation state updated.');
      }

      await loadModeratedJobs();
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Moderation failed.');
    } finally {
      setModActionBusy(false);
    }
  }

  async function handleDeleteUser() {
    if (!selectedUser) return;
    if (!window.confirm(`Permanently delete ${selectedUser.email}? This cannot be undone.`)) {
      return;
    }
    setUserActionBusy(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete_user',
          targetUserId: selectedUser.id,
          email: selectedUser.email,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      setToast(`Deleted ${selectedUser.email}.`);
      setSelectedUser(null);
      await loadUsers();
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setUserActionBusy(false);
    }
  }

  // AI CONFIG & SANDBOX HANDLERS
  async function handleSaveAiConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingAiConfig(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aiConfig }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to save AI config.');
      setAiConfig(data.aiConfig);
      setToast('AI Engine directives, model, and scoring weights deployed live!');
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Save AI config failed.');
    } finally {
      setSavingAiConfig(false);
    }
  }

  async function handleRunSandbox() {
    setSandboxRunning(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'run_sandbox',
          draftConfig: aiConfig,
          sandboxTask,
          jobTitle: sbJobTitle,
          jobDescription: sbJobDesc,
          skillsCsv: sbSkills,
          candidateName: sbCandidateName,
          resumeText: sbResumeText,
          forceLogic: sbForceLogic,
          questionPrompt: sbPrompt,
          rubric: sbRubric,
          candidateAnswer: sbAnswer,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sandbox execution failed.');
      setSandboxOutput({
        latencyMs: data.latencyMs,
        modelUsed: data.modelUsed,
        result: data.result,
      });

      // Pre-populate Calibration Example form from sandbox run for 1-click training!
      setExTaskType(sandboxTask);
      setExRoleContext(sbJobTitle);
      if (sandboxTask === 'resume_fit') {
        setExInputSample(`Role: ${sbJobTitle} (${sbSkills})\nResume: ${sbResumeText}`);
        const r = data.result as { matchScore?: number; brief?: string[] };
        if (typeof r?.matchScore === 'number') setExTargetScore(String(r.matchScore));
        setExExpectedOutput(JSON.stringify(data.result, null, 2));
      } else if (sandboxTask === 'short_answer_grading') {
        setExInputSample(`Prompt: ${sbPrompt}\nRubric: ${sbRubric}\nAnswer: ${sbAnswer}`);
        const r = data.result as { score?: number };
        if (typeof r?.score === 'number') setExTargetScore(String(r.score));
        setExExpectedOutput(JSON.stringify(data.result, null, 2));
      } else {
        setExInputSample(`Role: ${sbJobTitle} (${sbSkills})`);
        setExTargetScore('');
        setExExpectedOutput(JSON.stringify(data.result, null, 2));
      }
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Sandbox failed.');
    } finally {
      setSandboxRunning(false);
    }
  }

  async function handleSaveTrainingExample(e: React.FormEvent) {
    e.preventDefault();
    setSavingExample(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_example',
          taskType: exTaskType,
          roleContext: exRoleContext,
          inputSample: exInputSample,
          expectedOutput: exExpectedOutput,
          targetScore: exTargetScore.trim() ? Number(exTargetScore) : null,
          coachingNote: exCoachingNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed saving training example.');
      setToast('Calibration example added to live AI prompt vault!');
      setExCoachingNote('');
      await loadAiStudio();
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Save example failed.');
    } finally {
      setSavingExample(false);
    }
  }

  async function handleRunBatchAction(
    action: 'run_matching_pipeline' | 'run_job_sync' | 'rescore_applications'
  ) {
    setBatchBusy(action);
    setBatchReport('');
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          jobId: batchJobId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Batch run failed.');

      if (action === 'run_matching_pipeline') {
        setBatchReport(
          `Matching Pipeline Complete — Discovered: ${data.discovered ?? 0} • Contacted: ${data.contacted ?? 0} • Nudged: ${data.nudged ?? 0}`
        );
      } else if (action === 'rescore_applications') {
        setBatchReport(
          `Re-Scored ${data.rescored ?? 0} application(s) using your latest AI directives & weights.`
        );
      } else {
        setBatchReport(`Partner Job Feed Sync Complete (HTTP ${data.status || 200}).`);
      }
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Batch execution failed.');
    } finally {
      setBatchBusy(null);
    }
  }

  async function handleSaveSettingsAndLaunch(
    nextChecklistOverride?: LaunchChecklistState
  ) {
    setSavingSettings(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: generalSettings,
          launchChecklist: nextChecklistOverride || launchChecklist,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save settings failed.');
      setGeneralSettings(data.settings);
      setLaunchChecklist(data.launchChecklist);
      setToast('Platform settings & Launch Vault saved.');
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Save settings failed.');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleFireDiagnosticEmail(kind: 'send_test_email' | 'send_test_enterprise_quote') {
    setTestEmailBusy(true);
    setErrorBanner('');
    try {
      const res = await fetch('/api/admin/diagnostics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: kind,
          recipient: generalSettings.adminNotificationEmail || adminEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Outbound email test failed.');
      setToast(`Live test email delivered to ${data.recipient}!`);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Test email failed.');
    } finally {
      setTestEmailBusy(false);
    }
  }

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (userFilter === 'admin' && !u.isAdmin) return false;
      if (userFilter === 'employer' && u.role !== 'employer') return false;
      if (userFilter === 'candidate' && u.role !== 'candidate') return false;
      if (userFilter === 'active_sub' && u.subscriptionStatus !== 'active') return false;

      if (userSearch.trim()) {
        const q = userSearch.toLowerCase();
        const hay = `${u.email} ${u.fullName} ${u.billingCompany} ${u.companyName || ''} ${u.role}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, userFilter, userSearch]);

  const filteredModJobs = useMemo(() => {
    return modJobs.filter((j) => {
      if (modFilter === 'direct' && j.isExternal) return false;
      if (modFilter === 'external' && !j.isExternal) return false;
      if (modFilter === 'flagged' && !j.isFlagged && j.warningCount === 0) return false;
      if (modFilter === 'removed' && !j.removedByAdmin) return false;
      if (modFilter === 'non_us' && j.isUsValid) return false;

      if (modSearch.trim()) {
        const q = modSearch.toLowerCase();
        const hay = `${j.title} ${j.companyName} ${j.location} ${j.employerEmail || ''} ${j.externalSource || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [modJobs, modFilter, modSearch]);

  // ==========================================================================
  // VIEW 1: ADMIN LOGIN & MASTER-KEY BOOTSTRAP GATE
  // ==========================================================================
  if (!isAdmin) {
    return (
      <div className="min-h-[calc(100vh-4rem)] power-room-bg flex items-center justify-center px-6 py-12 text-slate-100">
        <div className="cobalt-card-featured max-w-lg w-full rounded-2xl p-8 space-y-6">
          <div className="text-center space-y-2">
            <span className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-300" />
              Restricted Super-Admin Console
            </span>
            <h1 className="text-2xl font-extrabold text-white">TalentStack Admin Login</h1>
            <p className="text-xs text-slate-200">
              Sign in with your Super-Admin credentials, or use First-Time Master Key Setup to
              create or elevate your owner login.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#060b19] border border-blue-400/25">
            <button
              type="button"
              onClick={() => {
                setGateMode('signin');
                setGateError('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                gateMode === 'signin' ? 'cobalt-btn' : 'text-slate-200 hover:text-white'
              }`}
            >
              Admin Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setGateMode('bootstrap');
                setGateError('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                gateMode === 'bootstrap' ? 'cobalt-btn' : 'text-slate-200 hover:text-white'
              }`}
            >
              Master Key Setup
            </button>
          </div>

          {gateMessage && (
            <div className="p-3.5 rounded-xl bg-blue-600/25 border border-sky-400/45 text-white text-xs">
              {gateMessage}
            </div>
          )}
          {gateError && (
            <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs">
              {gateError}
            </div>
          )}

          {gateMode === 'signin' ? (
            <form onSubmit={handleAdminSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Admin Email
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="allpowernj@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={gateBusy}
                className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {gateBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                Enter Admin Command Center
              </button>
              <div className="text-center pt-1">
                <Link
                  href="/login?mode=forgot"
                  className="text-xs font-bold text-sky-300 hover:underline"
                >
                  Forgot your password? Email a reset link &rarr;
                </Link>
              </div>
            </form>
          ) : (
            <form onSubmit={handleMasterKeyBootstrap} className="space-y-4">
              <div className="p-3 rounded-xl bg-[#060b19] border border-blue-400/25 text-xs text-slate-200">
                Enter your Cloudflare <strong>SYNC_SECRET</strong> once to create (or promote &amp;
                reset password on) your Super-Admin login with 99 testing job slots.
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Cloudflare Master Key (SYNC_SECRET) *
                </label>
                <input
                  type="password"
                  required
                  value={masterKey}
                  onChange={(e) => setMasterKey(e.target.value)}
                  placeholder="Paste your SYNC_SECRET value..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-sky-400/45 text-sm text-white"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Owner Name
                  </label>
                  <input
                    type="text"
                    value={ownerFullName}
                    onChange={(e) => setOwnerFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Admin Login Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Set Admin Password (8+ characters) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Choose your Super-Admin password..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={gateBusy}
                className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {gateBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                Activate Super-Admin &amp; Sign In
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ==========================================================================
  // VIEW 2: AUTHENTICATED SUPER-ADMIN COMMAND CENTER
  // ==========================================================================
  const completedLaunchSteps = [
    launchChecklist.cronWorkflowCommitted,
    launchChecklist.squareAndResendSecretsSaved,
    launchChecklist.customDomainAndSenderVerified,
    launchChecklist.liveCardVaultTestRefunded,
    launchChecklist.enterpriseQuoteAlertTested,
    launchChecklist.webhooksUpdatedToCustomDomain,
  ].filter(Boolean).length;

  return (
    <div className="min-h-screen power-room-bg text-slate-100">
      <main className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        {/* Top Command Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-blue-400/25 pb-6">
          <div>
            <div className="cobalt-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mb-2">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-300" />
              Super-Admin Command Center • {adminEmail}
            </div>
            <h1 className="text-3xl font-extrabold text-white">
              Platform Control, Diagnostics &amp; AI Logic Studio
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="px-3.5 py-2.5 rounded-xl bg-[#0c142c] border border-sky-300/45 text-xs font-bold text-sky-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Rocket className="w-4 h-4 text-sky-300" />
              Launch Vault ({completedLaunchSteps}/6 Ready)
            </button>
            <Link
              href="/post-job"
              className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              Test Post a Role
            </Link>
          </div>
        </div>

        {/* SQL V3 Notice if not yet applied */}
        {!v3Ready && (
          <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/45 text-amber-100 text-xs flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-sm text-white">
                One-Time SQL Upgrade Recommended: supabase/migration_v3_admin_ai.sql
              </div>
              <p className="mt-0.5">
                User management and live diagnostics work right now! Run{' '}
                <code className="text-sky-200">supabase/migration_v3_admin_ai.sql</code> in your
                Supabase SQL Editor to persist AI training examples, global platform settings, and
                audit logs permanently.
              </p>
            </div>
          </div>
        )}

        {toast && (
          <div className="p-3.5 rounded-xl bg-blue-600/25 border border-sky-400/45 text-white text-xs flex items-center justify-between">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-sky-300" />
              {toast}
            </span>
            <button
              type="button"
              onClick={() => setToast('')}
              className="text-slate-200 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {errorBanner && (
          <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs flex items-center justify-between">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner('')}
              className="text-red-200 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* 6 Owner Command Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'syndication', label: 'Syndication & US Sources', icon: Globe },
            {
              id: 'moderation',
              label: `Postings & Moderation (${modCounts.total})`,
              icon: Flag,
            },
            { id: 'users', label: `Users & Accounts (${users.length})`, icon: Users },
            { id: 'ai', label: 'AI Logic Trainer & Runner', icon: Brain },
            { id: 'diagnostics', label: 'Site Diagnostics', icon: Activity },
            {
              id: 'settings',
              label: `Settings & Launch (${completedLaunchSteps}/6)`,
              icon: Settings,
            },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as typeof activeTab)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  activeTab === t.id
                    ? 'cobalt-btn'
                    : 'bg-[#0c142c] border border-blue-400/30 text-slate-200 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* ====================================================================
            TAB 1: USERS, ROLES, SLOTS & PASSWORD RESETS
           ==================================================================== */}
        {activeTab === 'users' && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 cobalt-card p-5 rounded-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-white">All Platform Accounts</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void loadUsers()}
                    className="p-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-sky-300 cursor-pointer"
                    title="Refresh users"
                  >
                    <RefreshCw className={`w-4 h-4 ${usersLoading ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(true)}
                    className="cobalt-btn px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    New User / Admin
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-sky-300 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search email, name, or company..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                </div>
                <select
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value as typeof userFilter)}
                  className="px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                >
                  <option value="all">All Roles ({users.length})</option>
                  <option value="admin">Super-Admins</option>
                  <option value="employer">Employers</option>
                  <option value="candidate">Candidates</option>
                  <option value="active_sub">Active Subscribers</option>
                </select>
              </div>

              {usersLoading ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-sky-300" />
                </div>
              ) : filteredUsers.length === 0 ? (
                <p className="text-xs text-slate-200 py-8 text-center">No matching users found.</p>
              ) : (
                <div className="space-y-2.5 max-h-[620px] overflow-y-auto pr-1">
                  {filteredUsers.map((u) => {
                    const selected = selectedUser?.id === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => openUserEditor(u)}
                        className={`w-full text-left p-4 rounded-xl border transition cursor-pointer space-y-1.5 ${
                          selected
                            ? 'bg-blue-600/25 border-sky-300'
                            : 'bg-[#060b19] border-blue-400/25 hover:border-blue-300/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-white truncate">
                            {u.email || '(No Email)'}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {u.warningCount > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-100 text-[10px] font-bold">
                                Warned {u.warningCount}x
                              </span>
                            )}
                            {u.isBanned && (
                              <span className="px-2 py-0.5 rounded-full bg-red-500/25 border border-red-400/50 text-red-100 text-[10px] font-bold">
                                Suspended
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                u.isAdmin
                                  ? 'bg-sky-300 text-slate-950'
                                  : u.role === 'employer'
                                    ? 'bg-blue-600/30 border border-sky-300/40 text-sky-100'
                                    : 'bg-[#0c142c] border border-blue-400/25 text-slate-200'
                              }`}
                            >
                              {u.isAdmin ? 'Admin' : u.role}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-200">
                          {u.fullName && <span>{u.fullName}</span>}
                          {(u.companyName || u.billingCompany) && (
                            <span className="text-sky-300 font-semibold">
                              {u.companyName || u.billingCompany}
                            </span>
                          )}
                          {(u.role === 'employer' || u.isAdmin) && (
                            <span>
                              Slots: <strong>{u.openJobsCount}/{u.activeJobSlots}</strong> (
                              {u.subscriptionStatus})
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: User Inspector, Role/Slot Controls & Password Reset */}
            <div className="lg:col-span-6">
              {!selectedUser ? (
                <div className="cobalt-card p-10 rounded-2xl text-center space-y-2">
                  <Users className="w-8 h-8 text-sky-300 mx-auto" />
                  <div className="text-base font-bold text-white">Select Any User to Manage</div>
                  <p className="text-xs text-slate-200">
                    Adjust roles, grant active job slots, reset passwords directly, send recovery
                    links, or suspend accounts.
                  </p>
                </div>
              ) : (
                <div className="cobalt-card-featured p-6 rounded-2xl space-y-6">
                  <div className="flex items-start justify-between gap-3 border-b border-blue-400/25 pb-4">
                    <div>
                      <h3 className="text-xl font-extrabold text-white">{selectedUser.email}</h3>
                      <div className="text-xs text-slate-200 mt-1">
                        Joined {new Date(selectedUser.createdAt).toLocaleDateString()} •{' '}
                        {selectedUser.lastSignInAt
                          ? `Last sign-in ${new Date(selectedUser.lastSignInAt).toLocaleString()}`
                          : 'Never signed in'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedUser(null)}
                      className="p-1.5 rounded-lg bg-[#060b19] text-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Role, Plan & Slot Settings Form */}
                  <form onSubmit={handleSaveUserChanges} className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          value={editFullName}
                          onChange={(e) => setEditFullName(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          Company Name
                        </label>
                        <input
                          type="text"
                          value={editCompany}
                          onChange={(e) => setEditCompany(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          Workspace Role
                        </label>
                        <select
                          value={selectedUser.id === currentAdminId ? 'admin' : editRole === 'admin' ? 'employer' : editRole}
                          disabled={selectedUser.id === currentAdminId}
                          onChange={(e) => {
                            const next = e.target.value as 'employer' | 'candidate';
                            setEditRole(next);
                            setEditIsAdmin(false);
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white disabled:opacity-60"
                        >
                          <option value="candidate">Candidate</option>
                          <option value="employer">Employer</option>
                          {selectedUser.id === currentAdminId && (
                            <option value="admin">Sole Platform Owner</option>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          Plan Tier
                        </label>
                        <select
                          value={editTier}
                          onChange={(e) => setEditTier(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        >
                          <option value="none">None</option>
                          <option value="single_post">Starter ($99)</option>
                          <option value="growth_5">Growth ($349)</option>
                          <option value="scale_15">Scale ($799)</option>
                          <option value="enterprise">Enterprise</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          Plan Status
                        </label>
                        <select
                          value={editSubStatus}
                          onChange={(e) => setEditSubStatus(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        >
                          <option value="inactive">Inactive</option>
                          <option value="active">Active</option>
                          <option value="past_due">Past Due (Grace)</option>
                          <option value="canceled">Canceled</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          Active Job Slots
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={999}
                          value={editSlots}
                          onChange={(e) => setEditSlots(Number(e.target.value) || 0)}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          Bonus Job Credits
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={999}
                          value={editCredits}
                          onChange={(e) => setEditCredits(Number(e.target.value) || 0)}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          Monthly Match Quota
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={9999}
                          value={editQuota}
                          onChange={(e) => setEditQuota(Number(e.target.value) || 0)}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-sky-200 font-semibold">
                        <Lock className="w-3.5 h-3.5 text-sky-300" />
                        Sole-Owner Lock Active (Only {adminEmail} holds moderation &amp; delete rights)
                      </span>

                      <label className="inline-flex items-center gap-2 text-sky-200 cursor-pointer font-semibold">
                        <input
                          type="checkbox"
                          checked={editExtend30}
                          onChange={(e) => setEditExtend30(e.target.checked)}
                        />
                        Set / Extend Billing Cycle +30 Days
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={userActionBusy}
                      className="cobalt-btn w-full py-2.5 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {userActionBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                      Save Account &amp; Slot Settings
                    </button>
                  </form>

                  {/* Sole-Owner Account Policy Warning Box */}
                  {selectedUser.id !== currentAdminId && (
                    <div className="p-4 rounded-xl bg-[#060b19] border border-amber-400/35 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-extrabold text-amber-200">
                        <span className="inline-flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-300" />
                          Issue Official Account Warning ({selectedUser.warningCount} on record)
                        </span>
                      </div>
                      {selectedUser.lastWarningReason && (
                        <div className="text-[11px] text-amber-100 bg-amber-500/10 border border-amber-400/25 px-3 py-1.5 rounded-lg">
                          Last warning: {selectedUser.lastWarningReason}
                        </div>
                      )}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={userWarnReason}
                          onChange={(e) => setUserWarnReason(e.target.value)}
                          placeholder="Reason for policy warning (emailed to account holder)..."
                          className="flex-1 px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={userActionBusy || userWarnReason.trim().length < 4}
                          onClick={() => void handleWarnUserAccount()}
                          className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-100 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          Warn Account
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Password Reset Controls */}
                  <div className="p-4 rounded-xl bg-[#060b19] border border-blue-400/30 space-y-3">
                    <div className="text-xs font-extrabold text-sky-300 flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4" />
                      Password Reset &amp; Recovery Controls
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newDirectPassword}
                        onChange={(e) => setNewDirectPassword(e.target.value)}
                        placeholder="Enter new temporary password (8+ chars)..."
                        className="flex-1 px-3 py-2 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={userActionBusy || newDirectPassword.length < 8}
                        onClick={() => void handleDirectPasswordReset()}
                        className="cobalt-btn px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        Set Password Now
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        disabled={userActionBusy}
                        onClick={() => void handleSendResetLink()}
                        className="px-3.5 py-2 rounded-xl bg-[#0c142c] border border-sky-300/45 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5 text-sky-300" />
                        Generate &amp; Email Password Reset Link
                      </button>

                      {selectedUser.id !== currentAdminId && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={userActionBusy}
                            onClick={() => void handleToggleBan(!selectedUser.isBanned)}
                            className="px-3 py-2 rounded-xl bg-[#0c142c] border border-amber-400/40 text-xs font-bold text-amber-200 cursor-pointer"
                          >
                            {selectedUser.isBanned ? 'Unsuspend' : 'Suspend'}
                          </button>
                          <button
                            type="button"
                            disabled={userActionBusy}
                            onClick={() => void handleDeleteUser()}
                            className="p-2 rounded-xl bg-[#0c142c] border border-red-400/40 text-red-200 cursor-pointer"
                            title="Delete user"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {generatedResetLink && (
                      <div className="p-3 rounded-xl bg-[#0c142c] border border-sky-300/40 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-sky-200">
                          <span>One-Time Password Recovery URL:</span>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(generatedResetLink);
                              setToast('Recovery link copied to clipboard.');
                            }}
                            className="inline-flex items-center gap-1 text-white hover:text-sky-300 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            Copy Link
                          </button>
                        </div>
                        <div className="text-[11px] font-mono text-slate-200 break-all">
                          {generatedResetLink}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ====================================================================
            NEW TAB A: UNIFIED ALL-APIS SYNDICATION, DIRECT ATS & SEARCH INDEXING
           ==================================================================== */}
        {activeTab === 'syndication' && (
          <div className="space-y-6">
            <div className="cobalt-card-featured p-6 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <span className="cobalt-pill text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5 text-sky-300" />
                  11 Inbound US Connectors + Outbound XML + Google Indexing &amp; IndexNow
                </span>
                <h2 className="text-xl font-extrabold text-white mt-2">
                  All-in-One Job Board APIs, Direct Employer ATS &amp; Search Indexing Hub
                </h2>
                <p className="text-xs text-slate-200 mt-1">
                  Drop any combination of API keys into Cloudflare Variables &amp; Secrets in one
                  sweep—connectors light up automatically below and enforce the 50-state + DC/PR USA
                  allowlist.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={syncingNow}
                  onClick={() => void handleSyncUsJobsNow()}
                  className="cobalt-btn px-4 py-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  {syncingNow ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  Sync All Enabled US Feeds Now
                </button>
              </div>
            </div>

            {syncResultBanner && (
              <div className="p-4 rounded-2xl bg-blue-600/25 border border-sky-300/50 text-xs text-white font-semibold">
                {syncResultBanner}
              </div>
            )}

            {indexingBanner && (
              <div className="p-4 rounded-2xl bg-blue-600/25 border border-sky-300/50 text-xs text-sky-100 font-semibold">
                {indexingBanner}
              </div>
            )}

            <div className="grid lg:grid-cols-12 gap-6 items-start">
              {/* LEFT COLUMN: INBOUND JOB BOARD APIS + DIRECT US EMPLOYER ATS HARVESTERS */}
              <div className="lg:col-span-7 space-y-6">
                <div className="cobalt-card p-6 rounded-2xl space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
                      <Briefcase className="w-5 h-5 text-sky-300" />
                      1. Inbound US Job Board &amp; CPC Backfill APIs
                    </h3>
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-sky-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syndicationConfig.inboundEnabled}
                        onChange={(e) =>
                          setSyndicationConfig({
                            ...syndicationConfig,
                            inboundEnabled: e.target.checked,
                          })
                        }
                      />
                      Master Inbound Sync ON
                    </label>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {[
                      {
                        key: 'enableJoobleUs' as const,
                        title: 'Jooble US REST API',
                        desc: 'Local US city/state operations, trades & corporate roles (Cloudflare: JOOBLE_API_KEY).',
                        ready: Boolean(liveEnvFlags?.hasJoobleKey),
                        builtIn: false,
                      },
                      {
                        key: 'enableAdzunaUs' as const,
                        title: 'Adzuna US (/v1/api/jobs/us)',
                        desc: 'US city & salary-tagged listings (Cloudflare: ADZUNA_APP_ID + ADZUNA_APP_KEY).',
                        ready: Boolean(liveEnvFlags?.hasAdzunaKeys),
                        builtIn: false,
                      },
                      {
                        key: 'enableUsajobs' as const,
                        title: 'USAJOBS Official Federal API',
                        desc: 'Verified U.S. federal, engineering & healthcare roles (Cloudflare: USAJOBS_API_KEY + USAJOBS_USER_AGENT).',
                        ready: Boolean(liveEnvFlags?.hasUsajobsKey),
                        builtIn: false,
                      },
                      {
                        key: 'enableCareerjetUs' as const,
                        title: 'Careerjet Search API v4 (en_US)',
                        desc: 'US partner search & CPC revenue-share feed via Basic Auth (Cloudflare: CAREERJET_API_KEY).',
                        ready: Boolean(liveEnvFlags?.hasCareerjetKey),
                        builtIn: false,
                      },
                      {
                        key: 'enableJsearchUs' as const,
                        title: 'JSearch US Aggregator API (RapidAPI)',
                        desc: 'Aggregated US direct-apply openings across major boards (Cloudflare: JSEARCH_API_KEY).',
                        ready: Boolean(liveEnvFlags?.hasJsearchKey),
                        builtIn: false,
                      },
                      {
                        key: 'enableTheMuseUs' as const,
                        title: 'The Muse — Verified US Corporate Feed',
                        desc: 'Works immediately without a key; optional THE_MUSE_API_KEY raises hourly quota.',
                        ready: true,
                        builtIn: true,
                      },
                      {
                        key: 'enableRemotiveUs' as const,
                        title: 'Remotive — Strict USA-Only Remote Feed',
                        desc: 'Works immediately; imports only remote roles explicitly restricted to USA / US states in USD.',
                        ready: true,
                        builtIn: true,
                      },
                      {
                        key: 'enablePartnerFeedsUs' as const,
                        title: 'Talent.com / Talroo / Appcast / Partner XML & JSON Feeds',
                        desc: 'Pulls any approved US partner XML or JSON backfill feed URLs configured below or via PARTNER_FEED_URLS.',
                        ready:
                          Boolean(liveEnvFlags?.hasTalentComFeed) ||
                          Boolean(syndicationConfig.partnerFeedUrlsCsv?.trim()),
                        builtIn: false,
                      },
                    ].map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-[#060b19] border border-blue-400/25 cursor-pointer"
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={Boolean(syndicationConfig[item.key])}
                            onChange={(e) =>
                              setSyndicationConfig({
                                ...syndicationConfig,
                                [item.key]: e.target.checked,
                              })
                            }
                            className="mt-0.5"
                          />
                          <div>
                            <div className="font-bold text-white">{item.title}</div>
                            <div className="text-[11px] text-slate-300">{item.desc}</div>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            item.ready
                              ? 'cobalt-pill'
                              : 'bg-[#0c142c] border border-blue-400/30 text-slate-300'
                          }`}
                        >
                          {item.builtIn
                            ? 'Built-In Ready'
                            : item.ready
                              ? 'Key Active'
                              : 'Add Key'}
                        </span>
                      </label>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Partner Backfill XML / JSON Feed URLs (Talent.com, Talroo, Appcast, WhatJobs — comma or line separated)
                    </label>
                    <textarea
                      rows={2}
                      value={syndicationConfig.partnerFeedUrlsCsv}
                      onChange={(e) =>
                        setSyndicationConfig({
                          ...syndicationConfig,
                          partnerFeedUrlsCsv: e.target.value,
                        })
                      }
                      placeholder="https://partner.talent.com/feed/us-xml?... (optional)"
                      className="w-full px-3.5 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    />
                  </div>
                </div>

                {/* PANEL 2: DIRECT US EMPLOYER ATS HARVESTER (NO API KEYS NEEDED) */}
                <div className="cobalt-card p-6 rounded-2xl space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
                        <Building2 className="w-5 h-5 text-sky-300" />
                        2. Direct Greenhouse &amp; Lever US Employer ATS Fetcher
                      </h3>
                      <p className="text-xs text-slate-200 mt-1">
                        Paste bare employer slugs OR full{' '}
                        <code className="text-sky-200">boards.greenhouse.io/...</code> /{' '}
                        <code className="text-sky-200">jobs.lever.co/...</code> career URLs (comma
                        or line separated). No API keys needed.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={testingAts}
                      onClick={() => void handleTestAtsBoardsLive()}
                      className="px-3.5 py-2 rounded-xl bg-[#0c142c] border border-sky-300/45 hover:border-sky-300 text-xs font-bold text-sky-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {testingAts ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5 text-sky-300" />
                      )}
                      Test Greenhouse &amp; Lever Slugs
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-[#060b19] border border-blue-400/25 space-y-2">
                      <label className="flex items-center gap-2 font-bold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={syndicationConfig.enableGreenhouseUs}
                          onChange={(e) =>
                            setSyndicationConfig({
                              ...syndicationConfig,
                              enableGreenhouseUs: e.target.checked,
                            })
                          }
                        />
                        <span>Greenhouse Public Boards (boards-api.greenhouse.io)</span>
                      </label>
                      <input
                        type="text"
                        value={syndicationConfig.greenhouseBoardsCsv}
                        onChange={(e) =>
                          setSyndicationConfig({
                            ...syndicationConfig,
                            greenhouseBoardsCsv: e.target.value,
                          })
                        }
                        placeholder="e.g. cloudflare, datadog, toast, gusto"
                        className="w-full px-3 py-2 rounded-lg bg-[#0c142c] border border-blue-400/30 text-xs text-white"
                      />
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#060b19] border border-blue-400/25 space-y-2">
                      <label className="flex items-center gap-2 font-bold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={syndicationConfig.enableAshbyUs}
                          onChange={(e) =>
                            setSyndicationConfig({
                              ...syndicationConfig,
                              enableAshbyUs: e.target.checked,
                            })
                          }
                        />
                        <span>Ashby Public Job Boards (api.ashbyhq.com — includes pay tiers)</span>
                      </label>
                      <input
                        type="text"
                        value={syndicationConfig.ashbyBoardsCsv}
                        onChange={(e) =>
                          setSyndicationConfig({
                            ...syndicationConfig,
                            ashbyBoardsCsv: e.target.value,
                          })
                        }
                        placeholder="e.g. ramp, linear"
                        className="w-full px-3 py-2 rounded-lg bg-[#0c142c] border border-blue-400/30 text-xs text-white"
                      />
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#060b19] border border-blue-400/25 space-y-2">
                      <label className="flex items-center gap-2 font-bold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={syndicationConfig.enableLeverUs}
                          onChange={(e) =>
                            setSyndicationConfig({
                              ...syndicationConfig,
                              enableLeverUs: e.target.checked,
                            })
                          }
                        />
                        <span>Lever Public Postings API (api.lever.co/v0/postings)</span>
                      </label>
                      <input
                        type="text"
                        value={syndicationConfig.leverSitesCsv}
                        onChange={(e) =>
                          setSyndicationConfig({
                            ...syndicationConfig,
                            leverSitesCsv: e.target.value,
                          })
                        }
                        placeholder="e.g. palantir, coalfire, provectus, lifestance or https://jobs.lever.co/..."
                        className="w-full px-3 py-2 rounded-lg bg-[#0c142c] border border-blue-400/30 text-xs text-white"
                      />
                    </div>
                  </div>

                  {atsDiagnostics.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-[#060b19] border border-sky-300/40 space-y-2">
                      <div className="flex items-center justify-between text-xs font-extrabold text-sky-300">
                        <span>Live Greenhouse / Lever / Ashby Board Probe</span>
                        <button
                          type="button"
                          onClick={() => setAtsDiagnostics([])}
                          className="text-slate-300 hover:text-white cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                      <div className="space-y-1.5 max-h-52 overflow-y-auto text-[11px]">
                        {atsDiagnostics.map((d) => (
                          <div
                            key={`${d.provider}:${d.slug}`}
                            className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0c142c] border border-blue-400/20"
                          >
                            <div>
                              <span className="uppercase font-bold text-sky-300 mr-1.5">
                                [{d.provider}]
                              </span>
                              <strong className="text-white">{d.companyName}</strong>{' '}
                              <span className="text-slate-300">({d.slug})</span>
                            </div>
                            <div className="font-semibold">
                              {d.ok ? (
                                <span className="text-sky-200">
                                  {d.usEligible} U.S. roles / {d.totalFetched} total
                                </span>
                              ) : (
                                <span className="text-red-200">{d.error || `HTTP ${d.httpStatus}`}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Shared US+ Cities, Keywords & Caps */}
                  <div className="space-y-3 pt-2 border-t border-blue-400/20">
                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1">
                        Target U.S. Cities &amp; States (separate with semicolons ;)
                      </label>
                      <textarea
                        rows={2}
                        value={syndicationConfig.targetStatesAndCitiesCsv}
                        onChange={(e) =>
                          setSyndicationConfig({
                            ...syndicationConfig,
                            targetStatesAndCitiesCsv: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1">
                        Target Role Categories &amp; Keywords (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={syndicationConfig.targetKeywordsCsv}
                        onChange={(e) =>
                          setSyndicationConfig({
                            ...syndicationConfig,
                            targetKeywordsCsv: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 items-center text-xs">
                      <div>
                        <label className="block font-semibold text-slate-200 mb-1">
                          Max US Jobs Added Per Sync Run
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={80}
                          value={syndicationConfig.maxJobsPerSync}
                          onChange={(e) =>
                            setSyndicationConfig({
                              ...syndicationConfig,
                              maxJobsPerSync: Number(e.target.value) || 30,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        />
                      </div>
                      <div className="space-y-2 pt-2">
                        <label className="flex items-center gap-2 text-sky-200 cursor-pointer font-semibold">
                          <input
                            type="checkbox"
                            checked={syndicationConfig.autoTargetUserLocations !== false}
                            onChange={(e) =>
                              setSyndicationConfig({
                                ...syndicationConfig,
                                autoTargetUserLocations: e.target.checked,
                              })
                            }
                          />
                          <span>Auto-Target Closest User Cities (US+)</span>
                        </label>
                        <label className="flex items-center gap-2 text-slate-100 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={syndicationConfig.allowUsRemote}
                            onChange={(e) =>
                              setSyndicationConfig({
                                ...syndicationConfig,
                                allowUsRemote: e.target.checked,
                              })
                            }
                          />
                          <span>Include US-Only Remote Roles</span>
                        </label>
                        <label className="flex items-center gap-2 text-sky-200 cursor-pointer font-semibold">
                          <input
                            type="checkbox"
                            checked={syndicationConfig.autoPurgeNonUsOnSync}
                            onChange={(e) =>
                              setSyndicationConfig({
                                ...syndicationConfig,
                                autoPurgeNonUsOnSync: e.target.checked,
                              })
                            }
                          />
                          <span>Auto-Purge Non-US External Listings</span>
                        </label>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={savingSyndication}
                      onClick={() => void handleSaveSyndicationConfig()}
                      className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {savingSyndication && <Loader2 className="w-4 h-4 animate-spin" />}
                      Save All API, ATS &amp; Syndication Settings
                    </button>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: OUTBOUND XML FEEDS + GOOGLE INDEXING API & INDEXNOW */}
              <div className="lg:col-span-5 space-y-6">
                {/* Instant Search Engine Push Card */}
                <div className="cobalt-card p-6 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
                      <Send className="w-5 h-5 text-sky-300" />
                      3. Instant Search Indexing Push
                    </h3>
                  </div>
                  <p className="text-xs text-slate-200">
                    Automatically notifies Google for Jobs (Web Search Indexing API v3) and
                    Bing / Yahoo / DuckDuckGo (IndexNow) whenever direct employer jobs open or
                    close.
                  </p>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-[#060b19] border border-blue-400/25">
                      <div className="font-bold text-white">Google Indexing API</div>
                      <div className="text-[11px] text-sky-300 mt-0.5 font-semibold">
                        {liveEnvFlags?.hasGoogleIndexing ? 'Service Key Active' : 'Add Service JSON'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#060b19] border border-blue-400/25">
                      <div className="font-bold text-white">IndexNow (Bing/DDG)</div>
                      <div className="text-[11px] text-sky-300 mt-0.5 font-semibold">
                        {liveEnvFlags?.hasIndexNowKey ? 'Key Active' : 'Add INDEXNOW_API_KEY'}
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs text-slate-100 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={syndicationConfig.autoNotifySearchEngines !== false}
                      onChange={(e) =>
                        setSyndicationConfig({
                          ...syndicationConfig,
                          autoNotifySearchEngines: e.target.checked,
                        })
                      }
                    />
                    <span>Auto-Ping Google &amp; IndexNow on Direct Job Publish / Close</span>
                  </label>

                  {liveEnvFlags?.googleServiceEmail && (
                    <div className="p-3 rounded-xl bg-[#060b19] border border-sky-300/35 space-y-1 text-[11px]">
                      <div className="flex items-center justify-between gap-2 font-bold text-sky-200">
                        <span>Search Console Delegated Owner Email:</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(
                              liveEnvFlags.googleServiceEmail || ''
                            );
                            setToast('Copied Google Service Account email for Search Console.');
                          }}
                          className="inline-flex items-center gap-1 text-white hover:text-sky-300 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          Copy Email
                        </button>
                      </div>
                      <div className="font-mono text-slate-200 break-all">
                        {liveEnvFlags.googleServiceEmail}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={pushingIndexing}
                    onClick={() => void handlePushSearchIndexingNow()}
                    className="cobalt-btn w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {pushingIndexing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    Push Open Direct Jobs to Google &amp; IndexNow Now
                  </button>

                  <div className="pt-2 border-t border-blue-400/20 space-y-2">
                    <label className="block text-[11px] font-semibold text-slate-200">
                      Test or Inspect Single Direct Job URL / ID on Google Indexing API
                    </label>
                    <input
                      type="text"
                      value={singleIndexTarget}
                      onChange={(e) => setSingleIndexTarget(e.target.value)}
                      placeholder="Paste job UUID or https://.../jobs/[id]"
                      className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        disabled={singleIndexBusy || !singleIndexTarget.trim()}
                        onClick={() => void handleSingleJobIndexing('push_update')}
                        className="px-2.5 py-2 rounded-lg bg-[#0c142c] border border-sky-300/45 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        URL_UPDATED
                      </button>
                      <button
                        type="button"
                        disabled={singleIndexBusy || !singleIndexTarget.trim()}
                        onClick={() => void handleSingleJobIndexing('push_delete')}
                        className="px-2.5 py-2 rounded-lg bg-[#0c142c] border border-amber-400/40 text-[11px] font-bold text-amber-100 cursor-pointer disabled:opacity-50"
                      >
                        URL_DELETED
                      </button>
                      <button
                        type="button"
                        disabled={singleIndexBusy || !singleIndexTarget.trim()}
                        onClick={() => void handleSingleJobIndexing('inspect_metadata')}
                        className="px-2.5 py-2 rounded-lg bg-[#0c142c] border border-blue-400/35 text-[11px] font-bold text-sky-200 cursor-pointer disabled:opacity-50"
                      >
                        Check Status
                      </button>
                    </div>
                    {singleIndexReport && (
                      <div className="p-2.5 rounded-lg bg-[#060b19] border border-sky-300/35 text-[11px] text-sky-100 break-words">
                        {singleIndexReport}
                      </div>
                    )}
                  </div>
                </div>

                {/* Outbound Employer Marketing XML Feeds Card */}
                <div className="cobalt-card p-6 rounded-2xl space-y-5">
                  <div>
                    <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
                      <Rss className="w-5 h-5 text-sky-300" />
                      4. Outbound Partner XML Feeds
                    </h3>
                    <p className="text-xs text-slate-200 mt-1">
                      Submit these live, partner-formatted XML URLs once your custom domain and 5+
                      direct US roles are live.
                    </p>
                  </div>

                  <div className="space-y-2 text-xs">
                    <label className="flex items-center gap-2.5 text-slate-100 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={syndicationConfig.outboundXmlEnabled}
                        onChange={(e) =>
                          setSyndicationConfig({
                            ...syndicationConfig,
                            outboundXmlEnabled: e.target.checked,
                          })
                        }
                      />
                      <span>Enable Outbound Partner XML Feeds</span>
                    </label>

                    <label className="flex items-center gap-2.5 text-slate-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syndicationConfig.excludeFlaggedFromOutbound}
                        onChange={(e) =>
                          setSyndicationConfig({
                            ...syndicationConfig,
                            excludeFlaggedFromOutbound: e.target.checked,
                          })
                        }
                      />
                      <span>Exclude Flagged / Removed Postings</span>
                    </label>

                    <label className="flex items-center gap-2.5 text-slate-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syndicationConfig.prioritizeFeaturedInOutbound}
                        onChange={(e) =>
                          setSyndicationConfig({
                            ...syndicationConfig,
                            prioritizeFeaturedInOutbound: e.target.checked,
                          })
                        }
                      />
                      <span>Prioritize Featured Scale/Enterprise Roles</span>
                    </label>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-blue-400/20">
                    <div className="text-xs font-extrabold text-sky-300">
                      Partner Intake URLs (Click to Copy)
                    </div>
                    {[
                      {
                        label: 'Talent.com Publisher XML Schema',
                        path: '/api/feeds/jobs.xml?partner=talent',
                      },
                      {
                        label: 'Jooble Custom XML Schema',
                        path: '/api/feeds/jobs.xml?partner=jooble',
                      },
                      {
                        label: 'Careerjet Partner XML Feed',
                        path: '/api/feeds/jobs.xml?partner=careerjet',
                      },
                      {
                        label: 'Talroo / Appcast US XML Feed',
                        path: '/api/feeds/jobs.xml?partner=talroo',
                      },
                      {
                        label: 'Jora / Jobsora / WhatJobs XML Feed',
                        path: '/api/feeds/jobs.xml?partner=jora',
                      },
                      {
                        label: 'Universal Standard XML Feed',
                        path: '/api/feeds/jobs.xml',
                      },
                      {
                        label: 'Google Search Console Sitemap',
                        path: '/sitemap.xml',
                      },
                    ].map((feed) => {
                      const base =
                        liveEnvFlags?.siteUrl ||
                        (typeof window !== 'undefined' ? window.location.origin : '');
                      const fullUrl = `${base}${feed.path}`;
                      return (
                        <div
                          key={feed.path}
                          className="p-2.5 rounded-xl bg-[#060b19] border border-blue-400/25 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-white">
                            <span>{feed.label}</span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(fullUrl);
                                setToast(`Copied ${feed.label} URL.`);
                              }}
                              className="inline-flex items-center gap-1 text-sky-300 hover:text-white cursor-pointer shrink-0"
                            >
                              <Copy className="w-3 h-3" />
                              Copy
                            </button>
                          </div>
                          <div className="text-[11px] font-mono text-slate-300 break-all">
                            {fullUrl}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            NEW TAB B: SOLE-OWNER JOB POSTING MODERATION (FLAG / WARN / REMOVE)
           ==================================================================== */}
        {activeTab === 'moderation' && (
          <div className="space-y-6">
            <div className="cobalt-card p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
                  <Flag className="w-5 h-5 text-sky-300" />
                  Sole-Owner Job Posting Moderation
                </h2>
                <p className="text-xs text-slate-200 mt-0.5">
                  Only your owner login ({adminEmail}) can flag listings, send official policy
                  warnings to employers, lock-remove postings, or purge external listings.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {modCounts.nonUs > 0 && (
                  <button
                    type="button"
                    disabled={modActionBusy}
                    onClick={() => void handleModerationAction('purge_non_us_external')}
                    className="px-3.5 py-2 rounded-xl bg-red-500/20 border border-red-400/50 text-red-100 text-xs font-bold cursor-pointer"
                  >
                    Purge {modCounts.nonUs} Non-US Listing(s)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadModeratedJobs()}
                  className="cobalt-btn px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${modLoading ? 'animate-spin' : ''}`} />
                  Refresh Postings
                </button>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-6 items-start">
              {/* Left: Filterable Postings List */}
              <div className="lg:col-span-6 cobalt-card p-5 rounded-2xl space-y-4">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-sky-300 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={modSearch}
                      onChange={(e) => setModSearch(e.target.value)}
                      placeholder="Search title, company, city/state, or source..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    />
                  </div>
                  <select
                    value={modFilter}
                    onChange={(e) => setModFilter(e.target.value as typeof modFilter)}
                    className="px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  >
                    <option value="all">All Postings ({modCounts.total})</option>
                    <option value="direct">Direct Employers ({modCounts.directOpen} open)</option>
                    <option value="external">Syndicated US ({modCounts.externalOpen} open)</option>
                    <option value="flagged">
                      Flagged / Warned ({modCounts.flagged + modCounts.warned})
                    </option>
                    <option value="removed">Removed ({modCounts.removed})</option>
                    <option value="non_us">Non-US Detected ({modCounts.nonUs})</option>
                  </select>
                </div>

                {modLoading ? (
                  <div className="py-12 flex justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-sky-300" />
                  </div>
                ) : filteredModJobs.length === 0 ? (
                  <p className="text-xs text-slate-200 py-8 text-center">
                    No job postings match this filter.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                    {filteredModJobs.map((j) => {
                      const active = selectedModJob?.id === j.id;
                      return (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => {
                            setSelectedModJob(j);
                            setModReason(
                              j.removalReason || j.lastWarningReason || j.flagReason || ''
                            );
                          }}
                          className={`w-full text-left p-4 rounded-xl border transition cursor-pointer space-y-1.5 ${
                            active
                              ? 'bg-blue-600/25 border-sky-300'
                              : 'bg-[#060b19] border-blue-400/25 hover:border-blue-300/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold text-sm text-white">{j.title}</span>
                            <div className="flex flex-wrap items-center gap-1 shrink-0">
                              {!j.isUsValid && (
                                <span className="px-2 py-0.5 rounded-full bg-red-500/25 border border-red-400/50 text-red-100 text-[10px] font-bold">
                                  Non-US
                                </span>
                              )}
                              {j.removedByAdmin && (
                                <span className="px-2 py-0.5 rounded-full bg-red-500/25 border border-red-400/50 text-red-100 text-[10px] font-bold">
                                  Removed
                                </span>
                              )}
                              {j.warningCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-100 text-[10px] font-bold">
                                  Warned {j.warningCount}x
                                </span>
                              )}
                              {j.isFlagged && !j.removedByAdmin && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-100 text-[10px] font-bold">
                                  Flagged
                                </span>
                              )}
                              <span className="cobalt-pill px-2 py-0.5 rounded-full text-[10px] font-bold">
                                {j.isExternal ? j.externalSource || 'External' : 'Direct'}
                              </span>
                            </div>
                          </div>
                          <div className="text-xs text-slate-200">
                            <strong className="text-sky-300">{j.companyName}</strong> • {j.location}{' '}
                            • <span className="uppercase">{j.status}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Owner Moderation Action Inspector */}
              <div className="lg:col-span-6">
                {!selectedModJob ? (
                  <div className="cobalt-card p-10 rounded-2xl text-center space-y-2">
                    <Flag className="w-8 h-8 text-sky-300 mx-auto" />
                    <div className="text-base font-bold text-white">
                      Select Any Job Posting to Moderate
                    </div>
                    <p className="text-xs text-slate-200">
                      Flag suspicious roles, send official compliance warnings to employers,
                      unpublish &amp; lock violating postings, or delete them permanently.
                    </p>
                  </div>
                ) : (
                  <div className="cobalt-card-featured p-6 rounded-2xl space-y-5">
                    <div className="flex items-start justify-between gap-3 border-b border-blue-400/25 pb-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="cobalt-pill px-2.5 py-0.5 rounded-full text-[10px] font-bold">
                            {selectedModJob.isExternal
                              ? `Syndicated (${selectedModJob.externalSource || 'Partner Feed'})`
                              : 'Direct Employer Role'}
                          </span>
                          <Link
                            href={`/jobs/${selectedModJob.id}`}
                            target="_blank"
                            className="text-xs font-bold text-sky-300 hover:underline inline-flex items-center gap-1"
                          >
                            View Listing
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                        <h3 className="text-xl font-extrabold text-white">
                          {selectedModJob.title}
                        </h3>
                        <div className="text-xs text-slate-200 mt-0.5">
                          {selectedModJob.companyName} • {selectedModJob.location}
                          {selectedModJob.employerEmail
                            ? ` • Owner: ${selectedModJob.employerEmail}`
                            : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedModJob(null)}
                        className="p-1.5 rounded-lg bg-[#060b19] text-slate-200 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1">
                        Moderation Reason / Policy Notice (included in warning or removal email)
                      </label>
                      <textarea
                        rows={3}
                        value={modReason}
                        onChange={(e) => setModReason(e.target.value)}
                        placeholder="e.g. Missing valid NJ/NY pay range disclosure, inaccurate location, or prohibited third-party solicitation..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={modActionBusy}
                        onClick={() =>
                          void handleModerationAction(
                            selectedModJob.isFlagged ? 'unflag_job' : 'flag_job'
                          )
                        }
                        className="px-4 py-2.5 rounded-xl bg-[#0c142c] border border-sky-300/45 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5 text-sky-300" />
                        {selectedModJob.isFlagged ? 'Clear Flag' : 'Flag Posting (Hides From XML)'}
                      </button>

                      {!selectedModJob.isExternal && (
                        <button
                          type="button"
                          disabled={modActionBusy}
                          onClick={() => void handleModerationAction('warn_job')}
                          className="px-4 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-xs font-bold text-amber-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />
                          Warn Employer (Email Notice)
                        </button>
                      )}

                      {selectedModJob.removedByAdmin ? (
                        <button
                          type="button"
                          disabled={modActionBusy}
                          onClick={() => void handleModerationAction('restore_job')}
                          className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Restore &amp; Re-Open Listing
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={modActionBusy}
                          onClick={() => void handleModerationAction('remove_job')}
                          className="px-4 py-2.5 rounded-xl bg-red-500/20 border border-red-400/50 text-xs font-bold text-red-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ShieldAlert className="w-3.5 h-3.5 text-red-300" />
                          Remove &amp; Lock Listing
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={modActionBusy}
                        onClick={() => void handleModerationAction('delete_job')}
                        className="px-4 py-2.5 rounded-xl bg-[#0c142c] border border-red-400/45 text-xs font-bold text-red-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Permanently
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            TAB 2: AI LOGIC TRAINER, CALIBRATION VAULT & LIVE RUNNER
           ==================================================================== */}
        {activeTab === 'ai' && (
          <div className="space-y-8">
            {/* Section A: Live Batch Pipeline Execution */}
            <section className="cobalt-card-featured p-6 rounded-2xl space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <span className="cobalt-pill text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    Production AI Pipeline Runner
                  </span>
                  <h2 className="text-xl font-extrabold text-white mt-1.5">
                    Execute Live AI Logic Across Open Roles
                  </h2>
                  <p className="text-xs text-slate-200">
                    Trigger background candidate matching, re-score existing applications with your
                    latest trained rules, or pull fresh partner job feeds on demand.
                  </p>
                </div>

                <select
                  value={batchJobId}
                  onChange={(e) => setBatchJobId(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                >
                  <option value="">Scope: All Open Direct Jobs ({openJobs.length})</option>
                  {openJobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title} — {j.company_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={batchBusy !== null}
                  onClick={() => void handleRunBatchAction('run_matching_pipeline')}
                  className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  {batchBusy === 'run_matching_pipeline' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  Run Candidate Matching Pipeline
                </button>

                <button
                  type="button"
                  disabled={batchBusy !== null}
                  onClick={() => void handleRunBatchAction('rescore_applications')}
                  className="px-4 py-2.5 rounded-xl bg-[#0c142c] border border-sky-300/45 text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  {batchBusy === 'rescore_applications' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4 text-sky-300" />
                  )}
                  Re-Score Applications With Trained AI
                </button>

                <button
                  type="button"
                  disabled={batchBusy !== null}
                  onClick={() => void handleRunBatchAction('run_job_sync')}
                  className="px-4 py-2.5 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs font-bold text-slate-100 inline-flex items-center gap-2 cursor-pointer"
                >
                  {batchBusy === 'run_job_sync' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4 text-sky-300" />
                  )}
                  Sync Inbound Partner Jobs
                </button>
              </div>

              {batchReport && (
                <div className="p-3.5 rounded-xl bg-[#060b19] border border-sky-300/40 text-xs text-sky-200 font-semibold">
                  {batchReport}
                </div>
              )}
            </section>

            {/* Section B: Train Directives, Model & Weights + Interactive Test Sandbox */}
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleSaveAiConfig}
                className="lg:col-span-6 cobalt-card p-6 rounded-2xl space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
                    <Sliders className="w-5 h-5 text-sky-300" />
                    Train AI Directives &amp; Score Weights
                  </h3>
                  <span className="text-[11px] font-bold text-sky-300">
                    {hasWorkersAi ? 'Workers AI Bound' : 'Fallback Mode'}
                  </span>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Cloudflare Workers AI Model
                    </label>
                    <select
                      value={aiConfig.model}
                      onChange={(e) => setAiConfig({ ...aiConfig, model: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    >
                      <option value="@cf/meta/llama-3.1-8b-instruct">
                        Llama 3.1 8B Instruct (Fastest)
                      </option>
                      <option value="@cf/meta/llama-3.3-70b-instruct-fp8-fast">
                        Llama 3.3 70B Instruct FP8 (Deepest Reasoning)
                      </option>
                      <option value="@cf/mistral/mistral-7b-instruct-v0.2">
                        Mistral 7B Instruct v0.2
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Temperature ({aiConfig.temperature})
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="0.9"
                      value={aiConfig.temperature}
                      onChange={(e) =>
                        setAiConfig({ ...aiConfig, temperature: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#060b19] border border-blue-400/25">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-200 mb-1">
                      Fit Weight (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={aiConfig.weightFit}
                      onChange={(e) =>
                        setAiConfig({ ...aiConfig, weightFit: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0c142c] border border-blue-400/35 text-xs text-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-200 mb-1">
                      Readiness Weight (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={aiConfig.weightKnowledge}
                      onChange={(e) =>
                        setAiConfig({ ...aiConfig, weightKnowledge: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0c142c] border border-blue-400/35 text-xs text-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-200 mb-1">
                      Logic Weight (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={aiConfig.weightLogic}
                      onChange={(e) =>
                        setAiConfig({ ...aiConfig, weightLogic: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0c142c] border border-blue-400/35 text-xs text-white font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Resume Fit Scoring Directive
                  </label>
                  <textarea
                    rows={3}
                    value={aiConfig.resumeScoringDirective}
                    onChange={(e) =>
                      setAiConfig({ ...aiConfig, resumeScoringDirective: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Pre-Screen &amp; Applied Logic Question Directive
                  </label>
                  <textarea
                    rows={3}
                    value={aiConfig.assessmentBuilderDirective}
                    onChange={(e) =>
                      setAiConfig({ ...aiConfig, assessmentBuilderDirective: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Short-Answer Rubric Grading Directive
                  </label>
                  <textarea
                    rows={2}
                    value={aiConfig.shortAnswerGradingDirective}
                    onChange={(e) =>
                      setAiConfig({ ...aiConfig, shortAnswerGradingDirective: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Auto-Logic Role Keywords (comma-separated)
                  </label>
                  <textarea
                    rows={2}
                    value={aiConfig.logicTriggerKeywords}
                    onChange={(e) =>
                      setAiConfig({ ...aiConfig, logicTriggerKeywords: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingAiConfig}
                  className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {savingAiConfig && <Loader2 className="w-4 h-4 animate-spin" />}
                  Deploy Trained AI Logic to Production
                </button>
              </form>

              {/* Right: Live AI Sandbox Test Bench */}
              <div className="lg:col-span-6 cobalt-card p-6 rounded-2xl space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
                    <Brain className="w-5 h-5 text-sky-300" />
                    Interactive AI Logic Test Bench
                  </h3>
                  <select
                    value={sandboxTask}
                    onChange={(e) =>
                      setSandboxTask(
                        e.target.value as
                          | 'resume_fit'
                          | 'logic_assessment'
                          | 'short_answer_grading'
                      )
                    }
                    className="px-3 py-1.5 rounded-xl bg-[#060b19] border border-sky-300/45 text-xs font-bold text-white"
                  >
                    <option value="resume_fit">Test Resume Fit Scorer</option>
                    <option value="logic_assessment">Test Pre-Screen &amp; Logic Builder</option>
                    <option value="short_answer_grading">Test Short-Answer Grader</option>
                  </select>
                </div>

                {sandboxTask !== 'short_answer_grading' ? (
                  <div className="space-y-3">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          Sample Job Title
                        </label>
                        <input
                          type="text"
                          value={sbJobTitle}
                          onChange={(e) => setSbJobTitle(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          Required Skills
                        </label>
                        <input
                          type="text"
                          value={sbSkills}
                          onChange={(e) => setSbSkills(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1">
                        Role Summary
                      </label>
                      <textarea
                        rows={2}
                        value={sbJobDesc}
                        onChange={(e) => setSbJobDesc(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                      />
                    </div>

                    {sandboxTask === 'resume_fit' ? (
                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          Sample Candidate Resume
                        </label>
                        <textarea
                          rows={4}
                          value={sbResumeText}
                          onChange={(e) => setSbResumeText(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        />
                      </div>
                    ) : (
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-sky-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sbForceLogic}
                          onChange={(e) => setSbForceLogic(e.target.checked)}
                        />
                        Include Applied Logic Questions in Test Run
                      </label>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1">
                        Question Prompt
                      </label>
                      <input
                        type="text"
                        value={sbPrompt}
                        onChange={(e) => setSbPrompt(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1">
                        Grading Rubric
                      </label>
                      <input
                        type="text"
                        value={sbRubric}
                        onChange={(e) => setSbRubric(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1">
                        Sample Candidate Written Answer
                      </label>
                      <textarea
                        rows={3}
                        value={sbAnswer}
                        onChange={(e) => setSbAnswer(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={sandboxRunning}
                  onClick={() => void handleRunSandbox()}
                  className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {sandboxRunning ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  Run AI Logic Test Now
                </button>

                {sandboxOutput && (
                  <div className="p-4 rounded-xl bg-[#060b19] border border-sky-300/40 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-sky-300">
                      <span>Model: {sandboxOutput.modelUsed}</span>
                      <span>{sandboxOutput.latencyMs} ms</span>
                    </div>
                    <pre className="text-[11px] text-slate-100 whitespace-pre-wrap overflow-x-auto max-h-64 font-mono">
                      {JSON.stringify(sandboxOutput.result, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>

            {/* Section C: Few-Shot Calibration & Benchmark Training Vault */}
            <section className="cobalt-card p-6 rounded-2xl space-y-5">
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  Calibration &amp; Few-Shot Benchmark Vault ({examples.length} Saved)
                </h3>
                <p className="text-xs text-slate-200 mt-0.5">
                  Save ideal scores and outputs below (auto-filled whenever you run the Test Bench
                  above). Active examples are injected directly into live AI prompts to calibrate
                  future scoring.
                </p>
              </div>

              <form onSubmit={handleSaveTrainingExample} className="space-y-3">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      AI Module
                    </label>
                    <select
                      value={exTaskType}
                      onChange={(e) => setExTaskType(e.target.value as AiTaskType)}
                      className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    >
                      <option value="resume_fit">Resume Fit Scoring</option>
                      <option value="logic_assessment">Pre-Screen &amp; Logic Questions</option>
                      <option value="short_answer_grading">Short-Answer Grading</option>
                      <option value="interview_kit">Interview Guide Builder</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Role / Industry Context *
                    </label>
                    <input
                      type="text"
                      required
                      value={exRoleContext}
                      onChange={(e) => setExRoleContext(e.target.value)}
                      placeholder="HVAC Lead Technician / Dispatch"
                      className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Calibrated Score (0–100, optional)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={exTargetScore}
                      onChange={(e) => setExTargetScore(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Input Scenario / Resume Excerpt *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={exInputSample}
                      onChange={(e) => setExInputSample(e.target.value)}
                      placeholder="Sample input the AI receives..."
                      className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1">
                      Ideal Calibrated Output / JSON *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={exExpectedOutput}
                      onChange={(e) => setExExpectedOutput(e.target.value)}
                      placeholder="Ideal JSON or rubric decision..."
                      className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={exCoachingNote}
                    onChange={(e) => setExCoachingNote(e.target.value)}
                    placeholder="Optional calibration rule (e.g. Award 85+ when candidate holds active NJ license + 5 yrs field lead)..."
                    className="flex-1 px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={savingExample}
                    className="cobalt-btn px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {savingExample ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                    Save Calibration Example
                  </button>
                </div>
              </form>

              {examples.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  {examples.map((ex) => (
                    <div
                      key={ex.id}
                      className="p-3.5 rounded-xl bg-[#060b19] border border-blue-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-white">
                          <span className="cobalt-pill px-2 py-0.5 rounded-full text-[10px]">
                            {ex.task_type}
                          </span>
                          <span>{ex.role_context}</span>
                          {ex.target_score !== null && (
                            <span className="text-sky-300">Target: {ex.target_score}/100</span>
                          )}
                        </div>
                        {ex.coaching_note && (
                          <div className="text-[11px] text-slate-200">{ex.coaching_note}</div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch('/api/admin/ai', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                action: 'toggle_example',
                                exampleId: ex.id,
                                isActive: !ex.is_active,
                              }),
                            });
                            await loadAiStudio();
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                            ex.is_active
                              ? 'bg-blue-600/30 border-sky-300/50 text-sky-100'
                              : 'bg-[#0c142c] border-blue-400/20 text-slate-400'
                          }`}
                        >
                          {ex.is_active ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch('/api/admin/ai', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                action: 'delete_example',
                                exampleId: ex.id,
                              }),
                            });
                            await loadAiStudio();
                          }}
                          className="p-1.5 rounded-lg text-slate-300 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ====================================================================
            TAB 3: LIVE SITE DIAGNOSTICS & ADMIN AUDIT LOGS
           ==================================================================== */}
        {activeTab === 'diagnostics' && (
          <div className="space-y-6">
            <div className="cobalt-card p-6 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-white">
                  Live Subsystem Diagnostics &amp; Latency Probe
                </h2>
                <p className="text-xs text-slate-200 mt-0.5">
                  {diagCheckedAt
                    ? `Last verified ${new Date(diagCheckedAt).toLocaleTimeString()}`
                    : 'Probing database, storage, Workers AI, Square billing, and Resend email...'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={testEmailBusy}
                  onClick={() => void handleFireDiagnosticEmail('send_test_email')}
                  className="px-3.5 py-2.5 rounded-xl bg-[#0c142c] border border-sky-300/45 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-sky-300" />
                  Send Test Email
                </button>
                <button
                  type="button"
                  disabled={diagLoading}
                  onClick={() => void runDiagnostics()}
                  className="cobalt-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${diagLoading ? 'animate-spin' : ''}`} />
                  Run Full Diagnostics
                </button>
              </div>
            </div>

            {diagMetrics && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: 'Profiles', val: diagMetrics.profiles },
                  { label: 'Jobs', val: diagMetrics.jobs },
                  { label: 'Applications', val: diagMetrics.applications },
                  { label: 'Square Orders', val: diagMetrics.orders },
                  { label: 'Matched Leads', val: diagMetrics.prospects },
                  { label: 'AI Benchmarks', val: diagMetrics.trainingExamples },
                ].map((m) => (
                  <div key={m.label} className="cobalt-card p-4 rounded-xl text-center">
                    <div className="text-2xl font-extrabold text-white">{m.val}</div>
                    <div className="text-[11px] text-sky-200 font-semibold mt-0.5">{m.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-4">
              {diagChecks.map((chk) => (
                <div
                  key={chk.id}
                  className="cobalt-card p-5 rounded-2xl space-y-2 border"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-white">{chk.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-slate-300">
                        {chk.latencyMs}ms
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          chk.status === 'pass'
                            ? 'bg-blue-600/35 border border-sky-300/60 text-sky-100'
                            : chk.status === 'warn'
                              ? 'bg-amber-500/20 border border-amber-400/50 text-amber-100'
                              : 'bg-red-500/25 border border-red-400/50 text-red-100'
                        }`}
                      >
                        {chk.status}
                      </span>
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-sky-200">{chk.summary}</div>
                  <p className="text-xs text-slate-200 leading-relaxed">{chk.detail}</p>
                </div>
              ))}
            </div>

            {auditLogs.length > 0 && (
              <div className="cobalt-card p-6 rounded-2xl space-y-3">
                <h3 className="text-base font-extrabold text-white">Recent Admin Audit Trail</h3>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {auditLogs.map((log, i) => (
                    <div
                      key={String(log.id || i)}
                      className="p-3 rounded-xl bg-[#060b19] border border-blue-400/20 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <strong className="text-sky-300">{String(log.action || '')}</strong>
                        {log.target_info ? (
                          <span className="text-slate-100"> → {String(log.target_info)}</span>
                        ) : null}
                      </div>
                      <div className="text-slate-300 text-[11px]">
                        {String(log.admin_email || '')} •{' '}
                        {log.created_at
                          ? new Date(String(log.created_at)).toLocaleString()
                          : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ====================================================================
            TAB 4: PINNED LAUNCH READINESS VAULT & GLOBAL PLATFORM SETTINGS
           ==================================================================== */}
        {activeTab === 'settings' && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Left: Pinned Pre-Launch Reminder Vault */}
            <div className="lg:col-span-6 cobalt-card-featured p-6 rounded-2xl space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="cobalt-pill text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                    <Rocket className="w-3.5 h-3.5 text-sky-300" />
                    Pinned Go-To-Market Launch Reminder
                  </span>
                  <h2 className="text-xl font-extrabold text-white mt-2">
                    Pre-Launch Verification Sequence ({completedLaunchSteps}/6)
                  </h2>
                  <p className="text-xs text-slate-200 mt-0.5">
                    Saved directly in your database so nothing gets missed when you are ready to go
                    live.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                {[
                  {
                    key: 'cronWorkflowCommitted' as const,
                    title: '1. Commit .github/workflows/daily-platform-cron.yml',
                    sub: 'Verify SYNC_SECRET matches in GitHub Actions and Cloudflare.',
                    autoOk: false,
                  },
                  {
                    key: 'squareAndResendSecretsSaved' as const,
                    title: '2. Save SQUARE_APPLICATION_ID + RESEND_API_KEY in Cloudflare',
                    sub: liveEnvFlags
                      ? `Live Check: SQUARE_APPLICATION_ID=${liveEnvFlags.hasSquareApplicationId ? 'OK' : 'Missing'} • RESEND_API_KEY=${liveEnvFlags.hasResendApiKey ? 'OK' : 'Missing'}`
                      : 'Required for embedded Card-on-File vaulting and transactional emails.',
                    autoOk: Boolean(
                      liveEnvFlags?.hasSquareApplicationId && liveEnvFlags?.hasResendApiKey
                    ),
                  },
                  {
                    key: 'customDomainAndSenderVerified' as const,
                    title: '3. Connect Custom Brand Domain on Cloudflare & Resend',
                    sub: liveEnvFlags
                      ? `Current URL: ${liveEnvFlags.siteUrl} • Sender: ${liveEnvFlags.resendFromEmail}`
                      : 'Move off .workers.dev and verify your domain in Resend so emails send from your brand address.',
                    autoOk: Boolean(liveEnvFlags?.isCustomDomain),
                  },
                  {
                    key: 'liveCardVaultTestRefunded' as const,
                    title: '4. Test 1 Live Card-on-File Vault + Plan Charge & Refund It',
                    sub: 'Confirm active job slots unlock cleanly in /settings/billing and /pricing.',
                    autoOk: false,
                  },
                  {
                    key: 'enterpriseQuoteAlertTested' as const,
                    title: '5. Test Live Custom Enterprise Quote Alert Email',
                    sub: 'Confirm Custom Enterprise inquiries land immediately in your admin inbox.',
                    autoOk: false,
                  },
                  {
                    key: 'webhooksUpdatedToCustomDomain' as const,
                    title: '6. Point Square Webhook & Supabase Auth Redirects to Custom Domain',
                    sub: 'Update /api/billing/square-webhook and Supabase Auth URL Configuration.',
                    autoOk: false,
                  },
                ].map((item) => {
                  const checked = Boolean(launchChecklist[item.key]);
                  return (
                    <label
                      key={item.key}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                        checked
                          ? 'bg-blue-600/20 border-sky-300/50 text-white'
                          : 'bg-[#060b19] border-blue-400/25 text-slate-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = { ...launchChecklist, [item.key]: e.target.checked };
                          setLaunchChecklist(next);
                          void handleSaveSettingsAndLaunch(next);
                        }}
                        className="mt-0.5"
                      />
                      <div className="space-y-0.5 flex-1">
                        <div className="font-bold flex items-center justify-between gap-2">
                          <span>{item.title}</span>
                          {item.autoOk && (
                            <span className="cobalt-pill px-2 py-0.5 rounded-full text-[10px]">
                              Auto-Verified
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-200">{item.sub}</p>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={testEmailBusy}
                  onClick={() => void handleFireDiagnosticEmail('send_test_enterprise_quote')}
                  className="px-4 py-2.5 rounded-xl bg-[#0c142c] border border-sky-300/45 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4 text-sky-300" />
                  Fire Test Enterprise Quote Alert
                </button>
                <Link
                  href="/settings/billing"
                  className="px-4 py-2.5 rounded-xl bg-[#0c142c] border border-blue-400/35 text-xs font-bold text-slate-100"
                >
                  Open Card-on-File Vault &rarr;
                </Link>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Personal Launch Notes
                </label>
                <textarea
                  rows={3}
                  value={launchChecklist.notes}
                  onChange={(e) =>
                    setLaunchChecklist({ ...launchChecklist, notes: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                />
              </div>
            </div>

            {/* Right: Global Platform Settings */}
            <div className="lg:col-span-6 cobalt-card p-6 rounded-2xl space-y-4">
              <h2 className="text-xl font-extrabold text-white">Global Platform Settings</h2>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Admin Alert Recipient Email
                </label>
                <input
                  type="email"
                  value={generalSettings.adminNotificationEmail}
                  onChange={(e) =>
                    setGeneralSettings({
                      ...generalSettings,
                      adminNotificationEmail: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Sitewide Announcement / Maintenance Banner (Leave blank to hide)
                </label>
                <input
                  type="text"
                  value={generalSettings.maintenanceBanner}
                  onChange={(e) =>
                    setGeneralSettings({
                      ...generalSettings,
                      maintenanceBanner: e.target.value,
                    })
                  }
                  placeholder="Optional notice banner..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Default Min Fit (%)
                  </label>
                  <input
                    type="number"
                    min={40}
                    max={95}
                    value={generalSettings.defaultMinFit}
                    onChange={(e) =>
                      setGeneralSettings({
                        ...generalSettings,
                        defaultMinFit: Number(e.target.value) || 75,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Default Readiness (%)
                  </label>
                  <input
                    type="number"
                    min={40}
                    max={95}
                    value={generalSettings.defaultMinKnowledge}
                    onChange={(e) =>
                      setGeneralSettings({
                        ...generalSettings,
                        defaultMinKnowledge: Number(e.target.value) || 70,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Default Logic (%)
                  </label>
                  <input
                    type="number"
                    min={40}
                    max={95}
                    value={generalSettings.defaultMinLogic}
                    onChange={(e) =>
                      setGeneralSettings({
                        ...generalSettings,
                        defaultMinLogic: Number(e.target.value) || 70,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-1 text-xs">
                <label className="flex items-center gap-2.5 text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generalSettings.allowNewSignups}
                    onChange={(e) =>
                      setGeneralSettings({
                        ...generalSettings,
                        allowNewSignups: e.target.checked,
                      })
                    }
                  />
                  <span>Allow New Public Employer &amp; Candidate Registrations</span>
                </label>

                <label className="flex items-center gap-2.5 text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generalSettings.allowDirectApplications}
                    onChange={(e) =>
                      setGeneralSettings({
                        ...generalSettings,
                        allowDirectApplications: e.target.checked,
                      })
                    }
                  />
                  <span>Enable Direct Fast-Track Applications &amp; Pre-Screens</span>
                </label>

                <label className="flex items-center gap-2.5 text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generalSettings.showExternalPartnerJobs}
                    onChange={(e) =>
                      setGeneralSettings({
                        ...generalSettings,
                        showExternalPartnerJobs: e.target.checked,
                      })
                    }
                  />
                  <span>Display Syndicated Partner Listings on Homepage Feed</span>
                </label>

                <label className="flex items-center gap-2.5 text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generalSettings.enforceSmsQuietHours}
                    onChange={(e) =>
                      setGeneralSettings({
                        ...generalSettings,
                        enforceSmsQuietHours: e.target.checked,
                      })
                    }
                  />
                  <span>Enforce 8am–8pm Local Recipient Quiet Hours on Outbound SMS</span>
                </label>
              </div>

              <button
                type="button"
                disabled={savingSettings}
                onClick={() => void handleSaveSettingsAndLaunch()}
                className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Settings &amp; Launch Vault
              </button>
            </div>
          </div>
        )}
      </main>

      {/* CREATE USER / ADMIN MODAL */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateUser}
            className="cobalt-card-featured max-w-md w-full rounded-2xl p-6 space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-[#060b19] text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-lg font-extrabold text-white">Create Confirmed Account</h3>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="client@company.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1">
                Initial Password (8+ characters) *
              </label>
              <input
                type="text"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="TempPass2026!"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">Full Name</label>
                <input
                  type="text"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">Role</label>
                <select
                  value={newRole}
                  onChange={(e) => {
                    const r = e.target.value as 'admin' | 'employer' | 'candidate';
                    setNewRole(r);
                    setNewSlots(r === 'admin' ? 99 : r === 'employer' ? 1 : 0);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                >
                  <option value="employer">Employer</option>
                  <option value="candidate">Candidate</option>
                </select>
              </div>
            </div>

            {newRole !== 'candidate' && (
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  Active 30-Day Job Slots Granted
                </label>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={newSlots}
                  onChange={(e) => setNewSlots(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={userActionBusy}
              className="cobalt-btn w-full py-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {userActionBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              Create Account
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

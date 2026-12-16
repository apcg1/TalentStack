'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Brain,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Search,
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
  type AiEngineConfig,
  type AiTaskType,
  type AiTrainingExample,
  type LaunchChecklistState,
  type PlatformGeneralSettings,
} from '@/lib/ai/config';
import type { AdminUserRecord } from '@/app/api/admin/users/route';
import type { DiagnosticCheckResult } from '@/app/api/admin/diagnostics/route';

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
  const [activeTab, setActiveTab] = useState<'users' | 'ai' | 'diagnostics' | 'settings'>('users');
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
  const [liveEnvFlags, setLiveEnvFlags] = useState<{
    hasSquareApplicationId: boolean;
    hasSquareAccessToken: boolean;
    hasResendApiKey: boolean;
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
      if (data.launchChecklist) setLaunchChecklist(data.launchChecklist);
      if (data.liveEnvFlags) setLiveEnvFlags(data.liveEnvFlags);
    } catch {
      // ignore initial settings load error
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
    void loadSettingsAndLaunch();
    void loadAiStudio();
    void runDiagnostics();
  }, [isAdmin, loadUsers, loadSettingsAndLaunch, loadAiStudio, runDiagnostics]);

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

        {/* 4 Main Console Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'users', label: `Users & Passwords (${users.length})`, icon: Users },
            { id: 'ai', label: 'AI Logic Trainer & Runner', icon: Brain },
            { id: 'diagnostics', label: 'Site Diagnostics', icon: Activity },
            {
              id: 'settings',
              label: `Settings & Launch Reminder (${completedLaunchSteps}/6)`,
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
                          value={editRole}
                          onChange={(e) => {
                            const next = e.target.value as 'admin' | 'employer' | 'candidate';
                            setEditRole(next);
                            if (next === 'admin') setEditIsAdmin(true);
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-[#060b19] border border-blue-400/35 text-xs text-white"
                        >
                          <option value="candidate">Candidate</option>
                          <option value="employer">Employer</option>
                          <option value="admin">Super-Admin</option>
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
                      <label className="inline-flex items-center gap-2 text-slate-100 cursor-pointer font-semibold">
                        <input
                          type="checkbox"
                          checked={editIsAdmin}
                          onChange={(e) => setEditIsAdmin(e.target.checked)}
                        />
                        Grant Super-Admin Console Access
                      </label>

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
                  <option value="admin">Super-Admin</option>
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

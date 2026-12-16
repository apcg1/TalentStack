import { getSessionAdminContext } from '@/lib/security/admin';
import AdminCommandCenterClient from '@/components/AdminCommandCenterClient';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const ctx = await getSessionAdminContext();

  return (
    <AdminCommandCenterClient
      initialAuthenticated={ctx.isAuthenticated}
      initialIsAdmin={ctx.isAdmin}
      initialEmail={ctx.email}
      defaultOwnerEmail={ctx.env.adminAlertEmail || 'allpowernj@gmail.com'}
      initialV3Ready={ctx.v3SchemaReady}
    />
  );
}

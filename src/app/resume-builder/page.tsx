import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function ResumeBuilderRedirectPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=%2Fdashboard%2Fcandidate%3Ftab%3Dresume');
  }

  redirect('/dashboard/candidate?tab=resume');
}

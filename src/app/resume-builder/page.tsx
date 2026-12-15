import { createClient } from '@/lib/supabase/server';
import ResumeBuilderClient, {
  type StructuredResume,
} from '@/components/ResumeBuilderClient';

export const dynamic = 'force-dynamic';

export default async function ResumeBuilderPage() {
  let userId: string | null = null;
  let defaultName = '';
  let defaultEmail = '';
  let initialResume: StructuredResume | null = null;
  let initialSourceText = '';

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      userId = user.id;
      defaultEmail = user.email || '';

      const [{ data: profile }, { data: candidate }] = await Promise.all([
        supabase
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('candidate_profiles')
          .select('resume_data, resume_text')
          .eq('id', user.id)
          .maybeSingle(),
      ]);

      defaultName = profile?.full_name || '';
      if (candidate?.resume_data) {
        initialResume = candidate.resume_data as StructuredResume;
      }
      if (candidate?.resume_text) {
        initialSourceText = candidate.resume_text;
      }
    }
  } catch {
    // Allow guest preview if session lookup fails
  }

  return (
    <ResumeBuilderClient
      userId={userId}
      defaultName={defaultName}
      defaultEmail={defaultEmail}
      initialResume={initialResume}
      initialSourceText={initialSourceText}
    />
  );
}

import { NextResponse } from 'next/server';
import { getSessionAdminContext } from '@/lib/security/admin';
import {
  harvestAshbyUsBoards,
  harvestGreenhouseUsBoards,
  harvestLeverUsSites,
} from '@/lib/jobs/ats';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const ctx = await getSessionAdminContext(new URL(req.url).origin);
    if (!ctx.isAuthenticated) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!ctx.isOwner) {
      return NextResponse.json(
        { error: 'Forbidden: Only the sole platform owner may test ATS connectors.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      enableGreenhouseUs?: boolean;
      greenhouseBoardsCsv?: string;
      enableLeverUs?: boolean;
      leverSitesCsv?: string;
      enableAshbyUs?: boolean;
      ashbyBoardsCsv?: string;
      allowUsRemote?: boolean;
    };

    const allowUsRemote = body.allowUsRemote !== false;

    const [gh, lv, ash] = await Promise.all([
      body.enableGreenhouseUs !== false && (body.greenhouseBoardsCsv || '').trim()
        ? harvestGreenhouseUsBoards({
            boardsCsv: body.greenhouseBoardsCsv || '',
            allowUsRemote,
            keywords: [],
            maxPerCompany: 2,
            maxBoards: 10,
          })
        : Promise.resolve({ source: 'Greenhouse ATS', jobs: [], rejectedNonUs: 0, diagnostics: [] }),
      body.enableLeverUs !== false && (body.leverSitesCsv || '').trim()
        ? harvestLeverUsSites({
            sitesCsv: body.leverSitesCsv || '',
            allowUsRemote,
            keywords: [],
            maxPerCompany: 2,
            maxSites: 10,
          })
        : Promise.resolve({ source: 'Lever ATS', jobs: [], rejectedNonUs: 0, diagnostics: [] }),
      body.enableAshbyUs && (body.ashbyBoardsCsv || '').trim()
        ? harvestAshbyUsBoards({
            boardsCsv: body.ashbyBoardsCsv || '',
            allowUsRemote,
            keywords: [],
            maxPerCompany: 2,
            maxBoards: 8,
          })
        : Promise.resolve({ source: 'Ashby ATS', jobs: [], rejectedNonUs: 0, diagnostics: [] }),
    ]);

    const diagnostics = [...gh.diagnostics, ...lv.diagnostics, ...ash.diagnostics];
    const totalUsEligible = diagnostics.reduce((acc, d) => acc + d.usEligible, 0);

    return NextResponse.json({
      ok: true,
      totalBoardsChecked: diagnostics.length,
      healthyBoards: diagnostics.filter((d) => d.ok).length,
      totalUsEligible,
      diagnostics,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ATS board probe failed.' },
      { status: 500 }
    );
  }
}

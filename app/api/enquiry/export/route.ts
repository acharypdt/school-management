import { requireTenant } from '@/lib/tenant';
import { toErrorResponse } from '@/lib/api/respond';
import { requireAdmin } from '@/lib/api/admin-guard';
import { leadsToCsv, listAllLeadsForExport } from '@/lib/leads';
import type { LeadStatus } from '@/lib/db/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const guard = requireAdmin();
  if (guard) return guard;

  try {
    const tenant = await requireTenant(request);
    const url = new URL(request.url);

    const leads = await listAllLeadsForExport(tenant.id, {
      status: (url.searchParams.get('status') as LeadStatus | 'ALL') ?? 'ALL',
      className: url.searchParams.get('className') ?? 'ALL',
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
      q: url.searchParams.get('q') ?? undefined,
    });

    const csv = leadsToCsv(leads);
    const filename = `enquiries-${tenant.slug}-${new Date().toISOString().slice(0, 10)}.csv`;

    return new Response(csv, {
      status: 200,
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="${filename}"`,
        'cache-control': 'no-store',
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

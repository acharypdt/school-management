import { requireTenant } from '@/lib/tenant';
import { json, toErrorResponse } from '@/lib/api/respond';
import { requireAdmin } from '@/lib/api/admin-guard';
import { createLead, listLeads, validateLeadInput } from '@/lib/leads';
import type { LeadStatus } from '@/lib/db/types';

export const dynamic = 'force-dynamic';

/** Public: a parent submits an admission enquiry. No login. */
export async function POST(request: Request) {
  try {
    const tenant = await requireTenant(request);
    const body = await request.json().catch(() => ({}));
    const input = validateLeadInput(body);

    const { lead, whatsapp } = await createLead(tenant, input);

    return json(
      {
        referenceNumber: lead.referenceNumber,
        whatsappSent: whatsapp.sent,
      },
      201
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

/** Admin: list and filter enquiries. */
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenant = auth.tenant;
    const url = new URL(request.url);

    const result = await listLeads(tenant.id, {
      status: (url.searchParams.get('status') as LeadStatus | 'ALL') ?? 'ALL',
      className: url.searchParams.get('className') ?? 'ALL',
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
      q: url.searchParams.get('q') ?? undefined,
      limit: Number(url.searchParams.get('limit') ?? 100),
      offset: Number(url.searchParams.get('offset') ?? 0),
    });

    return json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}

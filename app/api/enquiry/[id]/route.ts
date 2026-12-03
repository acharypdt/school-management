import { requireTenant } from '@/lib/tenant';
import { fail, json, toErrorResponse } from '@/lib/api/respond';
import { requireAdmin } from '@/lib/api/admin-guard';
import { updateLead } from '@/lib/leads';
import type { LeadStatus } from '@/lib/db/types';

const VALID_STATUSES: LeadStatus[] = ['NEW', 'CONTACTED', 'VISITED', 'ADMITTED', 'LOST'];

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = requireAdmin();
  if (guard) return guard;

  try {
    const tenant = await requireTenant(request);
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as {
      status?: string;
      notes?: string;
    };

    if (body.status && !VALID_STATUSES.includes(body.status as LeadStatus)) {
      return fail('Unknown status', 422, { field: 'status' });
    }
    if (body.notes !== undefined && typeof body.notes !== 'string') {
      return fail('Notes must be text', 422, { field: 'notes' });
    }
    if (body.notes !== undefined && body.notes.length > 2000) {
      return fail('Notes are too long', 422, { field: 'notes' });
    }

    const updated = await updateLead(tenant.id, id, {
      status: body.status as LeadStatus | undefined,
      notes: body.notes,
    });

    if (!updated) return fail('Enquiry not found', 404);
    return json(updated);
  } catch (error) {
    return toErrorResponse(error);
  }
}

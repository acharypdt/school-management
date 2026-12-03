import { withTenant } from './db/with-tenant';
import { toLeadDTO, type LeadDTO, type LeadRow, type LeadSource, type LeadStatus } from './db/types';
import { ValidationError } from './api/respond';
import { sendWhatsAppText, buildEnquiryMessage } from './whatsapp';
import type { TenantRow } from './db/types';

// ---------------------------------------------------------------------------
// Status workflow
// ---------------------------------------------------------------------------

const ALLOWED_TRANSITIONS: Record<LeadStatus, LeadStatus[]> = {
  NEW: ['CONTACTED', 'LOST'],
  CONTACTED: ['VISITED', 'LOST'],
  VISITED: ['ADMITTED', 'LOST'],
  ADMITTED: ['LOST'],
  LOST: ['NEW'],
};

export function isValidStatusTransition(from: LeadStatus, to: LeadStatus): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

// ---------------------------------------------------------------------------
// Reference numbers
// ---------------------------------------------------------------------------

/** PM-<SUB4>-<YYMMDD>-<4 digits> */
export function buildReferenceNumber(slug: string, date: Date, suffix: number): string {
  const prefix = slug.slice(0, 4).toUpperCase().padEnd(3, 'X');
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `PM-${prefix}-${yy}${mm}${dd}-${String(suffix).padStart(4, '0')}`;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export interface CreateLeadInput {
  studentName: string;
  parentName?: string;
  phone: string;
  className?: string;
  message?: string;
  source?: LeadSource;
}

const MAX_TEXT = 500;

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function validateLeadInput(raw: unknown): CreateLeadInput {
  const body = (raw ?? {}) as Record<string, unknown>;

  const studentName = clean(body.studentName);
  if (studentName.length < 2) {
    throw new ValidationError('Student name is required', 'studentName');
  }
  if (studentName.length > 120) {
    throw new ValidationError('Student name is too long', 'studentName');
  }

  const digits = clean(body.phone).replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) {
    throw new ValidationError('A valid phone number is required', 'phone');
  }

  const className = clean(body.className);
  const parentName = clean(body.parentName);
  const message = clean(body.message);
  if (message.length > MAX_TEXT) {
    throw new ValidationError('Message is too long', 'message');
  }

  const source = (clean(body.source) || 'website') as LeadSource;
  if (!['website', 'whatsapp', 'walkin', 'phone'].includes(source)) {
    throw new ValidationError('Unknown source', 'source');
  }

  return {
    studentName,
    parentName,
    phone: digits,
    className,
    message,
    source,
  };
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export interface CreateLeadResult {
  lead: LeadDTO;
  whatsapp: { sent: boolean; reason?: string };
}

export async function createLead(tenant: TenantRow, input: CreateLeadInput): Promise<CreateLeadResult> {
  // A unique (tenant_id, reference_no) constraint protects against collisions.
  // Four digits gives 9000 values per day per school; retrying a handful of
  // times makes a collision practically impossible without a separate sequence.
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const referenceNumber = buildReferenceNumber(
      tenant.slug,
      new Date(),
      1000 + Math.floor(Math.random() * 9000)
    );

    try {
      const row = await withTenant(tenant.id, async (client) => {
        const { rows } = await client.query<LeadRow>(
          `INSERT INTO enq_leads
             (tenant_id, reference_no, student_name, parent_name, phone,
              class_name, message, source)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING *`,
          [
            tenant.id,
            referenceNumber,
            input.studentName,
            input.parentName ?? '',
            input.phone,
            input.className ?? '',
            input.message ?? '',
            input.source ?? 'website',
          ]
        );
        return rows[0];
      });

      // Notify the school. A failed notification must not lose the lead, so we
      // record the outcome and still return 201.
      const whatsapp = await sendWhatsAppText(
        tenant.whatsapp_number,
        buildEnquiryMessage({
          schoolName: tenant.display_name_hi || tenant.display_name_en,
          studentName: input.studentName,
          className: input.className ?? '',
          phone: input.phone,
          referenceNumber: row.reference_no,
        })
      );

      await withTenant(tenant.id, (client) =>
        client.query(
          `UPDATE enq_leads SET whatsapp_sent = $2, whatsapp_error = $3 WHERE id = $1`,
          [row.id, whatsapp.sent, whatsapp.error ?? null]
        )
      );

      row.whatsapp_sent = whatsapp.sent;
      return { lead: toLeadDTO(row), whatsapp: { sent: whatsapp.sent, reason: whatsapp.reason } };
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === '23505') {
        lastError = error;
        continue;
      }
      throw error;
    }
  }

  throw new Error('Could not allocate a unique reference number', { cause: lastError });
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

export interface LeadFilter {
  status?: LeadStatus | 'ALL';
  className?: string | 'ALL';
  from?: string;
  to?: string;
  q?: string;
  limit?: number;
  offset?: number;
}

export async function listLeads(tenantId: string, filter: LeadFilter) {
  const clauses: string[] = [];
  const values: unknown[] = [];

  if (filter.status && filter.status !== 'ALL') {
    values.push(filter.status);
    clauses.push(`status = $${values.length}`);
  }
  if (filter.className && filter.className !== 'ALL') {
    values.push(filter.className);
    clauses.push(`class_name = $${values.length}`);
  }
  if (filter.from) {
    values.push(filter.from);
    clauses.push(`created_at >= $${values.length}::date`);
  }
  if (filter.to) {
    values.push(filter.to);
    clauses.push(`created_at < ($${values.length}::date + interval '1 day')`);
  }
  if (filter.q) {
    values.push(`%${filter.q}%`);
    clauses.push(
      `(student_name ILIKE $${values.length} OR parent_name ILIKE $${values.length}
        OR phone ILIKE $${values.length} OR reference_no ILIKE $${values.length})`
    );
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 500);
  const offset = Math.max(filter.offset ?? 0, 0);

  return withTenant(tenantId, async (client) => {
    const { rows } = await client.query<LeadRow>(
      `SELECT * FROM enq_leads ${where}
       ORDER BY created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      values
    );
    const countResult = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM enq_leads ${where}`,
      values
    );
    return {
      leads: rows.map(toLeadDTO),
      total: Number(countResult.rows[0]?.count ?? 0),
      limit,
      offset,
    };
  });
}

export async function listAllLeadsForExport(tenantId: string, filter: LeadFilter) {
  const result = await listLeads(tenantId, { ...filter, limit: 500, offset: 0 });
  return result.leads;
}

// ---------------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------------

export async function updateLead(
  tenantId: string,
  leadId: string,
  patch: { status?: LeadStatus; notes?: string }
): Promise<LeadDTO | null> {
  return withTenant(tenantId, async (client) => {
    const { rows: existing } = await client.query<LeadRow>(
      'SELECT * FROM enq_leads WHERE id = $1',
      [leadId]
    );
    if (existing.length === 0) return null;
    const current = existing[0];

    if (patch.status && !isValidStatusTransition(current.status, patch.status)) {
      throw new ValidationError(
        `Cannot move a lead from ${current.status} to ${patch.status}`,
        'status'
      );
    }

    const { rows } = await client.query<LeadRow>(
      `UPDATE enq_leads
         SET status = COALESCE($2, status),
             notes  = COALESCE($3, notes)
       WHERE id = $1
       RETURNING *`,
      [leadId, patch.status ?? null, patch.notes ?? null]
    );
    return toLeadDTO(rows[0]);
  });
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function leadsToCsv(leads: LeadDTO[]): string {
  const header = [
    'Reference',
    'Student',
    'Parent',
    'Phone',
    'Class',
    'Status',
    'Source',
    'Notes',
    'Created',
  ];
  const lines = [header.join(',')];
  for (const lead of leads) {
    lines.push(
      [
        lead.referenceNumber,
        lead.studentName,
        lead.parentName,
        lead.phone,
        lead.className,
        lead.status,
        lead.source,
        lead.notes,
        lead.createdAt,
      ]
        .map(csvCell)
        .join(',')
    );
  }
  return `${lines.join('\n')}\n`;
}

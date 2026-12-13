import type {
  AdmissionLead,
  AuditEntry,
  FormFieldsConfig,
  LeadStatus,
  SchoolConfig,
  SchoolFeatureFlags,
} from '@pragya/shared';
import { computeDashboardCounts, filterSchoolLeads, normalizeSubdomain } from '@pragya/shared';
import type { DashboardCounts } from '@pragya/shared';
import type {
  CreateSchoolRecordInput,
  LeadPage,
  LeadPageQuery,
  NewAuditEntry,
  Repository,
  SchoolRecord,
  UpdateSchoolPatch,
} from '../db/repository';
import { DuplicateReferenceError, LeadConflictError } from '../db/repository';

export class FakeRepository implements Repository {
  schools: SchoolRecord[] = [];
  leads: AdmissionLead[] = [];
  audit: AuditEntry[] = [];
  passwordResets: Array<{
    subdomain: string;
    tokenHash: string;
    expiresAt: string;
    usedAt: string | null;
  }> = [];
  sessions: Array<{
    id: string;
    schoolSubdomain: string;
    createdAt: string;
    expiresAt: string;
    revokedAt: string | null;
  }> = [];

  async listSchools(): Promise<SchoolRecord[]> {
    return [...this.schools].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async getSchool(subdomain: string): Promise<SchoolRecord | null> {
    const target = normalizeSubdomain(subdomain);
    return this.schools.find((school) => school.subdomain === target) ?? null;
  }

  async createSchool(input: CreateSchoolRecordInput): Promise<SchoolRecord> {
    const record: SchoolRecord = {
      id: crypto.randomUUID(),
      ...input,
      subdomain: normalizeSubdomain(input.subdomain),
      adminPinHash: input.adminPinHash ?? null,
      adminPasswordHash: input.adminPasswordHash ?? null,
      adminEmail: input.adminEmail.trim().toLowerCase(),
      failedLoginAttempts: 0,
      lockedUntil: null,
    };
    this.schools.push(record);
    return record;
  }

  async updateSchool(
    subdomain: string,
    patch: UpdateSchoolPatch
  ): Promise<SchoolRecord | null> {
    const target = normalizeSubdomain(subdomain);
    const index = this.schools.findIndex((school) => school.subdomain === target);
    if (index === -1) return null;
    const updated: SchoolRecord = {
      ...this.schools[index],
      displayNameHi: patch.displayNameHi,
      displayNameEn: patch.displayNameEn,
      cityHi: patch.cityHi,
      cityEn: patch.cityEn,
      whatsappNumber: patch.whatsappNumber,
      classes: patch.classes,
      visibleFields: patch.visibleFields,
      features: patch.features,
    };
    this.schools[index] = updated;
    return updated;
  }

  async listLeads(schoolSubdomain: string): Promise<AdmissionLead[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    return this.leads
      .filter((lead) => lead.schoolSubdomain === target)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listLeadsPage(
    schoolSubdomain: string,
    query: LeadPageQuery
  ): Promise<LeadPage> {
    const all = await this.listLeads(schoolSubdomain);
    const filtered = filterSchoolLeads(all, {
      className: query.className,
      status: query.status,
      dateRange: query.dateRange,
      searchQuery: query.searchQuery,
      now: query.now,
    });
    const limit = Math.max(1, Math.min(query.limit, 500));
    const offset = Math.max(0, query.offset);
    return {
      leads: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
    };
  }

  async getDashboardCounts(
    schoolSubdomain: string,
    schoolClasses: string[],
    now: Date = new Date()
  ): Promise<DashboardCounts> {
    return computeDashboardCounts(await this.listLeads(schoolSubdomain), schoolClasses, now);
  }

  async createLead(lead: AdmissionLead): Promise<AdmissionLead> {
    if (this.leads.some((existing) => existing.referenceNumber === lead.referenceNumber)) {
      throw new DuplicateReferenceError(lead.referenceNumber);
    }
    this.leads.push(lead);
    return lead;
  }

  async updateLead(
    schoolSubdomain: string,
    leadId: string,
    updates: {
      status?: LeadStatus;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<AdmissionLead | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.leads.findIndex(
      (lead) => lead.id === leadId && lead.schoolSubdomain === target
    );
    if (index === -1) return null;
    const existing = this.leads[index];
    if (
      updates.expectedVersion !== undefined &&
      existing.version !== updates.expectedVersion
    ) {
      throw new LeadConflictError(existing);
    }
    const updated: AdmissionLead = {
      ...existing,
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      version: existing.version + 1,
      updatedAt: updates.updatedAt,
    };
    this.leads[index] = updated;
    return updated;
  }

  async findLeadByReference(
    schoolSubdomain: string,
    referenceNumber: string
  ): Promise<AdmissionLead | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.leads.find(
        (lead) =>
          lead.schoolSubdomain === target &&
          lead.referenceNumber === referenceNumber.trim().toUpperCase()
      ) ?? null
    );
  }

  async recordLoginFailure(
    subdomain: string,
    maxAttempts: number,
    lockMs: number
  ): Promise<{ attempts: number; lockedUntil: string | null }> {
    const target = normalizeSubdomain(subdomain);
    const index = this.schools.findIndex((school) => school.subdomain === target);
    if (index === -1) return { attempts: 0, lockedUntil: null };

    const school = this.schools[index];
    const attempts = school.failedLoginAttempts + 1;
    const shouldLock = attempts >= maxAttempts;
    const lockedUntil = shouldLock
      ? new Date(Date.now() + lockMs).toISOString()
      : null;

    this.schools[index] = {
      ...school,
      failedLoginAttempts: shouldLock ? 0 : attempts,
      lockedUntil,
    };

    return { attempts: shouldLock ? maxAttempts : attempts, lockedUntil };
  }

  async resetLoginFailures(subdomain: string): Promise<void> {
    const target = normalizeSubdomain(subdomain);
    const index = this.schools.findIndex((school) => school.subdomain === target);
    if (index === -1) return;
    this.schools[index] = {
      ...this.schools[index],
      failedLoginAttempts: 0,
      lockedUntil: null,
    };
  }

  async ping(): Promise<boolean> {
    return true;
  }

  async recordAudit(entry: NewAuditEntry): Promise<void> {
    this.audit.push({
      id: crypto.randomUUID(),
      schoolSubdomain: normalizeSubdomain(entry.schoolSubdomain),
      actor: entry.actor,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      details: entry.details ?? {},
      createdAt: new Date().toISOString(),
    });
  }

  async listAudit(schoolSubdomain: string, limit: number): Promise<AuditEntry[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    return this.audit
      .filter((entry) => entry.schoolSubdomain === target)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, Math.max(1, Math.min(limit, 200)));
  }

  async markWhatsAppNotified(
    schoolSubdomain: string,
    leadId: string,
    notified: boolean
  ): Promise<AdmissionLead | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.leads.findIndex(
      (lead) => lead.id === leadId && lead.schoolSubdomain === target
    );
    if (index === -1) return null;
    const updated: AdmissionLead = {
      ...this.leads[index],
      whatsappNotified: notified,
      updatedAt: new Date().toISOString(),
    };
    this.leads[index] = updated;
    return updated;
  }

  async updateAdminPin(subdomain: string, adminPinHash: string): Promise<boolean> {
    const target = normalizeSubdomain(subdomain);
    const index = this.schools.findIndex((school) => school.subdomain === target);
    if (index === -1) return false;
    this.schools[index] = { ...this.schools[index], adminPinHash };
    return true;
  }

  async getSchoolByEmail(email: string): Promise<SchoolRecord | null> {
    const normalized = email.trim().toLowerCase();
    return this.schools.find((s) => s.adminEmail.toLowerCase() === normalized) ?? null;
  }

  async updateAdminPassword(subdomain: string, adminPasswordHash: string): Promise<boolean> {
    const target = normalizeSubdomain(subdomain);
    const index = this.schools.findIndex((school) => school.subdomain === target);
    if (index === -1) return false;
    this.schools[index] = { ...this.schools[index], adminPasswordHash };
    return true;
  }

  async createPasswordReset(subdomain: string, tokenHash: string, expiresAt: Date): Promise<void> {
    const target = normalizeSubdomain(subdomain);
    for (const row of this.passwordResets) {
      if (row.subdomain === target && row.usedAt === null) row.usedAt = new Date().toISOString();
    }
    this.passwordResets.push({
      subdomain: target,
      tokenHash,
      expiresAt: expiresAt.toISOString(),
      usedAt: null,
    });
  }

  async findPasswordReset(
    tokenHash: string
  ): Promise<{ subdomain: string; expiresAt: string; usedAt: string | null } | null> {
    const row = this.passwordResets.find((r) => r.tokenHash === tokenHash);
    return row ? { subdomain: row.subdomain, expiresAt: row.expiresAt, usedAt: row.usedAt } : null;
  }

  async consumePasswordReset(tokenHash: string): Promise<boolean> {
    const row = this.passwordResets.find((r) => r.tokenHash === tokenHash && r.usedAt === null);
    if (!row) return false;
    row.usedAt = new Date().toISOString();
    return true;
  }

  async invalidatePasswordResets(subdomain: string): Promise<void> {
    const target = normalizeSubdomain(subdomain);
    for (const row of this.passwordResets) {
      if (row.subdomain === target && row.usedAt === null) row.usedAt = new Date().toISOString();
    }
  }

  async createSession(input: {
    id: string;
    schoolSubdomain: string;
    expiresAt: Date;
  }): Promise<void> {
    const target = normalizeSubdomain(input.schoolSubdomain);
    const now = Date.now();
    this.sessions = this.sessions.filter(
      (row) => !(row.schoolSubdomain === target && new Date(row.expiresAt).getTime() <= now)
    );
    this.sessions.push({
      id: input.id,
      schoolSubdomain: target,
      createdAt: new Date().toISOString(),
      expiresAt: input.expiresAt.toISOString(),
      revokedAt: null,
    });
  }

  async findSession(id: string): Promise<{
    id: string;
    schoolSubdomain: string;
    createdAt: string;
    expiresAt: string;
    revokedAt: string | null;
  } | null> {
    const row = this.sessions.find((candidate) => candidate.id === id);
    return row ? { ...row } : null;
  }

  async revokeSession(id: string): Promise<boolean> {
    const row = this.sessions.find((candidate) => candidate.id === id && candidate.revokedAt === null);
    if (!row) return false;
    row.revokedAt = new Date().toISOString();
    return true;
  }

  async revokeSchoolSessions(subdomain: string): Promise<void> {
    const target = normalizeSubdomain(subdomain);
    const now = new Date().toISOString();
    for (const row of this.sessions) {
      if (row.schoolSubdomain === target && row.revokedAt === null) row.revokedAt = now;
    }
  }
}

export function makeSchoolRecord(
  config: SchoolConfig,
  id: string,
  adminPasswordHash: string | null,
  adminPinHash: string | null = null
): SchoolRecord {
  return {
    id,
    subdomain: config.subdomain,
    displayNameHi: config.displayNameHi,
    displayNameEn: config.displayNameEn,
    cityHi: config.cityHi,
    cityEn: config.cityEn,
    whatsappNumber: config.whatsappNumber,
    adminPinHash,
    adminPasswordHash,
    adminEmail: config.adminEmail,
    classes: config.classes,
    visibleFields: config.visibleFields as FormFieldsConfig,
    features: config.features as SchoolFeatureFlags,
    createdAt: config.createdAt,
    failedLoginAttempts: 0,
    lockedUntil: null,
  };
}

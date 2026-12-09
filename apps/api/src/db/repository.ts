import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type {
  AdmissionLead,
  FormFieldsConfig,
  LeadStatus,
  SchoolConfig,
  SchoolFeatureFlags,
} from '@pragya/shared';
import { normalizeSubdomain } from '@pragya/shared';
import type { Database } from './client';
import { auditLogs, leads, schools, type LeadRow, type SchoolRow } from './schema';

export interface SchoolRecord {
  id: string;
  subdomain: string;
  displayNameHi: string;
  displayNameEn: string;
  cityHi: string;
  cityEn: string;
  whatsappNumber: string;
  adminPinHash: string;
  adminEmail: string;
  classes: string[];
  visibleFields: FormFieldsConfig;
  features: SchoolFeatureFlags;
  createdAt: string;
  failedLoginAttempts: number;
  lockedUntil: string | null;
}

/** Ek audit entry (school-scoped). */
export interface AuditEntry {
  id: string;
  schoolSubdomain: string;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface NewAuditEntry {
  schoolSubdomain: string;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
}

export interface CreateSchoolRecordInput {
  subdomain: string;
  displayNameHi: string;
  displayNameEn: string;
  cityHi: string;
  cityEn: string;
  whatsappNumber: string;
  adminPinHash: string;
  adminEmail: string;
  classes: string[];
  visibleFields: FormFieldsConfig;
  features: SchoolFeatureFlags;
  createdAt: string;
}

export interface UpdateSchoolPatch {
  displayNameHi: string;
  displayNameEn: string;
  cityHi: string;
  cityEn: string;
  whatsappNumber: string;
  classes: string[];
  visibleFields: FormFieldsConfig;
  features: SchoolFeatureFlags;
  updatedAt: string;
}

export interface Repository {
  listSchools(): Promise<SchoolRecord[]>;
  getSchool(subdomain: string): Promise<SchoolRecord | null>;
  createSchool(input: CreateSchoolRecordInput): Promise<SchoolRecord>;
  updateSchool(subdomain: string, patch: UpdateSchoolPatch): Promise<SchoolRecord | null>;
  listLeads(schoolSubdomain: string): Promise<AdmissionLead[]>;
  createLead(lead: AdmissionLead): Promise<AdmissionLead>;
  updateLead(
    schoolSubdomain: string,
    leadId: string,
    updates: { status?: LeadStatus; notes?: string; updatedAt: string }
  ): Promise<AdmissionLead | null>;
  findLeadByReference(
    schoolSubdomain: string,
    referenceNumber: string
  ): Promise<AdmissionLead | null>;
  /** Galat PIN par counter badhao; limit cross hone par account lock karo. */
  recordLoginFailure(
    subdomain: string,
    maxAttempts: number,
    lockMs: number
  ): Promise<{ attempts: number; lockedUntil: string | null }>;
  /** Successful login par counter aur lock clear karo. */
  resetLoginFailures(subdomain: string): Promise<void>;
  /** School ka admin PIN hash badlo (self-service PIN change). */
  updateAdminPin(subdomain: string, adminPinHash: string): Promise<boolean>;
  /** DB connectivity check (health endpoint ke liye). */
  ping(): Promise<boolean>;
  /** Audit trail me ek entry likho. */
  recordAudit(entry: NewAuditEntry): Promise<void>;
  /** School ki recent activity (newest first). */
  listAudit(schoolSubdomain: string, limit: number): Promise<AuditEntry[]>;
  /** WhatsApp delivery ka asli natija lead par likho. */
  markWhatsAppNotified(
    schoolSubdomain: string,
    leadId: string,
    notified: boolean
  ): Promise<AdmissionLead | null>;
}

export class DuplicateReferenceError extends Error {
  constructor(referenceNumber: string) {
    super(`Reference number already exists: ${referenceNumber}`);
    this.name = 'DuplicateReferenceError';
  }
}

/** Convert a DB school row into the domain-facing SchoolConfig shape. */
export function toSchoolConfig(record: SchoolRecord): SchoolConfig {
  return {
    subdomain: record.subdomain,
    displayNameHi: record.displayNameHi,
    displayNameEn: record.displayNameEn,
    cityHi: record.cityHi,
    cityEn: record.cityEn,
    whatsappNumber: record.whatsappNumber,
    // The domain model never exposes this value; it only needs a non-empty marker.
    adminPin: record.adminPinHash,
    adminEmail: record.adminEmail,
    classes: record.classes,
    visibleFields: record.visibleFields,
    features: record.features,
    createdAt: record.createdAt,
  };
}

function toSchoolRecord(row: SchoolRow): SchoolRecord {
  return {
    id: row.id,
    subdomain: row.subdomain,
    displayNameHi: row.displayNameHi,
    displayNameEn: row.displayNameEn,
    cityHi: row.cityHi,
    cityEn: row.cityEn,
    whatsappNumber: row.whatsappNumber,
    adminPinHash: row.adminPinHash,
    adminEmail: row.adminEmail,
    classes: row.classes,
    visibleFields: row.visibleFields,
    features: row.features,
    createdAt: row.createdAt.toISOString(),
    failedLoginAttempts: row.failedLoginAttempts,
    lockedUntil: row.lockedUntil ? row.lockedUntil.toISOString() : null,
  };
}

function toLead(row: LeadRow): AdmissionLead {
  return {
    id: row.id,
    referenceNumber: row.referenceNumber,
    schoolSubdomain: row.schoolSubdomain,
    studentName: row.studentName,
    parentName: row.parentName,
    phone: row.phone,
    className: row.className,
    message: row.message,
    status: row.status,
    notes: row.notes,
    whatsappNotified: row.whatsappNotified,
    whatsappMessageText: row.whatsappMessageText,
    whatsappUrl: row.whatsappUrl,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class DrizzleRepository implements Repository {
  constructor(private readonly db: Database) {}

  async listSchools(): Promise<SchoolRecord[]> {
    const rows = await this.db.select().from(schools).orderBy(asc(schools.createdAt));
    return rows.map(toSchoolRecord);
  }

  async getSchool(subdomain: string): Promise<SchoolRecord | null> {
    const normalized = normalizeSubdomain(subdomain);
    const rows = await this.db
      .select()
      .from(schools)
      .where(eq(schools.subdomain, normalized))
      .limit(1);
    return rows[0] ? toSchoolRecord(rows[0]) : null;
  }

  async createSchool(input: CreateSchoolRecordInput): Promise<SchoolRecord> {
    const rows = await this.db
      .insert(schools)
      .values({
        subdomain: normalizeSubdomain(input.subdomain),
        displayNameHi: input.displayNameHi,
        displayNameEn: input.displayNameEn,
        cityHi: input.cityHi,
        cityEn: input.cityEn,
        whatsappNumber: input.whatsappNumber,
        adminPinHash: input.adminPinHash,
        adminEmail: input.adminEmail,
        classes: input.classes,
        visibleFields: input.visibleFields,
        features: input.features,
        createdAt: new Date(input.createdAt),
        updatedAt: new Date(input.createdAt),
      })
      .returning();
    return toSchoolRecord(rows[0]);
  }

  async updateSchool(subdomain: string, patch: UpdateSchoolPatch): Promise<SchoolRecord | null> {
    const rows = await this.db
      .update(schools)
      .set({
        displayNameHi: patch.displayNameHi,
        displayNameEn: patch.displayNameEn,
        cityHi: patch.cityHi,
        cityEn: patch.cityEn,
        whatsappNumber: patch.whatsappNumber,
        classes: patch.classes,
        visibleFields: patch.visibleFields,
        features: patch.features,
        updatedAt: new Date(patch.updatedAt),
      })
      .where(eq(schools.subdomain, normalizeSubdomain(subdomain)))
      .returning();
    return rows[0] ? toSchoolRecord(rows[0]) : null;
  }

  async listLeads(schoolSubdomain: string): Promise<AdmissionLead[]> {
    const rows = await this.db
      .select()
      .from(leads)
      .where(eq(leads.schoolSubdomain, normalizeSubdomain(schoolSubdomain)))
      .orderBy(desc(leads.createdAt));
    return rows.map(toLead);
  }

  async createLead(lead: AdmissionLead): Promise<AdmissionLead> {
    try {
      const rows = await this.db
        .insert(leads)
        .values({
          referenceNumber: lead.referenceNumber,
          schoolSubdomain: normalizeSubdomain(lead.schoolSubdomain),
          studentName: lead.studentName,
          parentName: lead.parentName,
          phone: lead.phone,
          className: lead.className,
          message: lead.message,
          status: lead.status,
          notes: lead.notes,
          whatsappNotified: lead.whatsappNotified,
          whatsappMessageText: lead.whatsappMessageText,
          whatsappUrl: lead.whatsappUrl,
          createdAt: new Date(lead.createdAt),
          updatedAt: new Date(lead.updatedAt),
        })
        .returning();
      return toLead(rows[0]);
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicateReferenceError(lead.referenceNumber);
      throw error;
    }
  }

  async updateLead(
    schoolSubdomain: string,
    leadId: string,
    updates: { status?: LeadStatus; notes?: string; updatedAt: string }
  ): Promise<AdmissionLead | null> {
    try {
      const rows = await this.db
        .update(leads)
        .set({
          ...(updates.status !== undefined ? { status: updates.status } : {}),
          ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
          updatedAt: new Date(updates.updatedAt),
        })
        .where(
          and(
            eq(leads.id, leadId),
            eq(leads.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .returning();
      return rows[0] ? toLead(rows[0]) : null;
    } catch (error) {
      // Malformed UUIDs are treated as "not found" instead of a 500.
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async findLeadByReference(
    schoolSubdomain: string,
    referenceNumber: string
  ): Promise<AdmissionLead | null> {
    const rows = await this.db
      .select()
      .from(leads)
      .where(
        and(
          eq(leads.schoolSubdomain, normalizeSubdomain(schoolSubdomain)),
          eq(leads.referenceNumber, referenceNumber.trim().toUpperCase())
        )
      )
      .limit(1);
    return rows[0] ? toLead(rows[0]) : null;
  }

  async recordLoginFailure(
    subdomain: string,
    maxAttempts: number,
    lockMs: number
  ): Promise<{ attempts: number; lockedUntil: string | null }> {
    const normalized = normalizeSubdomain(subdomain);
    const now = new Date();
    const rows = await this.db
      .select()
      .from(schools)
      .where(eq(schools.subdomain, normalized))
      .limit(1);
    const row = rows[0];
    if (!row) return { attempts: 0, lockedUntil: null };

    const attempts = row.failedLoginAttempts + 1;
    const shouldLock = attempts >= maxAttempts;
    const lockedUntil = shouldLock ? new Date(now.getTime() + lockMs) : null;

    await this.db
      .update(schools)
      .set({
        // Lock hone par counter reset, taaki lock khatam hone par poore attempts milein.
        failedLoginAttempts: shouldLock ? 0 : attempts,
        lockedUntil,
        updatedAt: now,
      })
      .where(eq(schools.subdomain, normalized));

    return {
      attempts: shouldLock ? maxAttempts : attempts,
      lockedUntil: lockedUntil ? lockedUntil.toISOString() : null,
    };
  }

  async resetLoginFailures(subdomain: string): Promise<void> {
    await this.db
      .update(schools)
      .set({ failedLoginAttempts: 0, lockedUntil: null, updatedAt: new Date() })
      .where(eq(schools.subdomain, normalizeSubdomain(subdomain)));
  }

  async ping(): Promise<boolean> {
    try {
      await this.db.execute(sql`select 1`);
      return true;
    } catch (error) {
      console.error('Database health check failed', error);
      return false;
    }
  }

  async markWhatsAppNotified(
    schoolSubdomain: string,
    leadId: string,
    notified: boolean
  ): Promise<AdmissionLead | null> {
    const rows = await this.db
      .update(leads)
      .set({ whatsappNotified: notified, updatedAt: new Date() })
      .where(
        and(
          eq(leads.schoolSubdomain, normalizeSubdomain(schoolSubdomain)),
          eq(leads.id, leadId)
        )
      )
      .returning();
    return rows[0] ? toLead(rows[0]) : null;
  }

  async recordAudit(entry: NewAuditEntry): Promise<void> {
    await this.db.insert(auditLogs).values({
      schoolSubdomain: normalizeSubdomain(entry.schoolSubdomain),
      actor: entry.actor,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      details: entry.details ?? {},
    });
  }

  async listAudit(schoolSubdomain: string, limit: number): Promise<AuditEntry[]> {
    const rows = await this.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.schoolSubdomain, normalizeSubdomain(schoolSubdomain)))
      .orderBy(desc(auditLogs.createdAt))
      .limit(Math.max(1, Math.min(limit, 200)));

    return rows.map((row) => ({
      id: row.id,
      schoolSubdomain: row.schoolSubdomain,
      actor: row.actor,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      details: row.details,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async updateAdminPin(subdomain: string, adminPinHash: string): Promise<boolean> {
    const rows = await this.db
      .update(schools)
      .set({ adminPinHash, updatedAt: new Date() })
      .where(eq(schools.subdomain, normalizeSubdomain(subdomain)))
      .returning({ id: schools.id });
    return rows.length > 0;
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  );
}

function isInvalidTextRepresentation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '22P02'
  );
}

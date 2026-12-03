export type LeadStatus = 'NEW' | 'CONTACTED' | 'VISITED' | 'ADMITTED' | 'LOST';
export type LeadSource = 'website' | 'whatsapp' | 'walkin' | 'phone';

export interface TenantRow {
  id: string;
  slug: string;
  display_name_hi: string;
  display_name_en: string;
  city_hi: string;
  city_en: string;
  whatsapp_number: string;
  admin_email: string;
  config: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

export interface UserRow {
  id: string;
  tenant_id: string;
  email: string;
  password_hash: string;
  role: 'OWNER' | 'STAFF';
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface TenantModuleRow {
  tenant_id: string;
  module_id: string;
  enabled: boolean;
  config: Record<string, unknown>;
  updated_at: Date;
}

export interface LeadRow {
  id: string;
  tenant_id: string;
  reference_no: string;
  student_name: string;
  parent_name: string;
  phone: string;
  class_name: string;
  message: string;
  source: LeadSource;
  status: LeadStatus;
  notes: string;
  whatsapp_sent: boolean;
  whatsapp_error: string | null;
  created_at: Date;
  updated_at: Date;
}

/** Shape returned to the browser — snake_case rows are not leaked to the UI. */
export interface LeadDTO {
  id: string;
  referenceNumber: string;
  studentName: string;
  parentName: string;
  phone: string;
  className: string;
  message: string;
  source: LeadSource;
  status: LeadStatus;
  notes: string;
  whatsappSent: boolean;
  createdAt: string;
  updatedAt: string;
}

export function toLeadDTO(row: LeadRow): LeadDTO {
  return {
    id: row.id,
    referenceNumber: row.reference_no,
    studentName: row.student_name,
    parentName: row.parent_name,
    phone: row.phone,
    className: row.class_name,
    message: row.message,
    source: row.source,
    status: row.status,
    notes: row.notes,
    whatsappSent: row.whatsapp_sent,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

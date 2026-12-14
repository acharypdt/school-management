import { describe, expect, it } from 'vitest';
import { createMigratedPglite } from './pglite';

const schoolInsert = `
  INSERT INTO schools (
    subdomain, display_name_hi, display_name_en, city_hi, city_en,
    whatsapp_number, admin_pin_hash, admin_email, classes, visible_fields, features
  ) VALUES (
    'testschool', 'टेस्ट स्कूल', 'Test School', 'दिल्ली', 'Delhi',
    '919876543210', 'hash', 'test@example.com', '["Class 1"]'::jsonb,
    '{"studentName":true,"parentName":true,"phone":true,"className":true,"message":true}'::jsonb,
    '{"admissionInquiry":true,"whatsappNotification":true,"referenceStatusLookup":true}'::jsonb
  )
`;

describe('database migrations', () => {
  it('apply cleanly and create the expected constraints', async () => {
    const db = await createMigratedPglite();

    const tables = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' ORDER BY table_name`
    );
    expect(tables.rows.map((row) => row.table_name)).toEqual([
      'announcements',
      'attendance_records',
      'audit_logs',
      'exams',
      'fee_payments',
      'fee_structures',
      'leads',
      'lessons',
      'parents',
      'password_resets',
      'schools',
      'sessions',
      'staff_members',
      'student_parents',
      'student_results',
      'students',
    ]);

    const indexes = await db.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' ORDER BY indexname`
    );
    const indexNames = indexes.rows.map((row) => row.indexname);
    expect(indexNames).toContain('schools_subdomain_key');
    expect(indexNames).toContain('schools_admin_email_key');
    expect(indexNames).toContain('password_resets_token_hash_key');
    expect(indexNames).toContain('leads_reference_number_key');
    expect(indexNames).toContain('leads_school_created_idx');
    expect(indexNames).toContain('leads_school_status_idx');
    expect(indexNames).toContain('sessions_school_created_idx');
    expect(indexNames).toContain('sessions_expires_idx');
    expect(indexNames).toContain('students_school_admission_key');
    expect(indexNames).toContain('students_school_created_idx');

    await db.exec(schoolInsert);
    await db.exec(`
      INSERT INTO leads (reference_number, school_subdomain, student_name, phone, class_name)
      VALUES ('PM-TEST-260101-0001', 'testschool', 'टेस्ट स्टूडेंट', '9876543210', 'Class 1')
    `);

    const lead = await db.query<{
      reference_number: string;
      school_subdomain: string;
      status: string;
      version: number;
    }>(`SELECT reference_number, school_subdomain, status, version FROM leads`);
    expect(lead.rows).toEqual([
      {
        reference_number: 'PM-TEST-260101-0001',
        school_subdomain: 'testschool',
        status: 'NEW',
        version: 0,
      },
    ]);

    await expect(
      db.exec(`
        INSERT INTO leads (reference_number, school_subdomain, student_name, phone, class_name)
        VALUES ('PM-TEST-260101-0001', 'testschool', 'Dup', '9876543210', 'Class 1')
      `)
    ).rejects.toThrow();

    await expect(
      db.exec(`
        INSERT INTO leads (reference_number, school_subdomain, student_name, phone, class_name, status)
        VALUES ('PM-TEST-260101-0002', 'testschool', 'Bad', '9876543210', 'Class 1', 'HACKED')
      `)
    ).rejects.toThrow();

    await expect(
      db.exec(`
        INSERT INTO leads (reference_number, school_subdomain, student_name, phone, class_name)
        VALUES ('PM-TEST-260101-0003', 'unknown', 'Bad', '9876543210', 'Class 1')
      `)
    ).rejects.toThrow();

    // Students: per-school unique admission number + status check + school FK.
    await db.exec(`
      INSERT INTO students (school_subdomain, admission_no, student_name, phone, class_name)
      VALUES ('testschool', 'ADM-TEST-001', 'टेस्ट स्टूडेंट', '9876543210', 'Class 1')
    `);
    await expect(
      db.exec(`
        INSERT INTO students (school_subdomain, admission_no, student_name, phone, class_name)
        VALUES ('testschool', 'ADM-TEST-001', 'Dup', '9876543210', 'Class 1')
      `)
    ).rejects.toThrow();
    await expect(
      db.exec(`
        INSERT INTO students (school_subdomain, admission_no, student_name, phone, class_name, status)
        VALUES ('testschool', 'ADM-TEST-002', 'Bad', '9876543210', 'Class 1', 'HACKED')
      `)
    ).rejects.toThrow();
    await expect(
      db.exec(`
        INSERT INTO students (school_subdomain, admission_no, student_name, phone, class_name)
        VALUES ('unknown', 'ADM-TEST-003', 'Bad', '9876543210', 'Class 1')
      `)
    ).rejects.toThrow();

    // Student results: valid row insert hoti hai, marks>max DB check se reject.
    const studentRow = await db.query<{ id: string }>(
      `SELECT id FROM students WHERE admission_no = 'ADM-TEST-001'`
    );
    const studentId = studentRow.rows[0].id;
    await db.exec(`
      INSERT INTO student_results (school_subdomain, student_id, subject, exam_name, marks_obtained, max_marks)
      VALUES ('testschool', '${studentId}', 'Maths', 'Half Yearly', 85, 100)
    `);
    await expect(
      db.exec(`
        INSERT INTO student_results (school_subdomain, student_id, subject, exam_name, marks_obtained, max_marks)
        VALUES ('testschool', '${studentId}', 'Maths', 'Half Yearly', 150, 100)
      `)
    ).rejects.toThrow();

    // Attendance: ek student × ek din unique hai (dobara insert reject).
    await db.exec(`
      INSERT INTO attendance_records (school_subdomain, student_id, date, status, recorded_by)
      VALUES ('testschool', '${studentId}', '2026-12-10', 'PRESENT', 'admin:testschool')
    `);
    await expect(
      db.exec(`
        INSERT INTO attendance_records (school_subdomain, student_id, date, status, recorded_by)
        VALUES ('testschool', '${studentId}', '2026-12-10', 'ABSENT', 'admin:testschool')
      `)
    ).rejects.toThrow();

    // Announcements: valid row insert, galat audience DB check se reject.
    await db.exec(`
      INSERT INTO announcements (school_subdomain, title, body, created_by)
      VALUES ('testschool', 'छुट्टी की सूचना', 'कल स्कूल बंद रहेगा।', 'admin:testschool')
    `);
    await expect(
      db.exec(`
        INSERT INTO announcements (school_subdomain, title, body, audience, created_by)
        VALUES ('testschool', 'Bad', 'Bad body', 'HACKED', 'admin:testschool')
      `)
    ).rejects.toThrow();

    // Exams: valid row insert hoti hai, galat type DB check se reject.
    await db.exec(`
      INSERT INTO exams (school_subdomain, title, exam_type)
      VALUES ('testschool', 'Half Yearly Exam', 'EXAM')
    `);
    await expect(
      db.exec(`
        INSERT INTO exams (school_subdomain, title, exam_type)
        VALUES ('testschool', 'Bad Exam', 'QUIZ')
      `)
    ).rejects.toThrow();

    // Lessons: valid row insert, galat din aur end<=start DB check se reject.
    await db.exec(`
      INSERT INTO lessons (school_subdomain, class_name, subject, day, start_time, end_time)
      VALUES ('testschool', 'Class 1', 'Maths', 'MONDAY', '09:00', '09:45')
    `);
    await expect(
      db.exec(`
        INSERT INTO lessons (school_subdomain, class_name, subject, day, start_time, end_time)
        VALUES ('testschool', 'Class 1', 'Maths', 'SUNDAY', '09:00', '09:45')
      `)
    ).rejects.toThrow();
    await expect(
      db.exec(`
        INSERT INTO lessons (school_subdomain, class_name, subject, day, start_time, end_time)
        VALUES ('testschool', 'Class 1', 'Maths', 'MONDAY', '09:45', '09:00')
      `)
    ).rejects.toThrow();

    // Parents: per-school unique phone + student link table.
    await db.exec(`
      INSERT INTO parents (school_subdomain, full_name, phone)
      VALUES ('testschool', 'राजेश शर्मा', '9876543210')
    `);
    await expect(
      db.exec(`
        INSERT INTO parents (school_subdomain, full_name, phone)
        VALUES ('testschool', 'Dup', '9876543210')
      `)
    ).rejects.toThrow();

    // Staff: per-school unique staff code + staffType check.
    await db.exec(`
      INSERT INTO staff_members (school_subdomain, staff_code, full_name, designation, staff_type, phone, subjects_taught, classes_assigned)
      VALUES ('testschool', 'STF-001', 'सुनीता शर्मा', 'शिक्षक', 'TEACHING', '9876543210', '["गणित"]'::jsonb, '["Class 1"]'::jsonb)
    `);
    await expect(
      db.exec(`
        INSERT INTO staff_members (school_subdomain, staff_code, full_name, designation, staff_type, phone, subjects_taught, classes_assigned)
        VALUES ('testschool', 'STF-001', 'Dup', 'शिक्षक', 'TEACHING', '9876543210', '[]'::jsonb, '[]'::jsonb)
      `)
    ).rejects.toThrow();
    await expect(
      db.exec(`
        INSERT INTO staff_members (school_subdomain, staff_code, full_name, designation, staff_type, phone, subjects_taught, classes_assigned)
        VALUES ('testschool', 'STF-002', 'Bad', 'x', 'PRINCIPAL', '9876543210', '[]'::jsonb, '[]'::jsonb)
      `)
    ).rejects.toThrow();

    // Fees: per-school unique (class, title, year), amount/year checks,
    // per-school unique receipt number, signed amount kabhi shunya nahi.
    await db.exec(`
      INSERT INTO fee_structures (school_subdomain, title, class_name, amount_paise, academic_year)
      VALUES ('testschool', 'Monthly Fee', 'Class 1', 100000, '2026-27')
    `);
    await expect(
      db.exec(`
        INSERT INTO fee_structures (school_subdomain, title, class_name, amount_paise, academic_year)
        VALUES ('testschool', 'Monthly Fee', 'Class 1', 100000, '2026-27')
      `)
    ).rejects.toThrow();
    await expect(
      db.exec(`
        INSERT INTO fee_structures (school_subdomain, title, class_name, amount_paise, academic_year)
        VALUES ('testschool', 'Free Fee', 'Class 1', 0, '2026-27')
      `)
    ).rejects.toThrow();
    await expect(
      db.exec(`
        INSERT INTO fee_structures (school_subdomain, title, class_name, amount_paise, academic_year)
        VALUES ('testschool', 'Bad Year Fee', 'Class 1', 100, '2026/27')
      `)
    ).rejects.toThrow();
    await expect(
      db.exec(`
        INSERT INTO fee_structures (school_subdomain, title, class_name, amount_paise, academic_year, frequency)
        VALUES ('testschool', 'Weekly Fee', 'Class 1', 100, '2026-27', 'WEEKLY')
      `)
    ).rejects.toThrow();

    const feeStudent = await db.query<{ id: string }>(
      `SELECT id FROM students WHERE school_subdomain = 'testschool' LIMIT 1`
    );
    const feeStructure = await db.query<{ id: string }>(
      `SELECT id FROM fee_structures WHERE school_subdomain = 'testschool' LIMIT 1`
    );
    await db.exec(`
      INSERT INTO fee_payments (school_subdomain, student_id, structure_id, amount_paise, kind, mode, paid_at, receipt_no, recorded_by)
      VALUES ('testschool', '${feeStudent.rows[0].id}', '${feeStructure.rows[0].id}', 100000, 'PAYMENT', 'UPI', '2026-06-15', 'RCP-0001', 'admin:testschool')
    `);
    await expect(
      db.exec(`
        INSERT INTO fee_payments (school_subdomain, student_id, structure_id, amount_paise, kind, mode, paid_at, receipt_no, recorded_by)
        VALUES ('testschool', '${feeStudent.rows[0].id}', NULL, 500, 'PAYMENT', 'CASH', '2026-06-16', 'RCP-0001', 'admin:testschool')
      `)
    ).rejects.toThrow();
    await expect(
      db.exec(`
        INSERT INTO fee_payments (school_subdomain, student_id, structure_id, amount_paise, kind, mode, paid_at, receipt_no, recorded_by)
        VALUES ('testschool', '${feeStudent.rows[0].id}', NULL, 0, 'PAYMENT', 'CASH', '2026-06-16', 'RCP-0002', 'admin:testschool')
      `)
    ).rejects.toThrow();
    await expect(
      db.exec(`
        INSERT INTO fee_payments (school_subdomain, student_id, structure_id, amount_paise, kind, mode, paid_at, receipt_no, recorded_by)
        VALUES ('testschool', '${feeStudent.rows[0].id}', NULL, 500, 'DONATION', 'CASH', '2026-06-16', 'RCP-0003', 'admin:testschool')
      `)
    ).rejects.toThrow();

    await db.close();
  }, 20_000);
});

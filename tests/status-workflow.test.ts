import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidStatusTransition, buildReferenceNumber, leadsToCsv } from '../lib/leads';
import { normalizeWhatsAppNumber } from '../lib/whatsapp';
import type { LeadDTO } from '../lib/db/types';

test('the status pipeline only moves forward, or sideways to LOST', () => {
  assert.equal(isValidStatusTransition('NEW', 'CONTACTED'), true);
  assert.equal(isValidStatusTransition('CONTACTED', 'VISITED'), true);
  assert.equal(isValidStatusTransition('VISITED', 'ADMITTED'), true);

  // a lead can be closed from any active state
  assert.equal(isValidStatusTransition('NEW', 'LOST'), true);
  assert.equal(isValidStatusTransition('ADMITTED', 'LOST'), true);

  // but it cannot skip stages
  assert.equal(isValidStatusTransition('NEW', 'ADMITTED'), false);
  assert.equal(isValidStatusTransition('NEW', 'VISITED'), false);

  // and cannot go backwards
  assert.equal(isValidStatusTransition('VISITED', 'CONTACTED'), false);
  assert.equal(isValidStatusTransition('ADMITTED', 'NEW'), false);

  // staying put is always allowed (a notes-only edit)
  assert.equal(isValidStatusTransition('NEW', 'NEW'), true);
});

test('a closed lead can be reopened deliberately', () => {
  assert.equal(isValidStatusTransition('LOST', 'NEW'), true);
});

test('reference numbers are readable and school-specific', () => {
  const ref = buildReferenceNumber('vidyamandir', new Date('2026-12-03T10:00:00Z'), 1042);
  assert.equal(ref, 'PM-VIDY-261203-1042');
  assert.match(ref, /^PM-[A-Z]{3,4}-\d{6}-\d{4}$/);
});

test('phone numbers are reduced to digits before sending to WhatsApp', () => {
  assert.equal(normalizeWhatsAppNumber('+91 98765 43210'), '919876543210');
  assert.equal(normalizeWhatsAppNumber('07372-255104'), '07372255104');
});

test('CSV quotes cells containing commas, quotes or newlines', () => {
  const lead: LeadDTO = {
    id: '1',
    referenceNumber: 'PM-VIDY-261203-1001',
    studentName: 'Sharma, Aarav',
    parentName: 'He said "call later"',
    phone: '9876543210',
    className: '5',
    message: 'line one\nline two',
    source: 'website',
    status: 'NEW',
    notes: '',
    whatsappSent: false,
    createdAt: '2026-12-03T10:00:00.000Z',
    updatedAt: '2026-12-03T10:00:00.000Z',
  };

  const csv = leadsToCsv([lead]);
  assert.ok(csv.startsWith('Reference,Student,Parent'));
  assert.ok(csv.includes('"Sharma, Aarav"'));
  assert.ok(csv.includes('"He said ""call later"""'));
  assert.equal(csv.split('\n').filter(Boolean).length, 2);
});

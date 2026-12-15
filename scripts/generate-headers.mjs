#!/usr/bin/env node
/**
 * Pages ke liye `_headers` file generate karta hai, taaki CSP me API origin
 * hardcoded na rahe. Deploy se pehle chalta hai:
 *   NEXT_PUBLIC_API_URL=https://api.example.com node scripts/generate-headers.mjs
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const apiOrigin = (process.env.NEXT_PUBLIC_API_URL || 'https://api.school.nasven.com').replace(
  /\/+$/,
  ''
);
const target = resolve('apps/web/public/_headers');

const content = `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), microphone=(), camera=(), payment=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Content-Security-Policy: default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' ${apiOrigin}

/_next/static/*
  Cache-Control: public, max-age=31536000, immutable

/images/*
  Cache-Control: public, max-age=604800
`;

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, content);
console.log(`_headers likh diya — API origin: ${apiOrigin}`);

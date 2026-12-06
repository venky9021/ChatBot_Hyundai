import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import mongoose from 'mongoose';

import app from '../server.js';
import {
  computeBufferHash,
  detectColoursInPage,
  detectModelYear,
  detectVariantsInText,
  detectVehicleModel,
  parseHyundaiBrochurePdf,
} from '../services/pdfService.js';
import { buildVectorAccessFilter } from '../services/vectorSearchService.js';
import { analyzeUserQuery } from '../services/ragService.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_key_for_unit_tests';

/**
 * Build a minimal valid single-page PDF buffer containing test brochure text.
 */
function buildMinimalPdfBuffer(lines = ['Hyundai Alcazar 2024', 'Executive   Prestige   Signature']) {
  const escapedLines = lines.map((line, idx) => {
    const y = 740 - idx * 24;
    const safe = line.replace(/[()\\]/g, '\\$&');
    return `BT /F1 12 Tf 50 ${y} Td (${safe}) Tj ET`;
  });
  const streamContent = escapedLines.join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >> stream\n${streamContent}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'utf8');
}

test('GET /api/health returns service metadata', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 503); // DB is not connected in offline unit test
  assert.equal(res.body.service, 'hyundai-ai-assistant-backend');
  assert.equal(res.body.database, 'disconnected');
});

test('Unknown /api routes return JSON 404 and built frontend routes serve index.html', async () => {
  const apiNotFound = await request(app).get('/api/auth/does-not-exist');
  assert.equal(apiNotFound.status, 404);
  assert.equal(apiNotFound.body.success, false);
  assert.match(apiNotFound.body.message, /Route not found/);

  const distIndex = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../frontend/dist/index.html'
  );
  if (fs.existsSync(distIndex)) {
    const spaRes = await request(app).get('/brochures');
    assert.equal(spaRes.status, 200);
    assert.match(spaRes.headers['content-type'], /text\/html/);
    assert.match(spaRes.text, /Hyundai Automotive AI Assistant/);
  }
});

test('Protected endpoints reject unauthenticated requests with 401', async () => {
  const endpoints = [
    ['get', '/api/auth/me'],
    ['get', '/api/documents'],
    ['get', '/api/conversations'],
    ['post', '/api/chat'],
  ];

  for (const [method, url] of endpoints) {
    const res = await request(app)[method](url);
    assert.equal(res.status, 401, `${method.toUpperCase()} ${url} should require auth`);
  }
});

test('pdfService metadata, variant, colour, and real PDF parsing', async () => {
  const samplePdf = buildMinimalPdfBuffer([
    'Hyundai Alcazar 2024 Official Brochure',
    'Variants: Executive   Prestige   Platinum   Signature',
    'Exterior Colours: Abyss Black Pearl, Atlas White, Robust Emerald',
  ]);

  const hash1 = computeBufferHash(samplePdf);
  const hash2 = computeBufferHash(samplePdf);
  assert.equal(hash1, hash2);
  assert.equal(hash1.length, 64);

  const parsed = await parseHyundaiBrochurePdf(samplePdf, 'Hyundai_Alcazar_Brochure.pdf');
  assert.equal(parsed.pageCount, 1);
  assert.equal(parsed.vehicleModel, 'Alcazar');
  assert.equal(parsed.modelYear, '2024');
  assert.ok(parsed.variants.includes('Prestige'));
  assert.ok(parsed.variants.includes('Signature'));
  assert.ok(parsed.colours.some((c) => /Abyss Black/i.test(c.colourName)));
  assert.ok(parsed.colours.some((c) => /Atlas White/i.test(c.colourName)));
});

test('detectVehicleModel and detectVariantsInText handle Hyundai models accurately', () => {
  assert.equal(detectVehicleModel('Hyundai_Creta_Brochure.pdf', ''), 'Creta');
  assert.equal(detectVehicleModel('Hyundai_i20_Brochure.pdf', ''), 'i20');
  assert.equal(detectVehicleModel('Hyundai_Aura_Brochure.pdf', ''), 'Aura');
  assert.equal(detectModelYear('Brochure_2025.pdf', 'Copyright 2025 Hyundai'), '2025');

  const variants = detectVariantsInText('Available in Magna, Sportz (O), and Asta (O) trims');
  assert.ok(variants.includes('Magna'));
  assert.ok(variants.includes('Sportz (O)'));
  assert.ok(variants.includes('Asta (O)'));

  const colours = detectColoursInPage('Exterior Colours: Fiery Red and Titan Grey', 4);
  assert.equal(colours.length, 2);
});

test('buildVectorAccessFilter enforces user ownership and shared document access', () => {
  const uid = new mongoose.Types.ObjectId();
  const filter = buildVectorAccessFilter({
    userId: uid,
    vehicleModel: 'Alcazar',
  });

  assert.ok(Array.isArray(filter.$and));
  assert.deepEqual(filter.$and[0], {
    $or: [{ isShared: { $eq: true } }, { userId: { $eq: uid } }],
  });
  assert.deepEqual(filter.$and[1], { vehicleModel: { $eq: 'Alcazar' } });
});

test('analyzeUserQuery classifies comparison, variant comparison, recommendation, and feature queries', () => {
  const comp = analyzeUserQuery('Compare Hyundai Alcazar vs Creta safety and seating');
  assert.equal(comp.intent, 'vehicle_comparison');
  assert.deepEqual(comp.requestedModels, ['Alcazar', 'Creta']);

  const variantComp = analyzeUserQuery('Compare Alcazar Prestige vs Signature variants');
  assert.equal(variantComp.intent, 'variant_comparison');
  assert.deepEqual(variantComp.requestedModels, ['Alcazar']);
  assert.ok(variantComp.requestedVariants.includes('Prestige'));
  assert.ok(variantComp.requestedVariants.includes('Signature'));

  const rec = analyzeUserQuery('Should I buy i20 or Aura for city driving? Please recommend.');
  assert.equal(rec.intent, 'recommendation');
  assert.ok(rec.requestedModels.includes('i20'));
  assert.ok(rec.requestedModels.includes('Aura'));

  const feat = analyzeUserQuery('Explain the ADAS and panoramic sunroof features of Creta');
  assert.equal(feat.intent, 'feature_explanation');
  assert.deepEqual(feat.requestedModels, ['Creta']);
});

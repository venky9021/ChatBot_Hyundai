import test from 'node:test';
import assert from 'node:assert/strict';
import 'dotenv/config';
import request from 'supertest';
import mongoose from 'mongoose';

import { connectDatabase, closeDatabase } from '../config/database.js';
import { createApp } from '../server.js';
import User from '../models/User.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import VehicleAsset from '../models/VehicleAsset.js';

const SHOULD_RUN = process.env.RUN_LIVE_E2E === '1';

test('Live E2E workflow: Atlas Vector Search, Auth, GridFS assets, and Hyundai RAG queries', { skip: !SHOULD_RUN }, async () => {
  await connectDatabase();
  const app = createApp();

  const testEmailA = `e2e_a_${Date.now()}@hyundai-test.local`;
  const testEmailB = `e2e_b_${Date.now()}@hyundai-test.local`;
  let userAId = null;
  let userBId = null;

  try {
    // 1. Health check
    const healthRes = await request(app).get('/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.body.database, 'connected');

    // 2. Atlas Vector Index readiness
    const indexes = await mongoose.connection.db
      .collection('documentChunks')
      .listSearchIndexes(process.env.VECTOR_INDEX_NAME || 'hyundai_vector_index')
      .toArray();
    assert.ok(indexes.length > 0, 'Atlas Vector Search index must exist');
    console.log('Atlas Vector Index:', indexes[0].name, 'status:', indexes[0].status, 'queryable:', indexes[0].queryable);
    assert.equal(indexes[0].queryable, true, 'Atlas Vector Search index must be queryable');

    // 3. Register User A & User B with HTTP-only cookie sessions
    const agentA = request.agent(app);
    const regA = await agentA.post('/api/auth/register').send({
      fullName: 'E2E Advisor A',
      email: testEmailA,
      password: 'Password123!',
    });
    assert.equal(regA.status, 201);
    userAId = regA.body.user._id;

    const meA = await agentA.get('/api/auth/me');
    assert.equal(meA.status, 200);
    assert.equal(meA.body.user.email, testEmailA);

    const agentB = request.agent(app);
    const regB = await agentB.post('/api/auth/register').send({
      fullName: 'E2E Advisor B',
      email: testEmailB,
      password: 'Password123!',
    });
    assert.equal(regB.status, 201);
    userBId = regB.body.user._id;

    // 4. List shared documents (Alcazar, Creta, i20, Aura)
    const docsRes = await agentA.get('/api/documents');
    assert.equal(docsRes.status, 200);
    const readyShared = docsRes.body.documents.filter((d) => d.isShared && d.processingStatus === 'Ready');
    assert.ok(readyShared.length >= 4, `Expected >=4 Ready shared brochures, got ${readyShared.length}`);

    // 5. Preview PDF from GridFS
    const alcazarDoc = readyShared.find((d) => d.vehicleModel === 'Alcazar');
    assert.ok(alcazarDoc, 'Alcazar shared brochure must be Ready');
    const previewRes = await agentA.get(`/api/documents/${alcazarDoc._id}/preview`);
    assert.equal(previewRes.status, 200);
    assert.match(previewRes.headers['content-type'], /application\/pdf/);

    // 6. Stream VehicleAsset image from GridFS
    const sampleImageAsset = await VehicleAsset.findOne({
      documentId: alcazarDoc._id,
      imageFileId: { $ne: null },
    }).lean();
    assert.ok(sampleImageAsset, 'Expected at least 1 extracted VehicleAsset image for Alcazar');
    const assetRes = await agentA.get(`/api/assets/${sampleImageAsset._id}`);
    assert.equal(assetRes.status, 200);
    assert.match(assetRes.headers['content-type'], /image\/png/);

    // 7. Run all 4 assessment RAG queries
    const q1 = await agentA.post('/api/chat').send({
      message: 'Explain the key safety, ADAS, and comfort features of the Hyundai Alcazar.',
    });
    assert.equal(q1.status, 200);
    const convId = q1.body.conversation._id;
    assert.ok(q1.body.assistantMessage.content.length > 50);
    assert.ok(q1.body.assistantMessage.sourceReferences.length > 0, 'Alcazar features must cite sources');
    console.log('Q1 (Alcazar features) citations:', q1.body.assistantMessage.sourceReferences.length);

    // Ensure User B cannot access User A's conversation
    const crossAccess = await agentB.get(`/api/conversations/${convId}/messages`);
    assert.equal(crossAccess.status, 404);

    const q2 = await agentA.post('/api/chat').send({
      conversationId: convId,
      message: 'Compare Hyundai Alcazar vs Hyundai Creta across seating, engines, and safety.',
    });
    assert.equal(q2.status, 200);
    assert.ok(q2.body.assistantMessage.sourceReferences.length > 0);
    console.log(
      'Q2 (Alcazar vs Creta) has comparisonTable:',
      Boolean(q2.body.assistantMessage.structuredResponse?.comparisonTable)
    );

    const q3 = await agentA.post('/api/chat').send({
      conversationId: convId,
      message: 'Compare Hyundai Alcazar Prestige vs Signature variants.',
    });
    assert.equal(q3.status, 200);
    assert.ok(q3.body.assistantMessage.sourceReferences.length > 0);
    console.log(
      'Q3 (Alcazar variants) has comparisonTable:',
      Boolean(q3.body.assistantMessage.structuredResponse?.comparisonTable)
    );

    const q4 = await agentA.post('/api/chat').send({
      conversationId: convId,
      message: 'Should I buy Hyundai i20 or Hyundai Aura for city commuting? Recommend one with colours and specs.',
    });
    assert.equal(q4.status, 200);
    const recs = q4.body.assistantMessage.structuredResponse?.recommendations || [];
    console.log(
      'Q4 (i20 vs Aura) recommendations:',
      recs.map((r) => `${r.vehicleModel} (colours: ${r.availableColours?.length || 0})`)
    );
    assert.ok(recs.length >= 1, 'Expected structured vehicle recommendation');
    assert.ok(recs[0].availableColours.length > 0, 'Expected verified exterior colours attached');

    // 8. Logout
    const logoutRes = await agentA.post('/api/auth/logout');
    assert.equal(logoutRes.status, 200);
    const afterLogout = await agentA.get('/api/auth/me');
    assert.equal(afterLogout.status, 401);
  } finally {
    if (userAId) {
      const convs = await Conversation.find({ userId: userAId }).lean();
      await Message.deleteMany({ conversationId: { $in: convs.map((c) => c._id) } });
      await Conversation.deleteMany({ userId: userAId });
      await User.deleteOne({ _id: userAId });
    }
    if (userBId) {
      await User.deleteOne({ _id: userBId });
    }
    await closeDatabase();
  }
});

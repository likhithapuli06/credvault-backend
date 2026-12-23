import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Admin from '../models/Admin.js';
import Application from '../models/Application.js';
import Certificate from '../models/Certificate.js';
import { createApp } from '../server.js';

let mongoServer;
let httpServer;
let baseUrl;
let adminToken;

const TEST_ADMIN_USERNAME = 'testadmin';
const TEST_ADMIN_PASSWORD = 'TestPassword123!';

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await response.json();
  return { status: response.status, headers: response.headers, body };
}

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDatabase(mongoServer.getUri());

  await Admin.create({
    username: TEST_ADMIN_USERNAME,
    password: TEST_ADMIN_PASSWORD,
  });

  const app = createApp();
  httpServer = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => httpServer.once('listening', resolve));
  const { port } = httpServer.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('CredVault Backend API', () => {
  let firstAppId;
  let secondAppId;
  let issuedCertId;

  it('GET /api/health returns healthy database status', async () => {
    const res = await request('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.database, 'connected');
  });

  it('POST /api/applications validates required fields and rejects invalid input', async () => {
    const res = await request('/api/applications', {
      method: 'POST',
      body: JSON.stringify({ name: 'A', phone: '123', gender: 'Unknown' }),
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.ok(Array.isArray(res.body.errors));
  });

  it('POST /api/applications blocks NoSQL operator injection payloads', async () => {
    const res = await request('/api/applications', {
      method: 'POST',
      body: JSON.stringify({
        name: { $gt: '' },
        phone: '9876543210',
        gender: 'Female',
        city: 'Hyderabad',
        state: 'Telangana',
      }),
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  it('POST /api/applications creates sequential Pending applications (APP-0001, APP-0002)', async () => {
    const res1 = await request('/api/applications', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Aarav Sharma',
        phone: '9876543210',
        gender: 'Male',
        city: 'Bengaluru',
        state: 'Karnataka',
      }),
    });
    assert.equal(res1.status, 201);
    assert.equal(res1.body.success, true);
    assert.equal(res1.body.applicationId, 'APP-0001');
    assert.equal(res1.body.status, 'Pending');
    firstAppId = res1.body.applicationId;

    const res2 = await request('/api/applications', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Diya Nair',
        phone: '9123456789',
        gender: 'female',
        city: 'Kochi',
        state: 'Kerala',
      }),
    });
    assert.equal(res2.status, 201);
    assert.equal(res2.body.applicationId, 'APP-0002');
    assert.equal(res2.body.status, 'Pending');
    secondAppId = res2.body.applicationId;
  });

  it('GET /api/applications/track/:applicationId returns tracking details and 404 when missing', async () => {
    const found = await request(`/api/applications/track/${firstAppId.toLowerCase()}`);
    assert.equal(found.status, 200);
    assert.equal(found.body.applicationId, firstAppId);
    assert.equal(found.body.name, 'Aarav Sharma');
    assert.equal(found.body.status, 'Pending');
    assert.ok(found.body.submittedAt);

    const missing = await request('/api/applications/track/APP-9999');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.success, false);
  });

  it('Protected admin endpoints reject unauthenticated requests with 401', async () => {
    const appsRes = await request('/api/admin/applications');
    assert.equal(appsRes.status, 401);

    const certsRes = await request('/api/admin/certificates');
    assert.equal(certsRes.status, 401);

    const approveRes = await request(`/api/admin/applications/${firstAppId}/approve`, {
      method: 'PATCH',
    });
    assert.equal(approveRes.status, 401);
  });

  it('POST /api/admin/login rejects invalid credentials with 401 and authenticates valid admin', async () => {
    const badRes = await request('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({
        username: TEST_ADMIN_USERNAME,
        password: 'WrongPassword',
      }),
    });
    assert.equal(badRes.status, 401);
    assert.equal(badRes.body.success, false);

    const goodRes = await request('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({
        username: TEST_ADMIN_USERNAME,
        password: TEST_ADMIN_PASSWORD,
      }),
    });
    assert.equal(goodRes.status, 200);
    assert.equal(goodRes.body.success, true);
    assert.ok(goodRes.body.token);
    adminToken = goodRes.body.token;

    // Ensure password hash is never exposed in DB default queries
    const adminDoc = await Admin.findOne({ username: TEST_ADMIN_USERNAME }).lean();
    assert.equal(adminDoc.password, undefined);
  });

  it('GET /api/admin/applications returns all submitted applications', async () => {
    const res = await request('/api/admin/applications', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.count, 2);
  });

  it('PATCH /api/admin/applications/:applicationId/approve approves Pending app and prevents duplicate certificates', async () => {
    const approveRes = await request(`/api/admin/applications/${firstAppId}/approve`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.success, true);
    assert.equal(approveRes.body.application.status, 'Approved');
    assert.equal(approveRes.body.certificate.certificateId, 'CERT-0001');
    assert.equal(approveRes.body.certificate.status, 'Valid');
    issuedCertId = approveRes.body.certificate.certificateId;

    // Second approve attempt must fail and not create a duplicate certificate
    const dupRes = await request(`/api/admin/applications/${firstAppId}/approve`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(dupRes.status, 409);

    const certCount = await Certificate.countDocuments({ applicationId: firstAppId });
    assert.equal(certCount, 1);

    // Approved application cannot be rejected
    const rejectApprovedRes = await request(`/api/admin/applications/${firstAppId}/reject`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ rejectionReason: 'Too late' }),
    });
    assert.equal(rejectApprovedRes.status, 400);
  });

  it('PATCH /api/admin/applications/:applicationId/reject rejects Pending app without creating a certificate', async () => {
    const rejectRes = await request(`/api/admin/applications/${secondAppId}/reject`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ rejectionReason: 'Incomplete verification details' }),
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.application.status, 'Rejected');
    assert.equal(
      rejectRes.body.application.rejectionReason,
      'Incomplete verification details'
    );

    const certForRejected = await Certificate.findOne({ applicationId: secondAppId });
    assert.equal(certForRejected, null);

    // Rejected application cannot be approved later
    const approveRejectedRes = await request(`/api/admin/applications/${secondAppId}/approve`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(approveRejectedRes.status, 400);
  });

  it('GET /api/certificates/verify/:certificateId verifies Valid certificate with applicant details', async () => {
    const res = await request(`/api/certificates/verify/${issuedCertId}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.certificateId, issuedCertId);
    assert.equal(res.body.name, 'Aarav Sharma');
    assert.equal(res.body.phone, '9876543210');
    assert.equal(res.body.status, 'Valid');
    assert.ok(res.body.issuedOn);

    const missing = await request('/api/certificates/verify/CERT-9999');
    assert.equal(missing.status, 404);
  });

  it('GET /api/admin/certificates returns all issued certificates', async () => {
    const res = await request('/api/admin/certificates', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.count, 1);
    assert.equal(res.body.certificates[0].certificateId, issuedCertId);
  });

  it('GET /api/admin/certificates/:certificateId/revoke revokes Valid certificate without modifying application', async () => {
    const revokeRes = await request(`/api/admin/certificates/${issuedCertId}/revoke`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(revokeRes.status, 200);
    assert.equal(revokeRes.body.certificate.status, 'Revoked');

    // Original application record must remain unchanged (Approved)
    const appDoc = await Application.findOne({ applicationId: firstAppId }).lean();
    assert.equal(appDoc.status, 'Approved');

    // Revoking an already Revoked certificate must fail
    const secondRevoke = await request(`/api/admin/certificates/${issuedCertId}/revoke`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(secondRevoke.status, 400);

    // Public verification must show Revoked status
    const verifyRevoked = await request(`/api/certificates/verify/${issuedCertId}`);
    assert.equal(verifyRevoked.status, 200);
    assert.equal(verifyRevoked.body.status, 'Revoked');
  });

  it('CORS allows configured frontend origin and rejects unknown origins', async () => {
    const allowedRes = await request('/api/health', {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(allowedRes.status, 200);
    assert.equal(
      allowedRes.headers.get('access-control-allow-origin'),
      'http://localhost:5173'
    );

    const blockedRes = await request('/api/health', {
      headers: { Origin: 'https://evil-site.example.com' },
    });
    assert.equal(blockedRes.status, 403);
  });
});

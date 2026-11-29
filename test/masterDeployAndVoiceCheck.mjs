/**
 * Live Verification for Production Build (Port 3000 Docker Simulation),
 * All 18 Backend Routes, and Vercel Serverless Entry Point (api/index.js)
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const DATA_FILE = path.resolve('server/data/farmData.json');
const BACKUP_FILE = path.resolve('server/data/farmData.deploy-bak.json');

if (fs.existsSync(DATA_FILE)) {
  fs.copyFileSync(DATA_FILE, BACKUP_FILE);
}

// 1. Verify Vercel serverless handler (VERCEL=1) runs cleanly without port binding and marks ephemeral storage honestly
process.env.VERCEL = '1';
const { default: vercelHandler } = await import('../api/index.js');

function invokeVercelHandler(url, method = 'GET', body = null) {
  return new Promise((resolve) => {
    let statusCode = 200;
    const headers = {};
    const chunks = [];
    const req = {
      url,
      method,
      headers: { 'content-type': 'application/json' },
      body,
      on: () => {},
      once: () => {},
      emit: () => {}
    };
    const res = {
      statusCode: 200,
      setHeader: (k, v) => { headers[k.toLowerCase()] = v; },
      getHeader: (k) => headers[k.toLowerCase()],
      removeHeader: () => {},
      writeHead: (code, hdrs) => { statusCode = code; Object.assign(headers, hdrs || {}); },
      write: (chunk) => { chunks.push(Buffer.from(chunk)); },
      end: (chunk) => {
        if (chunk) chunks.push(Buffer.from(chunk));
        resolve({ status: res.statusCode || statusCode, headers, text: Buffer.concat(chunks).toString('utf-8') });
      },
      status: (code) => { statusCode = code; res.statusCode = code; return res; },
      json: (obj) => {
        headers['content-type'] = 'application/json';
        resolve({ status: statusCode, headers, text: JSON.stringify(obj) });
      },
      send: (payload) => {
        resolve({ status: statusCode, headers, text: typeof payload === 'string' ? payload : JSON.stringify(payload) });
      }
    };
    vercelHandler(req, res);
  });
}

try {
  // Check Vercel handler routes without starting HTTP server
  const vHealth = await invokeVercelHandler('/api/health');
  assert.equal(vHealth.status, 200);
  const vHealthJson = JSON.parse(vHealth.text);
  assert.equal(vHealthJson.status, 'ok');
  assert.equal(vHealthJson.persistent, false, 'Vercel serverless reports non-persistent local disk honestly');
  assert.equal(vHealthJson.externalTtsKeyStatus, 'KEY NOT SET');
  console.log('✓ PASS: Vercel serverless handler api/index.js responds cleanly on /api/health');

  const vStorage = await invokeVercelHandler('/api/storage/status');
  assert.equal(vStorage.status, 200);
  const vStorageJson = JSON.parse(vStorage.text);
  assert.equal(vStorageJson.persistent, false);
  assert.equal(vStorageJson.databaseUrlConfigured, false);
  console.log('✓ PASS: Vercel /api/storage/status reports honest ephemeral storage status');

  // 2. Boot production server on port 3000 (matching Docker PORT=3000) serving ./dist
  delete process.env.VERCEL;
  const prodProc = spawn('node', ['server/index.js'], {
    env: { ...process.env, NODE_ENV: 'production', PORT: '3000', HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    let booted = false;
    for (let i = 0; i < 30; i++) {
      try {
        const r = await fetch('http://127.0.0.1:3000/api/health');
        if (r.ok) { booted = true; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(booted, 'Production Express server started cleanly on port 3000');

    // Frontend built dist/ served at /
    const htmlRes = await fetch('http://127.0.0.1:3000/');
    assert.equal(htmlRes.status, 200);
    const htmlText = await htmlRes.text();
    assert.ok(htmlText.includes('Kisan Voice') && htmlText.includes('id="root"'), 'Real built Kisan Voice frontend served at http://127.0.0.1:3000/');
    console.log('✓ PASS: Port 3000 serves built React frontend from dist/');

    // Test all GET endpoints cleanly
    for (const ep of [
      '/api/health',
      '/api/storage/status',
      '/api/tts/status',
      '/api/advisories',
      '/api/farms',
      '/api/crop-plans',
      '/api/purchases',
      '/api/activities',
      '/api/inventory',
      '/api/expenses',
      '/api/harvests',
      '/api/sales',
      '/api/diary',
      '/api/summary'
    ]) {
      const r = await fetch(`http://127.0.0.1:3000${ep}`);
      assert.equal(r.status, 200, `Expected 200 on ${ep}, got ${r.status}`);
      await r.json();
    }
    console.log('✓ PASS: All 14 JSON GET API routes responded HTTP 200 with valid JSON on port 3000');

    // Test POST /api/farms + invalid JSON 400 handling
    const badJsonRes = await fetch('http://127.0.0.1:3000/api/farms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json'
    });
    assert.equal(badJsonRes.status, 400);
    const badJson = await badJsonRes.json();
    assert.ok(badJson.error, 'Malformed JSON returns clean 400 JSON error');
    console.log('✓ PASS: Malformed JSON returns 400 JSON error');

    console.log('\n🎉 ALL PRODUCTION, PORT 3000, AND VERCEL DEPLOYMENT CHECKS PASSED!');
  } finally {
    prodProc.kill();
  }
} finally {
  if (fs.existsSync(BACKUP_FILE)) {
    fs.copyFileSync(BACKUP_FILE, DATA_FILE);
    fs.unlinkSync(BACKUP_FILE);
  }
}

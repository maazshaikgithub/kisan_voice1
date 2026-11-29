// Live Backend & Sync Operations E2E Verification (Idempotency, Conflict, Weather, Vite Proxy)
import { spawn } from 'child_process';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

async function run() {
  console.log('\n============================================================');
  console.log('🚀 LIVE SERVER, SYNC IDEMPOTENCY, CONFLICT & PROXY E2E TEST');
  console.log('============================================================\n');

  const serverProc = spawn('node', ['server/index.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: '5000' }
  });

  const clientProc = spawn('node', ['node_modules/vite/bin/vite.js'], {
    cwd: process.cwd(),
    env: process.env
  });

  let ready = false;
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const r1 = await fetch('http://127.0.0.1:5000/api/health');
      const r2 = await fetch('http://127.0.0.1:5173/');
      if (r1.ok && r2.ok) {
        ready = true;
        break;
      }
    } catch {}
  }

  assert(ready, 'Both backend (:5000) and Vite frontend (:5173) booted cleanly');

  if (ready) {
    // 1. Proxy health check
    const proxyRes = await fetch('http://127.0.0.1:5173/api/health');
    const proxyJson = await proxyRes.json();
    assert(proxyRes.ok && proxyJson.status === 'ok', 'Vite proxy /api/health -> :5000 succeeded');

    // 2. Sync Purchase via /api/sync/operations with UUID idempotencyKey
    const testId = `e2e-pur-${Date.now()}`;
    const idemKey = `uuid-${Date.now()}-001`;
    const opPayload = {
      operations: [
        {
          id: `sync-${testId}`,
          idempotencyKey: idemKey,
          entityType: 'purchase',
          operation: 'upsert',
          entityId: testId,
          payload: {
            id: testId,
            idempotencyKey: idemKey,
            date: '2026-11-28',
            timestamp: Date.now(),
            crop: 'Chilli',
            itemName: 'Urea',
            category: 'fertilizer',
            quantity: 20,
            unit: 'kg',
            price: 25,
            totalCost: 500,
            version: 2
          }
        }
      ]
    };

    const sync1 = await fetch('http://127.0.0.1:5173/api/sync/operations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opPayload)
    });
    const sync1Json = await sync1.json();
    assert(
      sync1.ok && sync1Json.results?.[0]?.status === 'synced',
      'First queued offline operation synced cleanly with server ACK'
    );

    const expAfterFirst = await (await fetch('http://127.0.0.1:5173/api/expenses')).json();

    // 3. Re-send exact same idempotencyKey -> must return duplicate & NOT double-count expense!
    const sync2 = await fetch('http://127.0.0.1:5173/api/sync/operations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opPayload)
    });
    const sync2Json = await sync2.json();
    assert(
      sync2Json.results?.[0]?.status === 'duplicate',
      'Duplicate resend with same idempotencyKey rejected cleanly by server'
    );

    const expAfterDup = await (await fetch('http://127.0.0.1:5173/api/expenses')).json();
    assert(
      expAfterDup.totalExpenses === expAfterFirst.totalExpenses,
      `Expenses NOT duplicated on retry (stayed ₹${expAfterDup.totalExpenses})`
    );

    // 4. Send older version (version: 1 < server version: 2) with new idempotencyKey -> Conflict Detection!
    const staleOp = {
      operations: [
        {
          id: `sync-stale-${testId}`,
          idempotencyKey: `uuid-${Date.now()}-stale`,
          entityType: 'purchase',
          operation: 'upsert',
          entityId: testId,
          payload: {
            ...opPayload.operations[0].payload,
            quantity: 10,
            totalCost: 250,
            version: 1
          }
        }
      ]
    };

    const syncConflict = await fetch('http://127.0.0.1:5173/api/sync/operations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(staleOp)
    });
    const syncConflictJson = await syncConflict.json();
    assert(
      syncConflictJson.results?.[0]?.status === 'conflict' && syncConflictJson.results?.[0]?.serverRecord?.version === 2,
      'Stale lower-version overwrite flagged as conflict instead of silently overwriting newer data'
    );

    // Cleanup test purchase on server
    await fetch('http://127.0.0.1:5173/api/sync/operations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        operations: [
          {
            id: `sync-del-${testId}`,
            idempotencyKey: `uuid-${Date.now()}-del`,
            entityType: 'purchase',
            operation: 'delete',
            entityId: testId,
            payload: { id: testId }
          }
        ]
      })
    });

    // 5. Real Weather proxy check (returns either live Open-Meteo data OR honest 503 unavailable in offline environment)
    const weatherRes = await fetch('http://127.0.0.1:5173/api/weather?lat=16.3067&lon=80.4365');
    const weatherJson = await weatherRes.json();
    assert(
      (weatherRes.status === 200 && weatherJson.available === true) ||
        (weatherRes.status === 503 && weatherJson.available === false),
      `Weather endpoint responds honestly (status=${weatherRes.status}, available=${weatherJson.available})`
    );
  }

  serverProc.kill();
  clientProc.kill();

  console.log('\n============================================================');
  console.log(`TOTAL PASSED: ${passed}`);
  console.log(`TOTAL FAILED: ${failed}`);
  console.log('============================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

run();

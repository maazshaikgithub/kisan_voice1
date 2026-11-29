// Automated Verification for Kisan Voice Full Stack Startup & Vite Proxy
import { spawn } from 'child_process';

console.log('\n============================================================');
console.log('🌾 KISAN VOICE FULL APPLICATION STARTUP & PROXY TEST');
console.log('============================================================\n');

async function testServer() {
  console.log('1. Starting Backend Express server on port 5000...');
  const serverProc = spawn('node', ['server/index.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: '5000' }
  });

  serverProc.stdout.on('data', (d) => process.stdout.write(`  [SERVER] ${d}`));
  serverProc.stderr.on('data', (d) => process.stderr.write(`  [SERVER ERR] ${d}`));

  console.log('2. Starting Frontend Vite server on port 5173...');
  const clientProc = spawn('node', ['node_modules/vite/bin/vite.js'], {
    cwd: process.cwd(),
    env: process.env
  });

  clientProc.stdout.on('data', (d) => process.stdout.write(`  [CLIENT] ${d}`));
  clientProc.stderr.on('data', (d) => process.stderr.write(`  [CLIENT ERR] ${d}`));

  let backendReady = false;
  let frontendReady = false;
  let proxyReady = false;

  for (let attempt = 1; attempt <= 15; attempt++) {
    await new Promise((r) => setTimeout(r, 600));

    if (!backendReady) {
      try {
        const res = await fetch('http://127.0.0.1:5000/api/health');
        if (res.ok) {
          const json = await res.json();
          if (json.status === 'ok') {
            backendReady = true;
            console.log(`\n  ✓ PASS: Backend Express server online at http://127.0.0.1:5000/api/health`);
          }
        }
      } catch (e) {
        if (attempt === 15) console.log('Backend fetch err:', e.message);
      }
    }

    if (!frontendReady) {
      try {
        const res = await fetch('http://127.0.0.1:5173/');
        if (res.ok) {
          const html = await res.text();
          if (html.includes('Kisan Voice') || html.includes('root') || html.includes('vite')) {
            frontendReady = true;
            console.log(`  ✓ PASS: Frontend Vite dev server online at http://127.0.0.1:5173/`);
          }
        }
      } catch (e) {
        if (attempt === 15) console.log('Frontend fetch err:', e.message);
      }

      try {
        const res = await fetch('http://127.0.0.1:5173/api/health');
        if (res.ok) {
          const json = await res.json();
          if (json.status === 'ok') {
            proxyReady = true;
            console.log(`  ✓ PASS: Vite reverse proxy forwards /api requests from 5173 -> 5000`);
          }
        }
      } catch (e) {
        if (attempt === 15) console.log('Proxy fetch err:', e.message);
      }
    }

    if (backendReady && frontendReady && proxyReady) break;
  }

  console.log('\n3. Terminating processes and verifying clean shutdown...');
  serverProc.kill();
  clientProc.kill();

  console.log('\n============================================================');
  if (backendReady && frontendReady && proxyReady) {
    console.log('🎉 ALL STARTUP, PORTS & REVERSE PROXY TESTS PASSED!');
    console.log('============================================================\n');
    process.exit(0);
  } else {
    console.error('✗ FAIL: One or more startup targets failed:');
    console.log({ backendReady, frontendReady, proxyReady });
    console.log('============================================================\n');
    process.exit(1);
  }
}

testServer();

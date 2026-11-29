// Automated Verification for Single-Command Startup (npm run dev)
import { spawn } from 'child_process';
import http from 'http';

console.log('\n============================================================');
console.log('🚀 TESTING APPLICATION STARTUP & VITE REVERSE PROXY');
console.log('============================================================\n');

function fetchHttp(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        resolve({ statusCode: res.statusCode, body: data });
      });
    }).on('error', (err) => reject(err));
  });
}

async function runTest() {
  console.log('Starting processes via concurrently...');
  const proc = spawn('node', [
    'node_modules/concurrently/dist/bin/index.js',
    '-k',
    '-p', '[{name}]',
    '-n', 'SERVER,CLIENT',
    '-c', 'cyan.bold,green.bold',
    'node server/index.js',
    'node node_modules/vite/bin/vite.js'
  ], {
    cwd: process.cwd(),
    shell: true,
    env: { ...process.env, PORT: '5000' }
  });

  let serverStarted = false;
  let clientStarted = false;

  proc.stdout.on('data', (data) => {
    const text = data.toString();
    process.stdout.write(text);
    if (text.includes('5000')) serverStarted = true;
    if (text.includes('5173')) clientStarted = true;
  });

  proc.stderr.on('data', (data) => {
    process.stderr.write(data.toString());
  });

  // Wait up to 10 seconds for both to boot
  let attempts = 0;
  let backendOk = false;
  let frontendOk = false;
  let proxyOk = false;

  while (attempts < 20) {
    await new Promise((r) => setTimeout(r, 600));
    attempts++;

    if (!backendOk) {
      try {
        const res = await fetchHttp('http://localhost:5000/api/health');
        if (res.statusCode === 200) {
          backendOk = true;
          console.log('\n  ✓ PASS: Backend Express server reachable at http://localhost:5000/api/health');
        }
      } catch (e) {}
    }

    if (!frontendOk) {
      try {
        const res = await fetchHttp('http://localhost:5173/');
        if (res.statusCode === 200) {
          frontendOk = true;
          console.log('  ✓ PASS: Vite frontend client reachable at http://localhost:5173/');
        }
      } catch (e) {}
    }

    if (!proxyOk) {
      try {
        const res = await fetchHttp('http://localhost:5173/api/health');
        if (res.statusCode === 200 && res.body.includes('status')) {
          proxyOk = true;
          console.log('  ✓ PASS: Vite reverse proxy working (http://localhost:5173/api/health -> http://localhost:5000/api/health)');
        }
      } catch (e) {}
    }

    if (backendOk && frontendOk && proxyOk) break;
  }

  console.log('\nStopping both processes cleanly...');
  proc.kill('SIGTERM');

  console.log('\n============================================================');
  if (backendOk && frontendOk && proxyOk) {
    console.log('🎉 ALL STARTUP & PROXY VERIFICATIONS PASSED SUCCESSFULLY!');
    console.log('============================================================\n');
    process.exit(0);
  } else {
    console.error('✗ FAIL: Could not verify all endpoints.');
    console.log('Backend:', backendOk, 'Frontend:', frontendOk, 'Proxy:', proxyOk);
    console.log('============================================================\n');
    process.exit(1);
  }
}

runTest();

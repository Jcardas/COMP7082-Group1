// scripts/cd-smoke-test.mjs
// Continuous Deployment (CD) smoke verification script.
//
// Modes:
//   1. Artifact mode (default):
//      - Verifies client/dist and server/dist production builds exist.
//      - Spawns the compiled server (`node server/dist/index.js`) on a free port
//        with an isolated temporary data store.
//      - Runs live HTTP + Socket.IO smoke checks against the production server.
//   2. Remote URL mode (`--url https://your-api.example.com`):
//      - Runs the same live HTTP + Socket.IO smoke checks against a deployed server.

import { spawn } from 'child_process';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function parseArgs(argv) {
  let remoteUrl = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--url' && argv[i + 1]) {
      remoteUrl = argv[i + 1].replace(/\/+$/, '');
      i++;
    }
  }
  return { remoteUrl };
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`CD smoke assertion failed: ${message}`);
  }
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 5599;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function verifyBuiltArtifacts() {
  const clientIndex = path.join(ROOT_DIR, 'client', 'dist', 'index.html');
  const clientAssetsDir = path.join(ROOT_DIR, 'client', 'dist', 'assets');
  const serverEntry = path.join(ROOT_DIR, 'server', 'dist', 'index.js');

  assert(fs.existsSync(clientIndex), `Missing client build: ${clientIndex}`);
  assert(fs.statSync(clientIndex).size > 100, 'client/dist/index.html is unexpectedly empty');
  assert(fs.existsSync(clientAssetsDir), `Missing client assets directory: ${clientAssetsDir}`);

  const assetFiles = fs.readdirSync(clientAssetsDir);
  assert(
    assetFiles.some((f) => f.endsWith('.js')),
    'No compiled JS bundle found in client/dist/assets'
  );
  assert(
    assetFiles.some((f) => f.endsWith('.css')),
    'No compiled CSS bundle found in client/dist/assets'
  );

  assert(fs.existsSync(serverEntry), `Missing server build: ${serverEntry}`);
  assert(fs.statSync(serverEntry).size > 200, 'server/dist/index.js is unexpectedly empty');

  console.log('✓ Verified compiled client/dist and server/dist production artifacts');
}

async function waitForHealth(baseUrl, timeoutMs = 15000) {
  const start = Date.now();
  let lastErr = null;
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) {
        const body = await res.json();
        if (body && body.status === 'ok') {
          return body;
        }
      }
    } catch (err) {
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(
    `Server failed health check within ${timeoutMs}ms (${lastErr ? lastErr.message : 'non-200'})`
  );
}

async function runLiveSmokeChecks(baseUrl) {
  // 1. Health endpoint
  const health = await waitForHealth(baseUrl);
  assert(health.status === 'ok', `Expected health.status === 'ok', got ${health.status}`);
  assert(health.services && health.services.modrinth === true, 'Expected Modrinth service flag true');
  console.log('✓ GET /api/health passed');

  // 2. Socket.IO Engine.IO polling handshake
  const socketRes = await fetch(`${baseUrl}/socket.io/?EIO=4&transport=polling`);
  assert(socketRes.status === 200, `Expected Socket.IO handshake 200, got ${socketRes.status}`);
  const socketText = await socketRes.text();
  assert(
    socketText.startsWith('0{') && socketText.includes('"sid"'),
    `Unexpected Socket.IO handshake payload: ${socketText.slice(0, 80)}`
  );
  console.log('✓ Socket.IO Engine.IO handshake passed');

  // 3. User sync -> Create modpack -> Add mod -> Dependency analysis -> Export .mrpack -> Delete
  const smokeUserId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const syncRes = await fetch(`${baseUrl}/api/users/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: smokeUserId, username: 'CDSmokeBot' }),
  });
  assert(syncRes.status === 200, `User sync failed with ${syncRes.status}`);

  const createRes = await fetch(`${baseUrl}/api/modpacks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'CD Smoke Pack',
      modLoader: 'fabric',
      minecraftVersion: '1.21.1',
      createdBy: smokeUserId,
      creatorName: 'CDSmokeBot',
    }),
  });
  assert(createRes.status === 201, `Create modpack failed with ${createRes.status}`);
  const pack = await createRes.json();
  assert(pack && pack.id, 'Created modpack missing id');

  try {
    // Add mod with pre-resolved hash metadata so export runs 100% offline/deterministically
    const addModRes = await fetch(`${baseUrl}/api/modpacks/${pack.id}/mods`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': smokeUserId,
      },
      body: JSON.stringify({
        externalModId: 'AANobbMI',
        source: 'modrinth',
        slug: 'sodium',
        name: 'Sodium',
        summary: 'Rendering optimization',
        loaders: ['fabric'],
        gameVersions: ['1.21.1'],
        filename: 'sodium-fabric-0.6.0.jar',
        downloadUrl: 'https://cdn.modrinth.com/data/AANobbMI/versions/smoke/sodium.jar',
        fileSize: 102400,
        hashes: {
          sha1: 'a'.repeat(40),
          sha512: 'b'.repeat(128),
        },
      }),
    });
    assert(addModRes.status === 201, `Add mod failed with ${addModRes.status}`);

    const getRes = await fetch(`${baseUrl}/api/modpacks/${pack.id}?userId=${smokeUserId}`);
    assert(getRes.status === 200, `Fetch modpack failed with ${getRes.status}`);
    const hydratedPack = await getRes.json();
    assert(Array.isArray(hydratedPack.mods) && hydratedPack.mods.length === 1, 'Expected 1 mod in pack');

    const analyzeRes = await fetch(`${baseUrl}/api/analyze-dependencies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mods: hydratedPack.mods,
        targetLoader: 'fabric',
        targetGameVersion: '1.21.1',
      }),
    });
    assert(analyzeRes.status === 200, `Dependency analysis failed with ${analyzeRes.status}`);
    const analysis = await analyzeRes.json();
    assert(analysis.isValid === true, 'Expected clean dependency analysis for single valid mod');

    const exportRes = await fetch(`${baseUrl}/api/modpacks/${pack.id}/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modpack: hydratedPack, format: 'modrinth' }),
    });
    assert(exportRes.status === 200, `Export .mrpack failed with ${exportRes.status}`);
    const zipBytes = new Uint8Array(await exportRes.arrayBuffer());
    assert(
      zipBytes.length > 100 && zipBytes[0] === 0x50 && zipBytes[1] === 0x4b,
      'Exported archive is not a valid ZIP/mrpack binary'
    );
    console.log('✓ Full production API smoke flow (sync -> create -> add -> analyze -> export) passed');
  } finally {
    const delRes = await fetch(`${baseUrl}/api/modpacks/${pack.id}?userId=${smokeUserId}`, {
      method: 'DELETE',
    });
    assert(delRes.status === 204, `Cleanup delete modpack failed with ${delRes.status}`);
  }
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  child.kill('SIGTERM');
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore if already exited
      }
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function main() {
  const { remoteUrl } = parseArgs(process.argv.slice(2));

  if (remoteUrl) {
    console.log(`Running CD smoke verification against remote deployment: ${remoteUrl}`);
    await runLiveSmokeChecks(remoteUrl);
    console.log('✅ Remote CD smoke verification passed');
    return;
  }

  verifyBuiltArtifacts();

  const port = await getFreePort();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcmc-cd-smoke-'));
  const storePath = path.join(tempDir, 'cd-store.json');
  const serverEntry = path.join(ROOT_DIR, 'server', 'dist', 'index.js');

  const logs = [];
  const child = spawn(process.execPath, [serverEntry], {
    cwd: ROOT_DIR,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      CLIENT_URL: 'http://localhost:3000',
      MCMC_STORE_PATH: storePath,
      // Force offline demo mode during deterministic artifact smoke testing
      SUPABASE_URL: '',
      SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      CURSEFORGE_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (chunk) => logs.push(chunk.toString()));
  child.stderr.on('data', (chunk) => logs.push(chunk.toString()));

  try {
    const baseUrl = `http://127.0.0.1:${port}`;
    await runLiveSmokeChecks(baseUrl);
    console.log('✅ Local CD production artifact smoke verification passed');
  } catch (err) {
    console.error('❌ CD smoke verification failed:', err);
    if (logs.length > 0) {
      console.error('--- Compiled Server Output ---\n' + logs.join(''));
    }
    process.exitCode = 1;
  } finally {
    await stopChild(child);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('❌ CD smoke verification crashed:', err);
  process.exit(1);
});

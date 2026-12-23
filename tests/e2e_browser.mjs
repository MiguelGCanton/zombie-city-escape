import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GAME_ROOT = path.resolve(__dirname, '..');
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.ico': 'image/x-icon'
};

function resolveStaticAsset(reqPath) {
  const cleanPath = reqPath.split('?')[0].split('#')[0];
  const rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
  const full = path.resolve(GAME_ROOT, rel);
  if (!full.startsWith(GAME_ROOT)) return null;
  if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) return null;
  const ext = path.extname(full).toLowerCase();
  return {
    contentType: MIME_TYPES[ext] || 'application/octet-stream',
    body: fs.readFileSync(full)
  };
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const asset = resolveStaticAsset(req.url || '/');
      if (!asset) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': asset.contentType, 'Cache-Control': 'no-store' });
      res.end(asset.body);
    });
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function createCdpSession() {
  assert.ok(fs.existsSync(CHROME_PATH), `Google Chrome not found at ${CHROME_PATH}`);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exodo-z-e2e-'));

  let server = null;
  let baseUrl = 'http://127.0.0.1';
  let usePipe = false;

  try {
    const started = await startStaticServer();
    server = started.server;
    baseUrl = started.baseUrl;
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EACCES')) {
      usePipe = true;
    } else {
      throw err;
    }
  }

  const commonArgs = [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-crash-reporter',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1280,820',
    `--user-data-dir=${userDataDir}`
  ];

  let chrome;
  let send;
  let closeTransport;
  const eventListeners = [];

  if (!usePipe) {
    chrome = spawn(CHROME_PATH, [...commonArgs, '--remote-debugging-port=0', 'about:blank'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, HOME: userDataDir }
    });

    try {
      const wsUrl = await new Promise((resolve, reject) => {
        let stderr = '';
        const timer = setTimeout(() => reject(new Error(`Chrome CDP startup timed out:\n${stderr}`)), 12000);
        chrome.stderr.on('data', async (chunk) => {
          stderr += chunk.toString();
          const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
          if (m) {
            clearTimeout(timer);
            try {
              const port = new URL(m[1]).port;
              const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
              const page = pages.find((p) => p.type === 'page') || pages[0];
              resolve(page.webSocketDebuggerUrl);
            } catch (e) {
              reject(e);
            }
          }
        });
      });

      const ws = new WebSocket(wsUrl);
      await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve, { once: true });
        ws.addEventListener('error', reject, { once: true });
      });

      let nextId = 1;
      const pending = new Map();
      ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id && pending.has(msg.id)) {
          const { resolve, reject } = pending.get(msg.id);
          pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        } else if (msg.method) {
          for (const fn of eventListeners) fn(msg);
        }
      });

      send = (method, params = {}) => {
        const id = nextId++;
        ws.send(JSON.stringify({ id, method, params }));
        return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
      };
      closeTransport = async () => {
        try { ws.close(); } catch (_) {}
      };
    } catch (err) {
      const code = err?.code || err?.cause?.code;
      if (code === 'EPERM' || code === 'EACCES') {
        usePipe = true;
        baseUrl = 'http://127.0.0.1';
        try { chrome.kill(); } catch (_) {}
        await new Promise((r) => {
          const t = setTimeout(r, 1500);
          chrome.once('exit', () => { clearTimeout(t); r(); });
        });
        if (server) {
          await new Promise((r) => server.close(r));
          server = null;
        }
      } else {
        throw err;
      }
    }
  }

  if (usePipe) {
    // Fallback for sandboxed environments that deny local TCP socket bind/connect
    chrome = spawn(CHROME_PATH, [...commonArgs, '--remote-debugging-pipe', 'about:blank'], {
      stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'],
      env: { ...process.env, HOME: userDataDir }
    });
    const pipeOut = chrome.stdio[3];
    const pipeIn = chrome.stdio[4];
    let buf = Buffer.alloc(0);
    let nextId = 1;
    const pending = new Map();
    let targetSessionId = null;

    pipeIn.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      let idx;
      while ((idx = buf.indexOf(0)) !== -1) {
        const raw = buf.subarray(0, idx).toString('utf8');
        buf = buf.subarray(idx + 1);
        if (!raw) continue;
        const msg = JSON.parse(raw);
        if (msg.id && pending.has(msg.id)) {
          const { resolve, reject } = pending.get(msg.id);
          pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        } else if (msg.method) {
          for (const fn of eventListeners) fn(msg);
        }
      }
    });

    const rawSend = (method, params = {}, sessionId = undefined) => {
      const id = nextId++;
      const payload = { id, method, params };
      if (sessionId) payload.sessionId = sessionId;
      pipeOut.write(JSON.stringify(payload) + '\0');
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    };

    const targets = await rawSend('Target.getTargets');
    const pageTarget = targets.targetInfos.find((t) => t.type === 'page');
    const attached = await rawSend('Target.attachToTarget', { targetId: pageTarget.targetId, flatten: true });
    targetSessionId = attached.sessionId;

    send = (method, params = {}) => rawSend(method, params, targetSessionId);

    await send('Fetch.enable', { patterns: [{ urlPattern: 'http://127.0.0.1/*' }] });
    eventListeners.push(async (msg) => {
      if (msg.method === 'Fetch.requestPaused') {
        const url = new URL(msg.params.request.url);
        const asset = resolveStaticAsset(url.pathname);
        if (!asset) {
          await send('Fetch.fulfillRequest', {
            requestId: msg.params.requestId,
            responseCode: 404,
            responseHeaders: [{ name: 'Content-Type', value: 'text/plain' }],
            body: Buffer.from('Not found').toString('base64')
          });
        } else {
          await send('Fetch.fulfillRequest', {
            requestId: msg.params.requestId,
            responseCode: 200,
            responseHeaders: [
              { name: 'Content-Type', value: asset.contentType },
              { name: 'Cache-Control', value: 'no-store' }
            ],
            body: asset.body.toString('base64')
          });
        }
      }
    });

    closeTransport = async () => {};
  }

  async function evalJs(expression) {
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(`Browser eval exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }

  async function waitFor(predicateExpr, timeoutMs = 6000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const ok = await evalJs(`Boolean(${predicateExpr})`);
      if (ok) return;
      await new Promise((r) => setTimeout(r, 60));
    }
    throw new Error(`Timed out waiting for: ${predicateExpr}`);
  }

  async function cleanup() {
    await closeTransport();
    try { chrome.kill(); } catch (_) {}
    await new Promise((r) => {
      const t = setTimeout(r, 2000);
      chrome.once('exit', () => { clearTimeout(t); r(); });
    });
    if (server) {
      await new Promise((r) => server.close(r));
    }
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }

  return { baseUrl, send, eventListeners, evalJs, waitFor, cleanup, mode: usePipe ? 'cdp-pipe-fetch' : 'http-cdp-ws' };
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run() {
  const cdp = await createCdpSession();
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  cdp.eventListeners.push((msg) => {
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
      consoleErrors.push(text);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      pageErrors.push(msg.params.exceptionDetails?.text || JSON.stringify(msg.params.exceptionDetails));
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry?.level === 'error') {
      const urlPart = msg.params.entry.url ? ` (${msg.params.entry.url})` : '';
      consoleErrors.push(`${msg.params.entry.text || 'Log error'}${urlPart}`);
    } else if (msg.method === 'Network.responseReceived' && msg.params.response?.status >= 400) {
      failedRequests.push(`${msg.params.response.status} ${msg.params.response.url}`);
    } else if (msg.method === 'Network.loadingFailed') {
      failedRequests.push(`FAILED ${msg.params.errorText || ''} ${msg.params.type || ''}`);
    }
  });

  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');

    await cdp.send('Page.navigate', { url: `${cdp.baseUrl}/index.html` });
    await cdp.waitFor(`window.GameState && window.BaseMaps && window.RunUniques && window.BaseDefense && document.getElementById('btn-start-game')`);
    await sleep(300);

    // Clear any leftover save so Title flow starts cleanly
    await cdp.evalJs(`localStorage.clear(); GameState.clearSave();`);

    // Helper: sample pixels across canvas to verify it renders non-blank content
    const assertCanvasRendered = async (label) => {
      await sleep(180);
      const stats = await cdp.evalJs(`(() => {
        const c = document.getElementById('game-canvas');
        if (!c || c.width !== 1024 || c.height !== 640) return { ok: false, reason: 'bad canvas size' };
        const ctx = c.getContext('2d');
        const data = ctx.getImageData(64, 64, 896, 512).data;
        let nonBlack = 0;
        let sum = 0;
        for (let i = 0; i < data.length; i += 64) {
          const r = data[i], g = data[i + 1], b = data[i + 2];
          sum += r + g + b;
          if (r > 10 || g > 10 || b > 10) nonBlack++;
        }
        return { ok: nonBlack > 50 && sum > 5000, nonBlack, sum };
      })()`);
      assert.ok(stats && stats.ok, `Canvas failed render check at [${label}]: ${JSON.stringify(stats)}`);
    };

    await assertCanvasRendered('title');

    // Helper: open base selection screen from Title and pick a base by ID
    const selectBaseFromTitle = async (baseId) => {
      await cdp.evalJs(`(() => {
        const btn = document.getElementById('btn-start-game');
        if (btn) btn.click();
      })()`);

      await cdp.waitFor(`(() => {
        const text = document.body.innerText || '';
        return text.includes('Bastión de la Montaña') && text.includes('Plaza del Centro') && text.includes('Refinería Tóxica');
      })()`);

      const clicked = await cdp.evalJs(`(() => {
        const direct = document.querySelector('[data-base-id="${baseId}"] button, button[data-base-id="${baseId}"], [data-select-base="${baseId}"], [data-base="${baseId}"]');
        if (direct) { direct.click(); return true; }
        const labelMap = {
          mountain: 'Montaña',
          downtown: 'Plaza del Centro',
          industrial: 'Refinería'
        };
        const targetText = labelMap['${baseId}'];
        const cards = [...document.querySelectorAll('.base-card, .modal-card button, #base-select-modal button, #screen-base-select button, #modal-buttons button')];
        for (const el of cards) {
          if ((el.innerText || '').includes(targetText)) {
            const btn = el.tagName === 'BUTTON' ? el : el.querySelector('button');
            if (btn) { btn.click(); return true; }
            el.click(); return true;
          }
        }
        return false;
      })()`);
      assert.equal(clicked, true, `Could not select base '${baseId}' from Day-1 Base Selection UI`);

      await cdp.waitFor(`GameState.state.mode === 'map' && GameState.state.currentBaseId === '${baseId}'`);
      await assertCanvasRendered(`map:${baseId}`);
    };

    // 1. Test starting in 'industrial' and 'downtown' on Day 1
    await selectBaseFromTitle('industrial');
    assert.equal(await cdp.evalJs(`GameState.state.day`), 1);
    assert.equal(await cdp.evalJs(`GameState.state.vs.sawbladeLevel`), 0);

    // Reload to test starting in 'downtown'
    await cdp.send('Page.navigate', { url: `${cdp.baseUrl}/index.html` });
    await cdp.waitFor(`window.GameState && document.getElementById('btn-start-game')`);
    await selectBaseFromTitle('downtown');
    assert.equal(await cdp.evalJs(`GameState.state.day`), 1);

    // Reload to test full flow starting in 'mountain'
    await cdp.send('Page.navigate', { url: `${cdp.baseUrl}/index.html` });
    await cdp.waitFor(`window.GameState && document.getElementById('btn-start-game')`);
    await selectBaseFromTitle('mountain');

    // 2. Verify Uniques populated & Uniques Modal opens/closes cleanly
    const uniquesCheck = await cdp.evalJs(`(() => {
      const u = GameState.state.uniques;
      return u && Array.isArray(u.activeRelics) && u.activeRelics.length >= 1 && Array.isArray(u.activePerks) && u.activePerks.length >= 1 && Array.isArray(u.eventSchedule) && u.eventSchedule.length === 6;
    })()`);
    assert.equal(uniquesCheck, true, 'state.uniques must be initialized on start');

    // Dismiss any starter uniques toast/modal if open
    await cdp.evalJs(`(() => {
      const mb = document.getElementById('modal-backdrop');
      if (mb && !mb.classList.contains('hidden')) {
        const btn = mb.querySelector('button');
        if (btn) btn.click();
      }
    })()`);

    const openedUniques = await cdp.evalJs(`(() => {
      const btn = document.getElementById('btn-open-uniques')
        || [...document.querySelectorAll('#map-bar button, #hud button')].find(b => /único|reliquia/i.test(b.innerText || ''));
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    if (openedUniques) {
      await cdp.waitFor(`!document.getElementById('modal-backdrop').classList.contains('hidden')`);
      await cdp.evalJs(`document.querySelector('#modal-buttons button')?.click()`);
      await cdp.waitFor(`document.getElementById('modal-backdrop').classList.contains('hidden')`);
    }

    // 3. Verify Base Relocation Modal opens & relocates cleanly
    const openedReloc = await cdp.evalJs(`(() => {
      const btn = document.getElementById('btn-relocate-base')
        || [...document.querySelectorAll('#map-bar button')].find(b => /mudar|reubicar/i.test(b.innerText || ''));
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    assert.equal(openedReloc, true, 'Relocation button must exist in #map-bar');
    await cdp.waitFor(`!document.getElementById('modal-backdrop').classList.contains('hidden')`);

    // Relocate to downtown via modal button (give resources to avoid forced march penalty if needed, or test normal path)
    await cdp.evalJs(`GameState.state.fuel = 10; GameState.state.parts = 10;`);
    const didRelocate = await cdp.evalJs(`(() => {
      const btns = [...document.querySelectorAll('#modal-buttons button')];
      const target = btns.find(b => /Plaza del Centro|downtown/i.test(b.innerText || ''));
      if (target) { target.click(); return true; }
      return false;
    })()`);
    assert.equal(didRelocate, true, 'Relocation modal must offer Plaza del Centro');
    await sleep(120);
    // Close confirmation modal if one opened
    await cdp.evalJs(`(() => {
      const mb = document.getElementById('modal-backdrop');
      if (mb && !mb.classList.contains('hidden')) {
        mb.querySelector('#modal-buttons button')?.click();
      }
    })()`);
    assert.equal(await cdp.evalJs(`GameState.state.currentBaseId`), 'downtown');

    // 4. Verify Maintenance button exists & works cleanly if present
    await cdp.evalJs(`(() => {
      const btn = document.getElementById('btn-maintenance')
        || [...document.querySelectorAll('#map-bar button')].find(b => /mantener|mantenimiento|reforzar/i.test(b.innerText || ''));
      if (btn) btn.click();
      const mb = document.getElementById('modal-backdrop');
      if (mb && !mb.classList.contains('hidden')) {
        const confirmBtn = [...mb.querySelectorAll('#modal-buttons button')].find(b => /reparar|reforzar|mantener/i.test(b.innerText || '')) || mb.querySelector('#modal-buttons button');
        if (confirmBtn) confirmBtn.click();
      }
    })()`);

    // 5. Enter Base Defense -> start Wave 1 -> render -> exit early without skipping day
    await cdp.evalJs(`document.getElementById('btn-base-defense').click()`);
    await cdp.waitFor(`GameState.state.mode === 'baseDefense'`);
    await assertCanvasRendered('baseDefense:prep');

    await cdp.evalJs(`document.getElementById('btn-td-wave').click()`);
    await sleep(450);
    await assertCanvasRendered('baseDefense:wave1');

    // Exit early back to map; day must remain 1
    await cdp.evalJs(`document.getElementById('btn-td-exit').click()`);
    await sleep(100);
    // Confirm retreat modal if one is shown
    await cdp.evalJs(`(() => {
      const mb = document.getElementById('modal-backdrop');
      if (mb && !mb.classList.contains('hidden')) {
        const b = [...mb.querySelectorAll('#modal-buttons button')].find(x => /retirar|mapa|salir|sí/i.test(x.innerText || '')) || mb.querySelector('#modal-buttons button');
        if (b) b.click();
      }
    })()`);
    await cdp.waitFor(`GameState.state.mode === 'map'`);
    assert.equal(await cdp.evalJs(`GameState.state.day`), 1, 'Early BaseDefense exit must not advance day');

    // 6. Test Lane Runner transition (click supermarket on CityMap canvas -> start Lane)
    const supermarketPos = await cdp.evalJs(`(() => {
      const b = GameState.state.buildings.find(x => x.id === 'supermarket');
      return b ? { x: b.x, y: b.y } : null;
    })()`);
    assert.ok(supermarketPos, 'supermarket must exist in state.buildings');

    await cdp.evalJs(`(() => {
      const c = document.getElementById('game-canvas');
      const rect = c.getBoundingClientRect();
      const cx = rect.left + (${supermarketPos.x} / c.width) * rect.width;
      const cy = rect.top + (${supermarketPos.y} / c.height) * rect.height;
      c.dispatchEvent(new MouseEvent('click', { clientX: cx, clientY: cy, bubbles: true }));
    })()`);
    await cdp.waitFor(`!document.getElementById('modal-backdrop').classList.contains('hidden')`);
    await cdp.evalJs(`(() => {
      const btn = [...document.querySelectorAll('#modal-buttons button')].find(b => /Ruta Completa/i.test(b.innerText || ''));
      if (btn) btn.click();
    })()`);
    await cdp.waitFor(`GameState.state.mode === 'lane'`);
    await assertCanvasRendered('lane');

    // 7. Test Isometric Explore transition directly via building modal
    await cdp.evalJs(`(() => {
      const b = GameState.state.buildings.find(x => x.id === 'workshop');
      GameState.state.energy = GameState.state.maxEnergy;
      GameState.state.mode = 'map';
      const c = document.getElementById('game-canvas');
      const rect = c.getBoundingClientRect();
      const cx = rect.left + (b.x / c.width) * rect.width;
      const cy = rect.top + (b.y / c.height) * rect.height;
      c.dispatchEvent(new MouseEvent('click', { clientX: cx, clientY: cy, bubbles: true }));
    })()`);
    await cdp.waitFor(`!document.getElementById('modal-backdrop').classList.contains('hidden')`);
    await cdp.evalJs(`(() => {
      const btn = [...document.querySelectorAll('#modal-buttons button')].find(b => /Infiltración Directa/i.test(b.innerText || ''));
      if (btn) btn.click();
    })()`);
    await cdp.waitFor(`GameState.state.mode === 'explore'`);
    await assertCanvasRendered('explore');

    // Assert zero errors across the entire browser session
    assert.deepEqual(failedRequests, [], `Failed HTTP asset requests detected: ${failedRequests.join(' | ')}`);
    assert.deepEqual(consoleErrors, [], `Browser console.error detected: ${consoleErrors.join(' | ')}`);
    assert.deepEqual(pageErrors, [], `Uncaught browser pageerror detected: ${pageErrors.join(' | ')}`);

    console.log(`E2E_BROWSER_PASS (${cdp.mode}): All 3 Day-1 bases, uniques, relocation, baseDefense, lane, explore verified with 0 errors.`);
  } finally {
    await cdp.cleanup();
  }
}

run().catch((err) => {
  console.error('E2E_BROWSER_FAIL:', err);
  process.exit(1);
});

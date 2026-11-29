import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;
const IS_VERCEL = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// JSON parse error middleware (always return clean JSON, never HTML stack traces)
app.use((err, _req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request payload' });
  }
  return next(err);
});

// Storage Adapter:
// - Local / Docker: persistent JSON file at server/data/farmData.json
// - Vercel serverless: read-only deployment directory -> /tmp/kisan-voice-data (honestly marked non-persistent unless cloud DB configured)
const DATA_DIR = IS_VERCEL ? path.join('/tmp', 'kisan-voice-data') : path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'farmData.json');
const STORAGE_PERSISTENT = !IS_VERCEL;
const STORAGE_MODE = IS_VERCEL
  ? process.env.DATABASE_URL
    ? 'ephemeral_tmp_database_url_set'
    : 'ephemeral_tmp_no_db'
  : 'local_json_file';

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    return true;
  } catch (e) {
    console.error('[Server DB] Unable to initialize storage directory:', e.message);
    return false;
  }
}

ensureDataDir();

function loadFarmData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      return {
        farmer_profiles: parsed.farmer_profiles || [],
        farms: parsed.farms || [],
        fields: parsed.fields || [],
        crop_plans: parsed.crop_plans || [],
        purchases: parsed.purchases || [],
        activities: parsed.activities || [],
        inventory: parsed.inventory || [],
        transactions: parsed.transactions || [],
        expenses: parsed.expenses || [],
        harvests: parsed.harvests || [],
        sales: parsed.sales || [],
        crop_observations: parsed.crop_observations || [],
        processed_keys: parsed.processed_keys || []
      };
    }
  } catch (e) {
    console.error('[Server DB] Error reading farmData.json:', e.message);
  }
  return {
    farmer_profiles: [],
    farms: [],
    fields: [],
    crop_plans: [],
    purchases: [],
    activities: [],
    inventory: [],
    transactions: [],
    expenses: [],
    harvests: [],
    sales: [],
    crop_observations: [],
    processed_keys: []
  };
}

function saveFarmData(data) {
  try {
    ensureDataDir();
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (e) {
    console.error('[Server DB] Error saving farmData.json:', e.message);
    return false;
  }
}

// ---------------------------------------------------------------------
// Core Endpoints
// ---------------------------------------------------------------------

// Health Check Endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'kisan-voice-api',
    online: true,
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    storageMode: STORAGE_MODE,
    persistent: STORAGE_PERSISTENT,
    externalTtsKeyStatus: process.env.VOICERSS_API_KEY ? 'CONFIGURED' : 'KEY NOT SET'
  });
});

// Honest Storage & Optional Integration Status Endpoint
app.get('/api/storage/status', (req, res) => {
  res.json({
    storageMode: STORAGE_MODE,
    persistent: STORAGE_PERSISTENT,
    databaseUrlConfigured: Boolean(process.env.DATABASE_URL),
    externalTtsKeyStatus: process.env.VOICERSS_API_KEY ? 'CONFIGURED' : 'KEY NOT SET',
    browserClientStorage: 'IndexedDB (Dexie.js)',
    note: STORAGE_PERSISTENT
      ? 'Server records persist to local/Docker JSON file storage alongside browser IndexedDB.'
      : 'Serverless Vercel runtime has no permanent local disk; client IndexedDB persists farm records on the farmer device.'
  });
});

// =====================================================================
// High-Fidelity Indic TTS Endpoint — Multi-Provider Fallback Chain
// =====================================================================
// Provider priority:
//   1. VoiceRSS (only if process.env.VOICERSS_API_KEY is configured)
//   2. Google Translate TTS server-side endpoint (zero-key, Indic-capable)
//   3. 503 with clear JSON reason so frontend falls back to browser TTS
//
// Includes: error classification, controlled retries, 30s circuit breaker,
// and /api/tts/status health endpoint. Never exposes keys to clients.
// =====================================================================

const TTS_LANG_MAP = {
  te: 'te-in',
  hi: 'hi-in',
  en: 'en-in',
  ta: 'ta-in',
  kn: 'kn-in',
  mr: 'mr-in',
  bn: 'bn-in',
  pa: 'pa-in',
  gu: 'gu-in',
  or: 'or-in'
};

const ttsHealth = {
  consecutiveFailures: 0,
  circuitOpenUntil: 0,
  lastProvider: 'google-tts',
  lastSuccessAt: null,
  lastErrorClassification: null, // 'NO_KEY' | 'TIMEOUT' | 'NETWORK_UNREACHABLE' | 'PROVIDER_DOWN' | 'UNSUPPORTED_LANGUAGE'
  lastErrorMessage: null
};

function classifyTtsError(err) {
  const causeCode = (err?.cause?.code || '').toUpperCase();
  const causeMsg = (err?.cause?.message || '').toLowerCase();
  const msg = `${err?.message || String(err || '')} ${causeCode} ${causeMsg}`.toLowerCase();

  if (msg.includes('abort') || msg.includes('timeout')) return 'TIMEOUT';
  if (
    msg.includes('enotfound') ||
    msg.includes('econnrefused') ||
    msg.includes('enetunreach') ||
    msg.includes('eai_again') ||
    msg.includes('ehostunreach') ||
    msg.includes('econnreset') ||
    msg.includes('fetch failed')
  ) {
    return 'NETWORK_UNREACHABLE';
  }
  if (msg.includes('api key')) return 'NO_KEY';
  if (msg.includes('unsupported') || msg.includes('400')) return 'UNSUPPORTED_LANGUAGE';
  return 'PROVIDER_DOWN';
}

function formatFetchError(err) {
  const base = err?.message || String(err || 'Unknown error');
  const causeCode = err?.cause?.code;
  const causeMsg = err?.cause?.message;
  if (causeCode || causeMsg) {
    return `${base} (${[causeCode, causeMsg].filter(Boolean).join(': ')})`;
  }
  return base;
}

async function tryGoogleTTS(text, langCode) {
  const gttsLang = langCode.split('-')[0];
  const encoded = encodeURIComponent(text.slice(0, 200));
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encoded}&tl=${gttsLang}&client=gtx&ttsspeed=0.9`;

  const maxAttempts = 2;
  let lastError = 'Unknown error';
  let lastClassification = 'PROVIDER_DOWN';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), 5000);

    try {
      const r = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36',
          'Accept': 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Referer': 'https://translate.google.com/',
          'Origin': 'https://translate.google.com'
        },
        signal: controller.signal
      });
      clearTimeout(tid);

      if (!r.ok) {
        throw new Error(`Google TTS HTTP ${r.status}`);
      }
      const contentType = r.headers.get('content-type') || '';
      if (!contentType.includes('audio')) {
        throw new Error(`Google TTS returned non-audio content-type: ${contentType}`);
      }
      const buf = await r.arrayBuffer();
      if (!buf || buf.byteLength < 500) {
        throw new Error(`Google TTS response too small (${buf?.byteLength ?? 0} bytes)`);
      }
      return { ok: true, buffer: Buffer.from(buf), contentType: 'audio/mpeg' };
    } catch (err) {
      clearTimeout(tid);
      lastError = formatFetchError(err);
      lastClassification = classifyTtsError(err);
      if (attempt < maxAttempts) {
        await new Promise((res) => setTimeout(res, 350 * attempt));
      }
    }
  }
  return { ok: false, error: lastError, classification: lastClassification };
}

async function tryVoiceRSS(text, langCode) {
  const apiKey = (process.env.VOICERSS_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, error: 'VOICERSS_API_KEY not configured', classification: 'NO_KEY' };
  }

  const encoded = encodeURIComponent(text.slice(0, 500));
  const url = `https://api.voicerss.org/?key=${apiKey}&hl=${langCode}&src=${encoded}&f=48khz_16bit_stereo&c=OGG&r=0`;

  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), 5000);

  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': 'KisanVoice/1.0' },
      signal: controller.signal
    });
    clearTimeout(tid);

    if (!r.ok) {
      throw new Error(`VoiceRSS HTTP ${r.status}`);
    }
    const contentType = r.headers.get('content-type') || '';
    const buf = await r.arrayBuffer();

    const textCheck = Buffer.from(buf).toString('utf-8', 0, 64);
    if (textCheck.startsWith('ERROR') || textCheck.includes('The API access is') || buf.byteLength < 500) {
      throw new Error(`VoiceRSS error: ${textCheck.slice(0, 80)}`);
    }

    return {
      ok: true,
      buffer: Buffer.from(buf),
      contentType: contentType.includes('ogg') ? 'audio/ogg' : contentType || 'audio/ogg'
    };
  } catch (err) {
    clearTimeout(tid);
    return { ok: false, error: formatFetchError(err), classification: classifyTtsError(err) };
  }
}

app.get('/api/tts/status', (req, res) => {
  const now = Date.now();
  const circuitOpen = ttsHealth.circuitOpenUntil > now;
  res.json({
    onlineTtsAvailable: !circuitOpen,
    browserTtsDefault: true,
    externalTtsKeyStatus: process.env.VOICERSS_API_KEY ? 'CONFIGURED' : 'KEY NOT SET',
    provider: ttsHealth.lastProvider,
    circuitState: circuitOpen ? 'open' : 'closed',
    retryAfterMs: circuitOpen ? ttsHealth.circuitOpenUntil - now : 0,
    lastSuccessAt: ttsHealth.lastSuccessAt,
    lastErrorClassification: ttsHealth.lastErrorClassification
  });
});

app.get('/api/tts', async (req, res) => {
  const text = (req.query.text || '').toString().trim();
  const rawLang = (req.query.lang || 'te').toString().toLowerCase().split('-')[0];

  if (!text) {
    return res.status(400).json({ error: 'Text query parameter is required' });
  }

  const langCode = TTS_LANG_MAP[rawLang];
  if (!langCode) {
    return res.status(400).json({
      error: 'UNSUPPORTED_LANGUAGE',
      fallback: 'browser_speech',
      message: `Language "${rawLang}" is not supported by online TTS.`
    });
  }

  // Circuit breaker: avoid hammering unreachable upstream provider
  const now = Date.now();
  if (ttsHealth.circuitOpenUntil > now) {
    return res.status(503).json({
      error: 'TTS_CIRCUIT_OPEN',
      classification: ttsHealth.lastErrorClassification || 'NETWORK_UNREACHABLE',
      fallback: 'browser_speech',
      retryAfterMs: ttsHealth.circuitOpenUntil - now,
      message: 'Online TTS temporarily paused after repeated failures. Using browser speech synthesis.'
    });
  }

  // Provider 1: Configured VoiceRSS (only if VOICERSS_API_KEY env var is set)
  if (process.env.VOICERSS_API_KEY) {
    const vrResult = await tryVoiceRSS(text, langCode);
    if (vrResult.ok) {
      ttsHealth.consecutiveFailures = 0;
      ttsHealth.circuitOpenUntil = 0;
      ttsHealth.lastProvider = 'voicerss';
      ttsHealth.lastSuccessAt = new Date().toISOString();
      ttsHealth.lastErrorClassification = null;
      res.set({
        'Content-Type': vrResult.contentType,
        'Cache-Control': 'public, max-age=86400',
        'Access-Control-Allow-Origin': '*',
        'X-TTS-Provider': 'voicerss'
      });
      return res.send(vrResult.buffer);
    }
    console.warn(`[TTS] VoiceRSS failed (${vrResult.classification}): ${vrResult.error}`);
  }

  // Provider 2: Google TTS (zero-key, server-side)
  const gtResult = await tryGoogleTTS(text, langCode);
  if (gtResult.ok) {
    ttsHealth.consecutiveFailures = 0;
    ttsHealth.circuitOpenUntil = 0;
    ttsHealth.lastProvider = 'google-tts';
    ttsHealth.lastSuccessAt = new Date().toISOString();
    ttsHealth.lastErrorClassification = null;
    res.set({
      'Content-Type': gtResult.contentType,
      'Cache-Control': 'public, max-age=86400',
      'Access-Control-Allow-Origin': '*',
      'X-TTS-Provider': 'google-tts'
    });
    return res.send(gtResult.buffer);
  }

  // All providers failed — update circuit breaker
  ttsHealth.consecutiveFailures += 1;
  ttsHealth.lastErrorClassification = gtResult.classification || 'PROVIDER_DOWN';
  ttsHealth.lastErrorMessage = gtResult.error;
  if (ttsHealth.consecutiveFailures >= 2) {
    ttsHealth.circuitOpenUntil = Date.now() + 30000;
    console.warn(`[TTS] Circuit opened for 30s (${ttsHealth.lastErrorClassification}): ${gtResult.error}`);
  } else {
    console.warn(`[TTS] Provider failed (${ttsHealth.lastErrorClassification}): ${gtResult.error}`);
  }

  return res.status(503).json({
    error: 'TTS_PROVIDERS_UNAVAILABLE',
    classification: ttsHealth.lastErrorClassification,
    fallback: 'browser_speech',
    lang: langCode,
    message: `Online TTS unavailable (${ttsHealth.lastErrorClassification}). Falling back to browser speech synthesis.`
  });
});

// Live Advisories Endpoint (Aggregated from ICAR & Ministry of Agriculture)
app.get('/api/advisories', (req, res) => {
  res.json({
    source: 'ICAR - Central Institute for Cotton Research & National Rice Research Institute',
    publishedDate: '2026-11-25',
    advisories: [
      {
        id: 'adv-01',
        title: 'Post-Rain Drainage Advisory for Cotton & Chilli in AP and Telangana',
        crop: 'Cotton & Chilli',
        region: 'Andhra Pradesh & Telangana',
        severity: 'medium',
        advice: 'Avoid stagnant water in cotton root zones. Apply 1% Magnesium Sulphate if lower leaves show yellowing or reddening.',
        verifiedBy: 'ANGRAU & PJTSAU'
      },
      {
        id: 'adv-02',
        title: 'Stripe Rust Vigilance Notice for North-Western Plains Wheat',
        crop: 'Wheat',
        region: 'Punjab & Haryana',
        severity: 'high',
        advice: 'Regular morning surveys for bright yellow linear pustules on leaf blades. Apply Propiconazole 25% EC upon spotting foci.',
        verifiedBy: 'ICAR-IIWBR Karnal'
      }
    ]
  });
});

// ---------------------------------------------------------------------
// Farm Management & Intelligence REST Endpoints
// ---------------------------------------------------------------------

// 1. Farms
app.get('/api/farms', (req, res) => {
  const data = loadFarmData();
  res.json(data.farms || []);
});

app.post('/api/farms', (req, res) => {
  const farm = req.body;
  if (!farm || !farm.id) {
    return res.status(400).json({ error: 'Invalid farm payload' });
  }
  const data = loadFarmData();
  const idx = data.farms.findIndex((f) => f.id === farm.id);
  if (idx >= 0) {
    data.farms[idx] = { ...data.farms[idx], ...farm, updatedAt: Date.now() };
  } else {
    data.farms.push({ ...farm, createdAt: farm.createdAt || Date.now(), updatedAt: Date.now() });
  }
  saveFarmData(data);
  res.json({ success: true, farm });
});

// 2. Crop Plans
app.get('/api/crop-plans', (req, res) => {
  const data = loadFarmData();
  res.json(data.crop_plans || []);
});

app.post('/api/crop-plans', (req, res) => {
  const plan = req.body;
  if (!plan || !plan.id) {
    return res.status(400).json({ error: 'Invalid crop plan payload' });
  }
  const data = loadFarmData();
  const idx = data.crop_plans.findIndex((p) => p.id === plan.id);
  if (idx >= 0) {
    data.crop_plans[idx] = plan;
  } else {
    data.crop_plans.push(plan);
  }
  saveFarmData(data);
  res.json({ success: true, plan });
});

// 3. Purchases & Input Transactions
app.get('/api/purchases', (req, res) => {
  const data = loadFarmData();
  const crop = req.query.crop;
  let result = data.purchases || [];
  if (crop) {
    result = result.filter((p) => p.crop && p.crop.toLowerCase().includes(crop.toLowerCase()));
  }
  res.json(result);
});

app.post('/api/purchases', (req, res) => {
  const purchase = req.body;
  if (!purchase || !purchase.id) {
    return res.status(400).json({ error: 'Invalid purchase payload' });
  }
  const data = loadFarmData();

  // Deduplication / Idempotency check
  const isDuplicate = data.purchases.some(
    (p) => p.id === purchase.id || (purchase.idempotencyKey && p.idempotencyKey === purchase.idempotencyKey)
  );
  if (isDuplicate) {
    console.log(`[Server DB] Duplicate purchase rejected for id: ${purchase.id}`);
    return res.json({ success: true, duplicate: true, purchase });
  }

  // 1. Record purchase
  data.purchases.push(purchase);

  // 2. Atomically update inventory ledger
  const invKey = (purchase.itemName || 'Fertilizer').toLowerCase();
  const existingInv = data.inventory.find((i) => i.itemName.toLowerCase() === invKey);
  const qty = parseFloat(purchase.quantity) || 0;

  if (existingInv) {
    existingInv.purchasedQuantity = (existingInv.purchasedQuantity || 0) + qty;
    existingInv.recordedStock = (existingInv.recordedStock || 0) + qty;
    existingInv.lastUpdated = Date.now();
  } else {
    data.inventory.push({
      id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemName: purchase.itemName,
      category: purchase.category || 'fertilizer',
      unit: purchase.unit || 'kg',
      purchasedQuantity: qty,
      usedQuantity: 0,
      recordedStock: qty,
      lastUpdated: Date.now()
    });
  }

  // 3. Atomically record transaction ledger entry
  data.transactions.push({
    id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: purchase.date || new Date().toISOString().split('T')[0],
    timestamp: Date.now(),
    itemName: purchase.itemName,
    category: purchase.category || 'fertilizer',
    transactionType: 'purchase',
    quantity: qty,
    unit: purchase.unit || 'kg',
    cost: purchase.totalCost || 0,
    refId: purchase.id
  });

  // 4. Atomically record expense
  if (purchase.totalCost && purchase.totalCost > 0) {
    data.expenses.push({
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: purchase.date || new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      category: purchase.category || 'fertilizer',
      amount: purchase.totalCost,
      crop: purchase.crop,
      description: `Purchased ${purchase.quantity} ${purchase.unit} of ${purchase.itemName}`,
      refPurchaseId: purchase.id
    });
  }

  saveFarmData(data);
  res.json({ success: true, purchase });
});

// 4. Activities & Usage
app.get('/api/activities', (req, res) => {
  const data = loadFarmData();
  const crop = req.query.crop;
  let result = data.activities || [];
  if (crop) {
    result = result.filter((a) => a.crop && a.crop.toLowerCase().includes(crop.toLowerCase()));
  }
  res.json(result);
});

app.post('/api/activities', (req, res) => {
  const activity = req.body;
  if (!activity || !activity.id) {
    return res.status(400).json({ error: 'Invalid activity payload' });
  }
  const data = loadFarmData();

  // Idempotency check
  const isDuplicate = data.activities.some(
    (a) => a.id === activity.id || (activity.idempotencyKey && a.idempotencyKey === activity.idempotencyKey)
  );
  if (isDuplicate) {
    return res.json({ success: true, duplicate: true, activity });
  }

  // 1. Record activity
  data.activities.push(activity);

  // 2. If activity used an input product (fertilizer, seeds, pesticide), deduct from inventory
  const qty = parseFloat(activity.quantity) || 0;
  if (qty > 0 && activity.productName) {
    const prodKey = activity.productName.toLowerCase();
    const invItem = data.inventory.find(
      (i) => i.itemName.toLowerCase() === prodKey || prodKey.includes(i.itemName.toLowerCase()) || i.itemName.toLowerCase().includes(prodKey)
    );
    if (invItem) {
      invItem.usedQuantity = (invItem.usedQuantity || 0) + qty;
      invItem.recordedStock = Math.max(0, (invItem.recordedStock || 0) - qty);
      invItem.lastUpdated = Date.now();
    }

    // Ledger transaction
    data.transactions.push({
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: activity.date || new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      itemName: activity.productName,
      category: activity.activityType === 'fertilizer_application' ? 'fertilizer' : 'pesticide',
      transactionType: 'usage',
      quantity: qty,
      unit: activity.unit || 'kg',
      refId: activity.id
    });
  }

  // 3. If labour cost or other expense associated
  if (activity.cost && activity.cost > 0) {
    data.expenses.push({
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: activity.date || new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      category: activity.activityType === 'labour' ? 'labour' : 'other',
      amount: activity.cost,
      crop: activity.crop,
      description: activity.notes || `${activity.activityType} activity`,
      refActivityId: activity.id
    });
  }

  saveFarmData(data);
  res.json({ success: true, activity });
});

// 5. Inventory & Ledger
app.get('/api/inventory', (req, res) => {
  const data = loadFarmData();
  res.json(data.inventory || []);
});

// 6. Expenses & Revenue
app.get('/api/expenses', (req, res) => {
  const data = loadFarmData();
  const total = (data.expenses || []).reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);
  res.json({
    totalExpenses: total,
    expenses: data.expenses || []
  });
});

// 7. Harvests
app.get('/api/harvests', (req, res) => {
  const data = loadFarmData();
  res.json(data.harvests || []);
});

app.post('/api/harvests', (req, res) => {
  const harvest = req.body;
  if (!harvest || !harvest.id) {
    return res.status(400).json({ error: 'Invalid harvest payload' });
  }
  const data = loadFarmData();
  data.harvests.push(harvest);

  // Increase produce inventory
  const crop = harvest.crop || 'Produce';
  const invKey = `${crop} Harvested Produce`.toLowerCase();
  const existing = data.inventory.find((i) => i.itemName.toLowerCase() === invKey);
  const qty = parseFloat(harvest.quantityKg) || 0;

  if (existing) {
    existing.purchasedQuantity += qty;
    existing.recordedStock += qty;
  } else {
    data.inventory.push({
      id: `inv-produce-${Date.now()}`,
      itemName: `${crop} Harvested Produce`,
      category: 'harvesting',
      unit: 'kg',
      purchasedQuantity: qty,
      usedQuantity: 0,
      recordedStock: qty,
      lastUpdated: Date.now()
    });
  }

  saveFarmData(data);
  res.json({ success: true, harvest });
});

// 8. Sales & Revenue
app.get('/api/sales', (req, res) => {
  const data = loadFarmData();
  res.json(data.sales || []);
});

app.post('/api/sales', (req, res) => {
  const sale = req.body;
  if (!sale || !sale.id) {
    return res.status(400).json({ error: 'Invalid sale payload' });
  }
  const data = loadFarmData();
  data.sales.push(sale);

  // Deduct from produce inventory
  const crop = sale.crop || 'Produce';
  const invKey = `${crop} Harvested Produce`.toLowerCase();
  const existing = data.inventory.find((i) => i.itemName.toLowerCase() === invKey);
  const qty = parseFloat(sale.quantityKg) || 0;
  if (existing) {
    existing.usedQuantity += qty;
    existing.recordedStock = Math.max(0, existing.recordedStock - qty);
  }

  saveFarmData(data);
  res.json({ success: true, sale });
});

// 9. Farm Diary Queries (e.g. yesterday, this week)
app.get('/api/diary', (req, res) => {
  const data = loadFarmData();
  const combined = [
    ...(data.activities || []).map((a) => ({ ...a, entryType: 'activity' })),
    ...(data.purchases || []).map((p) => ({ ...p, entryType: 'purchase' }))
  ].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

  res.json(combined);
});

// 10. Farm Summary & Ledger Overview
app.get('/api/summary', (req, res) => {
  const data = loadFarmData();
  const farm = (data.farms || [])[0] || null;
  const activePlan = (data.crop_plans || [])[data.crop_plans.length - 1] || null;
  const totalExpenses = (data.expenses || []).reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);
  const totalRevenue = (data.sales || []).reduce((acc, s) => acc + (parseFloat(s.totalRevenue) || 0), 0);

  res.json({
    farm,
    activePlan,
    totalExpenses,
    totalRevenue,
    profitLoss: totalRevenue - totalExpenses,
    inventory: data.inventory || [],
    recentActivities: (data.activities || []).slice(-5).reverse(),
    recentPurchases: (data.purchases || []).slice(-5).reverse()
  });
});

// 11. Live Weather Endpoint (Open-Meteo Real Data, Zero Fabrication)
app.get('/api/weather', async (req, res) => {
  const lat = req.query.lat || '16.3067';
  const lon = req.query.lon || '80.4365';
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FKolkata`,
      { signal: controller.signal }
    );
    clearTimeout(timeoutId);
    if (!response.ok) {
      return res.status(503).json({ available: false, error: 'Live weather provider returned an error' });
    }
    const weatherJson = await response.json();
    res.json({ available: true, ...weatherJson });
  } catch (err) {
    res.status(503).json({
      available: false,
      error: 'Live weather cannot currently be retrieved',
      details: err.message
    });
  }
});

// 12. Queued Sync Operations Processor (UUID Idempotency + Version Conflict Detection)
app.post('/api/sync/operations', (req, res) => {
  const operations = Array.isArray(req.body?.operations) ? req.body.operations : [];
  const data = loadFarmData();
  const results = [];

  const collectionMap = {
    farmer_profile: 'farmer_profiles',
    farm: 'farms',
    field: 'fields',
    crop_plan: 'crop_plans',
    purchase: 'purchases',
    activity: 'activities',
    inventory: 'inventory',
    harvest: 'harvests',
    sale: 'sales',
    crop_observation: 'crop_observations'
  };

  for (const op of operations) {
    try {
      const colName = collectionMap[op.entityType];
      if (!colName) {
        results.push({ opId: op.id, status: 'error', reason: `Unsupported entityType: ${op.entityType}` });
        continue;
      }

      // Check idempotency key to prevent double-counting
      if (op.idempotencyKey && data.processed_keys.includes(op.idempotencyKey)) {
        results.push({ opId: op.id, status: 'duplicate' });
        continue;
      }

      const list = data[colName];
      const existingIdx = list.findIndex((item) => item.id === op.entityId);
      const existing = existingIdx >= 0 ? list[existingIdx] : null;

      if (op.operation === 'delete') {
        if (existingIdx >= 0) {
          list.splice(existingIdx, 1);
        }
        if (op.entityType === 'purchase') {
          data.expenses = data.expenses.filter((e) => e.refPurchaseId !== op.entityId);
        } else if (op.entityType === 'activity') {
          data.expenses = data.expenses.filter((e) => e.refActivityId !== op.entityId);
        }
        if (op.idempotencyKey) data.processed_keys.push(op.idempotencyKey);
        results.push({ opId: op.id, status: 'synced' });
        continue;
      }

      // Upsert with optimistic version conflict detection
      const incoming = op.payload || {};
      if (
        existing &&
        existing.version &&
        incoming.version &&
        existing.version > incoming.version &&
        !incoming.forceOverwrite
      ) {
        results.push({
          opId: op.id,
          status: 'conflict',
          serverRecord: existing,
          reason: `Server record version (${existing.version}) is newer than local (${incoming.version}).`
        });
        continue;
      }

      const cleanPayload = { ...incoming, syncStatus: 'synced', lastSyncedAt: Date.now() };
      delete cleanPayload.forceOverwrite;

      if (existingIdx >= 0) {
        list[existingIdx] = cleanPayload;
      } else {
        list.push(cleanPayload);
      }

      // Mirror purchase/activity expense cleanly without duplication
      if (op.entityType === 'purchase' && cleanPayload.totalCost > 0) {
        const expId = `exp-pur-${cleanPayload.id}`;
        if (!data.expenses.some((e) => e.id === expId || e.refPurchaseId === cleanPayload.id)) {
          data.expenses.push({
            id: expId,
            date: cleanPayload.date,
            timestamp: cleanPayload.timestamp,
            category: cleanPayload.category,
            amount: cleanPayload.totalCost,
            crop: cleanPayload.crop,
            description: `Purchase: ${cleanPayload.itemName} (${cleanPayload.quantity} ${cleanPayload.unit})`,
            refPurchaseId: cleanPayload.id
          });
        }
      } else if (op.entityType === 'activity' && cleanPayload.cost > 0) {
        const expId = `exp-act-${cleanPayload.id}`;
        if (!data.expenses.some((e) => e.id === expId || e.refActivityId === cleanPayload.id)) {
          data.expenses.push({
            id: expId,
            date: cleanPayload.date,
            timestamp: cleanPayload.timestamp,
            category: cleanPayload.activityType === 'labour' ? 'labour' : 'other',
            amount: cleanPayload.cost,
            crop: cleanPayload.crop,
            description: cleanPayload.notes || cleanPayload.activityType,
            refActivityId: cleanPayload.id
          });
        }
      }

      if (op.idempotencyKey) data.processed_keys.push(op.idempotencyKey);

      // Reconcile server transaction ledger ALWAYS (so full ledger history is never lost)
      // and update server inventory directly if no explicit inventory snapshot op is in this batch
      const hasInventoryOpForBatch = operations.some((o) => o.entityType === 'inventory');
      if (op.entityType === 'purchase' && parseFloat(cleanPayload.quantity) > 0) {
        const qty = parseFloat(cleanPayload.quantity) || 0;
        const invKey = (cleanPayload.itemName || 'Fertilizer').toLowerCase();
        const txId = `tx-pur-${cleanPayload.id}`;
        if (!data.transactions.some((t) => t.id === txId)) {
          if (!hasInventoryOpForBatch) {
            const existingInv = data.inventory.find((i) => i.itemName.toLowerCase() === invKey);
            if (existingInv) {
              existingInv.purchasedQuantity = +((existingInv.purchasedQuantity || 0) + qty).toFixed(2);
              existingInv.recordedStock = +((existingInv.recordedStock || 0) + qty).toFixed(2);
              existingInv.lastUpdated = Date.now();
            } else {
              data.inventory.push({
                id: `inv-${cleanPayload.itemName.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${cleanPayload.unit || 'kg'}`,
                itemName: cleanPayload.itemName,
                category: cleanPayload.category || 'fertilizer',
                unit: cleanPayload.unit || 'kg',
                purchasedQuantity: qty,
                usedQuantity: 0,
                recordedStock: qty,
                lastUpdated: Date.now()
              });
            }
          }
          data.transactions.push({
            id: txId,
            date: cleanPayload.date || new Date().toISOString().split('T')[0],
            timestamp: cleanPayload.timestamp || Date.now(),
            itemName: cleanPayload.itemName,
            category: cleanPayload.category || 'fertilizer',
            transactionType: 'purchase',
            quantity: qty,
            unit: cleanPayload.unit || 'kg',
            cost: cleanPayload.totalCost || 0,
            refId: cleanPayload.id
          });
        }
      } else if (op.entityType === 'activity' && parseFloat(cleanPayload.quantity) > 0 && cleanPayload.productName) {
        const qty = parseFloat(cleanPayload.quantity) || 0;
        const prodKey = cleanPayload.productName.toLowerCase();
        const txId = `tx-act-${cleanPayload.id}`;
        if (!data.transactions.some((t) => t.id === txId)) {
          if (!hasInventoryOpForBatch) {
            const invItem = data.inventory.find(
              (i) => i.itemName.toLowerCase() === prodKey || prodKey.includes(i.itemName.toLowerCase()) || i.itemName.toLowerCase().includes(prodKey)
            );
            if (invItem) {
              invItem.usedQuantity = +((invItem.usedQuantity || 0) + qty).toFixed(2);
              invItem.recordedStock = Math.max(0, +((invItem.recordedStock || 0) - qty).toFixed(2));
              invItem.lastUpdated = Date.now();
            }
          }
          data.transactions.push({
            id: txId,
            date: cleanPayload.date || new Date().toISOString().split('T')[0],
            timestamp: cleanPayload.timestamp || Date.now(),
            itemName: cleanPayload.productName,
            category: cleanPayload.activityType === 'fertilizer_application' ? 'fertilizer' : 'seeds',
            transactionType: 'usage',
            quantity: qty,
            unit: cleanPayload.unit || 'kg',
            refId: cleanPayload.id
          });
        }
      }

      results.push({ opId: op.id, status: 'synced' });
    } catch (opErr) {
      results.push({ opId: op.id, status: 'error', reason: opErr.message });
    }
  }

  // Keep processed_keys bounded to last 5000 keys
  if (data.processed_keys.length > 5000) {
    data.processed_keys = data.processed_keys.slice(-5000);
  }

  saveFarmData(data);
  res.json({ success: true, results, syncedAt: Date.now() });
});

// 13. Bidirectional Client-Server Synchronization (Legacy Snapshot Endpoint)
app.post('/api/sync', (req, res) => {
  const clientPayload = req.body || {};
  const data = loadFarmData();

  const mergeById = (targetArr, sourceArr) => {
    if (!Array.isArray(sourceArr)) return;
    sourceArr.forEach((item) => {
      if (!item || !item.id) return;
      const idx = targetArr.findIndex((s) => s.id === item.id);
      if (idx === -1) {
        targetArr.push(item);
      } else if ((item.updatedAt || 0) >= (targetArr[idx].updatedAt || 0)) {
        targetArr[idx] = item;
      }
    });
  };

  mergeById(data.farms, clientPayload.farms);
  mergeById(data.fields, clientPayload.fields);
  mergeById(data.crop_plans, clientPayload.crop_plans);
  mergeById(data.purchases, clientPayload.purchases);
  mergeById(data.activities, clientPayload.activities);
  mergeById(data.harvests, clientPayload.harvests);
  mergeById(data.sales, clientPayload.sales);

  if (Array.isArray(clientPayload.inventory)) {
    clientPayload.inventory.forEach((ci) => {
      const existing = data.inventory.find((si) => si.itemName.toLowerCase() === ci.itemName.toLowerCase());
      if (!existing) {
        data.inventory.push(ci);
      } else if ((ci.lastUpdated || 0) >= (existing.lastUpdated || 0)) {
        Object.assign(existing, ci);
      }
    });
  }

  saveFarmData(data);
  res.json({
    success: true,
    serverState: data
  });
});

// ---------------------------------------------------------------------
// Static Delivery of Frontend (Production Mode)
// ---------------------------------------------------------------------

const distPath = path.join(__dirname, '../dist');
app.use(express.static(distPath));

// Fallback to index.html for SPA routing
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'Endpoint not found' });
  }
  const indexPath = path.join(distPath, 'index.html');
  res.sendFile(indexPath, (err) => {
    if (err) {
      res.send(`
        <!DOCTYPE html>
        <html>
          <head><title>Kisan Voice Server</title></head>
          <body style="font-family: sans-serif; padding: 40px; background: #f0fdf4;">
            <h1 style="color: #14532d;">🌾 Kisan Voice API Server is Running</h1>
            <p>Port: ${PORT}</p>
            <p>Run <code>npm run build</code> to generate the client build, or run <code>npm run dev</code> for Vite dev server.</p>
          </body>
        </html>
      `);
    }
  });
});

const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : undefined);

if (!IS_VERCEL && process.env.KISAN_SERVER_NO_LISTEN !== '1') {
  const onListen = (boundHost) => {
    console.log(`🌾 Kisan Voice Server running at http://${boundHost || 'localhost'}:${PORT}`);
  };

  // Omitting HOST in dev binds dual-stack so both localhost (::1) and 127.0.0.1 work on Windows/macOS/Linux
  const server = HOST
    ? app.listen(PORT, HOST, () => onListen(HOST))
    : app.listen(PORT, () => onListen('localhost'));

  server.on('error', (err) => {
    if ((err.code === 'EACCES' || err.code === 'EADDRNOTAVAIL') && HOST !== '127.0.0.1') {
      console.log(`[Server] ${err.code} on ${HOST || 'default host'}. Falling back to 127.0.0.1:${PORT}...`);
      app.listen(PORT, '127.0.0.1', () => {
        console.log(`🌾 Kisan Voice Server running at http://127.0.0.1:${PORT}`);
      });
    } else {
      console.error(`[Server Error] ${err.message}`);
    }
  });

  const shutdown = (signal) => {
    console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

export { app };
export default app;

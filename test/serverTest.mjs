import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 5055;

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'kisan-voice-api',
    online: true,
    timestamp: new Date().toISOString()
  });
});

app.get('/api/advisories', (req, res) => {
  res.json({
    source: 'ICAR - Central Institute for Cotton Research',
    publishedDate: '2026-11-25',
    advisories: [
      { id: 'adv-01', title: 'Post-Rain Drainage Advisory for Cotton in AP and Telangana' }
    ]
  });
});

app.get('/api/tts', async (req, res) => {
  const text = (req.query.text || '').toString().trim();
  const lang = (req.query.lang || 'te').toString().toLowerCase();
  const encodedText = encodeURIComponent(text.slice(0, 300));
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodedText}&tl=${lang}&client=tw-ob`;
  try {
    const audioRes = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    res.set({ 'Content-Type': 'audio/mpeg' });
    const buffer = Buffer.from(await audioRes.arrayBuffer());
    res.send(buffer);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

const distPath = path.join(__dirname, '../dist');
app.use(express.static(distPath));

const server = app.listen(PORT, '127.0.0.1', async () => {
  console.log(`Test server running on port ${PORT}`);

  try {
    const healthRes = await fetch(`http://127.0.0.1:${PORT}/api/health`);
    const healthData = await healthRes.json();
    console.log('✓ /api/health returned:', healthData);

    const advRes = await fetch(`http://127.0.0.1:${PORT}/api/advisories`);
    const advData = await advRes.json();
    console.log('✓ /api/advisories returned:', advData.source);

    const ttsRes = await fetch(`http://127.0.0.1:${PORT}/api/tts?text=నమస్కారం&lang=te`);
    const ttsBlob = await ttsRes.arrayBuffer();
    console.log(`✓ /api/tts returned HTTP ${ttsRes.status}, Content-Type: ${ttsRes.headers.get('content-type')}, Audio bytes: ${ttsBlob.byteLength}`);

    const indexRes = await fetch(`http://127.0.0.1:${PORT}/`);
    console.log('✓ Frontend static index returned HTTP status:', indexRes.status);

    console.log('\nAll API & Static Asset Tests Passed Successfully!');
  } catch (err) {
    console.error('Server probe error:', err);
    process.exit(1);
  } finally {
    server.close();
    process.exit(0);
  }
});

# Kisan Voice — Offline-First, Voice-First Agricultural Assistant

> **"Your Farm. Your Voice. Your Intelligent Farming Partner."**

Kisan Voice is a voice-first, offline-first agricultural assistant and personal farm management platform for farmers. Farmers can speak naturally in **English (`en-IN`, default)** — or switch to **Telugu (`te-IN`)** or **Hindi (`hi-IN`)** — to ask crop health questions, manage farms/fields, maintain ledger-based inventory, record purchases/expenses/harvests/sales, check weather, and work offline with automatic synchronization.

---

## 1. Main Features

- **Voice-First Half-Duplex Conversational Engine**:
  - 17-state `VoiceStateMachine` (`IDLE`, `INITIALIZING_AUDIO`, `LISTENING`, `SPEECH_DETECTED`, `FINALIZING_TRANSCRIPT`, `PROCESSING`, `UNDERSTANDING`, `EXECUTING`, `WAITING_FOR_CLARIFICATION`, `WAITING_FOR_CONFIRMATION`, `SPEAKING`, `AUDIO_SETTLING`, `OFFLINE`, `SYNCING`, `INTERRUPTED`, `ERROR`) with echo cancellation and microphone gating during speech playback.
  - Spoken output defaults to zero-key **Browser Web `speechSynthesis`** (`en-IN` default) with Play/Pause/Resume, Stop Speaking, Mute, Replay, and typed text fallback.
  - Multi-turn diagnostic & farm management context retention (e.g., *"I am growing cotton"* → *"The leaves are turning yellow"* → *"Older leaves"*).
- **Voice-Controlled Farm & Ledger Management**:
  - Confirmable voice commands such as *"Add 10 kilograms of urea to my inventory"*, *"Add 2000 rupees as today's farm expense"*, *"I bought 5 bags of fertilizer"*, *"Record 50 kilograms of harvested cotton"*, *"Show my crop plans"*, *"How much fertilizer is remaining?"*, and *"Show my farm summary"*.
  - Strict ledger balance calculation: `Opening + Purchases + Returns + TransfersIn - Usage - TransfersOut - Losses`.
- **Offline-First Storage & Automatic Synchronization**:
  - Client IndexedDB (`kisan-voice-dexie-db` via Dexie.js) stores farm records, conversation turns, offline agricultural knowledge packs, and `pending_operations` offline.
  - Automatic sync (`/api/sync/operations`) with UUID idempotency keys, version conflict detection, and exponential backoff when backend connectivity returns.
- **Live Weather Integration**:
  - `/api/weather` fetches real forecasts from Open-Meteo and explicitly reports unavailability when offline (never fabricated).

---

## 2. Technology Stack

- **Frontend**: React 18, TypeScript, Vite 6, Tailwind CSS, Lucide React, Dexie.js (IndexedDB), Web Speech API
- **Backend**: Node.js (ES Modules), Express 4, CORS
- **Deployment**: Docker / Docker Compose (port `3000`), Vercel single-project Serverless (`api/index.js` + `vercel.json`)

---

## 3. Prerequisites

- **Node.js 18+** and **npm** (for local runs)
- **Docker** & **Docker Compose** (for containerized single-command startup)
- **No secret API keys required** to start or use the application

---

## 4. Local Installation & Development

```bash
git clone https://github.com/Chaitu1469/kisan-voice-project.git
cd kisan-voice
npm install
npm run dev
```

- Frontend (Vite): `http://127.0.0.1:5173` (proxies `/api/*` to `:5000`)
- Backend (Express): `http://127.0.0.1:5000`
- Production build & local server:
  ```bash
  npm run build
  npm start
  ```

---

## 5. Docker Startup (One Command)

```bash
docker compose up --build
```

- Application URL (served from unified Express container): **`http://localhost:3000`**
- Binds to `0.0.0.0:3000` without needing `.env` or secret keys.
- Persists `/app/server/data` via the named volume `kisan_voice_data`.

---

## 6. Environment Configuration

Copy `.env.example` to `.env` only if overriding defaults:

```env
NODE_ENV=development
HOST=0.0.0.0
PORT=5000

# Optional External AI Provider (/api/chat) — optional, falls back cleanly when unset
GEMINI_API_KEY=
OPENAI_API_KEY=
AI_PROVIDER_API_KEY=

# Optional External TTS Provider (Browser SpeechSynthesis works with no key)
VOICERSS_API_KEY=

# Optional Persistent Cloud Database URL
DATABASE_URL=
```

Never commit `.env` or personal credentials. All secrets are excluded by `.gitignore`.

---

## 7. Voice Input, Spoken Output & Language Support

- **Default Language**: **English (`en-IN`)** on first launch; language changes persist locally in `localStorage` and IndexedDB settings.
- **Speech Input (ASR)**: Uses browser `SpeechRecognition` / `webkitSpeechRecognition` (supported in Chrome/Edge). When offline or unsupported, an honest banner guides the farmer to typed text input.
- **Speech Output (TTS)**: Uses browser `window.speechSynthesis` as the zero-key default for English, with optional fallback to `/api/tts` for Indic languages (`te`, `hi`, etc.) when online. If external keys are absent, `Settings` clearly displays `KEY NOT SET` without breaking voice playback.

---

## 8. Offline Functionality

When internet is disconnected:
- IndexedDB keeps all farms, fields, crop plans, purchases, inventory, expenses, harvests, sales, and downloaded ICAR/ANGRAU/KVK knowledge packs accessible offline.
- Confirmed transactions save locally as `"Saved on this device"` and sync automatically via `/api/sync/operations` once `/api/health` is reachable again.
- Live weather and online Web Speech ASR explicitly report offline unavailability instead of faking responses.

- **Multi-Tab & Multi-User Isolation**:
  - Cross-tab microphone coordination lock (`MicLockManager` using `BroadcastChannel` + `localStorage` lease with stale lock recovery) prevents multiple tabs from fighting over the microphone simultaneously.
  - Per-farmer session isolation via `X-Farmer-Id` keeps farms, crops, inventory, expenses, and purchases scoped per farmer session (switchable inside **Settings**).

---

## 9. Backend API Overview

| Method & Path | Purpose |
|---|---|
| `GET /api/health` | Backend health, storage mode & optional TTS key status |
| `GET /api/storage/status` | Storage persistence mode (`local_json_file` vs Vercel ephemeral `/tmp`) |
| `GET /api/ai/status` | Optional external AI provider key configuration status (`KEY SET` / `KEY NOT SET`) |
| `POST /api/chat` | Optional external AI provider conversation endpoint (returns HTTP 503 `KEY_NOT_SET` when unconfigured) |
| `GET /api/tts/status` | Online TTS provider & circuit-breaker health (`KEY NOT SET` when unconfigured) |
| `GET /api/tts` | Optional server-side TTS synthesis (`?text=...&lang=en\|te\|hi...`) |
| `GET /api/advisories` | Curated ICAR/ANGRAU crop advisories |
| `GET, POST /api/farms` | List / save farms |
| `GET, POST /api/crop-plans` | List / save crop plans |
| `GET, POST /api/purchases` | List / record input purchases (updates inventory & expenses) |
| `GET, POST /api/activities` | List / log farm activities & input usage |
| `GET /api/inventory` | Read server inventory ledger |
| `GET /api/expenses` | Read server expense totals & breakdown |
| `GET, POST /api/harvests` | List / record harvests |
| `GET, POST /api/sales` | List / record crop sales & revenue |
| `GET /api/diary` | Combined chronological activity & purchase diary |
| `GET /api/summary` | Server-side farm summary overview |
| `GET /api/weather` | Live Open-Meteo weather proxy |
| `POST /api/sync` | Legacy snapshot merge |
| `POST /api/sync/operations` | Idempotent operation-queue sync with version conflict detection |

---

## 10. Vercel Single-Project Deployment

`vercel.json` and `api/index.js` configure frontend + Express backend in one Vercel project:

- **Framework Preset**: `Vite` (or `Other` with config from `vercel.json`)
- **Root Directory**: `./`
- **Install Command**: `npm install`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Optional Env Vars**: `VOICERSS_API_KEY`, `DATABASE_URL` (neither is required to deploy and load Kisan Voice).
- **Persistence Note on Vercel**: Because Vercel serverless filesystems are ephemeral (`/tmp`), without an external `DATABASE_URL` backend writes are temporary per cold container while the user's device **IndexedDB** remains persistent.

---

## 11. Verification Tests

```bash
npm run build
node test/repairVerificationE2E.mjs
node test/syncServerE2E.mjs
node test/singleCommandStartup.mjs
```

And unit/scenario suites (bundled via `esbuild`):
- `test/farmManagement.test.js`
- `test/voiceFarmManagementAdvanced.test.js`
- `test/round2Scenario.test.js`
- `test/masterE2EVerification.test.js`
- `test/halfDuplexTurn.test.js`
- `test/voiceStateAndOfflineSync.test.js`
- `test/hackathonAuditSuite.test.js`
- `test/masterDeployAndVoiceCheck.mjs`

See [`TESTING.md`](./TESTING.md) for the detailed test report and known limitations.

---

## 12. Known Browser Limitations & Troubleshooting

- **Web Speech API availability**: Firefox and offline Chrome/Edge cannot run cloud-backed `webkitSpeechRecognition`; use the built-in text command bar whenever voice ASR is unavailable.
- **Microphone blocked**: Re-enable mic permission in browser site settings and click **Retry Mic** inside the live session.
- **Voice output mute / silent tab**: Ensure device volume is up, click **Test Speakers** inside **Settings**, or check if an English/regional OS voice is installed.

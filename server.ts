import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '10mb' }));

// Initialize Gemini client server-side only when GEMINI_API_KEY is present
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// In-memory 3CX webhook buffer (reviewed by staff before saving to Firestore)
interface ThreeCxQueuedCall {
  dedupeKey: string;
  phoneNumber: string;
  direction: 'INCOMING' | 'OUTGOING' | 'MISSED';
  callDate: string;
  callTime: string;
  durationSeconds: number;
  callStatus: 'Positive' | 'Negative' | 'Follow-up Required' | 'Closed Business' | 'No Answer' | 'Missed Call';
  extension: string;
  callerDisplayName?: string;
  receivedAt: string;
}

const threeCxQueue: ThreeCxQueuedCall[] = [];

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'Call CRM Server' });
});

// Business Card OCR using Gemini Vision (server-side)
app.post('/api/ocr-business-card', async (req, res) => {
  try {
    const { imageBase64, mimeType } = req.body as {
      imageBase64?: string;
      mimeType?: string;
    };

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Missing imageBase64 payload.' });
      return;
    }

    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const safeMime = mimeType && allowedMimeTypes.includes(mimeType) ? mimeType : 'image/jpeg';
    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMime,
              data: cleanBase64,
            },
          },
          {
            text: 'Extract all contact details from this business card image. Return empty string for fields not visible on the card.',
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            customerName: { type: Type.STRING, description: 'Full name of the person on the card' },
            companyName: { type: Type.STRING, description: 'Company or organization name' },
            designation: { type: Type.STRING, description: 'Job title or designation' },
            phoneNumber: { type: Type.STRING, description: 'Primary mobile or telephone number' },
            email: { type: Type.STRING, description: 'Email address' },
            address: { type: Type.STRING, description: 'Office or mailing address' },
          },
          required: ['customerName', 'companyName', 'designation', 'phoneNumber', 'email', 'address'],
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw);
    res.json({
      customerName: String(parsed.customerName || ''),
      companyName: String(parsed.companyName || ''),
      designation: String(parsed.designation || ''),
      phoneNumber: String(parsed.phoneNumber || ''),
      email: String(parsed.email || ''),
      address: String(parsed.address || ''),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OCR extraction failed.';
    res.status(500).json({ error: message });
  }
});

// 3CX Webhook Ingestion Endpoint (receives real CDR/call events from 3CX Call Control / CRM Webhook)
app.post('/api/webhooks/3cx', (req, res) => {
  const configuredSecret = process.env.THREECX_WEBHOOK_SECRET;
  if (configuredSecret) {
    const provided = req.headers['x-3cx-secret'] || req.query.secret;
    if (provided !== configuredSecret) {
      res.status(401).json({ error: 'Invalid 3CX webhook secret.' });
      return;
    }
  }

  const body = req.body || {};
  const phoneNumber = String(body.callerNumber || body.phoneNumber || body.from || '').trim();
  if (!phoneNumber) {
    res.status(400).json({ error: 'callerNumber or phoneNumber is required.' });
    return;
  }

  const now = new Date();
  const callDate = String(body.callDate || now.toISOString().slice(0, 10));
  const callTime = String(body.callTime || now.toTimeString().slice(0, 5));
  const durationSeconds = Math.max(0, Math.min(86400, Number(body.durationSeconds || body.duration || 0)));
  const rawDir = String(body.direction || 'INCOMING').toUpperCase();
  const direction: 'INCOMING' | 'OUTGOING' | 'MISSED' =
    rawDir === 'OUTGOING' ? 'OUTGOING' : rawDir === 'MISSED' ? 'MISSED' : 'INCOMING';
  const extension = String(body.extension || body.staffExtension || '').trim();
  const callId = String(body.callId || `${phoneNumber}_${callDate}_${callTime}`).replace(/[^a-zA-Z0-9_.-]/g, '_');
  const dedupeKey = `3cx_${callId}`;

  if (!threeCxQueue.some((item) => item.dedupeKey === dedupeKey)) {
    threeCxQueue.unshift({
      dedupeKey,
      phoneNumber,
      direction,
      callDate,
      callTime,
      durationSeconds,
      callStatus: direction === 'MISSED' ? 'Missed Call' : 'Follow-up Required',
      extension,
      callerDisplayName: body.callerName ? String(body.callerName) : undefined,
      receivedAt: now.toISOString(),
    });
    if (threeCxQueue.length > 100) {
      threeCxQueue.pop();
    }
  }

  res.status(201).json({ ok: true, dedupeKey });
});

app.get('/api/3cx/queue', (_req, res) => {
  res.json({ items: threeCxQueue });
});

app.delete('/api/3cx/queue/:dedupeKey', (req, res) => {
  const { dedupeKey } = req.params;
  const idx = threeCxQueue.findIndex((item) => item.dedupeKey === dedupeKey);
  if (idx !== -1) {
    threeCxQueue.splice(idx, 1);
  }
  res.json({ ok: true });
});

// Helper to recursively read /android-app files
function collectAndroidFiles(dirPath: string, baseDir: string): { path: string; content: string }[] {
  if (!fs.existsSync(dirPath)) return [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const results: { path: string; content: string }[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectAndroidFiles(fullPath, baseDir));
    } else if (entry.isFile()) {
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      results.push({
        path: relPath,
        content: fs.readFileSync(fullPath, 'utf-8'),
      });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

app.get('/api/android-files', (_req, res) => {
  const androidDir = path.resolve(__dirname, 'android-app');
  const files = collectAndroidFiles(androidDir, androidDir);
  res.json({ files });
});

app.get('/api/android-project.zip', async (_req, res) => {
  try {
    const androidDir = path.resolve(__dirname, 'android-app');
    const files = collectAndroidFiles(androidDir, androidDir);
    const zip = new JSZip();
    for (const file of files) {
      zip.file(`CallCRM-Android/${file.path}`, file.content);
    }
    // Include firestore.rules and firebase-blueprint.json in the Android bundle for convenience
    const rulesPath = path.resolve(__dirname, 'firestore.rules');
    if (fs.existsSync(rulesPath)) {
      zip.file('CallCRM-Android/firebase/firestore.rules', fs.readFileSync(rulesPath, 'utf-8'));
    }
    const blueprintPath = path.resolve(__dirname, 'firebase-blueprint.json');
    if (fs.existsSync(blueprintPath)) {
      zip.file('CallCRM-Android/firebase/firebase-blueprint.json', fs.readFileSync(blueprintPath, 'utf-8'));
    }

    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="CallCRM-AndroidStudio-Project.zip"');
    res.send(buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to build Android ZIP.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Call CRM server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

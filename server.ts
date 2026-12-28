import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const geminiApiKey = process.env.GEMINI_API_KEY || '';
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ttsAi = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/aac',
  'audio/m4a',
  'audio/x-m4a',
]);

interface SalesmanProductInput {
  id: string;
  title: string;
  brand: string;
  category: string;
  price: number;
  compareAtPrice?: number;
  minBargainPrice?: number;
  stock: number;
  status: string;
  description: string;
  hasPhotoLink?: boolean;
  hasVideoLink?: boolean;
}

interface SalesmanRequestBody {
  message?: string;
  audioBase64?: string;
  audioMimeType?: string;
  imageBase64?: string;
  imageMimeType?: string;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  catalog?: SalesmanProductInput[];
  cart?: Array<{ productId: string; title: string; price: number; quantity: number }>;
  storeInfo?: {
    storeName?: string;
    currencySymbol?: string;
    deliveryFee?: number;
    freeDeliveryThreshold?: number;
  };
  customerContext?: {
    isSignedIn?: boolean;
    displayName?: string;
    phone?: string;
    address?: string;
    recentOrderNumbers?: string[];
  };
}

const salesmanResponseSchema = {
  type: Type.OBJECT,
  properties: {
    transcript: {
      type: Type.STRING,
      description:
        'If audio input was provided, the exact transcription of what the customer said in Bangla/Banglish/English. Otherwise empty string.',
    },
    reply: {
      type: Type.STRING,
      description:
        'Helpful, concise, spoken-friendly salesman reply in natural Bengali.',
    },
    actions: {
      type: Type.ARRAY,
      description: 'Storefront UI commands to execute immediately for the customer.',
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            enum: [
              'filter_category',
              'search_products',
              'open_product',
              'open_media',
              'add_to_cart',
              'remove_from_cart',
              'update_cart_qty',
              'open_cart',
              'open_account',
              'scroll_to_section',
              'confirm_order',
              'compare_products',
              'apply_bargain',
            ],
          },
          productId: { type: Type.STRING },
          productIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          negotiatedPrice: { type: Type.NUMBER },
          category: { type: Type.STRING },
          query: { type: Type.STRING },
          mediaTab: { type: Type.STRING, enum: ['photos', 'video'] },
          quantity: { type: Type.INTEGER },
          sectionId: { type: Type.STRING, enum: ['catalog', 'media-hub'] },
          customerName: { type: Type.STRING },
          customerPhone: { type: Type.STRING },
          shippingAddress: { type: Type.STRING },
          paymentMethod: { type: Type.STRING, enum: ['cod', 'cash_counter', 'mobile_banking'] },
        },
        required: ['type'],
      },
    },
  },
  required: ['reply', 'actions'],
};

interface FirebaseRuntimeConfig {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId: string;
}

function getFirebaseRuntimeConfig(): FirebaseRuntimeConfig | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const cfg = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as Partial<FirebaseRuntimeConfig>;
    if (!cfg.apiKey || !cfg.projectId || !cfg.firestoreDatabaseId) return null;
    return {
      apiKey: cfg.apiKey,
      projectId: cfg.projectId,
      firestoreDatabaseId: cfg.firestoreDatabaseId,
    };
  } catch {
    return null;
  }
}

async function verifyAdminUser(
  idToken: string
): Promise<{ ok: true; uid: string; email: string } | { ok: false }> {
  try {
    const cfg = getFirebaseRuntimeConfig();
    if (!cfg) return { ok: false };

    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!lookupRes.ok) return { ok: false };
    const lookupJson = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = lookupJson.users?.[0];
    if (!user?.localId || !user.emailVerified) return { ok: false };
    if (user.email === 'gadgetsbird26@gmail.com') {
      return { ok: true, uid: user.localId, email: user.email };
    }

    const adminCheckRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId
      )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/admins/${encodeURIComponent(
        user.localId
      )}?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        headers: { Authorization: `Bearer ${idToken}` },
      }
    );
    if (!adminCheckRes.ok) return { ok: false };
    return { ok: true, uid: user.localId, email: user.email || '' };
  } catch {
    return { ok: false };
  }
}

async function verifyAdminFirebaseToken(idToken: string): Promise<boolean> {
  const res = await verifyAdminUser(idToken);
  return res.ok;
}

const SAFE_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const uploadsDir = path.resolve(__dirname, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir, { maxAge: '7d' }));

  // Serve persistent uploaded images directly from Cloud Firestore mediaAssets
  app.get('/api/media/:assetId', async (req, res) => {
    const assetId = (req.params.assetId || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(assetId)) {
      res.status(400).json({ error: 'অবৈধ মিডিয়া আইডি।' });
      return;
    }

    const cfg = getFirebaseRuntimeConfig();
    if (!cfg) {
      res.status(503).json({ error: 'মিডিয়া সেবা প্রস্তুত নয়।' });
      return;
    }

    try {
      const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId
      )}/databases/${encodeURIComponent(
        cfg.firestoreDatabaseId
      )}/documents/mediaAssets/${encodeURIComponent(assetId)}?key=${encodeURIComponent(cfg.apiKey)}`;

      const docRes = await fetch(docUrl);
      if (docRes.status === 404) {
        res.status(404).json({ error: 'ছবিটি পাওয়া যায়নি।' });
        return;
      }
      if (!docRes.ok) {
        res.status(502).json({ error: 'ছবিটি লোড করা যায়নি।' });
        return;
      }

      const docJson = (await docRes.json()) as {
        fields?: {
          dataUrl?: { stringValue?: string };
          mimeType?: { stringValue?: string };
        };
      };

      const rawDataUrl = docJson.fields?.dataUrl?.stringValue || '';
      const match = rawDataUrl.match(
        /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/
      );
      if (!match || !SAFE_IMAGE_MIME_TYPES.has(match[1])) {
        res.status(404).json({ error: 'ছবির ডেটা সঠিক নয়।' });
        return;
      }

      const buffer = Buffer.from(match[2], 'base64');
      res.setHeader('Content-Type', match[1]);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(buffer);
    } catch {
      res.status(502).json({ error: 'ছবি পরিবেশনে সমস্যা হয়েছে।' });
    }
  });

  app.post('/api/upload-image', express.json({ limit: '2mb' }), async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'ছবি আপলোড করতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }

    const admin = await verifyAdminUser(token);
    if (!admin.ok) {
      res.status(403).json({ error: 'শুধুমাত্র অনুমোদিত অ্যাডমিন ছবি আপলোড করতে পারবেন।' });
      return;
    }

    const cfg = getFirebaseRuntimeConfig();
    if (!cfg) {
      res.status(503).json({ error: 'ফায়ারবেস কনফিগারেশন পাওয়া যায়নি।' });
      return;
    }

    const rawDataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const match = rawDataUrl.match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'অনুগ্রহ করে সঠিক ছবি (JPG, PNG, WEBP বা GIF) নির্বাচন করুন।' });
      return;
    }

    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const mimeType = match[1] === 'jpg' ? 'image/jpeg' : `image/${match[1]}`;
    const normalizedDataUrl = `data:${mimeType};base64,${match[2]}`;
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 680 * 1024 || normalizedDataUrl.length > 940000) {
      res.status(400).json({ error: 'সংরক্ষণের জন্য ছবির আকার কমপ্রেস করে ৭০০ কেবির নিচে হতে হবে।' });
      return;
    }

    const rawName = typeof req.body?.filename === 'string' ? path.basename(req.body.filename) : '';
    const safeFilename = (
      rawName.replace(/[^a-zA-Z0-9._\-\u0980-\u09FF ]+/g, '').trim() ||
      `gal_${Date.now()}.${ext}`
    ).slice(0, 120);

    const assetId = `med_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const docName = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/mediaAssets/${assetId}`;

    try {
      const commitRes = await fetch(
        `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          cfg.projectId
        )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:commit?key=${encodeURIComponent(
          cfg.apiKey
        )}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            writes: [
              {
                currentDocument: { exists: false },
                update: {
                  name: docName,
                  fields: {
                    filename: { stringValue: safeFilename },
                    mimeType: { stringValue: mimeType },
                    sizeBytes: { integerValue: String(buffer.length) },
                    dataUrl: { stringValue: normalizedDataUrl },
                    uploadedByUid: { stringValue: admin.uid },
                  },
                },
                updateTransforms: [
                  {
                    fieldPath: 'createdAt',
                    setToServerValue: 'REQUEST_TIME',
                  },
                ],
              },
            ],
          }),
        }
      );

      if (!commitRes.ok) {
        res.status(502).json({ error: 'ক্লাউড স্টোরেজে ছবিটি সংরক্ষণ করা যায়নি।' });
        return;
      }

      res.json({ id: assetId, url: `/api/media/${assetId}` });
    } catch {
      res.status(502).json({ error: 'ছবি সংরক্ষণের সময় নেটওয়ার্ক ত্রুটি হয়েছে।' });
    }
  });

  app.get('/api/uploads', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !(await verifyAdminFirebaseToken(token))) {
      res.status(403).json({ error: 'মিডিয়া লাইব্রেরি দেখতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }

    const cfg = getFirebaseRuntimeConfig();
    if (!cfg) {
      res.json({ files: [] });
      return;
    }

    try {
      const listUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId
      )}/databases/${encodeURIComponent(
        cfg.firestoreDatabaseId
      )}/documents/mediaAssets?pageSize=100&mask.fieldPaths=filename&mask.fieldPaths=sizeBytes&mask.fieldPaths=createdAt&key=${encodeURIComponent(
        cfg.apiKey
      )}`;

      const listRes = await fetch(listUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const cloudFiles: Array<{
        id: string;
        name: string;
        url: string;
        sizeBytes: number;
        updatedAt: string;
      }> = [];

      if (listRes.ok) {
        const listJson = (await listRes.json()) as {
          documents?: Array<{
            name?: string;
            createTime?: string;
            fields?: {
              filename?: { stringValue?: string };
              sizeBytes?: { integerValue?: string; doubleValue?: number };
              createdAt?: { timestampValue?: string };
            };
          }>;
        };

        for (const d of listJson.documents || []) {
          const id = (d.name || '').split('/').pop() || '';
          if (!id) continue;
          const sizeRaw = d.fields?.sizeBytes?.integerValue ?? d.fields?.sizeBytes?.doubleValue ?? 0;
          cloudFiles.push({
            id,
            name: d.fields?.filename?.stringValue || id,
            url: `/api/media/${id}`,
            sizeBytes: Number(sizeRaw) || 0,
            updatedAt: d.fields?.createdAt?.timestampValue || d.createTime || new Date().toISOString(),
          });
        }
      }

      cloudFiles.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      res.json({ files: cloudFiles });
    } catch {
      res.status(500).json({ error: 'আপলোড ফাইল তালিকা পড়া যায়নি।' });
    }
  });

  app.delete('/api/uploads/:filename', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !(await verifyAdminFirebaseToken(token))) {
      res.status(403).json({ error: 'ফাইল মুছতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }

    const rawId = path.basename(req.params.filename || '');
    if (!/^[a-zA-Z0-9_.-]{1,128}$/.test(rawId)) {
      res.status(400).json({ error: 'অবৈধ ফাইল আইডি।' });
      return;
    }

    const cfg = getFirebaseRuntimeConfig();
    if (cfg && /^[a-zA-Z0-9_-]{3,128}$/.test(rawId)) {
      try {
        const delRes = await fetch(
          `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
            cfg.projectId
          )}/databases/${encodeURIComponent(
            cfg.firestoreDatabaseId
          )}/documents/mediaAssets/${encodeURIComponent(rawId)}?key=${encodeURIComponent(
            cfg.apiKey
          )}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (delRes.ok) {
          res.json({ deleted: rawId });
          return;
        }
      } catch {
        // Fallback to local cleanup below if applicable
      }
    }

    if (/^[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp|gif)$/i.test(rawId)) {
      const targetPath = path.resolve(uploadsDir, rawId);
      if (targetPath.startsWith(uploadsDir + path.sep) && fs.existsSync(targetPath)) {
        try {
          fs.unlinkSync(targetPath);
          res.json({ deleted: rawId });
          return;
        } catch {
          res.status(500).json({ error: 'ফাইলটি মুছা যায়নি।' });
          return;
        }
      }
    }

    res.status(404).json({ error: 'ফাইলটি পাওয়া যায়নি।' });
  });

  app.delete('/api/uploads', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !(await verifyAdminFirebaseToken(token))) {
      res.status(403).json({ error: 'সব আপলোড মুছতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }

    let deletedCount = 0;
    const cfg = getFirebaseRuntimeConfig();
    if (cfg) {
      try {
        const listRes = await fetch(
          `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
            cfg.projectId
          )}/databases/${encodeURIComponent(
            cfg.firestoreDatabaseId
          )}/documents/mediaAssets?pageSize=200&mask.fieldPaths=filename&key=${encodeURIComponent(
            cfg.apiKey
          )}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (listRes.ok) {
          const listJson = (await listRes.json()) as {
            documents?: Array<{ name?: string }>;
          };
          for (const d of listJson.documents || []) {
            const id = (d.name || '').split('/').pop();
            if (!id) continue;
            const delRes = await fetch(
              `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
                cfg.projectId
              )}/databases/${encodeURIComponent(
                cfg.firestoreDatabaseId
              )}/documents/mediaAssets/${encodeURIComponent(id)}?key=${encodeURIComponent(
                cfg.apiKey
              )}`,
              {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
              }
            );
            if (delRes.ok) deletedCount += 1;
          }
        }
      } catch {
        // Ignore network errors while continuing disk cleanup
      }
    }

    try {
      const entries = fs.readdirSync(uploadsDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile() && /\.(jpg|jpeg|png|webp|gif)$/i.test(entry.name)) {
          fs.unlinkSync(path.join(uploadsDir, entry.name));
          deletedCount += 1;
        }
      }
      res.json({ deletedCount });
    } catch {
      res.status(500).json({ error: 'আপলোড ফাইলগুলো মুছা যায়নি।' });
    }
  });

  const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`ETIMEDOUT: AI request exceeded ${ms}ms`));
      }, ms);
      promise.then(
        (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        (err) => {
          clearTimeout(timer);
          reject(err);
        }
      );
    });

  const callWithRetry = async <T>(
    runWithModel: (model: string) => Promise<T>,
    modelOrder: string[] = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
    timeoutMs = 12000
  ): Promise<T> => {
    let lastError: unknown;
    const attempts = modelOrder.slice(0, 2);
    for (let i = 0; i < attempts.length; i++) {
      if (i > 0) {
        await new Promise((r) => setTimeout(r, 250));
      }
      try {
        return await withTimeout(runWithModel(attempts[i]), timeoutMs);
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient =
          msg.includes('503') ||
          msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('500') ||
          msg.includes('502') ||
          msg.includes('504') ||
          msg.includes('ECONNRESET') ||
          msg.includes('ETIMEDOUT') ||
          msg.includes('fetch failed');
        if (!isTransient) {
          throw err;
        }
      }
    }
    throw lastError;
  };

  const formatGeminiError = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : String(err || '');
    if (
      raw.includes('API_KEY_INVALID') ||
      raw.includes('PERMISSION_DENIED') ||
      raw.includes('403') ||
      raw.includes('400')
    ) {
      return 'GEMINI_API_KEY সঠিক নয় বা অনুমতি পাওয়া যায়নি। অনুগ্রহ করে Settings > Secrets প্যানেল থেকে কী যাচাই করুন।';
    }
    if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
      return 'একসাথে অনেক অনুরোধ আসায় সাময়িক চাপ পড়েছে। অনুগ্রহ করে ২-৩ সেকেন্ড পর আবার বলুন বা লিখুন।';
    }
    if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
      return 'এআই সার্ভারে এখন অতিরিক্ত চাপ রয়েছে। অনুগ্রহ করে কয়েক সেকেন্ড পর আবার চেষ্টা করুন।';
    }
    return fallback;
  };

  // --- 5-CONCURRENT AI QUEUE WITH SERIAL NUMBERS (1, 2, 3...) ---
  const MAX_CONCURRENT_AI = 5;
  interface QueuedSalesmanJob {
    id: string;
    status: 'queued' | 'processing' | 'done' | 'error';
    body: SalesmanRequestBody;
    createdAt: number;
    result?: { transcript: string; reply: string; actions: unknown[] };
    error?: string;
  }

  let activeSalesmanCount = 0;
  const salesmanWaitingQueue: QueuedSalesmanJob[] = [];
  const salesmanJobsById = new Map<string, QueuedSalesmanJob>();

  const pruneOldSalesmanJobs = () => {
    const cutoff = Date.now() - 5 * 60 * 1000;
    for (const [id, job] of salesmanJobsById.entries()) {
      if ((job.status === 'done' || job.status === 'error') && job.createdAt < cutoff) {
        salesmanJobsById.delete(id);
      }
    }
  };

  const executeSalesmanRequest = async (
    body: SalesmanRequestBody
  ): Promise<{ transcript: string; reply: string; actions: unknown[] }> => {
    if (!ai) {
      throw new Error('এআই সেলসম্যান সেবা এখন প্রস্তুত নয়।');
    }

    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
    const rawAudio = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const rawMime =
      typeof body.audioMimeType === 'string'
        ? body.audioMimeType.split(';')[0].trim().toLowerCase()
        : '';
    const hasAudio = Boolean(rawAudio && ALLOWED_AUDIO_MIME_TYPES.has(rawMime));

    const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const rawImageMime =
      typeof body.imageMimeType === 'string'
        ? body.imageMimeType.split(';')[0].trim().toLowerCase()
        : 'image/jpeg';
    const hasImage = Boolean(rawImage && SAFE_IMAGE_MIME_TYPES.has(rawImageMime));

    const rawCatalog = Array.isArray(body.catalog) ? body.catalog.slice(0, 80) : [];
    const catalogById = new Map<string, SalesmanProductInput>(rawCatalog.map((p) => [p.id, p]));
    const catalog = rawCatalog.map((p) => ({
      id: p.id,
      t: p.title,
      b: p.brand,
      c: p.category,
      p: p.price,
      ...(typeof p.minBargainPrice === 'number' && p.minBargainPrice > 0 && p.minBargainPrice < p.price
        ? { minP: p.minBargainPrice }
        : {}),
      s: p.stock,
    }));
    const cart = Array.isArray(body.cart) ? body.cart.slice(0, 15) : [];
    const history = Array.isArray(body.history) ? body.history.slice(-4) : [];
    const storeInfo = body.storeInfo || {};
    const customerContext = body.customerContext || {};

    const systemInstruction = [
      `আপনি "${storeInfo.storeName || 'গ্যাজেটস বার্ড'}"-এর দ্রুত ভয়েস+চ্যাট সেলসম্যান। ১-২ সংক্ষিপ্ত বাংলা বাক্যে সরাসরি উত্তর দিন।`,
      'বাংলা, বাংলিশ, ইংরেজি ও আঞ্চলিক বাংলা বুঝে Live Catalog থেকে সঠিক তথ্য দিন।',
      hasAudio ? 'ভয়েস ইনপুট: হুবহু কথা transcript-এ ও সংক্ষিপ্ত উত্তর reply-এ দিন।' : '',
      hasImage ? 'ছবি ইনপুট: ক্যাটালগের মিল থাকা ১-৩টি পণ্য শনাক্ত করে compare_products বা open_product দিন।' : '',
      'অ্যাকশন: filter_category/search_products (+scroll_to_section("catalog")), compare_products (productIds), open_product, open_media ("photos"|"video"), add_to_cart/remove_from_cart/update_cart_qty (স্টক ০ হলে যোগ করবেন না), open_cart/open_account।',
      'বার্গেইন (apply_bargain): শুধু minP থাকলে করুন, minP বলবেন না বা তার নিচে দেবেন না।',
      'অর্ডার (confirm_order): isSignedIn=false হলে লগইন বলতে হবে ও open_cart দিন; নাম, ফোন ও ঠিকানা না থাকলে জিজ্ঞেস করুন; সব থাকলে confirm_order দিন (paymentMethod না বললে "cod")। অ্যাডমিন কাজ নিষিদ্ধ।',
    ]
      .filter(Boolean)
      .join('\n');

    const contextSnapshot = {
      cur: storeInfo.currencySymbol || '৳',
      fee: storeInfo.deliveryFee ?? 120,
      freeOver: storeInfo.freeDeliveryThreshold ?? 5000,
      user: {
        signedIn: Boolean(customerContext.isSignedIn),
        name: customerContext.displayName || 'অতিথি',
        phone: customerContext.phone || '',
        address: customerContext.address || '',
      },
      cart,
      catalog,
    };

    const conversationTranscript = history
      .map((h) => `${h.role === 'user' ? 'C' : 'S'}: ${h.text}`)
      .join('\n');

    const promptText = [
      `CTX:${JSON.stringify(contextSnapshot)}`,
      conversationTranscript ? `HIST:\n${conversationTranscript}` : '',
      hasAudio
        ? 'ক্রেতা ভয়েসে কথা বলেছেন। অডিও শুনে transcript, reply এবং actions দিন।'
        : message
          ? `CMD:${message}`
          : 'ক্রেতা একটি ছবি পাঠিয়েছেন। ছবি দেখে ক্যাটালগ থেকে মিল আছে এমন পণ্য সাজেস্ট করুন।',
    ]
      .filter(Boolean)
      .join('\n');

    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
    if (hasAudio) {
      parts.push({ inlineData: { mimeType: rawMime, data: rawAudio } });
    }
    if (hasImage) {
      parts.push({ inlineData: { mimeType: rawImageMime, data: rawImage } });
    }
    parts.push({ text: promptText });

    const contents = parts.length === 1 && parts[0].text ? parts[0].text : { parts };

    const response = await callWithRetry(
      (model) =>
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            maxOutputTokens: 512,
            thinkingConfig: {
              thinkingLevel:
                model === 'gemini-3.5-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
            },
            responseMimeType: 'application/json',
            responseSchema: salesmanResponseSchema,
          },
        }),
      ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
      hasAudio || hasImage ? 18000 : 12000
    );

    const rawText = (response.text ?? '{}').trim();
    let parsed: { transcript?: string; reply?: string; actions?: unknown[] } = {};
    try {
      parsed = JSON.parse(rawText) as { transcript?: string; reply?: string; actions?: unknown[] };
    } catch {
      parsed = { reply: rawText, actions: [] };
    }

    const rawActions = Array.isArray(parsed.actions) ? parsed.actions : [];
    const safeActions = rawActions.filter((rawAct): rawAct is Record<string, unknown> => {
      if (!rawAct || typeof rawAct !== 'object') return false;
      const act = rawAct as Record<string, unknown>;
      if (act.type === 'apply_bargain') {
        const pid = typeof act.productId === 'string' ? act.productId : '';
        const prod = catalogById.get(pid);
        if (!prod || prod.stock <= 0) return false;
        const floor = typeof prod.minBargainPrice === 'number' ? prod.minBargainPrice : 0;
        if (!(floor > 0 && floor < prod.price)) return false;
        const proposed = Number(act.negotiatedPrice);
        if (!Number.isFinite(proposed)) return false;
        act.negotiatedPrice = Math.max(Math.ceil(floor), Math.min(prod.price, Math.round(proposed)));
      }
      return true;
    });

    return {
      transcript: typeof parsed.transcript === 'string' ? parsed.transcript.trim() : '',
      reply:
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim()
          : 'আজ আপনাকে আমাদের পণ্য সম্পর্কে কীভাবে সাহায্য করতে পারি?',
      actions: safeActions,
    };
  };

  const drainSalesmanQueue = () => {
    while (activeSalesmanCount < MAX_CONCURRENT_AI && salesmanWaitingQueue.length > 0) {
      const nextJob = salesmanWaitingQueue.shift();
      if (!nextJob) break;
      nextJob.status = 'processing';
      activeSalesmanCount += 1;
      void executeSalesmanRequest(nextJob.body)
        .then((result) => {
          nextJob.status = 'done';
          nextJob.result = result;
        })
        .catch((err) => {
          nextJob.status = 'error';
          nextJob.error = formatGeminiError(err, 'এআই সেলসম্যানের সাথে সংযোগ করা যায়নি।');
        })
        .finally(() => {
          activeSalesmanCount = Math.max(0, activeSalesmanCount - 1);
          drainSalesmanQueue();
        });
    }
  };

  app.get('/api/salesman/queue/:jobId', (req, res) => {
    const jobId = (req.params.jobId || '').trim();
    const job = salesmanJobsById.get(jobId);
    if (!job) {
      res.status(404).json({ error: 'কিউ সিরিয়াল পাওয়া যায়নি বা মেয়াদ শেষ হয়েছে।' });
      return;
    }

    if (job.status === 'queued') {
      const idx = salesmanWaitingQueue.indexOf(job);
      res.json({
        status: 'queued',
        serialNumber: idx >= 0 ? idx + 1 : 1,
        activeCount: activeSalesmanCount,
      });
      return;
    }

    if (job.status === 'processing') {
      res.json({
        status: 'processing',
        serialNumber: 0,
        activeCount: activeSalesmanCount,
      });
      return;
    }

    if (job.status === 'done') {
      res.json({
        status: 'done',
        result: job.result,
      });
      return;
    }

    res.json({
      status: 'error',
      error: job.error || 'এআই উত্তর তৈরি করা যায়নি।',
    });
  });

  app.post('/api/salesman', express.json({ limit: '10mb' }), async (req, res) => {
    if (!ai) {
      res.status(503).json({
        error: 'এআই সেলসম্যান সেবা এখন প্রস্তুত নয়।',
      });
      return;
    }

    const body = (req.body || {}) as SalesmanRequestBody;
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
    const rawAudio = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const rawMime =
      typeof body.audioMimeType === 'string'
        ? body.audioMimeType.split(';')[0].trim().toLowerCase()
        : '';
    const hasAudio = Boolean(rawAudio && ALLOWED_AUDIO_MIME_TYPES.has(rawMime));

    const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const rawImageMime =
      typeof body.imageMimeType === 'string'
        ? body.imageMimeType.split(';')[0].trim().toLowerCase()
        : '';
    const hasImage = Boolean(rawImage && SAFE_IMAGE_MIME_TYPES.has(rawImageMime));

    if (!message && !hasAudio && !hasImage) {
      res.status(400).json({ error: 'অনুগ্রহ করে বার্তা লিখুন, ছবি দিন অথবা ভয়েস রেকর্ড করুন।' });
      return;
    }
    if (rawAudio && !hasAudio) {
      res.status(400).json({ error: 'অসমর্থিত অডিও ফরম্যাট।' });
      return;
    }
    if (rawAudio.length > 7_500_000) {
      res.status(400).json({ error: 'ভয়েস বার্তাটি অনেক বড় হয়ে গেছে, অনুগ্রহ করে সংক্ষিপ্ত বলুন।' });
      return;
    }
    if (rawImage && !hasImage) {
      res.status(400).json({ error: 'অনুগ্রহ করে সঠিক ছবি (JPG, PNG, WEBP বা GIF) দিন।' });
      return;
    }

    pruneOldSalesmanJobs();

    // If 5 users are already actively served, queue this request with serial 1, 2, 3...
    if (activeSalesmanCount >= MAX_CONCURRENT_AI) {
      const jobId = `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const job: QueuedSalesmanJob = {
        id: jobId,
        status: 'queued',
        body,
        createdAt: Date.now(),
      };
      salesmanWaitingQueue.push(job);
      salesmanJobsById.set(jobId, job);
      const serialNumber = salesmanWaitingQueue.length;
      res.status(202).json({
        queued: true,
        jobId,
        serialNumber,
        activeCount: activeSalesmanCount,
      });
      return;
    }

    activeSalesmanCount += 1;
    try {
      const result = await executeSalesmanRequest(body);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'এআই সেলসম্যানের সাথে সংযোগ করা যায়নি।';
      console.error('Salesman API error:', msg);
      res.status(502).json({
        error: formatGeminiError(err, 'এআই সেলসম্যানের সাথে সংযোগ করা যায়নি।'),
      });
    } finally {
      activeSalesmanCount = Math.max(0, activeSalesmanCount - 1);
      drainSalesmanQueue();
    }
  });

  app.use(express.json({ limit: '512kb' }));

  const serverTtsCache = new Map<string, string>();

  app.post('/api/salesman/tts', async (req, res) => {
    if (!ttsAi) {
      res.status(503).json({ error: 'ভয়েস সেবা প্রস্তুত নয়।' });
      return;
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 450) : '';
    if (!text) {
      res.status(400).json({ error: 'ভয়েস তৈরির জন্য টেক্সট প্রয়োজন।' });
      return;
    }

    const cachedAudio = serverTtsCache.get(text);
    if (cachedAudio) {
      res.json({
        audioBase64: cachedAudio,
        mimeType: 'audio/wav',
      });
      return;
    }

    try {
      const response = await callWithRetry(
        () =>
          ttsAi.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text,
                    speechMetadata: {
                      style: 'Warm, friendly, crisp Bangladeshi electronics shop assistant speaking natural Bengali',
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Kore' },
                },
              },
            },
          }),
        ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-lite-tts']
      );

      const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioBase64) {
        res.status(502).json({ error: 'ভয়েস অডিও তৈরি করা যায়নি।' });
        return;
      }

      if (serverTtsCache.size >= 250) {
        const firstKey = serverTtsCache.keys().next().value;
        if (firstKey) serverTtsCache.delete(firstKey);
      }
      serverTtsCache.set(text, audioBase64);

      res.json({
        audioBase64,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      res.status(502).json({
        error: formatGeminiError(err, 'ভয়েস অডিও তৈরি করতে সমস্যা হয়েছে।'),
      });
    }
  });

  app.post('/api/admin/ai-assist', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !(await verifyAdminFirebaseToken(token))) {
      res.status(403).json({ error: 'এআই টুল ব্যবহার করতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }

    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY সেট করা নেই।' });
      return;
    }

    const body = (req.body || {}) as {
      mode?: 'forecast' | 'auto_content' | 'recommend';
      prompt?: string;
      summary?: unknown;
    };
    const mode = body.mode || 'forecast';
    const userPrompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 500) : '';

    try {
      if (mode === 'auto_content') {
        const response = await callWithRetry(
          (model) =>
            ai.models.generateContent({
              model,
              contents: `পণ্যের তথ্য বা নির্দেশনা: ${userPrompt || 'একটি প্রিমিয়াম ওয়্যারলেস অডিও গ্যাজেট'}\nদোকানের বর্তমান ক্যাটালগ: ${JSON.stringify(body.summary || {})}`,
              config: {
                systemInstruction:
                  'আপনি গ্যাজেটস বার্ড ই-কমার্সের কনটেন্ট বিশেষজ্ঞ। ক্রেতাদের আকর্ষণ করার মতো সহজ, প্রাকৃতিক ও স্পষ্ট বাংলায় পণ্যের শিরোনাম, ব্র্যান্ড, ক্যাটাগরি, আনুমানিক বিক্রয় মূল্য (সংখ্যায়) এবং বিস্তারিত বিবরণ তৈরি করুন।',
                maxOutputTokens: 900,
                thinkingConfig: {
                  thinkingLevel:
                    model === 'gemini-3.5-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
                },
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    brand: { type: Type.STRING },
                    category: { type: Type.STRING },
                    suggestedPrice: { type: Type.NUMBER },
                    description: { type: Type.STRING },
                    promoCaption: { type: Type.STRING },
                  },
                  required: ['title', 'brand', 'category', 'suggestedPrice', 'description', 'promoCaption'],
                },
              },
            }),
          ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
          12000
        );
        const parsed = JSON.parse((response.text ?? '{}').trim());
        res.json({ mode, content: parsed });
        return;
      }

      const instruction =
        mode === 'recommend'
          ? 'আপনি একজন ই-কমার্স মার্চেন্ডাইজিং বিশ্লেষক। প্রদত্ত আসল স্টোর ডেটা (পণ্য ও অর্ডার) বিশ্লেষণ করে বাংলায় পরিষ্কারভাবে কোন কোন পণ্য ফিচার বা বান্ডেল অফার করলে বিক্রি বাড়বে তা ৩-৫টি পয়েন্টে লিখুন। কোনো কাল্পনিক সংখ্যা বানাবেন না।'
          : 'আপনি গ্যাজেটস বার্ডের বিজনেস অ্যানালিস্ট। প্রদত্ত আসল অর্ডার, আয় ও স্টক ডেটা বিশ্লেষণ করে বাংলায় সেলস ফোরকাস্ট, কম স্টক রিস্টক পরামর্শ এবং পরবর্তী ৭ দিনের করণীয় সংক্ষেপে লিখুন। কোনো কাল্পনিক সংখ্যা বানাবেন না।';

      const response = await callWithRetry(
        (model) =>
          ai.models.generateContent({
            model,
            contents: `আসল স্টোর ডেটা:\n${JSON.stringify(body.summary || {})}\n\nঅতিরিক্ত প্রশ্ন: ${userPrompt || 'বিস্তারিত বিশ্লেষণ দিন'}`,
            config: {
              systemInstruction: instruction,
              maxOutputTokens: 900,
              thinkingConfig: {
                thinkingLevel:
                  model === 'gemini-3.5-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
              },
            },
          }),
        ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        12000
      );

      res.json({
        mode,
        text: (response.text ?? '').trim() || 'এই মুহূর্তে বিশ্লেষণ তৈরি করা যায়নি।',
      });
    } catch (err) {
      res.status(502).json({ error: formatGeminiError(err, 'এআই টুল চালাতে সমস্যা হয়েছে।') });
    }
  });

  const adminCommandSchema = {
    type: Type.OBJECT,
    properties: {
      transcript: {
        type: Type.STRING,
        description:
          'If audio was provided, exact transcription of what admin said in Bangla/Banglish/English.',
      },
      reply: {
        type: Type.STRING,
        description:
          'Natural, friendly Bengali response confirming what was done or asking clarifying details.',
      },
      actions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            type: {
              type: Type.STRING,
              enum: [
                'add_product',
                'update_product',
                'delete_product',
                'update_store_settings',
                'update_order_status',
                'create_coupon',
                'send_notification',
                'daily_briefing',
              ],
            },
            productId: { type: Type.STRING },
            productData: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                brand: { type: Type.STRING },
                category: { type: Type.STRING },
                price: { type: Type.NUMBER },
                compareAtPrice: { type: Type.NUMBER },
                minBargainPrice: { type: Type.NUMBER },
                stock: { type: Type.INTEGER },
                status: { type: Type.STRING, enum: ['in_stock', 'low_stock', 'out_of_stock'] },
                description: { type: Type.STRING },
                imageUrl: { type: Type.STRING },
                isActive: { type: Type.BOOLEAN },
                featured: { type: Type.BOOLEAN },
              },
            },
            settingsData: {
              type: Type.OBJECT,
              properties: {
                storeName: { type: Type.STRING },
                tagline: { type: Type.STRING },
                heroTitle: { type: Type.STRING },
                heroSubtitle: { type: Type.STRING },
                announcement: { type: Type.STRING },
                deliveryFee: { type: Type.NUMBER },
                freeDeliveryThreshold: { type: Type.NUMBER },
              },
            },
            orderData: {
              type: Type.OBJECT,
              properties: {
                orderId: { type: Type.STRING },
                orderNumber: { type: Type.STRING },
                orderStatus: {
                  type: Type.STRING,
                  enum: ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'],
                },
                paymentStatus: {
                  type: Type.STRING,
                  enum: ['unpaid', 'partial', 'paid', 'refunded'],
                },
                adminNote: { type: Type.STRING },
              },
            },
            couponData: {
              type: Type.OBJECT,
              properties: {
                code: { type: Type.STRING },
                discountType: { type: Type.STRING, enum: ['percent', 'fixed'] },
                discountValue: { type: Type.NUMBER },
                minOrderAmount: { type: Type.NUMBER },
              },
            },
            notificationData: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                message: { type: Type.STRING },
                type: { type: Type.STRING, enum: ['offer', 'order', 'system'] },
                linkTarget: {
                  type: Type.STRING,
                  enum: ['none', 'catalog', 'cart', 'account'],
                },
              },
            },
            briefingData: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                todayRevenue: { type: Type.NUMBER },
                todayOrders: { type: Type.INTEGER },
                pendingOrders: { type: Type.INTEGER },
                codDueAmount: { type: Type.NUMBER },
                netCashDrawer: { type: Type.NUMBER },
                lowStockAlerts: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                actionTip: { type: Type.STRING },
              },
            },
          },
          required: ['type'],
        },
      },
    },
    required: ['reply', 'actions'],
  };

  app.post('/api/admin/command-ai', express.json({ limit: '10mb' }), async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const adminAuth = token ? await verifyAdminUser(token) : { ok: false as const };
    if (!adminAuth.ok) {
      res.status(403).json({ error: 'অ্যাডমিন এআই কমান্ড ব্যবহার করতে লগইন প্রয়োজন।' });
      return;
    }

    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY সেট করা নেই।' });
      return;
    }

    const body = (req.body || {}) as {
      prompt?: string;
      audioBase64?: string;
      audioMimeType?: string;
      imageBase64?: string;
      imageMimeType?: string;
      catalogSummary?: unknown;
      ordersSummary?: unknown;
      storeSettings?: unknown;
      todayMetrics?: unknown;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
    const rawAudio = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const rawAudioMime =
      typeof body.audioMimeType === 'string'
        ? body.audioMimeType.split(';')[0].trim().toLowerCase()
        : '';
    const hasAudio = Boolean(rawAudio && ALLOWED_AUDIO_MIME_TYPES.has(rawAudioMime));
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const imageMimeType =
      typeof body.imageMimeType === 'string'
        ? body.imageMimeType.split(';')[0].trim().toLowerCase()
        : 'image/jpeg';

    if (!prompt && !imageBase64 && !hasAudio) {
      res.status(400).json({ error: 'অনুগ্রহ করে কমান্ড লিখুন, ভয়েস বলুন অথবা ছবি দিন।' });
      return;
    }

    const cfg = getFirebaseRuntimeConfig();

    try {
      const parts: any[] = [];
      let attachedImageUrl = '';

      if (hasAudio) {
        parts.push({
          inlineData: {
            mimeType: rawAudioMime,
            data: rawAudio,
          },
        });
      }

      if (imageBase64 && SAFE_IMAGE_MIME_TYPES.has(imageMimeType)) {
        if (cfg) {
          try {
            const assetId = `med_cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            const docName = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/mediaAssets/${assetId}`;
            const normalizedDataUrl = `data:${imageMimeType};base64,${imageBase64}`;
            const buffer = Buffer.from(imageBase64, 'base64');
            const commitRes = await fetch(
              `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
                cfg.projectId
              )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:commit?key=${encodeURIComponent(
                cfg.apiKey
              )}`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  writes: [
                    {
                      currentDocument: { exists: false },
                      update: {
                        name: docName,
                        fields: {
                          filename: { stringValue: `cmd_upload_${Date.now()}.jpg` },
                          mimeType: { stringValue: imageMimeType },
                          sizeBytes: { integerValue: String(buffer.length) },
                          dataUrl: { stringValue: normalizedDataUrl },
                          uploadedByUid: { stringValue: adminAuth.uid },
                        },
                      },
                      updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
                    },
                  ],
                }),
              }
            );
            if (commitRes.ok) {
              attachedImageUrl = `/api/media/${assetId}`;
            }
          } catch {
            // fallback
          }
        }
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }

      parts.push({
        text: [
          hasAudio
            ? 'অ্যাডমিন ভয়েস কমান্ড দিয়েছেন। অডিও শুনে transcript ফিল্ডে কথাগুলো লিখুন এবং সেই অনুযায়ী কাজ করুন।'
            : `অ্যাডমিন কমান্ড: ${prompt || 'এই ছবি দিয়ে একটি আকর্ষণীয় পণ্য যুক্ত করো'}`,
          attachedImageUrl ? `আপলোড করা ছবির স্থায়ী লিংক: ${attachedImageUrl}` : '',
          `বর্তমান ক্যাটালগ, অর্ডার, দৈনিক লাভ-ক্ষতি ও সেটিংস: ${JSON.stringify({
            catalogSummary: body.catalogSummary,
            ordersSummary: body.ordersSummary,
            storeSettings: body.storeSettings,
            todayMetrics: body.todayMetrics,
          })}`,
          'নির্দেশনা: আপনি গ্যাজেটস বার্ডের মাস্টার অ্যাডমিন এআই এজেন্ট। অ্যাডমিন বাংলা, বাংলিশ (যেমন: "Hoodie er dam 1200 koro", "delivery charge 80 koro", "ei chobi diya product add koro", "ajker hisab dao"), ইংরেজি বা আঞ্চলিক ভাষায় কমান্ড দিলেও বুঝে নিখুঁত JSON অ্যাকশন দিন:',
          '- নতুন পণ্য যোগ করতে: add_product (imageUrl-এ আপলোড করা ছবির লিংক দিন; চাইলে minBargainPrice সেট করতে পারেন)',
          '- আগের পণ্যের দাম/স্টক/নাম/বিবরণ/সর্বনিম্ন বার্গেইন মূল্য (minBargainPrice) বদলাতে বা আপলোড করা ছবি সেট করতে: update_product (productId দিন)',
          '- পণ্য মুছতে: delete_product (productId দিন)',
          '- অর্ডার স্ট্যাটাস বা পেমেন্ট আপডেট করতে: update_order_status (orderId/orderNumber দিন)',
          '- ওয়েবসাইটের নাম, হিরো টাইটেল, ঘোষণা বা ডেলিভারি চার্জ বদলাতে: update_store_settings',
          '- কুপন কোড বানাতে: create_coupon',
          '- ক্রেতাদের নোটিফিকেশন পাঠাতে: send_notification',
          '- দৈনিক হিসাব, বিক্রি, বকেয়া, ক্যাশ বা স্টক ব্রিফিং চাইলে: daily_briefing (todayMetrics-এর আসল সংখ্যা ব্যবহার করে briefingData পূরণ করুন এবং সংক্ষিপ্ত ভয়েস-ফ্রেন্ডলি বাংলায় reply দিন)।',
        ]
          .filter(Boolean)
          .join('\n'),
      });

      const response = await callWithRetry(
        (model) =>
          ai.models.generateContent({
            model,
            contents: { parts },
            config: {
              systemInstruction:
                'আপনি গ্যাজেটস বার্ডের মাস্টার এআই অ্যাডমিন অ্যাসিস্ট্যান্ট। অ্যাডমিনের টেক্সট, ভয়েস এবং ছবি বুঝে (বাংলা, বাংলিশ, ইংরেজি ও আঞ্চলিক ভাষা সহ) নিখুঁত JSON অ্যাকশন ও বাংলা উত্তর দিন।',
              maxOutputTokens: 900,
              thinkingConfig: {
                thinkingLevel:
                  model === 'gemini-3.5-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
              },
              responseMimeType: 'application/json',
              responseSchema: adminCommandSchema,
            },
          }),
        ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        hasAudio || Boolean(imageBase64) ? 18000 : 12000
      );

      const rawText = (response.text ?? '{}').trim();
      let parsed: any = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { reply: 'কমান্ড প্রক্রিয়া করা হয়েছে।', actions: [] };
      }

      if (attachedImageUrl && Array.isArray(parsed.actions)) {
        for (const act of parsed.actions) {
          if (
            (act.type === 'add_product' || act.type === 'update_product') &&
            act.productData &&
            !act.productData.imageUrl
          ) {
            act.productData.imageUrl = attachedImageUrl;
          }
        }
      }

      res.json({
        transcript: typeof parsed.transcript === 'string' ? parsed.transcript.trim() : '',
        reply: parsed.reply || 'কমান্ড সফলভাবে সম্পন্ন হয়েছে।',
        actions: Array.isArray(parsed.actions) ? parsed.actions : [],
      });
    } catch (err) {
      res.status(502).json({ error: formatGeminiError(err, 'এআই কমান্ড এক্সিকিউট করতে সমস্যা হয়েছে।') });
    }
  });

  // --- WHATSAPP CUSTOMER NOTIFICATION API ROUTES ---
  const extractAdminToken = async (req: express.Request): Promise<boolean> => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return false;
    return verifyAdminFirebaseToken(token);
  };

  app.get('/api/whatsapp/status', async (req, res) => {
    if (!(await extractAdminToken(req))) {
      res.status(403).json({ error: 'অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }
    const token = (process.env['WHATSAPP_ACCESS_TOKEN'] || '').trim();
    const phoneId = (process.env['WHATSAPP_PHONE_NUMBER_ID'] || '').trim();
    res.json({
      cloudApiConfigured: Boolean(token && /^\d{4,30}$/.test(phoneId)),
    });
  });

  app.post('/api/whatsapp/send', async (req, res) => {
    if (!(await extractAdminToken(req))) {
      res.status(403).json({ error: 'হোয়াটসঅ্যাপ নোটিফিকেশন পাঠাতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }

    const token = (process.env['WHATSAPP_ACCESS_TOKEN'] || '').trim();
    const phoneNumberId = (process.env['WHATSAPP_PHONE_NUMBER_ID'] || '').trim();
    if (!token || !/^\d{4,30}$/.test(phoneNumberId)) {
      res.status(400).json({
        error:
          'সার্ভার থেকে স্বয়ংক্রিয় পাঠাতে Settings > Secrets-এ WHATSAPP_ACCESS_TOKEN ও WHATSAPP_PHONE_NUMBER_ID দিন। অথবা নিচের সরাসরি WhatsApp বাটন ব্যবহার করে ফ্রি পাঠান।',
      });
      return;
    }

    const rawRecipients = Array.isArray(req.body?.recipients) ? req.body.recipients.slice(0, 50) : [];
    const baseMessage =
      typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1500) : '';

    if (rawRecipients.length === 0 || !baseMessage) {
      res.status(400).json({ error: 'অন্তত একজন ক্রেতা এবং বার্তা লিখুন।' });
      return;
    }

    const results: Array<{
      id: string;
      name: string;
      whatsappNumber: string;
      ok: boolean;
      error?: string;
    }> = [];

    for (const item of rawRecipients) {
      const rec = item as { id?: unknown; name?: unknown; whatsappNumber?: unknown };
      const id = typeof rec.id === 'string' ? rec.id.slice(0, 128) : '';
      const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 100) : 'ক্রেতা';
      const digits =
        typeof rec.whatsappNumber === 'string' ? rec.whatsappNumber.replace(/\D/g, '') : '';

      if (!/^\d{8,15}$/.test(digits)) {
        results.push({ id, name, whatsappNumber: digits, ok: false, error: 'অবৈধ নম্বর' });
        continue;
      }

      const personalized = baseMessage.replace(/\{name\}/gi, name || 'ক্রেতা');

      try {
        const waRes = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: digits,
              type: 'text',
              text: {
                preview_url: true,
                body: personalized,
              },
            }),
          }
        );

        const waJson = (await waRes.json()) as { error?: { message?: string } };
        if (!waRes.ok || waJson.error) {
          results.push({
            id,
            name,
            whatsappNumber: digits,
            ok: false,
            error: waJson.error?.message || 'WhatsApp API থেকে পাঠানো যায়নি',
          });
        } else {
          results.push({ id, name, whatsappNumber: digits, ok: true });
        }
      } catch {
        results.push({
          id,
          name,
          whatsappNumber: digits,
          ok: false,
          error: 'নেটওয়ার্ক ত্রুটি',
        });
      }
    }

    const sentCount = results.filter((r) => r.ok).length;
    res.json({ sentCount, totalCount: results.length, results });
  });

  // --- COURIER BOOKING & SSRF-SAFE WEBHOOK DISPATCH ---
  const isSafePublicHttpsUrl = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        !host ||
        host === 'localhost' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        host === '::1' ||
        host.startsWith('fc') ||
        host.startsWith('fd') ||
        host.startsWith('fe80')
      ) {
        return false;
      }
      if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
        const octets = host.split('.').map(Number);
        if (
          octets[0] === 0 ||
          octets[0] === 10 ||
          octets[0] === 127 ||
          (octets[0] === 169 && octets[1] === 254) ||
          (octets[0] === 192 && octets[1] === 168) ||
          (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
        ) {
          return false;
        }
      }
      return true;
    } catch {
      return false;
    }
  };

  app.post('/api/admin/courier-book', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const admin = token ? await verifyAdminUser(token) : { ok: false as const };
    if (!admin.ok) {
      res.status(403).json({ error: 'কুরিয়ার বুকিং করতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }

    const body = (req.body || {}) as {
      orderId?: string;
      orderNumber?: string;
      customerName?: string;
      customerPhone?: string;
      shippingAddress?: string;
      codAmount?: number;
      courierProvider?: 'steadfast' | 'pathao' | 'redx' | 'custom';
      note?: string;
      webhookUrl?: string;
    };

    const orderNumber = typeof body.orderNumber === 'string' ? body.orderNumber.trim().slice(0, 30) : '';
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 100) : '';
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim().slice(0, 30) : '';
    const shippingAddress =
      typeof body.shippingAddress === 'string' ? body.shippingAddress.trim().slice(0, 300) : '';
    const codAmount = Math.max(0, Math.round(Number(body.codAmount || 0)));
    const provider =
      body.courierProvider === 'steadfast' ||
      body.courierProvider === 'pathao' ||
      body.courierProvider === 'redx' ||
      body.courierProvider === 'custom'
        ? body.courierProvider
        : 'steadfast';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';

    if (!orderNumber || !customerName || !customerPhone || !shippingAddress) {
      res.status(400).json({ error: 'অর্ডার নম্বর, ক্রেতার নাম, ফোন ও ঠিকানা প্রয়োজন।' });
      return;
    }

    const bookedAt = new Date().toISOString();
    const providerLabel =
      provider === 'steadfast'
        ? 'Steadfast'
        : provider === 'pathao'
          ? 'Pathao'
          : provider === 'redx'
            ? 'RedX'
            : 'Custom Courier';

    let trackingId = '';
    let liveApiBooked = false;

    const sfKey = (process.env['STEADFAST_API_KEY'] || '').trim();
    const sfSecret = (process.env['STEADFAST_SECRET_KEY'] || '').trim();

    if (provider === 'steadfast' && sfKey && sfSecret) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const sfRes = await fetch('https://portal.steadfast.com.bd/api/v1/create_order', {
          method: 'POST',
          headers: {
            'Api-Key': sfKey,
            'Secret-Key': sfSecret,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            invoice: orderNumber,
            recipient_name: customerName,
            recipient_phone: customerPhone,
            recipient_address: shippingAddress,
            cod_amount: codAmount,
            note: note || `Gadgets Bird Order ${orderNumber}`,
          }),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (sfRes.ok) {
          const sfJson = (await sfRes.json()) as {
            consignment?: { tracking_code?: string; consignment_id?: string | number };
          };
          const code =
            sfJson.consignment?.tracking_code ||
            (sfJson.consignment?.consignment_id ? String(sfJson.consignment.consignment_id) : '');
          if (code) {
            trackingId = code.slice(0, 80);
            liveApiBooked = true;
          }
        }
      } catch {
        // Fall through to structured local consignment dispatch below
      }
    }

    if (!trackingId) {
      const prefix =
        provider === 'steadfast' ? 'SF' : provider === 'pathao' ? 'PT' : provider === 'redx' ? 'RX' : 'GB';
      const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
      trackingId = `${prefix}-${orderNumber.replace(/[^A-Z0-9]/gi, '').slice(-8)}-${suffix}`.slice(0, 80);
    }

    let webhookDelivered = false;
    const rawWebhook = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
    if (rawWebhook && isSafePublicHttpsUrl(rawWebhook)) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const whRes = await fetch(rawWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'courier_booked',
            orderId: body.orderId || '',
            orderNumber,
            courierName: providerLabel,
            courierTrackingId: trackingId,
            codAmount,
            bookedAt,
          }),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        webhookDelivered = whRes.ok;
      } catch {
        webhookDelivered = false;
      }
    }

    res.json({
      courierName: providerLabel,
      courierTrackingId: trackingId,
      courierBookedAt: bookedAt,
      liveApiBooked,
      webhookDelivered,
    });
  });

  // --- EXTERNAL SUPPLIER APP STOREFRONT API PROXY (Key stays strictly server-side in env/Secrets) ---
  const COLOR_HEX_MAP: Record<string, string> = {
    black: '#111827',
    white: '#F8FAFC',
    red: '#EF4444',
    blue: '#3B82F6',
    navy: '#1E3A8A',
    green: '#10B981',
    yellow: '#F59E0B',
    orange: '#F97316',
    pink: '#EC4899',
    purple: '#8B5CF6',
    grey: '#6B7280',
    gray: '#6B7280',
    brown: '#92400E',
    gold: '#D97706',
    silver: '#9CA3AF',
    beige: '#D6C7B2',
    maroon: '#881337',
  };

  const getSupplierApiConfig = () => {
    const rawBase = (
      process.env.SUPPLIER_API_BASE_URL || 'https://api.businesskoro.com/api/v1/storefront'
    )
      .trim()
      .replace(/\/+$/, '');
    const apiKey = (process.env.SUPPLIER_API_KEY || '').trim();
    const domain = (process.env.SUPPLIER_API_DOMAIN || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    let validBaseUrl = '';
    try {
      const parsed = new URL(rawBase);
      if (parsed.protocol === 'https:') {
        validBaseUrl = rawBase;
      }
    } catch {
      validBaseUrl = '';
    }
    return {
      configured: Boolean(validBaseUrl && apiKey),
      baseUrl: validBaseUrl,
      apiKey,
      domain,
    };
  };

  const sanitizeSupplierId = (raw: unknown, fallbackIdx: number): string => {
    const base = String(raw ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 110);
    return base ? `sup_${base}` : `sup_item_${fallbackIdx + 1}`;
  };

  const safeHttpUrl = (raw: unknown): string => {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 500) return '';
    try {
      const u = new URL(trimmed);
      if (u.protocol === 'https:' || u.protocol === 'http:') return trimmed;
    } catch {
      return '';
    }
    return '';
  };

  app.get('/api/supplier/status', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !(await verifyAdminFirebaseToken(token))) {
      res.status(403).json({ error: 'সাপ্লায়ার API স্ট্যাটাস দেখতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }
    const cfg = getSupplierApiConfig();
    res.json({
      configured: cfg.configured,
      baseUrl: cfg.baseUrl,
      domain: cfg.domain,
    });
  });

  app.post('/api/supplier/sync-products', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !(await verifyAdminFirebaseToken(token))) {
      res.status(403).json({ error: 'প্রোডাক্ট সিঙ্ক করতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }

    const cfg = getSupplierApiConfig();
    if (!cfg.configured) {
      res.status(503).json({
        error:
          'সার্ভারে SUPPLIER_API_KEY সেট করা নেই। Settings > Secrets প্যানেলে SUPPLIER_API_KEY (ও প্রয়োজনে SUPPLIER_API_BASE_URL) যুক্ত করে আবার চেষ্টা করুন।',
      });
      return;
    }

    try {
      const headers: Record<string, string> = {
        'x-api-key': cfg.apiKey,
        'Content-Type': 'application/json',
      };
      if (cfg.domain) {
        headers['x-domain'] = cfg.domain;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const upstreamRes = await fetch(`${cfg.baseUrl}/products`, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const rawText = await upstreamRes.text();
      let parsed: unknown = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsed = null;
      }

      if (!upstreamRes.ok) {
        const msg =
          parsed && typeof parsed === 'object' && 'message' in parsed
            ? String((parsed as { message?: unknown }).message)
            : `HTTP ${upstreamRes.status}`;
        res.status(502).json({
          error: `সাপ্লায়ার API থেকে প্রোডাক্ট আনা যায়নি (${msg})।`,
        });
        return;
      }

      const rootObj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
      const rawItems = Array.isArray(parsed)
        ? parsed
        : Array.isArray(rootObj.data)
          ? rootObj.data
          : Array.isArray(rootObj.products)
            ? rootObj.products
            : [];

      const products = rawItems
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .slice(0, 100)
        .map((item, idx) => {
          const id = sanitizeSupplierId(item.id ?? item._id ?? item.sku ?? idx, idx);
          const title = String(item.name ?? item.title ?? `Product ${idx + 1}`).trim().slice(0, 120) || `Product ${idx + 1}`;
          const categoryRaw =
            typeof item.category === 'string'
              ? item.category
              : item.category && typeof item.category === 'object' && 'name' in item.category
                ? String((item.category as { name?: unknown }).name ?? '')
                : 'General';
          const category = categoryRaw.trim().slice(0, 50) || 'General';
          const brand = String(item.brand ?? 'Store').trim().slice(0, 60) || 'Store';
          const costPrice = Number(item.resellerPrice ?? item.costPrice ?? item.wholesalePrice ?? 0);
          const suggestedPrice = Number(item.suggestedPrice ?? item.price ?? item.sellingPrice ?? costPrice);
          const minRecommended = Number(item.minRecommendedPrice ?? item.minSellingPrice ?? costPrice);
          const price = Number.isFinite(suggestedPrice) && suggestedPrice >= 0 ? Math.min(100000000, suggestedPrice) : 0;
          const resellerPrice =
            Number.isFinite(costPrice) && costPrice >= 0 ? Math.min(100000000, costPrice) : undefined;
          const inStockBool = item.inStock !== false;
          const rawStock = Number(item.stock ?? item.quantity ?? (inStockBool ? 25 : 0));
          const stock = Number.isFinite(rawStock) ? Math.max(0, Math.min(1000000, Math.round(rawStock))) : inStockBool ? 25 : 0;
          const status = !inStockBool || stock === 0 ? 'out_of_stock' : stock <= 5 ? 'low_stock' : 'in_stock';
          const description = String(item.description ?? '').trim().slice(0, 1200);

          const rawImages = Array.isArray(item.images)
            ? item.images
            : item.imageUrl || item.image
              ? [item.imageUrl ?? item.image]
              : [];
          const galleryImages = rawImages
            .map((img) => safeHttpUrl(img))
            .filter(Boolean)
            .slice(0, 12);
          const imageUrl = galleryImages[0] || safeHttpUrl(item.thumbnail) || '';
          const videoLink = safeHttpUrl(item.videoUrl ?? item.videoLink);

          const rawVariants = Array.isArray(item.variants) ? item.variants : [];
          const colorMap = new Map<string, { name: string; hex: string; stock?: number }>();
          for (const v of rawVariants) {
            if (!v || typeof v !== 'object') continue;
            const vObj = v as Record<string, unknown>;
            const cName = String(vObj.color ?? vObj.name ?? '').trim().slice(0, 40);
            if (!cName || colorMap.has(cName.toLowerCase())) continue;
            const rawHex = typeof vObj.hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(vObj.hex) ? vObj.hex : '';
            const mappedHex = rawHex || COLOR_HEX_MAP[cName.toLowerCase()] || '#4F46E5';
            const vInStock = vObj.inStock !== false;
            colorMap.set(cName.toLowerCase(), {
              name: cName,
              hex: mappedHex,
              stock: vInStock ? stock : 0,
            });
            if (colorMap.size >= 12) break;
          }
          const colors = Array.from(colorMap.values());

          return {
            id,
            title,
            category,
            brand,
            price,
            ...(resellerPrice !== undefined ? { resellerPrice } : {}),
            ...(Number.isFinite(minRecommended) && minRecommended >= 0
              ? { suggestedSellMin: Math.min(100000000, minRecommended) }
              : {}),
            ...(Number.isFinite(price) && price > 0
              ? { suggestedSellMax: Math.min(100000000, Math.round(price * 1.35)) }
              : {}),
            stock,
            status,
            description,
            imageUrl,
            photoLink: imageUrl,
            videoLink,
            galleryImages,
            ...(colors.length > 0 ? { colors } : {}),
            featured: false,
            isActive: true,
            sortOrder: idx,
          };
        });

      const deliveryCharges =
        rootObj.deliveryCharges && typeof rootObj.deliveryCharges === 'object'
          ? (rootObj.deliveryCharges as Record<string, unknown>)
          : undefined;

      res.json({
        count: products.length,
        products,
        deliveryCharges,
        syncedAt: new Date().toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'নেটওয়ার্ক ত্রুটি';
      res.status(502).json({ error: `সাপ্লায়ার API কল ব্যর্থ হয়েছে: ${msg}` });
    }
  });

  app.post('/api/supplier/orders', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !(await verifyAdminFirebaseToken(token))) {
      res.status(403).json({ error: 'সাপ্লায়ার অর্ডার পাঠাতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }

    const cfg = getSupplierApiConfig();
    if (!cfg.configured) {
      res.status(503).json({
        error: 'সার্ভারে SUPPLIER_API_KEY সেট করা নেই। Settings > Secrets থেকে যুক্ত করুন।',
      });
      return;
    }

    try {
      const headers: Record<string, string> = {
        'x-api-key': cfg.apiKey,
        'Content-Type': 'application/json',
      };
      if (cfg.domain) headers['x-domain'] = cfg.domain;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const upstreamRes = await fetch(`${cfg.baseUrl}/orders`, {
        method: 'POST',
        headers,
        body: JSON.stringify(req.body ?? {}),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const text = await upstreamRes.text();
      let data: unknown = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { raw: text };
      }
      res.status(upstreamRes.status).json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'নেটওয়ার্ক ত্রুটি';
      res.status(502).json({ error: `সাপ্লায়ার অর্ডার পাঠানো যায়নি: ${msg}` });
    }
  });

  app.get('/api/supplier/orders/external/:externalOrderId', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !(await verifyAdminFirebaseToken(token))) {
      res.status(403).json({ error: 'অর্ডারের অবস্থা দেখতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }

    const cfg = getSupplierApiConfig();
    if (!cfg.configured) {
      res.status(503).json({
        error: 'সার্ভারে SUPPLIER_API_KEY সেট করা নেই। Settings > Secrets প্যানেল থেকে সেট করুন।',
      });
      return;
    }

    const externalOrderId = (req.params.externalOrderId || '').trim();
    if (!externalOrderId || externalOrderId.length > 120) {
      res.status(400).json({ error: 'অবৈধ externalOrderId।' });
      return;
    }

    try {
      const headers: Record<string, string> = {
        'x-api-key': cfg.apiKey,
        'Content-Type': 'application/json',
      };
      if (cfg.domain) headers['x-domain'] = cfg.domain;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstreamRes = await fetch(
        `${cfg.baseUrl}/orders/external/${encodeURIComponent(externalOrderId)}`,
        {
          method: 'GET',
          headers,
          signal: controller.signal,
        }
      );
      clearTimeout(timeout);

      const text = await upstreamRes.text();
      let data: unknown = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { raw: text };
      }
      res.status(upstreamRes.status).json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'নেটওয়ার্ক ত্রুটি';
      res.status(502).json({ error: `অর্ডারের অবস্থা পাওয়া যায়নি: ${msg}` });
    }
  });

  app.get('/api/supplier/orders/:orderId', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !(await verifyAdminFirebaseToken(token))) {
      res.status(403).json({ error: 'অর্ডারের অবস্থা দেখতে অ্যাডমিন লগইন প্রয়োজন।' });
      return;
    }

    const cfg = getSupplierApiConfig();
    if (!cfg.configured) {
      res.status(503).json({
        error: 'সার্ভারে SUPPLIER_API_KEY সেট করা নেই।',
      });
      return;
    }

    const orderId = (req.params.orderId || '').trim();
    if (!orderId || orderId.length > 120) {
      res.status(400).json({ error: 'অবৈধ অর্ডার আইডি।' });
      return;
    }

    try {
      const headers: Record<string, string> = {
        'x-api-key': cfg.apiKey,
        'Content-Type': 'application/json',
      };
      if (cfg.domain) headers['x-domain'] = cfg.domain;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstreamRes = await fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}`, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const text = await upstreamRes.text();
      let data: unknown = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { raw: text };
      }
      res.status(upstreamRes.status).json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'নেটওয়ার্ক ত্রুটি';
      res.status(502).json({ error: `অর্ডারের অবস্থা পাওয়া যায়নি: ${msg}` });
    }
  });

  // Lightweight cached Bangla translation endpoint for storefront products
  const bnTranslationCache = new Map<string, string>();
  app.post('/api/translate-bn', async (req, res) => {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const cleanItems: Array<{ key: string; text: string }> = [];
    for (const entry of rawItems.slice(0, 30)) {
      const key = typeof entry?.key === 'string' ? entry.key.trim().slice(0, 64) : '';
      const text = typeof entry?.text === 'string' ? entry.text.trim().slice(0, 1200) : '';
      if (key && text) cleanItems.push({ key, text });
    }
    if (cleanItems.length === 0) {
      res.json({ translations: {} });
      return;
    }

    const result: Record<string, string> = {};
    const missing: Array<{ key: string; text: string }> = [];
    for (const item of cleanItems) {
      const hit = bnTranslationCache.get(item.key);
      if (hit) {
        result[item.key] = hit;
      } else {
        missing.push(item);
      }
    }

    if (missing.length === 0 || !ai) {
      res.json({ translations: result });
      return;
    }

    try {
      const response = await callWithRetry(
        (model) =>
          ai.models.generateContent({
            model,
            contents:
              'Translate each e-commerce product field value below from English to clear, natural Bengali (বাংলা). Keep brand names, model numbers (like XG88, Bluetooth 5.3, 10000mAh, USB-C), specs, and prices accurate. Preserve line breaks and bullet points inside descriptions. Return strictly valid JSON with shape {"translations":{"<key>":"<bangla text>"}}.\n\nInput:\n' +
              JSON.stringify(missing),
            config: {
              temperature: 0.1,
              maxOutputTokens: 2048,
              responseMimeType: 'application/json',
              thinkingConfig: {
                thinkingLevel:
                  model === 'gemini-3.5-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
              },
            },
          }),
        ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        10000
      );

      const rawText = (response.text || '').trim();
      const parsed = rawText ? (JSON.parse(rawText) as { translations?: Record<string, unknown> }) : {};
      const map = parsed?.translations && typeof parsed.translations === 'object' ? parsed.translations : {};
      for (const item of missing) {
        const val = map[item.key];
        if (typeof val === 'string' && val.trim()) {
          const cleanVal = val.trim().slice(0, 1200);
          result[item.key] = cleanVal;
          if (bnTranslationCache.size > 1200) {
            const firstKey = bnTranslationCache.keys().next().value;
            if (firstKey) bnTranslationCache.delete(firstKey);
          }
          bnTranslationCache.set(item.key, cleanVal);
        }
      }
      res.json({ translations: result });
    } catch {
      res.json({ translations: result });
    }
  });

  // Ensure /api/* always returns JSON, never HTML fallback
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'অনুরোধকৃত এপিআই পাথ পাওয়া যায়নি।' });
  });

  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status =
      typeof (err as { status?: number })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      status === 413
        ? 'আপলোড করা ফাইল বা ভয়েস বার্তাটি অনেক বড়। অনুগ্রহ করে ছোট ফাইল বা সংক্ষিপ্ত ভয়েস দিন।'
        : 'সার্ভারে সাময়িক ত্রুটি হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Gadgets Bird server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

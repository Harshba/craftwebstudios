import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { MongoClient } from 'mongodb';

const port = Number(process.env.PORT || process.env.API_PORT || 3001);
const host = process.env.API_HOST || '0.0.0.0';
const mongoUri = process.env.MONGODB_URI;
if (!mongoUri || !/^mongodb(?:\+srv)?:\/\//i.test(mongoUri)) {
  throw new Error('Set MONGODB_URI to a valid MongoDB connection string in .env.');
}
let mongoClient;
try {
  mongoClient = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 10_000 });
  await mongoClient.connect();
} catch {
  console.error('MongoDB connection failed. Check MONGODB_URI, encoded credentials, and the Atlas network allowlist.');
  process.exit(1);
}
const database = mongoClient.db(process.env.MONGODB_DB || 'CraftWebStudios');
const inquiries = database.collection('inquiries');
try {
  await inquiries.createIndex({ createdAt: -1 });
  await inquiries.createIndex({ id: 1 }, { unique: true });
} catch (error) {
  console.error('MongoDB initialization failed:', error?.code || error?.name || 'unknown error');
  await mongoClient.close();
  process.exit(1);
}
const pageSpeedKey = process.env.PAGESPEED_API_KEY;
const allowedOrigins = new Set(
  [
    'https://craftwebstudios.in',
    'https://www.craftwebstudios.in',
    ...(process.env.CORS_ORIGINS || '').split(','),
  ].map((origin) => origin.trim()).filter(Boolean),
);

const buckets = new Map();
function rateAllowed(ip) {
  const now = Date.now();
  const bucket = buckets.get(ip);
  if (!bucket || now - bucket.start > 10 * 60_000) {
    buckets.set(ip, { start: now, count: 1 });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= 5;
}

function respond(res, status, payload) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 16_384) throw new Error('payload_too_large');
  }
  return JSON.parse(body);
}

const server = createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '86400');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    if (!origin || !allowedOrigins.has(origin)) return respond(res, 403, { error: 'Origin not allowed.' });
    res.writeHead(204);
    return res.end();
  }
  const path = new URL(req.url || '/', 'http://localhost').pathname;
  if (req.method === 'GET' && path === '/api/health') {
    try {
      await database.command({ ping: 1 });
      return respond(res, 200, { ok: true, database: 'mongodb' });
    } catch {
      return respond(res, 503, { ok: false, error: 'Database unavailable.' });
    }
  }
  if (req.method === 'GET' && path === '/api/admin/inquiries') {
    const token = process.env.ADMIN_TOKEN || '';
    const provided = req.headers.authorization?.replace(/^Bearer\s+/i, '') || '';
    const expectedBytes = Buffer.from(token);
    const providedBytes = Buffer.from(provided);
    if (!token || expectedBytes.length !== providedBytes.length || !timingSafeEqual(expectedBytes, providedBytes)) {
      return respond(res, 401, { error: 'Unauthorized' });
    }
    const limit = Math.min(500, Math.max(1, Number(new URL(req.url || '/', 'http://localhost').searchParams.get('limit')) || 100));
    return respond(res, 200, { inquiries: await inquiries.find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(limit).toArray() });
  }
  if (!path.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return respond(res, 404, { error: 'Not found' });
    try {
      const html = await readFile(new URL('../dist/index.html', import.meta.url));
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
      });
      return res.end(req.method === 'HEAD' ? undefined : html);
    } catch {
      return respond(res, 503, { error: 'Frontend build not found. Run npm run build before starting the production server.' });
    }
  }
  if (req.method !== 'POST' || !['/api/inquiries', '/api/audit-requests', '/api/audits'].includes(path)) {
    return respond(res, 404, { error: 'Not found' });
  }
  const ip = req.socket.remoteAddress || 'unknown';
  if (!rateAllowed(ip)) return respond(res, 429, { error: 'Too many submissions. Please try again later.' });
  if (!req.headers['content-type']?.includes('application/json')) {
    return respond(res, 415, { error: 'Expected JSON request body.' });
  }

  let body;
  try {
    body = await readJson(req);
  } catch (error) {
    const tooLarge = error instanceof Error && error.message === 'payload_too_large';
    return respond(res, tooLarge ? 413 : 400, { error: tooLarge ? 'Request is too large.' : 'Invalid JSON.' });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return respond(res, 400, { error: 'Expected a JSON object.' });
  }

  if (path === '/api/audits') {
    let target;
    try {
      const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
      target = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
      if (!['http:', 'https:'].includes(target.protocol) || !target.hostname.includes('.') ||
          target.username || target.password || target.hostname === 'localhost' || target.hostname.endsWith('.localhost')) {
        throw new Error('invalid_url');
      }
    } catch {
      return respond(res, 422, { error: 'Enter a valid public website address.' });
    }
    const strategy = body.strategy === 'desktop' ? 'desktop' : 'mobile';
    const params = new URLSearchParams({ url: target.href, strategy });
    for (const category of ['performance', 'accessibility', 'best-practices', 'seo']) params.append('category', category);
    if (pageSpeedKey) params.set('key', pageSpeedKey);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 55_000);
    try {
      const upstream = await fetch(`https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, { signal: controller.signal });
      const report = await upstream.json();
      if (!upstream.ok) {
        console.warn('PageSpeed API error:', upstream.status, report?.error?.message || 'unknown error');
        const status = upstream.status === 429 ? 503 : 502;
        return respond(res, status, { error: upstream.status === 429 ? 'The audit service is busy. Please try again shortly.' : 'The audit service could not analyze this page. Check the address and try again.' });
      }
      const lighthouse = report.lighthouseResult;
      if (!lighthouse?.categories) return respond(res, 502, { error: 'The audit service returned an incomplete report.' });
      const score = (category) => Math.round((lighthouse.categories[category]?.score ?? 0) * 100);
      const findings = Object.values(lighthouse.audits || {})
        .filter((audit) => audit.score !== null && audit.score < 0.9 && !['notApplicable', 'manual', 'informative', 'diagnostic'].includes(audit.scoreDisplayMode))
        .sort((a, b) => (a.score ?? 1) - (b.score ?? 1))
        .slice(0, 6)
        .map((audit) => ({ text: `${audit.title}${audit.displayValue ? ` — ${audit.displayValue}` : ''}`, status: (audit.score ?? 1) < 0.5 ? 'urgent' : 'warning' }));
      const scores = {
        performance: score('performance'),
        accessibility: score('accessibility'),
        bestPractices: score('best-practices'),
        seo: score('seo'),
      };
      return respond(res, 200, {
        url: lighthouse.finalDisplayedUrl || target.href,
        strategy,
        overallScore: Math.round(Object.values(scores).reduce((total, value) => total + value, 0) / Object.keys(scores).length),
        ...scores,
        findings,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'AbortError';
      return respond(res, timedOut ? 504 : 502, { error: timedOut ? 'The audit took too long. Please try again.' : 'Could not reach the audit service.' });
    } finally {
      clearTimeout(timeout);
    }
  }

  if (path === '/api/audit-requests') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : '';
    let auditUrl;
    try {
      const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
      auditUrl = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
      if (!['http:', 'https:'].includes(auditUrl.protocol) || !auditUrl.hostname.includes('.')) throw new Error('invalid_url');
    } catch {
      return respond(res, 422, { error: 'Enter a valid public website address.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond(res, 422, { error: 'Enter a valid email address.' });
    const id = randomUUID();
    try {
      await inquiries.insertOne({
        id, name: 'Website audit request', email, company: '', websiteUrl: auditUrl.href,
        budget: 'Free website audit', message: 'Please follow up with a detailed website audit.',
        preferredContact: 'email', createdAt: new Date(),
      });
    } catch (error) {
      console.error('Failed to store audit request:', error?.code || error?.name || 'unknown error');
      return respond(res, 500, { error: 'We could not save your request. Please try again.' });
    }
    return respond(res, 201, { ok: true, reference: `CW-${id.slice(0, 8).toUpperCase()}` });
  }

  // Hidden honeypot field used to filter basic automated spam.
  if (typeof body.website === 'string' && body.website.trim()) return respond(res, 201, { ok: true });
  const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
  const inquiry = {
    name: clean(body.name, 120),
    email: clean(body.email, 254).toLowerCase(),
    company: clean(body.company, 160),
    websiteUrl: clean(body.websiteUrl, 300),
    budget: clean(body.budget, 100),
    message: clean(body.message, 5000),
    preferredContact: body.preferredContact === 'phone' ? 'phone' : 'email',
  };
  if (inquiry.name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inquiry.email) ||
      !inquiry.budget || inquiry.message.length < 3) {
    return respond(res, 422, { error: 'Please provide a valid name, email, budget, and project message.' });
  }

  const id = randomUUID();
  try {
    await inquiries.insertOne({ ...inquiry, id, createdAt: new Date() });
  } catch (error) {
    console.error('Failed to store inquiry:', error?.code || error?.name || 'unknown error');
    return respond(res, 500, { error: 'We could not save your inquiry. Please try again.' });
  }
  return respond(res, 201, { ok: true, reference: `CW-${id.slice(0, 8).toUpperCase()}` });
});

server.listen(port, host, () => console.log(`Inquiry API connected to MongoDB and listening on http://${host}:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(async () => { await mongoClient.close(); process.exit(0); }));
}

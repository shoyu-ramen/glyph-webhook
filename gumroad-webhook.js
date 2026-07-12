// Glyph license fulfillment webhook.
//
// Point Gumroad's Ping (Settings → Advanced → Ping) at:
//   https://your-host/gumroad?secret=<GLYPH_WEBHOOK_SECRET>
// On every sale this signs an Ed25519 Glyph license key and emails it to the
// buyer. Zero dependencies — Node's built-in crypto produces byte-identical
// signatures to the app's CryptoKit verifier.
//
// Env:
//   GLYPH_LICENSE_PRIVATE_KEY  (required) 32-byte Ed25519 seed, base64
//   GLYPH_WEBHOOK_SECRET       (recommended) shared secret in the Ping URL
//   GLYPH_SELLER_ID            (optional) reject pings from other sellers
//   RESEND_API_KEY             (optional) email delivery via resend.com
//   GLYPH_FROM_EMAIL           from address (default "Glyph <keys@example.com>")
//   PORT                       default 3000
'use strict';
const http = require('http');
const crypto = require('crypto');

// PKCS8 DER header for an Ed25519 private key wrapping a raw 32-byte seed.
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

function b64url(buf) {
  return Buffer.from(buf).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function privateKeyFromSeed(seedB64) {
  const seed = Buffer.from(seedB64, 'base64');
  if (seed.length !== 32) throw new Error('private key must be a 32-byte base64 seed');
  const der = Buffer.concat([ED25519_PKCS8_PREFIX, seed]);
  return crypto.createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
}

/** Sign a "<name> <email>" licensee string into a Glyph license key. */
function signLicense(licensee, seedB64 = process.env.GLYPH_LICENSE_PRIVATE_KEY) {
  const key = privateKeyFromSeed(seedB64);
  const payload = Buffer.from(licensee, 'utf8');
  const signature = crypto.sign(null, payload, key); // null algo = Ed25519
  return b64url(payload) + '.' + b64url(signature);
}

async function emailKey(to, name, key) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { sent: false, reason: 'no RESEND_API_KEY' };
  const from = process.env.GLYPH_FROM_EMAIL || 'Glyph <keys@example.com>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from, to,
      subject: 'Your Glyph license key',
      text: `Thanks for buying Glyph, ${name}!\n\n` +
            `Your license key:\n\n${key}\n\n` +
            `Activate it in the app: Glyph ▸ Unlock Glyph… → paste the key.\n\n` +
            `— Glyph`,
    }),
  });
  return { sent: res.ok, status: res.status };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200); return res.end('ok');
  }
  if (req.method !== 'POST') { res.writeHead(405); return res.end('method not allowed'); }

  const secret = process.env.GLYPH_WEBHOOK_SECRET;
  if (secret && url.searchParams.get('secret') !== secret) {
    res.writeHead(401); return res.end('unauthorized');
  }
  if (!process.env.GLYPH_LICENSE_PRIVATE_KEY) {
    res.writeHead(500); return res.end('server missing GLYPH_LICENSE_PRIVATE_KEY');
  }

  const params = new URLSearchParams(await readBody(req));
  const data = Object.fromEntries(params);

  const expectedSeller = process.env.GLYPH_SELLER_ID;
  if (expectedSeller && data.seller_id && data.seller_id !== expectedSeller) {
    res.writeHead(403); return res.end('wrong seller');
  }

  const email = data.email;
  if (!email) { res.writeHead(400); return res.end('missing email'); }
  const name = data.full_name || data.purchaser_name || email;
  const licensee = `${name} <${email}>`;

  let key, mail;
  try {
    key = signLicense(licensee);
    mail = await emailKey(email, name, key);
  } catch (err) {
    console.error('fulfillment error', err);
    res.writeHead(500); return res.end('signing failed');
  }

  console.log(JSON.stringify({ at: new Date().toISOString(), sale: data.sale_id, email, key, delivered: mail.sent }));
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true, delivered: mail.sent }));
}

module.exports = { signLicense, b64url };

if (require.main === module) {
  const port = process.env.PORT || 3000;
  http.createServer(handle).listen(port, () => console.log(`glyph webhook listening on :${port}`));
}

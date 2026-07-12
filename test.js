'use strict';
// The webhook must produce license keys the app accepts. Apple's CryptoKit
// signer is randomized (hedged Ed25519), so we verify *validity* against the
// public key, not byte-equality with a specific CryptoKit signature. The seed
// below is a THROWAWAY fixture (not the production key).
const crypto = require('crypto');
const { signLicense } = require('./gumroad-webhook');

const SEED = 'Hz8WNAkjJvcrWegCXMzWVH6srYwXF+4ZuVaIjgAX1dU=';
const PUB = '3CG3eiAiD1tJBr5xLk6ZwgicHrSR9i6mCU91I6gONGc=';
const LICENSEE = 'Fixture User <fixture@glyph.test>';

function unb64url(x) {
  return Buffer.from(x.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((x.length + 3) % 4), 'base64');
}

const key = signLicense(LICENSEE, SEED);
const [payload, signature] = key.split('.');

if (unb64url(payload).toString('utf8') !== LICENSEE) {
  console.error('FAIL — payload does not decode to the licensee');
  process.exit(1);
}

const spki = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(PUB, 'base64')]);
const pub = crypto.createPublicKey({ key: spki, format: 'der', type: 'spki' });
if (!crypto.verify(null, unb64url(payload), pub, unb64url(signature))) {
  console.error('FAIL — signature does not verify against the public key');
  process.exit(1);
}

console.log('PASS — webhook produces valid Glyph license keys the app accepts.');

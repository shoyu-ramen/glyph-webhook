# Glyph license fulfillment webhook

Auto-signs and emails a Glyph license key on every Gumroad sale. Zero
dependencies — Node's built-in Ed25519 produces byte-identical signatures to the
app's CryptoKit verifier (proven by `npm test`).

## Run locally

```sh
cd server
GLYPH_LICENSE_PRIVATE_KEY="<your 32-byte seed base64>" \
GLYPH_WEBHOOK_SECRET="<random string>" \
node gumroad-webhook.js       # listens on :3000
npm test                      # cross-impl signature check
```

## Deploy

**One click (Render, free):**

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/shoyu-ramen/glyph-webhook)

Click it, connect the repo, and enter `GLYPH_LICENSE_PRIVATE_KEY` (your secret seed)
+ `GLYPH_WEBHOOK_SECRET` (any random string) when prompted. Render reads
`render.yaml`. You get a URL like `https://glyph-webhook.onrender.com`.

Or any Node ≥18 host — Railway, Fly, a VPS, or a serverless function. Set these
environment variables (secrets):

| Var | Required | Purpose |
|---|---|---|
| `GLYPH_LICENSE_PRIVATE_KEY` | yes | 32-byte Ed25519 seed (base64) — your secret signing key |
| `GLYPH_WEBHOOK_SECRET` | recommended | shared secret; must match the `?secret=` in the Ping URL |
| `GLYPH_SELLER_ID` | optional | reject pings whose `seller_id` isn't yours |
| `RESEND_API_KEY` | optional | email delivery via [resend.com](https://resend.com); without it, the key is only logged |
| `GLYPH_FROM_EMAIL` | optional | from address, e.g. `Glyph <keys@yourdomain.com>` |
| `PORT` | optional | default 3000 |

## Point Gumroad at it

Gumroad → **Settings → Advanced → Ping**, set the URL to:

```
https://your-host/gumroad?secret=<GLYPH_WEBHOOK_SECRET>
```

On each sale Gumroad POSTs the buyer's `email` and `full_name`; the webhook signs
`"Name <email>"` into a license key and emails it. The buyer pastes it into
**Glyph ▸ Unlock Glyph…**.

## Test without a real sale

```sh
curl -s -X POST "http://localhost:3000/gumroad?secret=$GLYPH_WEBHOOK_SECRET" \
  --data-urlencode "email=buyer@example.com" \
  --data-urlencode "full_name=Ada Lovelace" \
  --data-urlencode "sale_id=TEST123"
```

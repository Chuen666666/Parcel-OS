# Parcel OS development guide

## Product scope

- Use [README.md](README.md) for the product scope, roadmap, and public deployment. This guide covers engineering decisions and verification.
- Maintain the Traditional Chinese and English interface in `site/i18n.js`. Use Traditional Chinese as the default. Translate interface text when displaying it and keep saved values and user-provided names unchanged. Bring English public documents up to date at release milestones. Use [CONTRIBUTING.md](CONTRIBUTING.md) for the public contribution workflow.
- The first release is a responsive web app and PWA for shoppers in Taiwan. Gmail is the only automatic source. Support scheduled read-only sync, text import, and screenshot import on iOS and Android. Consider other automated sources or native clients when usage warrants them.
- `site/` contains the public introduction at `/` and the dashboard at `/parcels/`. Signed-in visitors on the home page go to their dashboard and can open the introduction through `/?view=about`. Sample parcels are opt-in for guests. Next.js and the production Cloudflare Worker share the TypeScript API in `server/` and the Supabase data model.
- Browser extensions and iOS Share Extensions are out of scope. Use user-directed text import for sources that lack authorized automated access. Use official carrier APIs or tracking links and respect website access restrictions.

## Data and ingestion

- PostgreSQL is the source of truth. Model orders, packages, payments, source connections, and events separately. An order can have multiple packages. Payment state, including money due and refunds, is independent of fulfillment. Keep merchant IDs, recipient aliases, and carrier tracking identifiers scoped appropriately.
- Normalize incoming MIME, safe HTML, and plain text before classification. Keep classification, field extraction, matching, and transition validation separate. Account for marketing messages that reuse transactional wording. Use versioned merchant templates with fixtures and generic extraction for unfamiliar merchants.
- Gmail prefers inline `text/plain` and extracts visible text from `text/html` when needed. Keep HTML and attachments out of stored review records. A notification about arrival at a pickup location should suggest pickup rather than completed delivery.
- Prefer exact merchant order IDs, carrier-scoped tracking numbers, or verified payment references. Route ambiguous matches to review. Store source evidence and event time for accepted changes, and maintain an auditable event history. Keep cancellation, return, refund, and pickup evidence distinct.
- Both pasted text and Gmail reviews use the same preview and matching flow. A new tracking number distinguishes split shipments; an existing placeholder can take that number when it is the only compatible parcel. Imported fulfillment updates only advance the stored state.
- Screenshot import runs Tesseract.js in a browser worker with same-origin language and runtime assets. Feed recognized text into the same editable notice field before matching. Do not send or store the image. Keep the static interface unless a feature warrants a framework.
- Make message processing, order creation, and event application idempotent across retries and concurrent workers. Persist processing results before advancing the Gmail history cursor. Handle missing or expired cursors with resync and revoked access with reauthorization. Later push notifications are sync hints and must support catch-up polling.
- Keep AI off by default. AI-generated field suggestions require deterministic validation before they can affect verified records.

## Security and privacy

- Keep Gmail tokens and privileged Supabase credentials server-side. Give each connection the minimum necessary scope and allow revocation. Apply RLS to user-owned data exposed through Supabase and verify tenant isolation.
- Use Google sign-in through the official Firebase Authentication SDK. Treat Firebase identity and Gmail read authorization as separate grants. Verify Firebase ID tokens on the server before accessing account data.
- Minimize stored source content and retain only what supports the user's workflow and evidence trail. Define retention, deletion, and export behavior before storing real mail. Never commit or log private messages, keys, addresses, or pickup codes. Use only synthetic or de-identified fixtures.
- Validate inbound webhooks and handle messages and pasted content as untrusted input. Use supported access paths for OAuth, provider integrations, and carrier tracking.

## Development and deployment

- Prefer descriptive names and clear control flow to code comments. Keep comments for non-obvious constraints or reasons that the code cannot express.
- Use this guide for durable decisions, useful implementation trade-offs, unsuccessful approaches worth remembering, and plans. Add a directory-level `AGENTS.md` when that directory has guidance of its own.
- Use the Node.js and pnpm versions documented in [README.md](README.md) and pinned in `.node-version` and `package.json`. Regenerate `pnpm-lock.yaml` when dependencies change.
- Write UTF-8 text with LF line endings and a final newline. Before pushing, run lint, `pnpm format:check`, and validate the site's HTML and CSS with the Nu HTML Checker. Keep separate changes in focused commits and push them together.
- For ingestion changes, verify relevant cases for promotional mail, duplicate delivery, out-of-order updates, ambiguous matches, and split shipments. Use fresh end-to-end checks for URLs or deployment changes.
- The `parcel-os` Worker serves the production API and static assets from `site/`. GitHub Actions builds and verifies the Worker before deployment from `main`. Store runtime credentials in Cloudflare and the scoped deployment token in GitHub Actions secrets.

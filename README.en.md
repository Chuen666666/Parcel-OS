# Parcel OS

[![CI and deployment](https://github.com/Chuen666666/Parcel-OS/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/Chuen666666/Parcel-OS/actions/workflows/checks.yml)
[![MIT license](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[繁體中文](README.md) · English

Parcel OS tracks orders and parcels across shopping platforms in Taiwan. Bring notifications from marketplaces, brand websites, and independent shops into one dashboard for shipping, convenience-store pickup, and payment status.

[Live site](https://parcel.chuen666666.com/?lang=en) · [Dashboard](https://parcel.chuen666666.com/parcels/?lang=en) · [Help](https://parcel.chuen666666.com/?view=about&lang=en) · [Report an issue](https://github.com/Chuen666666/Parcel-OS/issues/new)

Sign in with Google to open your dashboard, then grant separate read-only Gmail access to import shopping notifications periodically. You can also paste text from an SMS, app, or LINE notification, or paste or select a screenshot to extract its text. Review the details before saving. When a notification matches a parcel, Parcel OS updates that record. Guests can keep their records in the current browser.

Use **English** or **繁體中文** in the header to switch the home page, help, and dashboard. Your browser remembers your choice.

## Documentation

- [Notification channels by platform](docs/merchant-notifications.en.md) · [繁體中文](docs/merchant-notifications.md)
- [Contributing guide](CONTRIBUTING.md) · [繁體中文](docs/contributing.zh-TW.md)
- [Engineering decisions and verification](AGENTS.md)

## Current scope

- A responsive web dashboard and PWA with cross-device cloud access for signed-in users.
- Google sign-in through Firebase Authentication and independent consent for read-only Gmail sync.
- Gmail is the only automatic import source at this stage. Sync supports selected notification formats from Shopee Taiwan, momo, PChome, and Books.com.tw.
- Paste text or choose or paste a PNG, JPEG, or WebP screenshot. The browser makes screenshot text editable. Review the parcel summary and expand its fields when anything needs correction.
- Matching uses merchant order numbers or carrier tracking identifiers, with ambiguous matches left for review. A repeated notification can update the same parcel, and older notices preserve verified shipping progress.
- Separate order, parcel, and payment records. One order can include multiple shipments. A parcel arriving at a pickup point does not settle a cash-on-delivery payment.

Next.js provides local development and shares the TypeScript API and Supabase PostgreSQL data model with the production Cloudflare Worker. The Worker verifies Firebase ID tokens, and browsers access parcel data through the Parcel OS API.

## Roadmap

| Area                  | Planned work                                                                                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core workflow         | Read-only Gmail sync, text import, sign-in, cloud parcels, and a review list.                                                                                   |
| Screenshot import     | Extract Traditional Chinese and English on the device. Reuse text review, matching, and split shipment handling. Verify with de-identified mobile samples.      |
| Merchant recognition  | Expand generic extraction and maintain versioned merchant rules and fixtures for Traditional Chinese, Simplified Chinese, and English notifications.            |
| Shipping and payments | Expand coverage for carriers, pickup reminders, split shipments, cash on delivery, cancellations, returns, and refunds. Prefer official APIs or tracking links. |
| Mobile experience     | Verify Gmail review, text import, and screenshot recognition in the shared PWA on iOS and Android devices.                                                      |

Browser extensions and iOS Share Extensions are outside the project scope. AI remains off by default. Any future suggestions require deterministic validation before they can update verified records.

The next iteration will use de-identified samples to expand Gmail coverage and evaluate screenshot recognition on phones. Other automatic sources, chat bots, and native apps can be reconsidered when there is a demonstrated need.

## Local development

Use Node.js 24 LTS (Node.js 26 LTS is also supported) and pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm format:check
pnpm typecheck
pnpm test
```

Open the [local home page](http://localhost:3000/) or [dashboard](http://localhost:3000/parcels). To preview the static site on its own, run `python -m http.server 4173 --bind 127.0.0.1 --directory site`.

Development and build commands prepare screenshot recognition assets from pinned packages. Run `pnpm prepare:ocr` before testing screenshots with the standalone static preview. Recognition assets load from the site on demand, and the image stays in your browser. Git, EditorConfig, and Prettier use LF line endings.

For cloud integrations, copy [`.env.example`](.env.example) to `.env.local` and use credentials from test projects. Keep credentials outside the repository and use synthetic or de-identified data in tests and reports. Before submitting changes, run the checks in the [contributing guide](CONTRIBUTING.md).

## Deployment

GitHub Actions verifies pull requests and pushes. Successful pushes to `main` deploy the verified build to the `parcel-os` Cloudflare Worker. Set the scoped `CLOUDFLARE_API_TOKEN` in GitHub Actions secrets.

1. Apply the [database migrations](supabase/migrations) to the Supabase project. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` on the Worker.
2. Enable Google sign-in in Firebase, set the authorized domains, and use the project's public web configuration in [`site/firebase-config.js`](site/firebase-config.js).
3. Enable the Gmail API and configure a separate web OAuth client with the `gmail.readonly` scope. Register `https://parcel.chuen666666.com/api/gmail/callback` for production and `http://localhost:3000/api/gmail/callback` for local testing.
4. Set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, and `GMAIL_TOKEN_KEY` on the Worker. Use Base64 for the 32-byte random token encryption key and keep the same key across deployments.
5. Check the [production integration status](https://parcel.chuen666666.com/api/status), then sign in and authorize Gmail from the dashboard.

Cloudflare polls one due connection every 15 minutes. Users can also sync manually. Initial Gmail sync scans up to ten matching messages from the last 14 days, then follows the Gmail history cursor. It handles plain text and extracts text from HTML messages. Supported transactional notices with an order or tracking identifier go to the review list. The Worker retains structured review fields and source identifiers, and clears a connection's notification records when it is revoked. Gmail grants in Google's external testing mode generally require reauthorization after seven days. Public Gmail access is subject to Google's applicable verification and data policies.

## License

Parcel OS is released under the [MIT License](LICENSE).

Screenshot recognition uses [Tesseract.js](https://github.com/naptha/tesseract.js), [Tesseract.js-core](https://github.com/naptha/tesseract.js-core), and [Tesseract language data](https://github.com/tesseract-ocr/tessdata_best). The license accompanies the recognition assets. [OCR license](https://parcel.chuen666666.com/ocr-assets/LICENSE-Tesseract.txt)

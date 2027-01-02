# Contribute to Parcel OS

[繁體中文](docs/contributing.zh-TW.md) · English

Bug reports, patches, translations, and documented examples of shopping notifications are welcome. The [README](README.en.md) explains the product scope and roadmap.

## Report an issue

Search [existing issues](https://github.com/Chuen666666/Parcel-OS/issues) before [opening one](https://github.com/Chuen666666/Parcel-OS/issues/new). Include the steps to reproduce, what you expected, what happened, and your browser and device. For a notification parsing problem, include the platform, notification channel, and a synthetic or de-identified example.

Remove names, contact details, addresses, pickup codes, credentials, and real order or tracking identifiers from public issues, pull requests, and screenshots. Keep dummy identifiers consistent when the example involves matching two notices to one order.

## Develop locally

Fork the repository and create a branch. Use Node.js 24 LTS and pnpm 11.25.0. Node.js 26 LTS is also supported.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the [local dashboard](http://localhost:3000/parcels) to try text import with synthetic notices. The browser can store local records for this flow. For cloud-specific work, copy [`.env.example`](.env.example) to `.env.local` and use test project credentials.

| Path                   | Purpose                                                                    |
| ---------------------- | -------------------------------------------------------------------------- |
| `site/`                | Landing page, dashboard, browser-side notification parsing, and PWA assets |
| `app/` and `server/`   | Next.js routes and the shared API and Worker implementation                |
| `supabase/migrations/` | PostgreSQL schema and migration history                                    |
| `tests/`               | API, migration, and notification matching tests                            |
| `docs/`                | Public documentation in Traditional Chinese and English                    |

## Open a pull request

1. Keep each commit focused. Update Traditional Chinese public documentation during active development and align the English versions at release milestones. For changes to interface text, update the English translation in `site/i18n.js` and check both languages. Keep locale-dependent labels out of saved values and API payloads.
2. Run format checks, type checks, and tests. Use Oxlint for code and the Nu HTML Checker for site HTML and CSS. The Nu checker requires Java. The dashboard scripts `site/app.js` and `site/cloud.js` share browser scope, so lint them together when checking cross-file bindings.

   ```sh
   pnpm format:check
   pnpm typecheck
   pnpm test
   npm exec --yes --package=oxlint@1.100.0 -- oxlint app server site tests vite.config.ts cloudflare.config.ts
   npm exec --yes --package=vnu-jar@27.1.1 -- vnu --also-check-css --errors-only site/index.html site/parcels/index.html site/styles.css site/landing.css
   ```

3. Push your branch to your fork and [open a pull request](https://github.com/Chuen666666/Parcel-OS/compare) targeting `main`. Describe the change, include the checks you ran, and link any related issue.

See [AGENTS.md](AGENTS.md) for engineering decisions and verification guidance.

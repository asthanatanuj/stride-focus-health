# Stride

A shared focus and health app: daily habits, a balanced score, and friends who keep each other accountable.

## What works

- ChatGPT sign-in and durable per-account records in Cloudflare D1.
- Real leagues, hashed invite codes, invite rotation, shared ranks for ties, member comparisons, and shared challenges. Activity details stay private; league members see aggregates and submitted exceptions.
- Four daily scoring pillars, current-day activity logs, step snapshots, locked nutrition targets and training plans, a fixed scoring time zone, and a 4 AM local reset.
- Server-timed 25/50/90-minute focus sessions with pause/resume, cross-device recovery, idempotent completion, and correct splitting across resets and daylight saving changes.
- Independent evidence reviews: no self-approval, membership checks, immutable decisions, and auditable score changes.
- Live Open Food Facts search, serving-size conversion, manual nutrition labels, saved meals, and reference foods when the provider is unavailable.
- Hevy connection, AES-GCM encrypted credentials, title matching against the scheduled split or a custom keyword, and duplicate-safe current-day workout imports.
- Streaming Apple Health XML and steps CSV import. Choose one source, exclude exact duplicates and overlapping intervals, preview the total, and confirm before saving. The raw file stays in the browser.
- Earned streak boosts and monthly freezes, weekly plans, a distraction list, 28-day insights, milestone badges, lifetime XP, private audit history, and JSON data export.
- Earlier device-local records remain untouched. Export the archive or import current-day personal records once; old streaks, trust claims, and freeze balances never transfer into competition.

## Run locally

Use Node.js 24 or newer. Install the locked dependencies:

```sh
npm ci
npm run db:generate
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_sharp_purple_man.sql
npm run dev -- --hostname 127.0.0.1 --port 4173
```

Apply each pending migration only once. The development server simulates ChatGPT sign-in for loopback requests as the isolated `local_seedy` test account. It strips supplied identity headers; mock identity support is absent from production builds. Hosted identity comes from Sites dispatch.

```sh
npm test
```

The suite uses SQLite with the actual generated migrations and exercises the same API handler used in production. It covers scoring caps, nutrient tolerance, streaks/freezes, time zones, account isolation, CSRF checks, locked days, request idempotency, reviews, timers, invitations, challenges, encrypted Hevy imports, provider failure, legacy migration, and overlapping health samples.

For local Hevy connection testing, set `INTEGRATION_ENCRYPTION_KEY` in an ignored `.dev.vars` file to the base64 encoding of 32 random bytes. In hosted environments, configure it as a secret through Sites. Keep that key stable: changing it prevents decryption of existing connections. Personal Hevy keys are entered by each user in the app and are never returned by the API or included in exports.

## Structure

| Path | Responsibility |
| --- | --- |
| `core/api.mjs` | Server authorization, validation, queries, reviews, leagues, sessions, and integration handlers |
| `core/scoring.mjs` | Shared deterministic scoring and time-zone rules |
| `core/health.mjs` | Streaming health import and conservative overlap handling |
| `core/foods.mjs` | Reference foods and provider normalization |
| `app/api/[...path]/route.ts` | Trusted hosted identity and D1 binding |
| `ui/index.html`, `public/client.mjs`, `public/today-ui.mjs` | Browser application and compact Today view |
| `public/minimal.css`, `public/dark.css`, `public/food-catalog.css` | Responsive interface, saved appearance, and food search |
| `db/schema.ts`, `drizzle/` | Versioned database schema and migrations |
| `.openai/hosting.json` | Existing Site identity and D1 binding |
| `tests/` | Scoring, API integration, and health-import regression checks |

## Scoring rules, version 1

Focus earns 5 points/hour up to 30 before distracting time deducts 5 points/hour. Focus never goes below zero. This interprets the original baseline as earned focus points rather than free points.

Training earns 15 for the scheduled workout or recovery plan, plus up to 10 for 30 minutes of dedicated cardio. Movement earns 2 per 1,000 steps up to 10,000. These are separate capped allowances. Active calories never add points.

Calories, protein, carbohydrate, and fat each contribute equally to the 25 nutrition points. Each target earns full credit within 5% deviation and declines linearly to zero at 25%, for both under- and over-target intake. Targets and scheduled splits are locked when a scoring day opens; edits apply to future days.

Round each pillar to one decimal, sum the base, round the streak bonus to one decimal, and add it. A 70-point base day extends the streak. Each seven active streak days adds 5%, up to 15%. Earn one freeze per seven qualifying days in the current calendar month, capped at two. Freeze before reset to preserve length without adding points or an active day; unused freezes expire monthly.

## Product boundaries

Dark mode is the default, with a saved light-mode option in the header. The timer has a live progress ring, completed habits show a checkmark, and successful saves display real point gains. Motion respects the reduced-motion preference.

Today centers on the focus timer, four daily progress rows, and a compact circle summary. Secondary details live in navigation and expandable sections. The visual redesign preserves scoring and API behavior.

The [consumer-readiness research and launch plan](docs/consumer-readiness-2026-12-08.md) reviews the current code, native architecture, provider permissions, privacy/deletion, operating costs, and the prioritized work before external beta/public launch. Those recommendations are a backlog, not implemented launch guarantees.

The hosted Site keeps its existing private audience. A league code does not grant Site access: the owner must separately share the Site with intended visitors. No invitations or messages are sent automatically.

Manual logs and uploaded files remain self-reported. A timer proves elapsed time, not attention; native distracting-app monitoring is not installed. Hevy confirms record provenance, not exercise quality. Peer review requires an independent account but cannot eliminate collusion. Trust labels never affect points.

The current Hevy connector requires the user's valid personal API key. A consumer integration should use Hevy's reviewed OAuth flow and comply with its approved sharing/deletion scope; the current disconnect retains imported logs, so this is a release blocker or reason to disable the connector for external testers. Background Apple Health synchronization still needs an authorized native companion; browser file import works now. Overlap and cross-window filtering is conservative, so imported totals can be lower than the Health app's summary. Choose one source and inspect the preview.

Nutrition defaults and reference foods are examples, not individualized recommendations. Check package labels and set targets from your own plan. The local catalog contains 512,197 foods, including Indian foods and historical U.S. chain menus. Static search needs no provider key. Optional live-provider queries are explicit button actions and rate limited; manual entry remains available if a provider is down. Current-day Hevy imports match the title keyword and first 10 recent provider records; mismatches are reported rather than silently awarding adherence.

## Providers

- [Hevy developer API](https://developers.hevy.com/)
- [Open Food Facts API and rate limits](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/) — product data from Open Food Facts contributors under ODbL.
- [Apple HealthKit authorization](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data)

The maintained Sites/Vinext integration under `scripts/` and `worker/` preserves dispatch-owned identity, deployment metadata, and D1 provisioning. Generated output, local databases, environment files, and credentials are excluded from Git.

Food catalog

Search includes collection and chain filters, barcode tokens, portion presets, explicit mass/volume/serving units, source credits, historical years, and manual confirmation for missing nutrition. Logged portions retain a source reference while remaining self-reported. See [catalog documentation and licenses](data/food-catalog/README.md) for coverage, exports, rebuild instructions and live-provider license limits.

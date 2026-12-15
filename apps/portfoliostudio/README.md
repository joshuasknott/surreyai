# Portfolio Studio

A portfolio builder by **Surrey AI Society**. Start with a considered design or a blank canvas, make it your own, and publish a website you can take with you.

Portfolio Studio is maintained in the [`surreyai`](https://github.com/joshuasknott/surreyai) repository under `apps/portfoliostudio`. Its Cloudflare Pages project, D1 database, authentication and published portfolio addresses remain independent of the society website. Visit the [Surrey AI resources hub](https://surreyaisociety.org/resources) to return to the society’s tools.

[Open Portfolio Studio](https://portfolio-studio-1uu.pages.dev) · [Browse the twelve designs](https://portfolio-studio-1uu.pages.dev/designs)

Personal OpenAI keys can use `gpt-6.3-astra` in the optional Model field. Leaving the field blank keeps the `gpt-5-mini` default. This choice does not enable a paid society route.

## Features

- Twelve CV-adaptable designs from the reviewed exploration: Margin, Broadsheet, Meridian, Ledger, Tessera, Signal, Gallery, Commonplace, Folio, Monograph, Outline and Atelier. Existing saved portfolios keep their original template support.
- Local drafts, account sign-in, cloud saves and saved versions.
- CV import from PDF, DOCX and TXT autofills profile details, links, education, experience, projects, volunteering, skills, interests and achievements locally, with editable fields and optional authenticated AI extraction.
- Compound CV headings, grouped skills, compact role lists and PDF hyperlink destinations are preserved during import. The imported text can be edited and used to autofill the form again without uploading the file or making an AI request.
- Paste-text recovery for scanned PDFs, coordinate-based two-column PDF reading, and English/common French heading aliases. Import counts, entry source text and unclassified sections support review; entries can be moved or split. Refreshing a CV compares changes and keeps manual edits by default.
- Labelled identity metadata is excluded from imported profile fields and public rendering/SEO/website exports, including older saved text. Raw CV text and editable source backups remain private.
- Device-uploaded profile photos with a preview, replacement and removal, carried through designs, local drafts and account saves.
- Personalised desktop and mobile previews of all twelve designs, with recommendations based on content quantity and richness. Design switching preserves writing, images, links, section order, visibility and canonical CV data.
- New personalised designs use factual category headings, omit empty sections and avoid repeating names or introductory text. Longer lists initially show four entries and expand to the full record; the editor shows every entry and can switch that setting off. Recommendations require supporting content and are withheld for flagged imports until reviewed.
- Shared student information for preset and blank-canvas creation; AI can compose a whole page or refine a selected element. Information updates preserve customised page writing.
- Guided creation from details to design, personalisation and publishing, with session-only onboarding recovery.
- Direct canvas editing: clear text and click away to remove it, drag the move handle, resize from the edges or scale text/images from the corner. Add independent text boxes and uploaded images, change element typography and colours, arrange layers, reorder sections, and undo/redo edits.
- Element positions and sizes persist through local/cloud saves, design switches, publishing and static exports. Desktop positioning is independent from mobile; mobile starts in natural content flow and can be customised separately. Arrow keys nudge selected handles (Shift for 10px), Shift locks a drag direction, Escape cancels a gesture, and Delete removes the selected element outside text entry.
- AI-assisted editing with a review step and changes scoped to a selected element.
- Society AI selected automatically for new portfolios, with optional encrypted personal API keys in settings.
- One-click publishing to an automatically allocated public address, separately published snapshots and downloadable static websites.
- Custom-subdomain verification and connection when the hosting owner configures Pages API access.

AI-provider account connections are intentionally unavailable until an officially supported integration is configured. This is separate from Google sign-in to Portfolio Studio. A consumer AI subscription does not grant API access. Shared AI and hosting have finite allowances; this project does not promise unlimited inference or capacity.

## Run locally

Requires Node.js 22.12 or later and npm.

```sh
npm ci
npm run build
npm run db:migrate
npm run dev:api
```

Open `http://127.0.0.1:8787`. For frontend development, run `npm run dev` in a second terminal; Vite proxies API requests to port 8787. Rebuild the Worker after server changes with `node scripts/build-worker.mjs`.

Local D1 data lives in the ignored `.wrangler/` directory. Copy the relevant settings from `.env.example` to `.dev.vars` for Wrangler. Use the same hostname consistently for cookies and origin checks. The AI binding uses Cloudflare remotely, so AI requests during local development use the configured Cloudflare allowance.

## Google sign-in setup

The sign-up and sign-in pages support **Continue with Google** alongside
email/password. The option stays hidden until `GOOGLE_CLIENT_ID` is set in
the existing Portfolio Studio Worker environment. This is a public web client
ID, not a client secret; no new auth service, database or schema is required.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/overview),
   select/create the society's Google Cloud project and configure its app name,
   support/contact email and audience. Use an external audience if people outside
   the organisation should be able to sign in. While in Testing, add the intended
   Google accounts as test users; publish the Google app for general access.
2. Create an OAuth client of type **Web application**. Add
   `https://portfolio-studio-1uu.pages.dev` under **Authorised JavaScript origins**.
   Add the actual custom Studio origin if one is used. For local development use
   `http://localhost` and `http://localhost:8787`. This popup/callback integration
   needs no authorised redirect URI and no client secret.
3. Set `GOOGLE_CLIENT_ID` to that client's `…apps.googleusercontent.com` ID in
   the existing Cloudflare Pages **portfolio-studio** project's production
   Variables and Secrets settings, choosing **Encrypt**. Although this ID is
   public, storing the binding this way keeps CLI deployments from overwriting
   a dashboard-only plaintext variable. Alternatively, from this app directory,
   run `npx wrangler pages secret put GOOGLE_CLIENT_ID --project-name portfolio-studio`
   and paste the ID at the prompt. Add it to `.dev.vars` for local development.
   Leave other app/resource settings intact, then run `npm run build` and
   `npm run deploy` from this app directory.
4. On the canonical `/auth?mode=signup` and `/auth` pages, verify a real Google
   account can sign up, sign out and return to the same workspace. Also check a
   an existing password account. Local signed-token/browser
   tests do not replace this real Google-console and production check.

Google's official button obtains an ID token. The Worker verifies Google's
signature, issuer, audience, expiry, verified email and a browser/session-bound,
one-use nonce before issuing the existing Studio session cookies. Google subjects
identify returning accounts; an email match alone never links an existing password
account. Linking asks for its existing password once, unless already signed in.
No password/recovery-code form is added for a new Google account.

All portfolio creation, editing, account settings and publishing require a
registered account. Google and email/password use the same account-owned
workspace. Public portfolio pages and design previews remain accessible without
sign-in. Guest creation and editing-key restoration are disabled on the server,
and old guest sessions cannot access private APIs. Existing browser drafts can
still be saved to an account after sign-in; new onboarding saves to the account
before opening the editor.

See [Google's setup guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).

## Checks

```sh
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Backend tests cover ownership boundaries, revision conflicts, published snapshot isolation, account recovery, CSRF, domain verification and AI response validation. Export tests check the generated website archive and editable document. Browser tests exercise the creation and editing flow.

The browser suite runs against an isolated local Wrangler/D1 instance without production credentials or an AI binding. It checks cloud sign-up, direct editing, uploaded media, public publishing, republishing, password recovery and an exported website served with external network access blocked. A separate workload uses 70 independent test accounts to read and save concurrently; this is a local concurrency check, not a guarantee of production capacity or unlimited free-tier usage.

## Deploy

The application uses Cloudflare Pages advanced mode, a dedicated D1 database and Workers AI. `wrangler.jsonc` describes the existing project. Do not reuse another application's database.

```sh
npx wrangler login
npx wrangler d1 migrations apply portfolio-studio --remote
npm run build
npm run deploy
```

Configure `APP_ORIGIN` and `PUBLIC_APP_URL` to the production origin. Set `BYOK_ENCRYPTION_KEY` as a random server secret before accepting personal/provider keys. Never put secrets in `VITE_` variables or commit `.dev.vars`.

The initial owner uses a private, one-time `/admin/setup#<token>` invitation. Configure `ADMIN_BOOTSTRAP_HASH` as the base64url SHA-256 digest of a cryptographically random token; only its hash is stored in the deployment. The invitation grants administrator access to the signed-in account once and cannot be reused. Keep the invitation outside the repository. Additional administrators can be selected by immutable account IDs in `ADMIN_USER_IDS`, never by an unverified email address.

Custom domains require a server-only `PAGES_API_TOKEN` with **Pages Write** for the project account, plus `PAGES_ACCOUNT_ID`, `PAGES_PROJECT_NAME` and `PAGES_PROJECT_SUBDOMAIN`. Students add a TXT ownership proof and a CNAME at their domain registrar. They do not need Cloudflare accounts for a supported subdomain. Apex domains and provider-account transfers are not automated; students can export their website to their own host and repoint their domain.

Workshop attendees sign in with **Continue with Google** or create an
email/password account before starting. New portfolios save to that account;
**Publish portfolio** gives each one an included public `/p/name` address.
No separate hosting account, domain or DNS setup is needed. Sessions last 14 days.
There are no guest workspaces or private editing keys. Email/password users must
save their account recovery code; Google users recover access through Google.
Address customisation, exports and personal domains remain under **Advanced options**.

## Ownership and data

Students retain their content and exported websites. The export contains static HTML, styles, fonts, images where download is permitted, and an editable `portfolio.json`. It contains no credentials. Third-party images and fonts retain their own licences. Importing a CV does not upload the original file; extracted text is only sent with an explicitly included AI request.

Saved student information is available to AI when the student requests an edit. Canonical student facts and hidden sections are excluded from public responses and website exports. Editable source exports retain them as a private backup. Extraction is best-effort: students review the fields before choosing a design; unsupported or ambiguous content can be corrected or organised with AI. Local previews do not require an AI request or account, while AI and managed publishing keep their existing sign-in and quota controls.

Uploaded images are compressed in the browser and kept private until included in a published snapshot. Current limits are 400 KB per image, 40 images per portfolio and 5 MB of uploaded media per account. Accounts can keep up to 20 active portfolios; cloud history retains the ten most recent versions. Downloaded `portfolio.json` files can be imported from the dashboard. Public URLs remain managed by this instance until the student exports and moves their website.

Published websites have no compulsory Surrey AI Society branding. The Studio itself uses Society brand assets maintained in the [Surrey AI repository](https://github.com/joshuasknott/surreyai). Fictional gallery profiles illustrate the designs and are not inserted as a student's experience.

## Project structure

- `src/` — React interface, editor, design library and exports
- `shared/` — validated portfolio format
- `server/` — authentication, persistence, AI, domains and published HTML
- `migrations/` — D1 schema
- `public/` — maintained brand, font and portfolio assets
- `tests/` — export, domain and browser coverage

Report problems through [GitHub issues](https://github.com/joshuasknott/surreyai/issues).


## Society AI pool (27 October workshop)

The pool is configured at `/admin`. Both `/api/ai/generate` and
`/api/ai/extract-cv` use the same router and allowances. No additional database,
Cloudflare resource or migration is needed; the existing D1 KV table stores
atomic reservation ledgers. This source change does not activate a deployment
or configure real provider accounts.

### Accounts and keys to prepare

1. **Cloudflare:** keep the existing Workers AI binding; no new AI key is needed.
2. **Groq:** create an API key in <https://console.groq.com/keys>. Choose either
   the free entry or the paid fallback entry for that account. Once billing is
   enabled, do not assume its calls still receive a free allowance. The supplied
   paid preset uses `openai/gpt-oss-120b` and prices of $0.15 input / $0.60 output
   per million tokens; verify those prices and your account limits before enabling.
3. **Scaleway:** create a Generative APIs-capable IAM API key in
   <https://console.scaleway.com/>. Enter its secret key, not the access-key ID.
   Use `gpt-oss-120b`. Only enable the starting-allowance entry after confirming
   the remaining free token allocation; reduce the lifetime cap from 1,000,000
   if the account has already used some. Verification/payment setup may be needed.
4. **Z.AI:** create a general API key at <https://z.ai/manage-apikey/apikey-list>.
   Use `glm-4.7-flash`, not a paid FlashX model or a coding-subscription endpoint.
   Verify the account's actual rate limits and data terms before enabling.
5. Optional capacity: OpenRouter, Requesty, Mistral, Cerebras and SambaNova are
   also supported, alongside the existing OpenAI, Anthropic, Gemini and DeepSeek
   adapters. Add only specific approved models with the account's actual quotas.
   OpenRouter requests disallow data collection and automatic upstream fallback;
   some free models will therefore be unavailable. Requesty and other routes
   still require an upstream data-policy check before sending CV content.

Enter keys into the password fields in `/admin`, over HTTPS. They are encrypted
with the existing `BYOK_ENCRYPTION_KEY` and are never returned by the API. Do not
paste real keys into chat, source, screenshots, `SOCIETY_AI_PROVIDERS`, or `VITE_`
variables. Retain the existing encryption secret: replacing it invalidates
already stored personal and society keys. Provider account keys are independent
of the society website/planner secrets.

For tomorrow, a practical configuration is Cloudflare + verified Scaleway
starting tokens + Z.AI free, with Groq as the capped paid fallback. Alternatively,
keep Groq free and use another billing-enabled provider as the paid entry. New
presets are deliberately disabled until their keys and quotas are verified.

### Limits and switching

- Defaults: **60 completed edits per student per UTC day**, **3,000 across the
  society**, **one outstanding request per student**, and **60 across the pool**.
  CV extraction counts as an edit. The student daily count is refunded when all
  providers fail. A separate 12-attempts/minute limit prevents repeated failures
  from creating unlimited traffic. AI limits do not use a shared campus IP.
- Free entries are tried before paid entries. Short waits (up to 15 seconds by
  default) let occupied free slots become available. Each provider call has a
  20-second deadline, at most six attempts are made, and the overall request
  deadline is 90 seconds. This is an in-request queue, not a durable background job.
- HTTP 429 honours Retry-After. Authentication/configuration failures cool down
  for five minutes; network errors/5xx for 15 seconds. Provider cooldowns and
  concurrency leases live in D1, so different Worker instances share them.
- Entries have unique IDs. Multiple keys from the **same account must share a
  quota group**; their strictest limits apply together. Adding keys does not
  multiply an account allowance. Do not configure a free and paid entry for the
  same upgraded account: disable its free entry and use its real paid limits.
- Provider requests, tokens, Workers AI neurons and paid cost are separate.
  Before each attempt, reserve a conservative input byte bound plus maximum
  output; reconcile with provider-reported usage afterward. Missing usage,
  timeouts and uncertain server errors retain the reservation. Explicitly
  rejected client requests release tokens/cost. Invalid generated content still
  counts toward the provider's usage, but never becomes an accepted edit.
- **Paid fallback defaults off.** Turn it on after adding the paid key and
  verifying prices, with the initial **$5/day** budget. Every paid attempt
  atomically reserves from this shared cap, including simultaneous requests.
  Prices are entered in USD per million tokens; convert non-USD pricing
  conservatively and include provider fees. The cap depends on accurate pricing
  and provider token reporting; set provider-side spend limits as well. It does
  not include taxes, unrelated account usage, or Cloudflare hosting charges.
- A free label is a routing preference, not a billing instruction to the provider.
  Lifetime caps stop new trial calls conservatively and do not renew daily or
  when a key is replaced. Keep group IDs stable so usage is not reset accidentally.
- Small field edits send only the selected section/item and minimal identity
  context, and request at most 1,024 output tokens. Whole-document edits and CV
  extraction remain larger requests. Results are schema/scope checked before
  the student's success allowance is consumed.
- `/api/admin/ai/status` reports aggregate counters, reserved paid cost,
  cooldowns and outcomes to administrators only. It contains no prompts, CVs,
  API keys or generated text. The admin page shows the current daily totals.
- Existing `SOCIETY_AI_DAILY_NEURONS` remains the Cloudflare budget fallback.
  Old `SOCIETY_AI_USER_DAILY_NEURONS`/per-provider `userDailyLimit` values no longer
  control access; use the pool's request allowances. Legacy usage rows are left
  intact; the new pool starts fresh ledgers. Activate with remaining provider
  allowances, not a presumed unused day. Lower the student allowance after the
  workshop if desired. Existing sign-in controls are retained; this change does
  not add AI+ membership verification or ChatGPT sign-in.

### Verification and activation

```sh
npm test -- tests/ai-pool.test.ts tests/ai-pool-api.test.ts
npm run build
npx playwright test --config playwright.ai-pool.config.ts
```

The automated workload uses 60 independent clients against the real D1 SQL in
local SQLite. It exercises 30 bursts over a simulated two hours (1,800 edits),
free-budget exhaustion, rate limiting, malformed responses, paid fallback,
concurrency caps and refunds. Another test sends 60 authenticated same-network
requests through the actual Hono endpoints. A separate burst verifies that only
10 calls are admitted when the paid budget funds exactly 10 maximum-cost calls.
These tests use synthetic model responses and make no billable provider calls.
They do **not** measure model quality, Cloudflare network latency or live quotas.

Before the workshop: configure keys/actual limits; deploy this app to its existing
Pages project; make small real test edits and a CV extraction using fictional
data; inspect the admin status and provider dashboards; then run a controlled
live burst with the configured paid cap. Test that exhaustion and a disabled key
switch to another provider. Verify the canonical live origin separately from
build/test output. Do not spend the full free quota on rehearsal.

## Workshop readiness (70 attendees)

- Shared-network signup/login/recovery cap defaults to 300 attempts/minute,
  configurable with `AUTH_NETWORK_REQUESTS_PER_MINUTE` (bounded to 120–600).
  The independent 15-attempt/email/minute protection remains. Responses include
  `Retry-After`; the sign-in form preserves entries and displays a countdown.
- Guest workspace creation and editing-key recovery are disabled. AI, editing
  and publishing require an account. Public portfolio viewing does not.
- Saving drains edits made while a request is in flight before navigating.
  Interrupted edits remain in the browser recovery copy. Reconnection retries
  unsaved work. Full browser storage blocks unsafe navigation for local drafts.
- Identical immediately preceding saves/publishes can be replayed after a lost
  response without a second revision or public address. Different stale edits
  still return a conflict. Only these revision-checked mutations retry once;
  AI generation, signup and project creation are never blindly replayed.
- A 70-request AI burst can wait briefly for the pool's 60 active slots. Actual
  provider concurrency and spending caps remain unchanged. Daily exhaustion is
  distinguished from a busy pool, with manual editing/publishing still available.
- Static build assets bypass the Worker; API routes, uploaded private media and
  published pages retain their existing ownership and snapshot checks.

Operator setup before admitting the room:

1. Keep the existing Pages project, D1 database, origins and encryption secret.
   For the 70-person AI workload, use Workers Paid on this same account, with
   usage alerts. Workers Free's CPU, per-request D1 query and daily write limits
   are not reproduced by local tests. Hosting and model inference are separate
   allowances; upgrading Workers does not make AI unlimited.
2. Open `/admin` using an administrator account. Start with 30 requests/student
   and 3,000 society-wide/day: 70 × 30 = 2,100, leaving 900 for other use. This
   is a request budget, not proof that provider token allowances can fund it.
3. Add working provider keys and their actual model, token/minute,
   request/minute, concurrency and daily allowances. Keep existing Workers AI
   as one route. Use a verified independent provider for fallback. If enabling
   paid fallback, confirm pricing, the app's daily budget and provider-side caps.
   Enter keys into `/admin` over HTTPS, never into chat or the repository.
4. Rehearse a real fictional CV extraction and a small selected-field edit,
   then inspect provider dashboards and `/admin` usage. Local burst tests use
   synthetic provider responses and cannot establish live model latency/quotas.
5. Leave the built-in publishing path as the single primary action. Website
   exports can be hosted elsewhere later; private source backups and account recovery codes
   must not be uploaded as public websites. Student-owned external hosting is
   optional and does not reduce the Studio's signup/save/AI workload.

Reproducible checks from this app directory:

```sh
npm test
npm run build
npx playwright test --config playwright.workshop.config.ts
```

The dedicated browser suite starts an isolated local Wrangler/D1 instance with
no production secrets or remote AI. It covers 70 simultaneous real signups,
concurrent saves, same-name publishing collisions, retries, republishing,
sign-in redirects and account-only access, interrupted Wi-Fi, in-flight edits,
account recovery, uploaded media and an offline website export.
`PORTFOLIO_TEST_DIST` optionally selects a frozen build directory for verification
while another chat is editing the source.

The explicit command `node scripts/workshop-live-check.mjs --live --users=70`
runs a bounded synthetic account workload on the canonical production origin.
It consumes real hosting/D1 allowances, performs no AI inference, removes its
public test portfolios in `finally`, signs its sessions out and records only
test IDs/timings in ignored `output/workshop-readiness/`. Synthetic account records and
archived project records remain for audit unless the operator removes those
specific recorded test IDs. Inspect the cleanup result after every run.

Verified workshop release: Cloudflare Pages deployment `6e262b65`, using the
frozen build in ignored `output/workshop-release`. The canonical site's JS asset
was compared with this build and its guest-publishing capability checked live.
All 70 simultaneous production guests completed creation, saving with replay,
publishing with replay, public reads and republishing. Publishing including its
replay had a 2.59-second p95. All 70 test public pages were subsequently verified
removed. A separate fictional registered user successfully signed up, made a
real shared-AI field edit and extracted a fictional CV. Its test project was
also removed. No provider keys or billing settings were changed by these checks.
Evidence is under ignored `output/workshop-readiness/`, including
`live-release.json`, `live-ai-smoke.json` and
`live-88e20f5f-d61c-4803-ba4d-59c293289f1a/results.json`.

These checks establish this release's tested flows, not unlimited capacity or a
70-person live AI allowance. Before relying on repeated AI use for the room,
complete the operator setup above. Keep this tested build separate from ongoing
template/provider-onboarding edits until those changes are verified for release.

## Onboarding AI provider

Onboarding includes Surrey AI and a personal API key. No separate AI connection service is required.

## Zen workshop configuration (28 October 2026)

Use the existing [Studio admin page](https://portfolio-studio-1uu.pages.dev/admin).
`Prepare $9 Zen workshop` stages priority routing, a $9 daily budget and a $9
non-renewing total budget. Save the configuration to persist it. The total budget
includes outstanding calls and earlier paid usage recorded by this app; midnight,
key replacement and model changes do not reset it. Editing remains available when
AI capacity is exhausted. These limits do not cover use of the key outside Studio.

1. **OpenCode Zen primary** (`zen-primary`): paste the existing Zen key into
   **Provider API key**, enable the entry and save. The default model is
   `glm-5.3-flash`, priority 10. Keys are encrypted server-side and never returned
   to student clients. Keep Zen automatic recharge off.
2. **Groq free** (`groq-free`): create a key at
   [Groq API Keys](https://console.groq.com/keys), using a Free-plan organization.
   Paste it into this entry's **Provider API key**, enable and save. It uses
   `openai/gpt-oss-120b`, priority 20. Check actual quotas in
   [Groq Limits](https://console.groq.com/settings/limits).
3. Keep the existing Cloudflare Workers AI route enabled at priority 100 as the
   last fallback. Students choose Surrey AI and can write their own prompts;
   each student has one in-flight request and the existing daily edit allowance.

Zen GLM 5.3 Flash costs $0.15 input / $0.50 output per million tokens. The model
selector also supports DeepSeek V4.1 Flash and MiniMax M3 ($0.30 / $1.20 each).
The server pins these paid prices rather than trusting editable free/price flags,
reserves uncached input plus maximum output before sending, and reconciles to
Zen's reported `usage.cost`. Missing usage and uncertain timeout/5xx charges are
reserved conservatively. GLM's reasoning is enabled and included in its 8,192-token
selected-edit / 16,384-token full-response limits, with a 45-second attempt timeout.
The primary has an app-side 20-request concurrency ceiling; this is **not** a
published Zen quota or a verified guarantee for the account. Overflow waits up
to 30 seconds before trying backups. Provider 429/auth/balance errors trigger
fallback and a shared cooldown instead of repeatedly hammering the account.

Groq's published free GPT-OSS 120B quota is 8,000 tokens/minute and 200,000/day.
It can cover a short interruption, not unrestricted use by all 70 people. Large
prompts can exceed its free per-minute limit and skip straight to Cloudflare.
Adding keys from the same organization does not increase its quota. Zen's free
model IDs are restricted to OpenCode itself and cannot serve this app.

At 70 attendees × 30 calls × (4,000 input + 1,000 billed output tokens), GLM would
cost about $2.31; at 10,000 input + 4,000 output, about $7.35. These are scenarios,
not measured workshop usage. Reasoning counts as output, and retries can cost
money. Before the event, run a fictional CV import and a selected-field edit
after installing the keys, inspect actual latency/usage, and check a bounded
concurrent batch. The automated 70-client D1 budget test uses synthetic upstream
responses and cannot establish account limits or model quality.

Sources checked 27 October 2026:
[Zen models and prices](https://opencode.ai/v2/docs/console/models/),
[Zen inference and billing fields](https://opencode.ai/v2/docs/console/api/inference/),
[GLM 5.3 Flash](https://docs.z.ai/guides/vlm/glm-5.3-flash), and
[Groq rate limits](https://console.groq.com/docs/rate-limits).

Targeted verification: `npm test -- tests/zen-workshop.test.ts tests/ai-pool.test.ts tests/ai-pool-api.test.ts`
and `npx playwright test --config playwright.ai-pool.config.ts` after building.

Live preflight on 27 October: production
`77f04286-fd63-41d5-bbc2-1ca0dad0dd4b` preserves the latest editor release and adds
a bounded legacy Zen endpoint retry after an authentication rejection. It never
replays a request after an ambiguous timeout or 5xx. Type checking and all 29
targeted AI tests passed, including 70 concurrent simulated students through the
20-request primary ceiling and the atomic $9 budget boundary.

Seventy simultaneous live guest sessions successfully created, saved, published,
read and republished separate portfolios. Publish p95 was 2.914 seconds; all test
portfolios were removed. Evidence is in
`output/workshop-readiness/live-48e6bfe9-b6a4-4f6c-815e-30125127eb4b/results.json`.
This is an application load check, not a 70-request paid-model benchmark.

Groq passed an isolated real edit. A three-student live burst then completed two
selected-field edits through Groq and one whole-portfolio edit through Workers
AI. However, **the saved Zen key was rejected with HTTP 401 on both attempts**,
including after deploying compatibility handling. Re-copy the correct key into
the Zen entry and save, then repeat the bounded Zen edit/CV/publish rehearsal.
Saving a replacement key clears its authentication cooldown. Do not consider
primary model quality, latency or account throughput verified yet.

After the operator re-saved the key, another isolated Zen request still returned
401 with no paid usage. The admin-only status endpoint now reports safe storage
diagnostics without returning key characters, ciphertext or fingerprints. The
live check confirmed that Zen's stored key decrypts successfully, has the legacy
format, and contains no masking characters, whitespace or `Bearer` prefix. This
rules out a Studio decryption failure; the inference service is rejecting it.
This diagnostic update is deployed as `76e25958.portfolio-studio-1uu.pages.dev`.
Type checking and all eight API integration tests passed. Use a newly copied
OpenCode key from the workspace with the existing credit for the next check.

Paid usage was $0.00. Both temporary $0.08 test guards were restored to $9.
Zen is now intentionally disabled until the operator replaces its key; Groq and
Workers AI remain enabled. Re-enable Zen after saving and verifying the new key.
Both free routes independently passed a real edit, fictional CV extraction and
publishing check, with cleanup. Free backups work but their quotas are not enough
to promise unrestricted high-quality AI for the entire room without Zen. The
immutable deployment's app/API routes intentionally return 404 under the
existing canonical-host restriction; use the canonical Studio origin for tests.

Final Studio release on 27 October: `61d548d5.portfolio-studio-1uu.pages.dev`,
deployed from the tested `output/workshop-final-release-20261027` build. The
production build and 263 unit/API tests passed. All 61 browser cases passed
across the full run and a targeted rerun after correcting stale expectations:
retired design names were replaced with all twelve current designs, and the
compound-CV test now expects the headline to appear once rather than also being
duplicated in About. The 70-user authenticated test passed signup, saving,
publishing, replay and republishing, with 70 unique public URLs. Desktop/mobile
screenshots were also inspected.

After deployment, six canonical routes and six key asset hashes matched the
frozen build and immutable deployment. The admin endpoint remained private.
Three concurrent real free-provider edits succeeded, followed by another live
save/publish/read/republish check and cleanup. Paid usage remained $0.00; the
$9 daily/total caps were preserved, Groq and Workers AI enabled, and Zen disabled
pending its replacement key. Deployment evidence is in
`output/full-studio-check/deployment-verification.json`; browser evidence is in
`output/full-studio-check/browser-results` and `retest-results`.

Replacement-key verification, 27 October 2026: the operator confirmed the old
key had expired and saved a new Console key. All five real GLM 5.3 Flash calls
passed: selected-field editing, fictional CV extraction, and a three-student
burst containing two selected edits and one whole-portfolio edit. The isolated
edit/CV flow also published and read the result, then removed the test page.
Selected edits took 2.1–3.3 seconds, CV extraction 18.5 seconds, and the whole
portfolio edit 14.3 seconds. Total recorded paid usage was $0.003050, with no
active reservations or new provider failures. Both test caps were $0.08.

This supersedes the disabled-Zen status above: Zen is enabled as the primary,
Groq and Workers AI are enabled as backups, and both paid caps are restored to
$9. These persisted settings and usage were verified through the authenticated
admin endpoints because Wrangler D1 access returned Cloudflare error 7403.
Safe evidence is in `output/workshop-ai-preflight/replacement-key-status.json`
and `replacement-key-final-config.json`, alongside the individual test results.
No code deployment was required. The earlier 70-user application checks still
apply; this small paid-model check does not establish the provider account's
capacity for 70 simultaneous AI generations.

60-student live AI burst, 27 October 2026: **not a readiness pass**. Sixty
separate signed-in test students launched selected-heading edits within 8 ms.
53 returned valid edits; seven returned HTML errors instead of API JSON.
Successful responses had median 6.410 seconds, p95 10.069 seconds and maximum
12.339 seconds. Four concurrent unauthenticated session-health probes returned
200 in 59–139 ms. All 60 test sessions were logged out.

A diagnostic repeat stopped before making AI calls: 39 signups succeeded and
21 failed with Cloudflare 503 "Worker exceeded resource limits" pages.
The production error tail confirmed 21 `exceededCpu` outcomes. All 39 returned
sessions were logged out. This supersedes earlier general workshop-readiness
conclusions: previously passing isolated publishing tests do not establish that
the current CPU allowance can support simultaneous signup and AI workloads.

Both bursts were protected by cumulative $0.08 caps. The paid ledger after the
test was $0.021919 including conservative retained reservations for interrupted
requests; it is not a precise settled provider bill. Both workshop caps were
restored to $9, with Zen, Groq and Workers AI enabled. No hosting subscription
was purchased and no application deployment changed. Recommended next step:
obtain Workers Paid CPU headroom (separate hosting cost), then repeat the live
checks before declaring 60–70 person readiness. Evidence and sanitized runtime
errors are in `output/workshop-ai-load/conclusion.json` and `tail-errors.json`.

Workers Paid follow-up, 27 October 2026: **the final 70-student mixed live
burst passed**. This supersedes the CPU-failure and disabled-Zen conclusions
above. The account's paid plan was verified in Cloudflare. The existing Pages
project still needed an explicit CPU allowance: production now has
`limits.cpu_ms = 30000`, also preserved in `wrangler.jsonc`. Signup, saving and
publishing then passed without the earlier resource-limit errors.

Current production is `33f2de65-d866-4e52-a529-7da1783bbc3a`, deployed from
`output/workshop-low-reasoning-release-20261027`. GLM 5.3 Flash now explicitly
uses low reasoning for workshop requests. Whole-portfolio edits use compact,
validated patches, preserving omitted content and canonical student facts;
the API still returns a complete validated document to the existing editor.
Requests can wait within the existing queue window for temporary paid-budget
reservations to settle. The atomic paid limits remain enforced. Type checking
and all 47 affected unit/API tests passed. Six live routes and six asset hashes
matched the release, and the admin API remained private.

The final live test launched 70 AI requests within 19 ms, from 70 independently
signed-in synthetic students: 60 selected-field edits, eight substantial full
portfolio redesigns and two fictional CV imports. All 70 completed through
Zen; two invalid provider responses were recovered by automatic retries. The
median response was 17.259 seconds, p95 24.040 seconds, and maximum 28.572
seconds. All eight redesigns preserved identity, canonical student facts,
sections and project IDs. All 70 students also saved and published while AI
was running (p95 7.010 seconds), then saved/published/read their results and
passed publish replay checks. Health probes returned 200, the error tail
recorded no Worker runtime errors, all temporary public portfolios were
removed and all test sessions logged out. Two generated designs were visually
inspected at phone width and one at desktop width.

Cumulative paid usage/reservations, including all earlier tests, was
$0.139353. Workers AI had used 370 neurons; even counting every neuron as paid
at $0.011/1,000 gives a conservative combined total of $0.143423, below the
operator's $0.20 test ceiling. The final burst added $0.011221. No active
provider or paid-budget reservations remained. Evidence is in
`output/workshop-ai-load/mixed-70-7577f2f8-91e1-4f5d-bfc0-c73c87e5611b/results.json`,
with layout screenshots alongside it. Safe final settings and usage are in
`output/workshop-ai-load/final-workshop-status.json`.

Workshop configuration has been restored and verified: $9 paid/day and $9
non-renewing total, GLM low reasoning with an 8,192-token output limit, Zen
primary (20 concurrent upstream requests), Groq and Workers AI backups enabled,
and Workers AI limited to 9,000 neurons/day. Students can write their own
prompts, with one request in progress per student, 60 successful edits per
student/day and 3,000 shared edits/day. Keep the paid plan active for the event.
Before starting, check the room Wi-Fi/projector, demonstrate selecting a section
for small edits, and allow roughly 30 seconds for a simultaneous room-wide AI
burst. Ask students to preview and open their published link before leaving.
This successful mixed burst supports workshop readiness; it is not a two-hour
soak test or a guarantee against an upstream provider outage.


### Account-only workshop release — 27 October 2026

The older guest-workload results below/above are historical. The current release
requires accounts before onboarding, editing or publishing. The Google app is
External / In production and its client ID is configured on the existing Pages
project. The existing password signup and recovery-code fallback remain.

Run `npx playwright test --config playwright.accounts.config.ts` for the
account-authenticated CV import, onboarding, AI editing and responsive UI suite.
The workshop suite also covers signed-out route guards, Google UI contracts and
70 simultaneous same-network account signups/save/publish/retry cycles.

Before the room arrives, refresh open Studio tabs, test Google sign-in on the
venue Wi-Fi, and confirm the shared AI allowance in `/admin`. Attendees do not
need provider API keys when using Surrey AI. An institution may restrict its
Google accounts; email/password remains available, with a private password
recovery code to save. Instruct attendees to wait for “All changes saved”, then
press Publish after editing; published content is a separate snapshot.

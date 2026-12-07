# Firebase Blaze deployment — 6 December 2026

The owner confirmed the Blaze upgrade and requested the Firebase backend setup. Billing was verified enabled on `aavin-81398`. All nine second-generation Node 22 callable functions are now **ACTIVE** in `asia-south1`, and Firebase Hosting was released at **https://aavin-81398.web.app**. See [FIREBASE_HOSTING.md](FIREBASE_HOSTING.md) for the current configuration and deployment commands. The earlier Spark/Render and undeployed-status entries below are historical.

The new keyless runtime account, `aavin-pos-functions@aavin-81398.iam.gserviceaccount.com`, has only `roles/datastore.user` at project level, with no user-managed keys. Each function has minimum 0 / maximum 10 instances, and the deployed refund flag is `false`. Exact HTTPS CORS origins cover the two default Hosting domains, already present in Authentication's authorized domains. Required build/runtime APIs and managed service identities were provisioned. Artifact Registry cleanup is active for images older than seven days.

Verification: lint, all **106 tests** (43 root, 20 backend, 43 Firestore/rules/callable emulator tests), production build and credential scanning pass. Compatible lockfile updates patched `websocket-driver`, `cross-spawn` and `minimatch`. Both `npm audit --omit=dev` and the complete Functions dependency audit report **zero vulnerabilities**. The full root audit still reports **11 desktop build-tool findings (10 moderate, 1 high)** involving `glob`/`tar` and the Electron packaging dependency tree; `npm run verify` therefore still stops at that full audit. No forced desktop dependency downgrade or unrelated major upgrade was applied.

Live checks verified the exact deployed `index.html`, project/build metadata, Hosting health, 404 behavior, security headers (including Hosting's stronger HSTS), all nine callable routes returning HTTP 401 / `UNAUTHENTICATED` for anonymous requests, and approved/foreign CORS behavior. Cloud metadata independently confirmed all nine runtime identities, ACTIVE states, Node 22, scaling limits and disabled refunds. The active workspace was checked read-only: financial schema 2 is ready, and the payment-history index is READY. No business records, operator profiles, Auth accounts, Firestore rules or indexes were changed by this deployment.

Signed-in live checkout/payment/report acceptance, backup restoration and physical Windows/printer checks were not performed. Emulator accounting/security coverage and deployed transport checks do not replace those operator checks.

# Historical production security audit follow-up — 27 November 2026

All four approved code blockers are resolved on `prod-hardening`. No Functions deployment, Hosting deployment, paid-plan activation or legacy-data migration was performed. The owner subsequently authorized deleting the test business records, initializing a fresh workspace, publishing the payment-history index and, after a separate attendance/security review, publishing the reviewed Firestore rules. The fresh workspace needs no legacy-data migration; production cutover still requires the host configuration and acceptance below.

**Production verdict: NOT SAFE TO DEPLOY directly without the manual cutover.** There are no known remaining code blockers within H04–H07. A local emulator cannot certify historical production balances, missing legacy payments, deployed IAM/rules or domain configuration.

## Windows offline conversion — 28 November 2026

Work is isolated on `codex/windows-offline`; the unchanged web source/build is backed up at tag `backup/pre-windows-offline-20261128-162957` (commit `901574f`). The private archive includes a verified Git bundle, source/build archives, hashes and local environment copies, not a live database export. See [WINDOWS_DESKTOP.md](WINDOWS_DESKTOP.md) for the exact backup path, build/setup, security limits and Windows acceptance steps.

| Area | Before | After / remaining condition |
| --- | --- | --- |
| Windows application | Browser only | Sandboxed Electron x64 installer, isolated online POS window; Windows runtime/printer acceptance still required |
| Offline cash | Backend required for every bill | Encrypted SQLite WAL/FULL outbox, provisional receipts, offline passphrase and 24-hour prior-online staff grant |
| Sync/retries | No durable offline queue | Automatic bounded polling/retry, immutable operation IDs, server-priced idempotent checkout; permanent conflicts retained for owner review |
| Financial trust | Existing server/rules enforcement | Preserved; no Admin credentials in installer, no direct invoice/payment/ledger writes, credit/refunds remain online/gated |
| Device dates/attendance | Server-confirmed online contact | Device capture time retained unverified; server acceptance controls reports; offline hours excluded from verified attendance |
| Recovery | Web checkpoint only | Private web backup plus owner local SQLite backup; Windows profile/DPAPI recovery and restore drill required |
| Deployment | Free backend prepared, not deployed | Still manual; backend update, HTTPS/identity/monitoring and target-device acceptance block live desktop rollout |

**Desktop verdict: staging candidate; NOT SAFE for live rollout until the documented host, recovery and Windows/printer checks pass.** Offline cash does not make the entire POS work offline. Permanent cash conflicts, transferable device recovery, offline attendance reconciliation and offline final invoice numbering remain outside this first desktop version. No cloud deployment or production data change is included in the conversion.

Local verification: 104 tests (43 root/domain/desktop/host checks, 18 server units, 43 Firestore emulator/rules/callable tests), lint, web/desktop production builds and both dependency audits pass. The credential scan reports no private credentials in the working tree, generated desktop source/assets or available Git history. Desktop regressions cover encrypted restart recovery, lost success responses, cash conflicts, revoked access, lease/clock/PIN controls, renderer price/credit forgery, main-frame/asset boundaries and concurrent receipt acknowledgement. The installer package check verifies the exact allowlist/source, project registration, hardened fuses and checksum. The desktop startup screen was inspected on macOS; Windows execution and physical printers were not tested.

## Selected free hosting update

The user selected **a separate free hosted backend**, keeping Firebase Spark. `functions/src/server.js` now serves the built UI plus the same SDK-authenticated `/api/*` handlers on a Node web service. `render.yaml` selects Render Free with automatic future deployments off. The financial transaction service, all four blocker fixes and Firestore client-write denials are preserved. No credential upload or new IAM grant was made. See [FREE_HOSTING.md](FREE_HOSTING.md) for the selected cutover; the Blaze instructions later in this report are now an optional alternative.

The standalone host adds bounded JSON parsing, a bounded pre-auth IP limiter, exact origin checks, shared security headers, static file isolation, curated errors, `/health`, project/build/credential checks and graceful shutdown. Actual callable HTTP emulator tests now use this production HTTP adapter. All persistent financial state remains in Firestore across free-host restarts.

A Spark-compatible administrator snapshot CLI reads typed Firestore REST documents at one recent fixed read time, traverses private nested collections, writes a private digest-verified local file, and never writes to Firestore. It is not a managed backup; restoration to staging and separate Auth/rules/index/IAM recovery remain manual release gates. No production backup or migration was run.

**Free hosting limitation:** [Render's free service documentation](https://render.com/docs/free) explicitly recommends these instances for previews rather than production. Sleep, wake-up delay, quotas and possible suspension are remaining live-billing availability risks. The code is ready for a free staging rehearsal; the production verdict remains NOT SAFE until recovery, real staging acceptance and availability requirements are resolved. Legacy-data migration also applies to any other workspace that retains old records. No paid plan was activated.

## Owner staff activity follow-up

The owner now has a staff activity section with a date range, completed gross sales, bill count, latest sign-in time, total expenses and cash remaining. Cash remaining follows the approved definition: cash invoice/account collections minus cash refunds and cash expenses. It excludes card/UPI/unpaid credit, opening float and unrecorded cash handovers; expenses and refund cash follow the recorded operator UID. Legacy uncertainty is surfaced rather than presented as an accurate zero.

`recordStaffLogin` derives its timestamp/UID from verified Firebase Auth claims, ignores duplicate/older sessions and stores owner-readable, client-write-denied `operatorActivity` documents. Authenticated financial calls also register the verified sign-in. `getStaffSummary` rechecks the active owner/workspace and migration readiness, limits date ranges to 31 days, projects only required fields and fails rather than truncating oversized data. A payments date collection-group index is provided in `firestore.indexes.json`; it must be published and ready. No index/rule publication or deployment was performed.

Tests cover India date boundaries, split tenders, cash change, account collections, cross-operator refunds, same-name staff, negative balances, ambiguous legacy cash, login spoofing/replay, private reads, active-workspace scoping and real callable HTTP owner/staff access. The initial staff activity change passed 72 tests under Node 24, lint, both builds, both dependency audits (zero reported vulnerabilities) and credential scanning. The report UI was checked with isolated fixture data for populated, loading, empty and error states, refresh behavior and mobile width. No real staff credentials or production finance records were used in browser testing.

## Local API and report readiness correction

`npm run dev` previously served only Vite, so `/api/checkout` and `/api/recordStaffLogin` returned 404. Dev and production preview now mount the existing authenticated Node handlers on loopback, using exact origins derived from the listening port rather than assuming port 3000. Native server imports keep administrator dependencies and credentials outside the browser bundle. Server environment files, migration reports and service-account key filenames are denied by Vite's file server. Anonymous callable requests stop before any database access; invalid local setup returns a curated 503. Live mode rejects emulator endpoints and mismatched browser/server projects.

The subsequent `/api/getStaffSummary` 400 was a migration precondition: a read-only production check found the financial gate uninitialized. The owner report now uses a read-only transaction and returns recorded sales, expenses and login times even before migration. All cash amounts remain null with **Setup required** until migration and the payment-history index are ready. No financial gate, balance, invoice or payment is changed by fetching this report; its refresh throttle is bounded in memory. Checkout/payment mutation guards and owner-only permissions are unchanged. Restart dev/preview after backend source changes.

Validation now covers 83 passing tests (32 root, 14 server unit, 37 rules/emulator), lint, builds, both dependency audits and credential scanning under Node 24. Tests exercise actual Vite dev/preview, fallback-port CORS, private-file denials, authenticated emulator checkout, continued migration denial and report rendering with unknown cash values. Local anonymous probes on ports 3000 and 3001 return 401 rather than 404. No production migration, financial mutation, rules publication or deployment was performed.

## Updated before / after table

| Blocker | Severity | Before | Current result | Source |
|---|---|---|---|---|
| D01 | CRITICAL | Live project still ran rules permitting owner self-provisioning and direct financial writes | Fixed after explicit approval: published the emulator-tested replacement rules and verified the active release matches the repository source. | `firestore.rules:51`, `firestore.rules:140` |
| H04 | HIGH | Client-controlled invoice lines and totals | Fixed: authenticated callable recomputes catalog variants/add-ons, totals, discounts, current credit limits, receipt metadata and sequencing in one Admin transaction. Client invoice/sequence writes are denied. | `functions/src/financial.js:55` |
| H05 | HIGH | Staff could read owner ledger data | Fixed: operational summaries use financialSchema 2. Credit policy/history live under owner-only customerAccounts. Legacy summaries stay unreadable to staff until reviewed migration is ready; all financial client writes are denied. | `firestore.rules:27` |
| H07 | HIGH | Payment history dropped after fifty entries | Fixed: one immutable document per payment and ledger event; unlimited retained history with paginated owner reads. Request-bound idempotency survives uncertain responses and rejects edited retries. | `functions/src/financial.js:198` |
| H06 | HIGH | Account refunds left customer debt unchanged | Fixed: full refund uses original trusted invoice proof and atomically records refund, invoice status and account credit. Duplicate/concurrent refunds are rejected. Production server flag remains false. | `functions/src/financial.js:234` |
| L01 | HIGH | Local dev/preview returned 404 for financial API requests | Fixed: loopback Vite bridge mounts the existing authenticated handlers, validates projects and uses the actual port for CORS. Private server files are denied. | `config/local-api.js:9`, `functions/src/local-api.js:9` |
| L02 | MEDIUM | Owner staff report failed entirely before migration or a missing payment index | Fixed: read-only partial report shows recorded sales/expenses/logins; cash amounts remain null with setup guidance. Checkout stays gated. | `functions/src/staff.js:108`, `src/components/staff/StaffActivityView.jsx:37` |

## Staff attendance and working hours

The owner requested login/logout history and separate totals for today and a selected day. The staff report now provides individual server-recorded session intervals, daily totals and a period total, while preserving the existing financial metrics. The default filter is a single day, with Today and an optional range of up to 31 days. Owner reports refresh every minute while visible.

`recordStaffLogin` now also records/throttles one-minute attendance heartbeats. `recordStaffLogout` closes the verified caller's authentication session before browser sign-out; repeating logout is idempotent and closed sessions cannot be reopened by a delayed heartbeat. Timestamps are supplied by the server, and caller-supplied identity, dates or duration fields are rejected. Existing last-login metadata is retained, but previous unobserved working time is not fabricated. Overlaps count once, midnight is split in India time, and gaps over 125 seconds stop counted time at the last confirmed contact. Missing/offline exits show interrupted attendance rather than a guessed logout. Local sign-out still works when the API is unavailable.

Daily fragments live under `staffAttendanceDays/{day}/sessions/{session}` and authentication-session state under `operatorActivity/{uid}/sessions/{session}`. Rules allow only owner reads and no client writes; the callable report independently requires the current active owner. Attendance queries address day collections directly, avoid new indexes, cap the combined report at 10,000 session fragments and fail rather than truncate. This tracks authenticated app presence, not physical work or payroll approval.

Validation adds trusted-clock login/logout lifecycle, duplicate and concurrent registration, interrupted/reconnected sessions, midnight boundaries, overlapping sessions, forged identity/times, direct-write denial, owner-only reads, HTTP Auth verification, offline sign-out ordering and attendance UI rendering. The suite now contains 94 passing tests (34 root, 18 server unit, 42 emulator/rules). Vite test servers use OS-selected free ports, avoiding collisions with preview/user servers. The optional Functions logout rewrite is prepared; no application code or Functions was deployed and no historical attendance was fabricated.

Browser validation used isolated sample data in the actual staff component: a previous day showed 7h 30m while today stayed 3h 45m, the two-day period showed 11h 15m, and Today restored the single-day filter. Viewports 1440, 1024, 768, 390 and 320 had no horizontal overflow. A clipped mobile date field was corrected before finishing. No fabricated sessions were written to the live project.

**Live-configuration blocker resolved:** a read-only review found that the pre-hardening rules were still active, allowing authenticated users to self-create an owner profile and permitting direct financial client writes. After the full test suite and UI checks passed, the owner explicitly approved publishing just the reviewed rules. `firebase deploy --only firestore:rules --project aavin-81398 --non-interactive` compiled and released the replacement. The active cloud ruleset was then fetched read-only and checked against the tested repository file. The private publication receipt is under `.migration-reports/attendance-rules-publication.json`. Hosting, Functions, billing and existing business records were not changed by this publication.

## Approved test-data reset

After the owner confirmed that all existing business records were disposable test data, the old workspace was recursively removed, including 3 bills, 1 customer, 1 catalog item and related configuration/identity records. A new empty workspace was staged with billing locked, deletion and unchanged operator profiles were verified, then the fresh financial schema-2 gate was set ready. The two operator profiles, Firebase sign-in accounts and latest verified sign-in records were retained. Invoice sequencing starts at 1001 and refunds remain disabled. No legacy-data migration was run; the removed test history is not needed for the fresh workspace.

The full owner-report verification found the missing collection-group payment-date index. The owner explicitly approved publishing just that index. Its change preserves all existing single-collection date indexes; application code, Functions, Hosting and Firestore rules were not deployed. Private reset/index receipts are stored under ignored `.migration-reports/`. The real catalog, deployed security rules, host setup and staging acceptance remain release steps.

## Server financial contract

Callable exports: `checkout`, `recordPayment`, `refund`, `initializeWorkspace`, `saveCustomer`, `archiveCustomer`, `recordStaffLogin`, `getStaffSummary`. On the optional Cloud Functions target they run in `asia-south1`, Node.js 22, with 10 maximum instances and concurrency 1. The selected standalone Render host uses Node 24 and its free instance limits; both use bounded requests and the same authenticated transaction handlers. Protected mutations re-read the active operator and workspace migration gate in each Firestore transaction. Financial mutations are throttled per operator/action. Errors expose curated messages, not stacks. The standalone host serves `/api/<name>` directly; optional Firebase Hosting rewrites target Cloud Functions. Both retain same-origin browser API access. Production CORS is configured through `POS_ALLOWED_ORIGINS`.

Checkout accepts product IDs, variant/add-on selections, quantity, notes, channel, customer/table references, requested discount percentage and tender details. It rejects caller-supplied price/total/merchant/cashier fields. Catalog prices and settings come from Firestore. An optional expected total is only a stale-screen assertion; it never determines the amount. Unknown/custom-priced items require owner catalog creation. Limits are 100 lines, 25 add-ons per line and two-decimal currency. Cash/UPI/card receipts remain manual operator assertions; no payment-provider capture/webhook was added.

Invoice IDs bind retries to operator and request content. Original server proofs and invoice tender receipts are stored privately. Current customer credit limits are private database configuration; staff cannot provide a larger limit or rewrite balances. Customer administration goes through role-checked callables; profile edits preserve live balances and historical records. Archiving retains financial history and requires a zero balance.

## Paths and permissions

- `posWorkspaces/{workspace}/customers/{customer}`: operational summary/contact fields only; staff query `financialSchema == 2` after the workspace migration gate is ready. Client writes are denied.
- `.../customerAccounts/{customer}`: private credit policy, cutover metadata and completeness marker. Owner reads only.
- `.../customerAccounts/{customer}/payments/{payment}`: one immutable account-payment document per operation.
- `.../customerAccounts/{customer}/ledger/{event}`: immutable opening, charge, payment and refund events. Owner reads only; owner and staff client writes both denied.
- `.../orders/{invoice}`: shared operational invoice/receipt. Client writes are denied in active and archived workspaces.
- `.../financialInvoices/{invoice}` plus `payments/settlement` and `refunds/full`: owner-only server proofs and immutable invoice settlement/refund evidence.
- `.../financialOperations/{operation}`: private idempotency receipts; no client writes.

Managed Firestore backups are authoritative for restoration. The application JSON export now includes private account history, invoice proofs, payment/refund events and idempotency receipts, but client-side financial restore/reset is deliberately closed. Use an administrator restore workflow that preserves these records.

## Refund reconciliation and disabled default

`ENABLE_RECONCILED_REFUNDS=false` remains the server default. The browser UI also defaults off with `VITE_ENABLE_RECONCILED_REFUNDS=false`, hiding payout actions and disabling the owner toggle. This is a presentation gate; changing browser settings cannot bypass the server flag. Changing the owner UI preference alone cannot enable refunds. Both the trusted server flag and the owner's staff-refund policy are required. The enabled path is tested locally, but is not activated for production.

Account/Credit refunds subtract the original invoice total from current debt and append an account-credit event atomically. A fully paid account can become a negative balance (customer credit); no cash is sent. An archived customer is reactivated if the refund creates a usable balance. Cash/card/UPI refunds record an externally returned amount and do not alter customer account debt. Gross visit/spend totals retain their previous meaning; reports subtract recorded refunds separately.

Amounts come from the original immutable server proof, not current catalog prices or caller input. A deterministic full-refund record prevents duplicates even if an invoice field is inconsistent. Pre-cutover invoices without trusted proof are rejected for automatic refunds and need administrator reconciliation. Existing historical refund mistakes must be reviewed rather than silently guessed during migration.

## Migration: dry-run first, no production run performed

`functions/scripts/migrate-payments.js` defaults to a read-only dry run. It writes a local 0600 plan under ignored `.migration-reports/`; no customer names, phone numbers or payment details are printed. The plan contains source hashes and counts. Applying requires the reviewed plan, matching project/workspace and explicit backup acknowledgement.

The migration validates identities, currency, dates, balances and document size. It preserves the current balance and every retained legacy entry, including duplicate legacy IDs. Each payment and event receives a deterministic destination ID. Existing immutable destinations are verified, never overwritten. Bounded transactions support histories longer than fifty entries. A lease prevents simultaneous migrations; the workspace remains financially locked after a failed/incomplete apply until a reviewed resume completes.

Ledger/credit fields move off staff-readable documents before they become version 2. Staff cannot read summaries while cutover is in progress. Changed source hashes, malformed records, plan tampering and unresolved data errors fail closed. Rerunning a completed plan is idempotent. After an interrupted process, wait two minutes for its lease to expire before a controlled resume; inspect any source conflicts before generating a new plan.

**Data limitation:** the old application already discarded payments older than its embedded fifty-entry window. Code cannot recreate absent evidence. Migrated accounts are marked `historyComplete: false`, with a preserved cutover/opening balance and an owner-visible warning. Recover/reconcile older backups and legacy account refunds before accepting historical statements as complete. Do not replace missing payments with invented records.

## Verification

The four blocker commits each run lint, tests and both Functions syntax/build checks and the Vite production build, including checks after commit. Both root and Functions dependency trees are audited. The final suite contains no tests intentionally accepting a vulnerability.

Before the free-host follow-up, local results were 60 passing tests (26 domain/deployment, 1 server unit, 33 emulator/rules/callable cases), lint passed, both builds passed, and zero reported vulnerabilities in either dependency tree. The private-credential scan found no private keys/tokens in the working tree or available Git history. Root checks ran on Node 26.13.1; the Functions deployment target remains Node 22 and needs staging verification in that managed runtime.

Emulator coverage includes:

- Staff/anonymous/disabled access, owner escalation, cross-staff expenses, owner-only ledger/payment reads and active/inactive workspace writes.
- Forged invoice prices/totals, invalid variants/add-ons, stale displayed totals, current credit limits and concurrent checkout retries.
- Immutable client-denied invoices, payment/ledger documents, original proofs, refund records and sequencing.
- 55 new retained payments and 60 migrated legacy payments; repeated migration and duplicate legacy source IDs preserve each record without duplication.
- Read-only plans, invalid/stale sources, tampered plans, migration lock and balance preservation.
- Uncertain payment IDs surviving retries, edited retries failing closed and storage failures preventing submission.
- Disabled-by-default refunds, Account reconciliation, cash refunds, simultaneous payment/refund, duplicate refunds and rejection of untrusted legacy proofs.
- Actual callable HTTP envelopes, Auth-emulator token handling with a loopback user-lookup fixture, role failures and canonical checkout/payment responses. All Firestore operations target the isolated demo emulator, not production.

The standard suites are `npm run test:unit`, `npm run test:functions`, `npm run test:rules`; `npm run verify` adds lint, builds, audits and private-credential scanning. A real signed-in staging browser test of Hosting rewrites and real Google-signed tokens remains part of release validation. Physical printers and actual bank transfers were not tested.

## Manual cutover steps

**Optional Blaze route only.** For the selected free Spark/Render route, follow [FREE_HOSTING.md](FREE_HOSTING.md), including its local backup and manual credential requirements. Do not enable billing or deploy Functions for the free route.

1. Put terminals into maintenance and take a full managed Firestore backup plus an Auth/operator recovery record. Review owner grants, old account balances, discarded-history gaps and legacy refunds. Use a staging project first.
2. Enable the Firebase **Blaze** plan and required Functions/build services; confirm service-account IAM, budgets/alerts, Auth domains/policies and API restrictions. Functions deployment requires Blaze. See [Firebase deployment prerequisites](https://firebase.google.com/docs/functions/get-started).
3. Install the reviewed Firebase CLI and dependencies. Root tooling targets Node 24+; deployed Functions use Node 22. Run `npm ci`, `npm ci --prefix functions`, then `npm run verify`.
4. Create the ignored `functions/.env.PROJECT_ID` from `functions/.env.example`; set approved HTTPS `POS_ALLOWED_ORIGINS` and keep `ENABLE_RECONCILED_REFUNDS=false`. Set the public web build variables in root `.env`/CI for the same project, keeping `VITE_ENABLE_RECONCILED_REFUNDS=false`. Never set emulator endpoints in production.
5. Publish deny-direct-write rules and deploy the Functions codebase during maintenance, with an explicit project. Do not use the old client for financial operations afterward:

```sh
firebase deploy --only firestore:rules --project PROJECT_ID
firebase deploy --only functions:financial --project PROJECT_ID
```

6. With administrator ADC credentials, generate and review a dry-run plan. These are manual commands; they were not run against production:

```sh
node functions/scripts/migrate-payments.js --project PROJECT_ID --workspace WORKSPACE_ID --dry-run --out .migration-reports/review.json
# Inspect all errors, completeness warnings, balances and backup/reconciliation evidence.
node functions/scripts/migrate-payments.js --project PROJECT_ID --workspace WORKSPACE_ID --apply --plan .migration-reports/review.json --ack-backup --confirm-project PROJECT_ID
```

7. After every customer has migrated and `config/financialMigration.status` is `ready`, build and publish Hosting with the matching API rewrites:

```sh
npm run build
firebase deploy --only hosting --project PROJECT_ID
```

8. Reload/clear old terminal site data during rollout. Test real owner/staff sign-in, checkout, payment retry, staff ledger denial and direct-write denial. Check private payment counts and current balances against the reviewed plan and backup. Verify `/health`, HTTP security headers, domain/SSL and alerts before reopening terminals.
9. Keep refunds disabled. Only after dataset reconciliation and staging acceptance should a trusted administrator separately enable the trusted server refund flag, publish a browser build with `VITE_ENABLE_RECONCILED_REFUNDS=true`, and enable the owner staff-refund preference. Redeploy Functions and Hosting for that explicit rollout. Account refunds create customer credit; they do not issue bank payouts.

## Commits for the four blockers

```text
897444e fix(H04): move checkout into trusted catalog-priced callable transactions
1eb69d8 fix(H05): isolate owner financial data and add reviewed legacy migration
8647a69 fix(H07): record append-only payments with durable idempotent history
```

The final H06 commit contains refund reconciliation, disabled-default enforcement, regression coverage and these updated cutover instructions; its hash is reported in the chat / `git log`.

## Remaining blockers and follow-up

**No known remaining code blockers in H04–H07.** Production is still gated on the chosen host configuration, backup/recovery validation, real catalog setup and signed-in staging validation. The reviewed Firestore rules and payment index have been published to `aavin-81398` after explicit approvals. The current empty workspace is initialized and needs no legacy-data migration. Any other workspace retaining legacy records still requires a reviewed, reconciled migration. The selected free Render service also has unresolved availability limitations. Missing historical payments and pre-cutover refund errors require real backup/accounting evidence; migration intentionally does not fabricate corrections.

Previously identified follow-up remains: query pagination/server aggregates at larger scale, catalog bulk-import recovery, major frontend upgrades, retained unused components and provider-side abuse/App Check/monitoring configuration. See the initial full audit at `git show 7d6b534:PRODUCTION_AUDIT.md`. None of these decisions was silently changed by this four-blocker follow-up.

**Final verdict: code is ready for staging; NOT SAFE for an unattended production deployment until the manual cutover is completed.** The separately approved payment-history index and security rules were published; no application deployment or legacy-data migration occurred.

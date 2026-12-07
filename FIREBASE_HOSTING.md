# Firebase Blaze backend

The selected project is `aavin-81398`, with Firestore and second-generation Node 22 Cloud Functions in `asia-south1` (Mumbai). The backend and Hosting were deployed on 6 December 2026. Firebase Hosting serves the web app at **https://aavin-81398.web.app** and forwards `/api/<name>` to the matching callable function. Both the browser and the Windows counter use this origin. The unused `aavinbilling` Hosting site is separate.

## Runtime and configuration

The runtime service account is `aavin-pos-functions@aavin-81398.iam.gserviceaccount.com`. It uses Google's attached identity, with project-level `roles/datastore.user`; no JSON private key is created or shipped. Firebase Authentication tokens and active operator/workspace permissions are checked by the existing callable services. The HTTP transport is public so browsers can reach it, while application operations require Firebase sign-in.

The backend exports `checkout`, `initializeWorkspace`, `saveCustomer`, `archiveCustomer`, `recordPayment`, `refund`, `recordStaffLogin`, `recordStaffLogout` and `getStaffSummary`. Every function uses 256 MiB, a 60-second timeout, concurrency 1, minimum 0 instances and maximum 10 instances. Minimum 0 allows idle functions to scale down; usage is billed under Blaze. A seven-day Artifact Registry cleanup policy removes old build images without deleting deployed functions.

The ignored `functions/.env.aavin-81398` supplies:

```dotenv
POS_FUNCTIONS_SERVICE_ACCOUNT=aavin-pos-functions@aavin-81398.iam.gserviceaccount.com
POS_ALLOWED_ORIGINS=https://aavin-81398.web.app,https://aavin-81398.firebaseapp.com
ENABLE_RECONCILED_REFUNDS=false
```

On another checkout, recreate this file from `functions/.env.example`. The frontend `.env` must contain the public web registration for the same project, with `VITE_USE_FIREBASE_EMULATORS=false` and `VITE_ENABLE_RECONCILED_REFUNDS=false`. Backend deployment rejects missing runtime identities, identities from another project, emulator endpoints and non-HTTPS origins. Update the exact origin list and Authentication authorized domains before adding a custom domain.

## Publish changes

Use the authenticated Firebase CLI, Node 24+ for local tooling, and Java 21+ for emulator verification:

```sh
npm ci
npm ci --prefix functions
npm run lint
npm test
npm run build
npm audit --omit=dev
npm --prefix functions audit
npm run check:secrets
npm run deploy -- --project aavin-81398
```

`deploy` builds and publishes Functions + Hosting. `deploy:backend` publishes only Functions, with a predeploy syntax check. `deploy:all` additionally publishes Firestore rules/indexes. Keep application releases and database maintenance deliberate; this setup does not require a data reset or migration. The active workspace was checked read-only: financial schema 2 is `ready` and the payment-history collection-group index is `READY`.

The project needs the Cloud Functions, Cloud Build, Artifact Registry and Cloud Run APIs. The first deployment also provisioned Google's managed build/service identities and enabled the CLI's required Eventarc/Extensions APIs. The logged-in deploying administrator must be able to act as the runtime account. No personal ADC file is uploaded to the cloud. Official references: [Functions runtime management](https://firebase.google.com/docs/functions/manage-functions) and [Hosting function rewrites](https://firebase.google.com/docs/hosting/functions).

The deployed revision passes all 106 tests and the checks above. The broader `npm run verify` also audits desktop packaging dependencies; that full root audit currently reports 11 development-tool findings (10 moderate, 1 high). Both runtime audits are clean. Desktop dependency remediation remains separate from this Firebase deployment; the full audit gate has not been weakened.

## Verify the deployed app

`/health` returns JSON with `status:"ok"` and describes static Hosting health only. `/build-info.json` identifies `aavin-81398` with `emulators:false`. An anonymous POST with `{"data":{}}` to each `/api/*` route returns HTTP 401 and a callable `UNAUTHENTICATED` error. All nine routes and approved/foreign CORS behavior were checked after deployment. This checks routing and sign-in enforcement without creating bills, customers, attendance or payments.

Sign in with an existing operator to check the real catalog, checkout, payment retry and owner staff reports. These live financial flows, backup restoration, and Windows receipt printing require operator acceptance; automated emulator tests cover their server authorization and accounting behavior. Refunds remain disabled. Existing Firestore data, operator profiles, Auth accounts and security rules are retained.

Local `npm run dev` and `npm run preview` still mount the protected local API with administrator ADC credentials. They do not proxy to the deployed backend. The earlier Render setup remains available in [FREE_HOSTING.md](FREE_HOSTING.md).

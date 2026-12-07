import { trustedOrigin } from './server-config.js';

export function cloudConfig(env) {
  const allowRefunds = env.ENABLE_RECONCILED_REFUNDS === 'true';
  if (env.FUNCTIONS_EMULATOR === 'true') return { allowRefunds, cors: [/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/] };
  if (env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Production Functions must not use emulator endpoints.');
  const serviceAccount = env.POS_FUNCTIONS_SERVICE_ACCOUNT;
  const project = env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT;
  if (!/^[a-z][a-z0-9-]*@[a-z][a-z0-9-]*\.iam\.gserviceaccount\.com$/.test(serviceAccount || '') ||
      (project && !serviceAccount.endsWith(`@${project}.iam.gserviceaccount.com`))) throw new Error('Set POS_FUNCTIONS_SERVICE_ACCOUNT to the dedicated runtime identity in this project.');
  const cors = [...new Set((env.POS_ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean).map(trustedOrigin))];
  if (!cors.length || cors.some(origin => !origin.startsWith('https://'))) throw new Error('Production Functions require exact HTTPS POS_ALLOWED_ORIGINS.');
  return { allowRefunds, cors, serviceAccount };
}

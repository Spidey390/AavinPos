import assert from 'node:assert/strict';
import test from 'node:test';
import { cloudConfig } from '../src/cloud-config.js';
import { createCallableHandlers, callableNames } from '../src/callables.js';

const production = {
  GCLOUD_PROJECT: 'test-pos',
  POS_FUNCTIONS_SERVICE_ACCOUNT: 'pos-functions@test-pos.iam.gserviceaccount.com',
  POS_ALLOWED_ORIGINS: 'https://test-pos.web.app,https://test-pos.firebaseapp.com',
  ENABLE_RECONCILED_REFUNDS: 'false'
};

test('cloud deployment requires the project runtime identity and exact HTTPS origins', () => {
  const config = cloudConfig(production);
  assert.equal(config.allowRefunds, false);
  assert.equal(config.serviceAccount, production.POS_FUNCTIONS_SERVICE_ACCOUNT);
  assert.deepEqual(config.cors, production.POS_ALLOWED_ORIGINS.split(','));
  for (const override of [
    { POS_FUNCTIONS_SERVICE_ACCOUNT: '' }, { GCLOUD_PROJECT: 'other-project' },
    { POS_ALLOWED_ORIGINS: '' }, { POS_ALLOWED_ORIGINS: '*' },
    { POS_ALLOWED_ORIGINS: 'http://localhost:3000' },
    { POS_ALLOWED_ORIGINS: 'https://test-pos.web.app/path' },
    { FIRESTORE_EMULATOR_HOST: 'localhost:8080' },
    { FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9099' }
  ]) assert.throws(() => cloudConfig({ ...production, ...override }));
  const emulator = cloudConfig({ FUNCTIONS_EMULATOR: 'true' });
  assert.equal(emulator.serviceAccount, undefined);
  assert.ok(emulator.cors[0].test('http://127.0.0.1:3000'));
});

test('every deployed callable uses the dedicated identity, bounded scaling and application authentication', async () => {
  const handlers = createCallableHandlers({ doc: path => ({ path }) }, cloudConfig(production));
  assert.deepEqual(Object.keys(handlers), callableNames);
  for (const handler of Object.values(handlers)) {
    assert.equal(handler.__endpoint.serviceAccountEmail, production.POS_FUNCTIONS_SERVICE_ACCOUNT);
    assert.equal(handler.__endpoint.minInstances, 0);
    assert.equal(handler.__endpoint.maxInstances, 10);
    assert.deepEqual(handler.__endpoint.region, ['asia-south1']);
    await assert.rejects(handler.run({ data: {} }), { code: 'unauthenticated' });
  }
});

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { normalizeCrmLead, verifyHmacSignature, WebhookRelay } from './relay.js';

test('verifyHmacSignature validates matching SHA-256 signature', () => {
  const body = JSON.stringify({ orderId: 42, stockId: 'WH-02' });
  const secret = 'super-secret-key';
  const sig = createHmac('sha256', secret).update(body).digest('hex');

  assert.equal(verifyHmacSignature(body, sig, secret), true);
  assert.equal(verifyHmacSignature(body, 'deadbeef', secret), false);
});

test('normalizeCrmLead cleans phone and maps stockId/campaignId', () => {
  const lead = normalizeCrmLead({
    name: '  Alex K. ',
    phone: '+38 (097) 123-45-67',
    warehouse_id: 'STOCK-9',
    utm_campaign: 'winter_search',
  });

  assert.equal(lead.fullName, 'Alex K.');
  assert.equal(lead.phone, '+380971234567');
  assert.equal(lead.stockId, 'STOCK-9');
  assert.equal(lead.campaignId, 'winter_search');
});

test('WebhookRelay retries transient failures and deduplicates idempotent events', async () => {
  const relay = new WebhookRelay({ maxRetries: 3, baseDelayMs: 5 });
  let calls = 0;

  const first = await relay.dispatch(
    { eventId: 'evt-100', source: 'salesdrive', payload: { name: 'Nexo', phone: '+380501112233' } },
    async () => {
      calls += 1;
      if (calls < 2) throw new Error('503 Upstream unavailable');
    }
  );

  assert.equal(first.delivered, true);
  assert.equal(first.attempts, 2);

  const duplicate = await relay.dispatch(
    { eventId: 'evt-100', source: 'salesdrive', payload: { name: 'Nexo', phone: '+380501112233' } },
    async () => {
      calls += 1;
    }
  );

  assert.equal(duplicate.skippedDuplicate, true);
  assert.equal(calls, 2);
});

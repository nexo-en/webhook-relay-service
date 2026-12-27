import { createHmac, timingSafeEqual } from 'node:crypto';

export interface WebhookEvent {
  eventId: string;
  source: string;
  payload: Record<string, unknown>;
}

export interface RelayResult {
  delivered: boolean;
  attempts: number;
  skippedDuplicate?: boolean;
  lastError?: string;
}

/**
 * Constant-time HMAC-SHA256 signature verification to prevent timing attacks.
 */
export function verifyHmacSignature(
  rawBody: string,
  signatureHex: string,
  secret: string
): boolean {
  if (!signatureHex || !secret) return false;
  const expected = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const a = Buffer.from(signatureHex, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Maps inbound lead/order webhook fields (including ad attribution & warehouse IDs)
 * into a normalized CRM payload.
 */
export function normalizeCrmLead(input: Record<string, unknown>): Record<string, unknown> {
  return {
    fullName: String(input.name ?? input.fullName ?? '').trim(),
    phone: String(input.phone ?? '').replace(/[^\d+]/g, ''),
    stockId: input.stockId ?? input.warehouse_id ?? null,
    campaignId: input.campaignId ?? input.utm_campaign ?? null,
    meta: {
      shippingMethod: input.shipping_method ?? null,
      receivedAt: new Date().toISOString(),
    },
  };
}

export class WebhookRelay {
  private readonly seenEvents = new Set<string>();
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;

  constructor(options?: { maxRetries?: number; baseDelayMs?: number }) {
    this.maxRetries = options?.maxRetries ?? 3;
    this.baseDelayMs = options?.baseDelayMs ?? 150;
  }

  async dispatch(
    event: WebhookEvent,
    sender: (payload: Record<string, unknown>) => Promise<void>
  ): Promise<RelayResult> {
    if (this.seenEvents.has(event.eventId)) {
      return { delivered: true, attempts: 0, skippedDuplicate: true };
    }

    const normalized = normalizeCrmLead(event.payload);
    let lastError = '';

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        await sender(normalized);
        this.seenEvents.add(event.eventId);
        return { delivered: true, attempts: attempt };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        if (attempt < this.maxRetries) {
          const wait = this.baseDelayMs * 2 ** (attempt - 1);
          await new Promise((resolve) => setTimeout(resolve, wait));
        }
      }
    }

    return { delivered: false, attempts: this.maxRetries, lastError };
  }
}

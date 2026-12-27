# webhook-relay-service

Lightweight, zero-dependency **Node.js + TypeScript** webhook verification and CRM relay engine designed for reliable e-commerce and lead-capture integrations (SalesDrive, KeepinCRM, Stripe, etc.).

## Key Capabilities

- **Constant-Time HMAC-SHA256 Verification** (`crypto.timingSafeEqual`) preventing forged webhook payloads.
- **Idempotency Guard** ensuring duplicate webhook deliveries never create duplicate CRM leads.
- **Exponential Backoff Retries** handling temporary upstream `5xx` or network timeouts gracefully.
- **Normalized Lead/Order Mapper** cleaning phone formats and forwarding attribution & warehouse fields (`stockId`, `campaignId`, `shippingMethod`).

## Run Tests

```bash
npm install
npm test
```

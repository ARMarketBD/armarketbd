# Integration Services

This directory documents the external services and provider integrations available in ARMarketBD.

## Services

| Service | Guide | Integrated providers or methods |
|---|---|---|
| SMS | [sms.md](./sms.md) | SSL Wireless, BulkSMSBD, MiMSMS, Twilio, Custom HTTP |
| Email | [email.md](./email.md) | Custom SMTP, SendGrid, Mailgun, Resend |
| Courier | [courier.md](./courier.md) | Paperfly |
| File storage | [file-storage.md](./file-storage.md) | Local filesystem, S3-compatible storage |
| Payment | [payment.md](./payment.md) | Cash on Delivery and manual bKash, Nagad, Rocket and bank transfer |
| Automated calls (IVR) | [ivr.md](./ivr.md) | Configurable PBX / calling API |

## Documentation conventions

Each service guide uses the same structure: Overview, Supported Providers, provider-specific Overview, Configuration, Setup, Testing and Troubleshooting. Configuration is divided into **Admin Dashboard Configuration** and **Environment Configuration** where applicable. Use an **Interface Setup** subsection inside Setup when application screens or controls need explanation. Testing is divided into **Sandbox Testing** and **Production Testing**; state clearly when a provider sandbox is unavailable. Add a short **Verification Checklist** only when it provides useful checks not already covered elsewhere.

A payment method listed here is not necessarily an automated gateway integration. The current bKash, Nagad, Rocket and bank-transfer checkout options collect manual payment details; do not treat them as automated payment gateway APIs.

## Security

- Keep provider credentials in the intended admin settings or server environment configuration.
- Never commit real API keys, passwords, webhook secrets or customer information.
- Use test credentials and your own test phone number or account for live checks.
- Set APP_KEY and APP_URL on the server before configuring integrations that store encrypted credentials. Never change APP_KEY afterwards. In production, credentials cannot be saved without it.
- If the server used APP_ENCRYPTION_KEY before, follow [encryption-key.md](../encryption-key.md) once.

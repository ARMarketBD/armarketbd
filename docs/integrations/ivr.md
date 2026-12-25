# Automated Calls (IVR) Integration

## Overview

Automated calls can help confirm orders and collect customer responses through keypad input (DTMF). Without a configured provider, staff can call customers from their own phones and record the result in **Confirmation Calls**.

## Supported Providers

- Configurable PBX / calling API

No named PBX vendor is documented as a built-in provider. The application uses a configurable HTTP API contract.

## Provider Guides

### 1. PBX / Calling API

#### Overview

The provider must accept outbound call requests and send call events back to the application's webhook.

#### Configuration

##### Environment Configuration

Set `IVR_WEBHOOK_SECRET` on the server to a random value of at least 32 characters. The provider API address and API key are configured in **IP Number API**.

##### Admin Dashboard Configuration

Enter the provider API address and API key in **IP Number API**.

The application sends POST {API address}/calls/dispatch with Authorization: Bearer {key}. The request includes a call ID, order ID, customer phone, amount, due amount, support extension, callback webhook URL, DTMF options and voice prompts.

The provider must send callback events to POST /api/ivr/callback with the X-IVR-Webhook-Secret header. Callback data includes call_id, call_status, digits and duration_seconds. Supported call_status values are ringing, answered, completed, no_answer, busy and failed.

- Digit 1 confirms the order.
- Digit 2 cancels the order.
- Digit 9 requests support.
- For a customer-initiated call, include direction: inbound and phone.

If a provider uses a different API format, the adapter points are requestCall and CALLBACK_STATUSES in app/Services/ivrService.ts.

#### Setup

1. Set IVR_WEBHOOK_SECRET on the server (at least 32 random characters) and provide the matching secret to the provider.
2. In **IP Number API**, enter the API address and key.
3. Confirm that the provider can reach the public callback URL /api/ivr/callback.
4. Save the settings.

##### Interface Setup

Use **IP Number API** to configure the provider API address and key. Use **Confirmation Calls** to initiate and review calls, including **Call History**.

#### Testing

##### Sandbox Testing

No separate third-party PBX sandbox workflow is documented. Use the application's local/test integration setup, if configured, to validate request and callback handling without placing calls to customers.

##### Production Testing

1. Get approval to place a test call and use a test order.
2. Use **Test call** with your own phone number.
3. Answer the call and press 1.
4. Confirm that the test order becomes Confirmed.
5. Check **Confirmation Calls > Call History**.

Do not test against a real customer's order.

#### Troubleshooting

- If dispatch fails, verify the API address, bearer credential and provider availability.
- If the call is accepted but no result appears, verify the callback URL and X-IVR-Webhook-Secret.
- If keypad input is not applied, confirm the provider sends the expected digits and call_status fields.
- Call audio is not stored; call history displays masked phone numbers.
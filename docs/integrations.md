# SMS, courier and calling setup

Set `APP_ENCRYPTION_KEY` and `APP_URL` on the server first (see `.env.example`). Without `APP_ENCRYPTION_KEY`, saved keys stop working after every restart.

Enter all account details in the admin screens. Never put them in code, `.env` files in git, issues or pull requests.

## Automated tests with sandboxes

`tests/sandbox` holds small local servers that follow the Paperfly and MiMSMS documents: they check the login, required fields, known thanas and repeated orders. No real SMS or parcel is sent.

| Level | Command | What it covers |
|---|---|---|
| Unit | `bun run test:server` | Delivery results, cash amounts, time zones, retries, one rule at a time |
| Feature | `bun run test:server` (`integrationSandbox.test.ts`) | The app's own API with the sandboxes, over HTTP |
| End to end | `bun run test:e2e:sandbox` | The same steps in a browser, with a temporary database |

To try it by hand, run `bun run sandbox`. It prints the addresses and made-up logins to enter in the admin screens. Start the app with `INTEGRATION_SANDBOX=true`, which Paperfly needs for a local address and which is ignored in production.

## MiMSMS (SMS and OTP)

### Setup
1. In the MiMSMS panel, activate an API key, whitelist the server's fixed IP address and domain, and register the Sender ID.
2. In **Communication Settings > SMS**, choose MiMSMS and enter the username (panel login email), API key and Sender ID.
3. Turn off Sandbox Test Mode, turn on the SMS gateway, and save.

### Before using it with real customers
The sandbox tests cover the whole flow, but not your account. Once, with the real account (each message uses paid credit):
- Use **Test SMS Connection** with your own number, and check that the message arrives.
- After about 5 minutes, check that **Communication Logs** shows Delivered.

### Problems
| What you see | What to check |
|---|---|
| `code 401` or a refused key | API key active, username correct, server IP whitelisted |
| Sent, but not delivered | Sender ID approved, and the number can receive SMS |
| Always "Waiting for report" | MiMSMS may use other words for the result. Update `readDeliveryResult` in `app/Services/mimsmsService.ts` |

## Paperfly (courier)

### Setup
1. In **Manage Courier > Settings**, enter the panel username, password, API key and AR Market merchant code. Add the payout account.
2. In **Thana matching**, paste Paperfly's thana list and match any names that are left.
3. Use **Test connection**, then turn Paperfly on.
4. Ask sellers to add their pickup details. Approved sellers are then registered automatically.

### Before using it with real customers
The sandbox tests cover the whole flow, but Paperfly's real answers can differ from its documents. Once, with the owner's approval, send one real order, compare the address and cash amount in the Paperfly panel, then cancel it. Paperfly sends every ready order while it is on, so do this at a quiet time.

### Ask Paperfly first
- How is a new seller's merchant code returned?
- Can all sellers share one payout account?
- Does `packagePrice` include the delivery charge? The app sends the full amount the customer still owes.
- When is a parcel `large` or `special`? The app sends `standard`.

### Problems
**Manage Courier > Shipments > Needs attention** lists every problem with its reason.

| What you see | What to do |
|---|---|
| Thana has no match | Match it in **Thana matching**. The order continues by itself |
| Seller is not registered | Check **Sellers** for the reason |
| "did not answer in time" | Wait. The app checks with Paperfly before it sends again |
| No tracking number | Copy it from the Paperfly panel into the shipment |

## Calling provider (IP PBX)

Without a provider, staff call customers from their own phone and record the answer in **Confirmation Calls**.

### What the provider must support
The app sends `POST {API address}/calls/dispatch` with `Authorization: Bearer {key}`:

```json
{
  "call_id": "call_…",
  "order_id": "#AR12345678",
  "customer_phone": "+8801XXXXXXXXX",
  "amount_bdt": 1500,
  "due_amount": 1500,
  "support_extension": "101",
  "callback_webhook_url": "https://your-domain/api/ivr/callback",
  "dtmf_options": { "1": "confirm", "2": "cancel", "9": "transfer" },
  "voice_prompts": { "language": "en", "message": "…" }
}
```

Any 2xx JSON answer without `error` or `"success": false` means the call was accepted. A `call_id` in the answer is saved as the provider's own ID.

The provider sends results to `POST /api/ivr/callback` with the header `X-IVR-Webhook-Secret`:

```json
{ "call_id": "call_…", "event_id": "optional-unique-id", "call_status": "answered", "digits": "1", "duration_seconds": 20 }
```

- `call_status`: `ringing`, `answered`, `completed`, `no_answer`, `busy` or `failed`.
- `digits`: `1` confirms the order, `2` cancels it, `9` asks for support.
- For a call that the customer started, add `"direction": "inbound"` and `"phone"`.

If a provider uses another format, change only `requestCall` and `CALLBACK_STATUSES` in `app/Services/ivrService.ts`.

### Setup and live test
1. Set `IVR_WEBHOOK_SECRET` on the server (at least 32 random characters) and give it to the provider.
2. In **IP Number API**, enter the API address and key, then use **Test call** with your own number.
3. Call the customer of a test order and press 1. The order becomes Confirmed.
4. Check **Confirmation Calls > Call History**.

Call audio is never stored, and the history shows only masked phone numbers.

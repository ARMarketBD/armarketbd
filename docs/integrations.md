# SMS, courier and calling setup

Set `APP_ENCRYPTION_KEY` and `APP_URL` on the server first (see `.env.example`). Without `APP_ENCRYPTION_KEY`, saved keys stop working after every restart.

Enter all account details in the admin screens. Never put them in code, `.env` files in git, issues or pull requests.

## MiMSMS (SMS and OTP)

### Setup
1. In the MiMSMS panel, activate an API key, whitelist the server's fixed IP address and domain, and register the Sender ID.
2. In **Communication Settings > SMS**, choose MiMSMS and enter the username (panel login email), API key and Sender ID.
3. Turn off Sandbox Test Mode, turn on the SMS gateway, and save.

### Live test (issue #56)
Each message uses paid credit.
- [ ] **Test SMS Connection** delivers a message to your phone.
- [ ] A new registration receives its OTP, and the code works.
- [ ] A password reset receives its OTP, and the code works.
- [ ] After about 5 minutes, **Communication Logs** shows the messages as Delivered.
- [ ] **Refresh Balance** shows the same balance as the MiMSMS panel.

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

### Live test (issue #50)
Get the owner's approval first, because this creates real records at Paperfly. Paperfly sends every ready order while it is on, so test at a quiet time.
- [ ] One test seller becomes Registered. If the status is "Needs code", copy the merchant code from the Paperfly panel.
- [ ] One test order becomes Ready For Shipment and gets a tracking number.
- [ ] The Paperfly panel shows the same address and cash amount.
- [ ] After pickup, the tracking page shows the first event.
- [ ] Cancelling a test order also cancels it in the Paperfly panel.
- [ ] The owner approves leaving Paperfly on.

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

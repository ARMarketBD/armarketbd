# Courier Integration

## Overview

The courier integration creates and tracks delivery shipments through a configured courier provider.

## Supported Providers

- Paperfly

## Provider Guides

### 1. Paperfly

#### Overview

Paperfly is the courier provider currently integrated with the shipment workflow.

#### Configuration

##### Admin Dashboard Configuration

Obtain the merchant and API details from Paperfly. Admin settings require the panel username, password, API key and AR Market merchant code. Configure the payout account as required by the provider.

##### Environment Configuration

No Paperfly-specific environment variables are documented in this guide. Configure the Paperfly account details in **Manage Courier > Settings**.

#### Setup

1. Open **Manage Courier > Settings**, enter the Paperfly credentials and merchant code, and add the payout account.
2. Open **Thana matching**, paste Paperfly's thana list and match any names that remain unmatched.
3. Use **Test connection**, then enable Paperfly.
4. Ask sellers to add their pickup details. Approved sellers are registered automatically.

##### Interface Setup

Use **Manage Courier > Settings** for provider credentials and payout details, **Thana matching** to map delivery areas, and **Manage Courier > Shipments** to review shipment status and issues. Sellers maintain their pickup details through their seller account.

#### Testing

##### Sandbox Testing

Automated sandbox tests use a local Paperfly-compatible server and do not create a real parcel. Run these tests before connecting a live account.

##### Production Testing

For a real-account check, get the shop owner's approval first. Send one test order, compare its address and cash amount in the Paperfly panel, then cancel it. Paperfly may receive every ready order while enabled, so perform this check at a quiet time.

Confirm these details with Paperfly before production use:
- How a new seller's merchant code is returned.
- Whether sellers can share one payout account.
- Whether packagePrice includes the delivery charge. The application sends the full amount the customer still owes.
- Which parcel sizes require large or special. The application currently sends standard.

#### Troubleshooting

**Manage Courier > Shipments > Needs attention** lists shipment problems and their reasons.

| Symptom | What to do |
|---|---|
| Thana has no match | Match it in **Thana matching**. The order can continue after matching. |
| Seller is not registered | Check **Sellers** for the registration failure reason. |
| Did not answer in time | Wait. The application checks with Paperfly before retrying. |
| No tracking number | Copy it from the Paperfly panel into the shipment. |

## Automated Tests

Run `bun run test:server` for server-side tests. Run `bun run sandbox` to start the local sandbox, and start the application with `INTEGRATION_SANDBOX=true` for the local Paperfly address used by the sandbox.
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
4. Enter the AR Market BD Central Warehouse contact and address in **Manage Courier > Settings**. The address must match the single pickup address registered in the AR Market BD Paperfly Merchant Panel. Sellers do not need Paperfly accounts or Paperfly registration. Approved sellers see this contact and address under **Central Warehouse** in their dashboard, so they know where to send their parcels.

##### Interface Setup

Use **Manage Courier > Settings** for the central merchant code, provider credentials, central warehouse pickup details and AR Market BD payout details; use **Thana matching** to map both the central warehouse and customer delivery areas; use **Manage Courier > Shipments** to review shipment status and issues. Every seller's parcel is submitted under the same AR Market BD merchant code and collected from the same central warehouse. Seller-specific pickup details and Paperfly merchant registrations are not used. Because this is pickup from the main registered merchant premises, the Paperfly order request must leave `pickMerchantName`, `pickMerchantAddress`, `pickMerchantThana`, `pickMerchantDistrict` and `pickupMerchantPhone` blank; Paperfly then uses the address registered in the merchant panel.

#### Testing

##### Sandbox Testing

Automated sandbox tests use a local Paperfly-compatible server and do not create a real parcel. Run these tests before connecting a live account.

##### Production Testing

For a real-account check, get the shop owner's approval first. Send one test order, compare its address and cash amount in the Paperfly panel, then cancel it. Paperfly may receive every ready order while enabled, so perform this check at a quiet time.

Confirm these details with Paperfly before production use:
- Confirm the central merchant code and the registered central warehouse pickup address.
- Confirm COD settlement goes to AR Market BD's central payout account.
- Whether packagePrice includes the delivery charge. The application sends the full amount the customer still owes.
- Which parcel sizes require large or special. The application currently sends standard.

#### Troubleshooting

**Manage Courier > Shipments > Needs attention** lists shipment problems and their reasons.

| Symptom | What to do |
|---|---|
| Thana has no match | Match it in **Thana matching**. The order can continue after matching. |
| Central warehouse thana has no match | Match it in **Thana matching**. |
| Central merchant code is refused | Verify the code against the AR Market BD Paperfly Merchant Panel. |
| Did not answer in time | Wait. The application checks with Paperfly before retrying. |
| No tracking number | Copy it from the Paperfly panel into the shipment. |

## Automated Tests

Run `bun run test:server` for server-side tests. Run `bun run sandbox` to start the local sandbox, and start the application with `INTEGRATION_SANDBOX=true` for the local Paperfly address used by the sandbox.
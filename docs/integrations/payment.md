# Payment Integration

## Overview

The checkout flow supports Cash on Delivery and manual payment methods. The currently documented bKash, Nagad, Rocket and bank-transfer options collect customer payment details for verification; they are not automated payment gateway integrations.

## Supported Payment Methods

- Cash on Delivery
- Manual bKash transfer
- Manual Nagad transfer
- Manual Rocket transfer
- Manual bank transfer

## Payment Method Guides

### 1. Cash on Delivery

#### Overview

Cash on Delivery allows the customer to pay the amount due when the order is delivered.

#### Configuration

Enable or configure Cash on Delivery through the application's checkout/payment settings, including any availability rules applied by the shop.

#### Setup

1. Review the checkout payment settings.
2. Enable Cash on Delivery for the relevant shop or order flow.
3. Confirm that order totals and delivery amounts are displayed correctly.

##### Interface Setup

Use the checkout/payment settings to control Cash on Delivery availability. Verify the method is shown to customers at checkout when applicable.

#### Live Testing

Place a test order using Cash on Delivery and verify the selected method, amount due and order status in the admin order view. Do not dispatch a real parcel for a test.

#### Troubleshooting

Check payment-method availability, checkout validation, order totals and the order's recorded payment status.

### 2. Manual Mobile Banking and Bank Transfer

#### Overview

Customers select a supported transfer method and submit the sender account details and transaction reference. Staff verify the transfer; the application does not automatically confirm the payment through a provider gateway API.

#### Configuration

Admin settings allow the shop to provide payment account details for bKash, Nagad, Rocket or bank transfer. Configure the account information and any advance-payment percentage required by the checkout flow. Sellers can also maintain payout account details for supported methods; seller payout details are not payment gateway credentials.

#### Setup

1. Open the relevant admin advance-payment settings.
2. Enter the shop's receiving account details for the methods you accept.
3. Configure the advance-payment percentage if the shop requires an advance.
4. Save the settings and confirm that checkout displays the correct instructions.

##### Interface Setup

Use the admin advance-payment settings to maintain the shop's receiving account details and advance-payment percentage. Customers enter their sender details and transaction reference in the checkout flow; staff review the submitted information when verifying payment.

#### Live Testing

Use a test order and clearly marked test instructions. Verify that checkout records the selected method, sender account information and transaction ID. If you perform a real transfer, use an account you control and reconcile it manually before changing the order's payment status.

#### Troubleshooting

Check the configured receiving account, selected payment method, required sender details, transaction ID and staff verification workflow. A submitted transaction ID is not proof that a transfer has settled.

## Automated Gateway Integrations

No automated payment gateway provider integration is documented here. Do not describe manual bKash, Nagad or Rocket transfers as API-based checkout integrations. A gateway integration should have its own provider guide covering credentials, callbacks/webhooks, signature verification, payment status reconciliation, sandbox testing and failure handling.
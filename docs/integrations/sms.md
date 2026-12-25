# SMS Integration

## Overview

SMS is used for phone OTP verification and other application messages. Provider credentials and gateway settings are managed through the admin communication settings.

## Supported Providers

- SSL Wireless
- BulkSMSBD
- MiMSMS
- Twilio
- Custom HTTP

## Provider Guides

### 1. MiMSMS

#### Overview

MiMSMS is an SMS provider covered by the project's integration sandbox.

#### Configuration

You need an active MiMSMS API key, an approved Sender ID, and the server's public IP address and domain allowed by the provider. In **Communication Settings > SMS**, configure the provider, username (the panel login email), API key and Sender ID.

#### Setup

1. In the MiMSMS panel, activate an API key, whitelist the server's fixed IP address and domain, and register the Sender ID.
2. In **Communication Settings > SMS**, choose MiMSMS and enter the username, API key and Sender ID.
3. Turn off Sandbox Test Mode, enable the SMS gateway and save.

##### Interface Setup

Use **Communication Settings > SMS** to select the provider, enter its credentials, set the Sender ID, control Sandbox Test Mode and enable or disable the gateway. Use **Test SMS Connection** and **Communication Logs** for the corresponding checks.

#### Live Testing

Live tests use paid SMS credit. Use **Test SMS Connection** with your own number, confirm that the message arrives, then check **Communication Logs** after approximately five minutes for a Delivered status. Automated sandbox tests do not send real SMS or validate your account.

#### Troubleshooting

| Symptom | What to check |
|---|---|
| code 401 or refused key | API key active, username correct and server IP whitelisted |
| Sent but not delivered | Sender ID approved and destination number can receive SMS |
| Waiting for report | Provider may use another delivery-status value; review readDeliveryResult in app/Services/mimsmsService.ts |

### 2. SSL Wireless

#### Overview

SSL Wireless is available as an SMS provider option.

#### Configuration

Configure the account credentials and sender information issued by SSL Wireless in **Communication Settings > SMS**.

#### Setup

1. Obtain API access and an approved Sender ID from SSL Wireless.
2. Select SSL Wireless in the SMS communication settings.
3. Enter the account details, enable the gateway and save.

##### Interface Setup

Use **Communication Settings > SMS** to select SSL Wireless, enter the provider details, enable the gateway and save.

#### Live Testing

Use the SMS connection test with a phone number you control. Confirm receipt and review the communication log.

#### Troubleshooting

Check API credentials, Sender ID approval, account balance, destination number format and provider-side delivery reports.

### 3. BulkSMSBD

#### Overview

BulkSMSBD is available as an SMS provider option.

#### Configuration

Configure the credentials and sender information supplied by BulkSMSBD in **Communication Settings > SMS**.

#### Setup

1. Obtain API access and an approved Sender ID from BulkSMSBD.
2. Select BulkSMSBD in the SMS communication settings.
3. Enter the account details, enable the gateway and save.

##### Interface Setup

Use **Communication Settings > SMS** to select BulkSMSBD, enter the provider details, enable the gateway and save.

#### Live Testing

Use the SMS connection test with a phone number you control. Confirm receipt and review the communication log.

#### Troubleshooting

Check API credentials, Sender ID approval, account balance, destination number format and provider-side delivery reports.

### 4. Twilio

#### Overview

Twilio is available as an SMS provider option.

#### Configuration

Use the account credentials and sender or messaging configuration issued by Twilio in **Communication Settings > SMS**.

#### Setup

1. Enable the required SMS capability in your Twilio account.
2. Select Twilio in the SMS communication settings.
3. Enter the account details, enable the gateway and save.

##### Interface Setup

Use **Communication Settings > SMS** to select Twilio, enter the account and sender details, enable the gateway and save.

#### Live Testing

Send a test SMS only to a number permitted by your Twilio account. Confirm receipt and review the communication log.

#### Troubleshooting

Check the Account SID, authentication credential, sender configuration, destination verification requirements and Twilio message status.

### 5. Custom HTTP

#### Overview

Custom HTTP allows the SMS integration to use a configured HTTP API endpoint.

#### Configuration

Use the endpoint, authentication details, request format and response format required by your SMS API. Different vendors may require different payloads.

#### Setup

1. Obtain the API request and response specifications from the SMS vendor.
2. Enter the endpoint and required settings in the SMS communication settings.
3. Enable the gateway and save.

##### Interface Setup

Use the custom HTTP provider fields in **Communication Settings > SMS** to enter the endpoint and the request, authentication and response settings exposed by the application.

#### Live Testing

Use the connection test with a number you control. Verify both the provider response and actual message delivery.

#### Troubleshooting

Check the endpoint URL, authentication, HTTP method, request fields, response format and provider logs.

## Automated Testing

Run bun run test:server for server-side tests. The integration sandbox includes a local MiMSMS-compatible server and does not send paid SMS messages. Run bun run sandbox to start the sandbox manually, and start the application with INTEGRATION_SANDBOX=true.
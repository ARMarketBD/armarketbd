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

##### Admin Dashboard Configuration

You need an active MiMSMS API key, an approved Sender ID, and the server's public IP address and domain allowed by the provider. In **Communication Settings > SMS**, configure the provider, username (the panel login email), API key and Sender ID.

##### Environment Configuration

No provider-specific environment variables are documented for these dashboard-configured SMS providers. Set `INTEGRATION_SANDBOX=true` only when running the local integration sandbox.

#### Setup

1. In the MiMSMS panel, activate an API key, whitelist the server's fixed IP address and domain, and register the Sender ID.
2. In **Communication Settings > SMS**, choose MiMSMS and enter the username, API key and Sender ID.
3. Turn off Sandbox Test Mode, enable the SMS gateway and save.

##### Interface Setup

Use **Communication Settings > SMS** to select the provider, enter its credentials, set the Sender ID, control Sandbox Test Mode and enable or disable the gateway. Use **Test SMS Connection** and **Communication Logs** for the corresponding checks.

#### Testing

##### Sandbox Testing

Automated sandbox tests use a local MiMSMS-compatible server and do not send real SMS or consume paid credit. They do not validate your live provider account.

##### Production Testing

Use the provider's connection test with a phone number you control. Confirm that the message arrives and review the communication log. Live messages may consume paid credit; for Twilio, ensure the destination is permitted by your account.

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

##### Admin Dashboard Configuration

Configure the account credentials and sender information issued by SSL Wireless in **Communication Settings > SMS**.

##### Environment Configuration

No provider-specific environment variables are documented for these dashboard-configured SMS providers. Set `INTEGRATION_SANDBOX=true` only when running the local integration sandbox.

#### Setup

1. Obtain API access and an approved Sender ID from SSL Wireless.
2. Select SSL Wireless in the SMS communication settings.
3. Enter the account details, enable the gateway and save.

##### Interface Setup

Use **Communication Settings > SMS** to select SSL Wireless, enter the provider details, enable the gateway and save.

#### Testing

##### Sandbox Testing

Use **Test SMS Connection** with a phone number you control. Confirm receipt and review the communication log. Live messages may consume paid credit.

##### Production Testing

Use the provider's connection test with a phone number you control. Confirm that the message arrives and review the communication log. Live messages may consume paid credit; for Twilio, ensure the destination is permitted by your account.

#### Troubleshooting

Check API credentials, Sender ID approval, account balance, destination number format and provider-side delivery reports.

### 3. BulkSMSBD

#### Overview

BulkSMSBD is available as an SMS provider option.

#### Configuration

##### Admin Dashboard Configuration

Configure the credentials and sender information supplied by BulkSMSBD in **Communication Settings > SMS**.

##### Environment Configuration

No provider-specific environment variables are documented for these dashboard-configured SMS providers. Set `INTEGRATION_SANDBOX=true` only when running the local integration sandbox.

#### Setup

1. Obtain API access and an approved Sender ID from BulkSMSBD.
2. Select BulkSMSBD in the SMS communication settings.
3. Enter the account details, enable the gateway and save.

##### Interface Setup

Use **Communication Settings > SMS** to select BulkSMSBD, enter the provider details, enable the gateway and save.

#### Testing

##### Sandbox Testing

Use **Test SMS Connection** with a phone number you control. Confirm receipt and review the communication log. Live messages may consume paid credit.

##### Production Testing

Use the provider's connection test with a phone number you control. Confirm that the message arrives and review the communication log. Live messages may consume paid credit; for Twilio, ensure the destination is permitted by your account.

#### Troubleshooting

Check API credentials, Sender ID approval, account balance, destination number format and provider-side delivery reports.

### 4. Twilio

#### Overview

Twilio is available as an SMS provider option.

#### Configuration

##### Admin Dashboard Configuration

Use the account credentials and sender or messaging configuration issued by Twilio in **Communication Settings > SMS**.

##### Environment Configuration

No provider-specific environment variables are documented for these dashboard-configured SMS providers. Set `INTEGRATION_SANDBOX=true` only when running the local integration sandbox.

#### Setup

1. Enable the required SMS capability in your Twilio account.
2. Select Twilio in the SMS communication settings.
3. Enter the account details, enable the gateway and save.

##### Interface Setup

Use **Communication Settings > SMS** to select Twilio, enter the account and sender details, enable the gateway and save.

#### Testing

##### Sandbox Testing

Send a test SMS only to a number permitted by your Twilio account. Confirm receipt and review the communication log. The message may incur charges.

##### Production Testing

Use the provider's connection test with a phone number you control. Confirm that the message arrives and review the communication log. Live messages may consume paid credit; for Twilio, ensure the destination is permitted by your account.

#### Troubleshooting

Check the Account SID, authentication credential, sender configuration, destination verification requirements and Twilio message status.

### 5. Custom HTTP

#### Overview

Custom HTTP allows the SMS integration to use a configured HTTP API endpoint.

#### Configuration

##### Admin Dashboard Configuration

Use the endpoint, authentication details, request format and response format required by your SMS API. Different vendors may require different payloads.

##### Environment Configuration

No provider-specific environment variables are documented for these dashboard-configured SMS providers. Set `INTEGRATION_SANDBOX=true` only when running the local integration sandbox.

#### Setup

1. Obtain the API request and response specifications from the SMS vendor.
2. Enter the endpoint and required settings in the SMS communication settings.
3. Enable the gateway and save.

##### Interface Setup

Use the custom HTTP provider fields in **Communication Settings > SMS** to enter the endpoint and the request, authentication and response settings exposed by the application.

#### Testing

##### Sandbox Testing

Use the connection test with a number you control. Verify both the provider response and actual message delivery. The message may incur charges.

##### Production Testing

Use the provider's connection test with a phone number you control. Confirm that the message arrives and review the communication log. Live messages may consume paid credit; for Twilio, ensure the destination is permitted by your account.

#### Troubleshooting

Check the endpoint URL, authentication, HTTP method, request fields, response format and provider logs.

## Automated Testing

Run bun run test:server for server-side tests. The integration sandbox includes a local MiMSMS-compatible server and does not send paid SMS messages. Run bun run sandbox to start the sandbox manually, and start the application with INTEGRATION_SANDBOX=true.
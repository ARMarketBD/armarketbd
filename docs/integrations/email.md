# Email Integration

## Overview

Email integration sends application emails such as account and operational notifications. Provider credentials are managed through the application's email settings.

## Supported Providers

- Custom SMTP
- SendGrid
- Mailgun
- Resend

## Provider Guides

Each provider below follows the same configuration workflow. Use credentials and sender details issued by the provider; never copy production secrets into documentation.

### 1. Custom SMTP

#### Overview

Custom SMTP connects the application to an SMTP server.

#### Configuration

##### Admin Dashboard Configuration

Prepare the SMTP host, port, username, password, encryption mode and sender address required by your mail host. Enter these values in the email settings.

##### Environment Configuration

No provider-specific environment variables are documented for these email providers; configure their credentials and sender details in the application's email settings.

#### Setup

1. Create or select an SMTP mailbox with your mail host.
2. Select Custom SMTP in the email provider settings.
3. Enter the SMTP connection and sender details, then save.

##### Interface Setup

Use the application's email settings to select Custom SMTP and enter the connection and sender details.

#### Testing

##### Sandbox Testing

No dedicated provider sandbox workflow is documented here. Automated tests should use a test or mock mail transport so they do not send messages to real recipients.

##### Production Testing

Send a test email to an inbox you control. Confirm delivery and check the provider activity or event logs. Check the spam folder if it does not appear in the inbox.

#### Troubleshooting

Check the SMTP host and port, authentication, TLS/encryption mode, sender authorization and mail-host delivery logs.

### 2. SendGrid

#### Overview

SendGrid is an available email delivery provider.

#### Configuration

##### Admin Dashboard Configuration

Prepare a SendGrid API key and a verified sender identity. Enter the provider credentials and sender details in the email settings.

##### Environment Configuration

No provider-specific environment variables are documented for these email providers; configure their credentials and sender details in the application's email settings.

#### Setup

1. Create an API key with the permissions required for sending mail.
2. Verify the sender identity with SendGrid.
3. Select SendGrid, enter the credentials and sender details, and save.

##### Interface Setup

Use the application's email settings to select SendGrid and enter the API key and verified sender details.

#### Testing

##### Sandbox Testing

No dedicated provider sandbox workflow is documented here. Automated tests should use a test or mock mail transport so they do not send messages to real recipients.

##### Production Testing

Send a test email to an inbox you control. Confirm delivery and check the provider activity or event logs. Check the spam folder if it does not appear in the inbox.

#### Troubleshooting

Check API key validity and permissions, sender verification, recipient address and SendGrid activity events.

### 3. Mailgun

#### Overview

Mailgun is an available email delivery provider.

#### Configuration

##### Admin Dashboard Configuration

Prepare the Mailgun API key, sending domain and region-specific API configuration required by your account. Enter the provider credentials and sender details in the email settings.

##### Environment Configuration

No provider-specific environment variables are documented for these email providers; configure their credentials and sender details in the application's email settings.

#### Setup

1. Verify the sending domain in Mailgun and complete its DNS requirements.
2. Select Mailgun and enter the account details.
3. Save the settings.

##### Interface Setup

Use the application's email settings to select Mailgun and enter its API and sender details.

#### Testing

##### Sandbox Testing

No dedicated provider sandbox workflow is documented here. Automated tests should use a test or mock mail transport so they do not send messages to real recipients.

##### Production Testing

Send a test email to an inbox you control. Confirm delivery and check the provider activity or event logs. Check the spam folder if it does not appear in the inbox.

#### Troubleshooting

Check API credentials, sending domain verification, region, DNS records and Mailgun event logs.

### 4. Resend

#### Overview

Resend is an available email delivery provider.

#### Configuration

##### Admin Dashboard Configuration

Prepare a Resend API key and a verified sending domain or sender identity. Enter the provider credentials and sender details in the email settings.

##### Environment Configuration

No provider-specific environment variables are documented for these email providers; configure their credentials and sender details in the application's email settings.

#### Setup

1. Verify the sending domain or sender identity in Resend.
2. Select Resend, enter the API key and sender details, and save.

##### Interface Setup

Use the application's email settings to select Resend and enter the API key and sender details.

#### Testing

##### Sandbox Testing

No dedicated provider sandbox workflow is documented here. Automated tests should use a test or mock mail transport so they do not send messages to real recipients.

##### Production Testing

Send a test email to an inbox you control. Confirm delivery and check the provider activity or event logs. Check the spam folder if it does not appear in the inbox.

#### Troubleshooting

Check API key validity, sender verification, domain DNS configuration and Resend delivery logs.

## Automated Tests

Run the project's email-related test suite with a test or mock mail transport. A production test is still required to verify the provider account, sender identity and actual delivery.
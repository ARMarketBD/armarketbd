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

Prepare the SMTP host, port, username, password, encryption mode and sender address required by your mail host. Enter these values in the email settings.

#### Setup

1. Create or select an SMTP mailbox with your mail host.
2. Select Custom SMTP in the email provider settings.
3. Enter the SMTP connection and sender details, then save.

##### Interface Setup

Use the application's email settings to select Custom SMTP and enter the connection and sender details.

#### Live Testing

Send a test email to an inbox you control. Confirm delivery and check the spam folder if it does not appear in the inbox.

#### Troubleshooting

Check the SMTP host and port, authentication, TLS/encryption mode, sender authorization and mail-host delivery logs.

### 2. SendGrid

#### Overview

SendGrid is an available email delivery provider.

#### Configuration

Prepare a SendGrid API key and a verified sender identity. Enter the provider credentials and sender details in the email settings.

#### Setup

1. Create an API key with the permissions required for sending mail.
2. Verify the sender identity with SendGrid.
3. Select SendGrid, enter the credentials and sender details, and save.

##### Interface Setup

Use the application's email settings to select SendGrid and enter the API key and verified sender details.

#### Live Testing

Send a test email to an inbox you control. Check the inbox and SendGrid activity for the delivery result.

#### Troubleshooting

Check API key validity and permissions, sender verification, recipient address and SendGrid activity events.

### 3. Mailgun

#### Overview

Mailgun is an available email delivery provider.

#### Configuration

Prepare the Mailgun API key, sending domain and region-specific API configuration required by your account. Enter the provider credentials and sender details in the email settings.

#### Setup

1. Verify the sending domain in Mailgun and complete its DNS requirements.
2. Select Mailgun and enter the account details.
3. Save the settings.

##### Interface Setup

Use the application's email settings to select Mailgun and enter its API and sender details.

#### Live Testing

Send a test email to an inbox you control. Check the inbox and Mailgun logs for the delivery result.

#### Troubleshooting

Check API credentials, sending domain verification, region, DNS records and Mailgun event logs.

### 4. Resend

#### Overview

Resend is an available email delivery provider.

#### Configuration

Prepare a Resend API key and a verified sending domain or sender identity. Enter the provider credentials and sender details in the email settings.

#### Setup

1. Verify the sending domain or sender identity in Resend.
2. Select Resend, enter the API key and sender details, and save.

##### Interface Setup

Use the application's email settings to select Resend and enter the API key and sender details.

#### Live Testing

Send a test email to an inbox you control. Check the inbox and Resend logs for the delivery result.

#### Troubleshooting

Check API key validity, sender verification, domain DNS configuration and Resend delivery logs.

## Automated Testing

Application tests can validate email service behavior without sending messages to real recipients when a test or mock mail transport is used. A live test is still required to verify the provider account, sender identity and actual delivery.
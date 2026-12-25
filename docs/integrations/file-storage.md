# File Storage Integration

## Overview

File storage manages uploaded files and generated assets. The application supports local filesystem storage and an S3-compatible storage driver.

## Supported Providers

- Local filesystem
- Amazon S3
- Cloudflare R2
- MinIO
- Other S3-compatible object storage

Amazon S3, Cloudflare R2 and MinIO use the S3-compatible driver with provider-specific endpoint and credential settings. They are not separate application drivers.

## Provider Guides

### 1. Local Filesystem

#### Overview

The local driver stores files on the application server's filesystem.

#### Configuration

##### Environment Configuration

Set FILESYSTEM_DISK=local in the server environment. Ensure the application process can write to the configured storage directory.

#### Setup

1. Set FILESYSTEM_DISK=local.
2. Create or verify the storage directory and its ownership/permissions for the application process.
3. Restart or redeploy the application if required by your environment.

##### Interface Setup

Use the application's normal upload feature to add files. There is no separate provider dashboard or storage-provider screen required for the local driver.

#### Testing

##### Sandbox Testing

Use a temporary local test directory when running automated filesystem tests. Confirm that files can be written and read, then clean up the test directory.

##### Production Testing

After deploying the configuration, upload a harmless test file through the application and verify that it can be retrieved. For S3-compatible storage, confirm that the object appears in the intended bucket. Remove the test file afterward.

#### Troubleshooting

Check the selected disk, directory path, filesystem permissions, available disk space and application logs.

### 2. S3-Compatible Storage

#### Overview

The S3 driver supports object storage services that implement the S3 API, including Amazon S3, Cloudflare R2 and MinIO.

#### Configuration

##### Environment Configuration

Configure the S3-compatible credentials and bucket in the server environment:

- AWS_ACCESS_KEY_ID
- AWS_SECRET_ACCESS_KEY
- AWS_DEFAULT_REGION
- AWS_BUCKET
- AWS_USE_PATH_STYLE_ENDPOINT
- The provider endpoint when using a non-AWS S3-compatible service

Set FILESYSTEM_DISK to the S3 driver configured by the application. For Cloudflare R2 or MinIO, use the endpoint and region values required by that provider. MinIO and some S3-compatible services may require path-style addressing.

#### Setup

1. Create a bucket in the selected object storage service.
2. Create credentials with the required bucket permissions.
3. Set the bucket, region, credentials and endpoint in the server environment.
4. Select the S3 filesystem disk and deploy the configuration.

##### Interface Setup

Use the application's normal upload and file-management features. Configure the bucket and credentials with the provider and server environment; do not expect a separate in-app screen for S3 account credentials.

#### Testing

##### Sandbox Testing

Use an isolated test bucket or local S3-compatible service such as MinIO. Upload a test object, read it back through the application and remove it afterward. Never run sandbox tests against a production bucket.

##### Production Testing

After deploying the configuration, upload a harmless test file through the application and verify that it can be retrieved. For S3-compatible storage, confirm that the object appears in the intended bucket. Remove the test file afterward.

#### Troubleshooting

Check credentials, bucket name, region, endpoint URL, path-style setting, bucket permissions and network access. Do not expose secret access keys in logs or issue reports.

## Automated Tests

Run the storage-specific test suite configured in the project. Local filesystem tests should use a temporary test directory. S3-compatible tests should target an isolated test bucket or local S3-compatible service, never a production bucket.
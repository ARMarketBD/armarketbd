# AR Market BD – Multi-Driver Filesystem (FlyDrive)

AR Market BD features a robust, Laravel-like multi-driver filesystem powered by modern **FlyDrive** (`flydrive`). It unifies public storefront assets, branding logos, badge files, ticket attachments, and private KYC vault storage behind a single `storage.disk(...)` API supporting both local filesystem storage and S3-compatible cloud storage (AWS S3, Cloudflare R2, MinIO).

---

## Configuration & Environment Variables

Configure your active filesystem drivers in `.env`:

```env
# Default storage driver: local or s3
FILESYSTEM_DISK="local"

# Public and Private named disk mappings
FILESYSTEM_PUBLIC_DISK="local"
FILESYSTEM_PRIVATE_DISK="private"

# Local storage root paths
FILESYSTEM_LOCAL_ROOT="storage/uploads"
FILESYSTEM_PRIVATE_ROOT="storage/private"
FILESYSTEM_LOCAL_URL="/uploads"

# S3 / S3-Compatible Object Storage (AWS S3, Cloudflare R2, MinIO)
S3_BUCKET="my-armarket-bucket"
S3_REGION="ap-south-1"
S3_ACCESS_KEY_ID="your_access_key"
S3_SECRET_ACCESS_KEY="your_secret_key"
S3_ENDPOINT=""
S3_FORCE_PATH_STYLE="false"
S3_SUPPORTS_ACL="true"
S3_CDN_URL=""
S3_KEY_PREFIX=""
S3_VISIBILITY="public"
```

---

## Usage Examples

### 1. Basic Disk Operations (Laravel Storage Style)

```typescript
import { storage } from '../app/Services/storageService';

// Write to default configured disk
await storage.put('uploads/categories/banner.jpg', imageBuffer);

// Read file contents as string or buffer
const content = await storage.disk('local').get('uploads/categories/banner.jpg');
const buffer = await storage.disk('s3').getBuffer('products/item.avif');

// Check existence & delete
const exists = await storage.exists('uploads/categories/banner.jpg');
await storage.delete('uploads/categories/banner.jpg');
```

### 2. Private Storage & Signed URLs

```typescript
// Access private storage (e.g. KYC verification vault)
const privateDisk = storage.disk('private');
await privateDisk.put('vault/seller-nid.avif', secureBuffer);

// Generate presigned URL for S3 or HMAC-signed URL for local public storage
const url = await storage.disk('s3').signedUrl('vault/seller-nid.avif', { expiresIn: '15 mins' });
```

### 3. Testing with `storage.fake()` (Zero Real Network Calls)

```typescript
import { storage } from '../app/Services/storageService';

// Swap disk with isolated temporary fake storage
const fakeDisk = storage.fake('local');

await fakeDisk.put('uploads/badges/badge-gold.png', goldBuffer);
fakeDisk.assertExists('uploads/badges/badge-gold.png');

// Clean up fake storage after tests
storage.restore('local');
```

### 4. Extending Custom Drivers

Register custom storage drivers on the fly without modifying core application code:

```typescript
storage.extend('custom-driver', (config, diskName) => {
  return new CustomDriverImplementation(config);
}, { diskName: 'customDisk', visibility: 'public' });

const customDisk = storage.disk('customDisk');
```

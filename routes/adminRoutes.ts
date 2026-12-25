import { Router, Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { UPLOADS_DIR, PLATFORM_SETTINGS_FILE } from '../config/paths';
import { EncryptionKeyError } from '../app/Services/cryptoService';
import crypto from 'crypto';
import multer from 'multer';
import sharp from 'sharp';
import bcrypt from 'bcryptjs';
import { GoogleGenAI } from '@google/genai';
import { db } from '../app/Repositories/db';
import { database } from '../database/drizzle';
import { authMiddleware, requireRole, csrfProtection } from '../app/Http/Middleware/security';
import {
  ALL_GRANULAR_PERMISSION_KEYS,
  RbacAction,
  SidebarModuleKey,
  hasModuleActionPermission,
  isFullAdminSubject,
} from '../src/utils/rbacCatalog';
import {
  StaffRbacError,
  createEmployeeAccount,
  hydrateUserEffectiveAccess,
  listAllStaffMembers,
  permanentlyDeleteEmployeeAccount,
  updateEmployeeAccount,
} from '../app/Services/staffRbacService';
import { MAX_PRODUCT_IMAGES, normalizeProductMediaInput } from '../app/Support/productMedia';
import {
  dispatchOutboundIvrCall,
  enqueueOrderForIvr,
  getIvrSettingsView,
  getLiveCallMonitor,
  hideIvrKey,
  IvrSettingsError,
  manualCancelOrder,
  manualConfirmOrder,
  manualMarkUnanswered,
  manualRetryCall,
  saveIvrSettings,
  triggerTestCall,
} from '../app/Services/ivrService';
import { listCalls } from '../app/Services/callLogService';
import { getImageSettings, updateImageSettings } from '../app/Services/imageSettingsService';
import {
  enqueueReprocessAllAssets,
  getImageQueueStats,
} from '../app/Services/imageOptimizationService';
import {
  BrandingValidationError,
  MAX_BRANDING_FILE_BYTES,
  getMarketplaceAdminState,
  isValidBrandingSlot,
  resetBrandingLogo,
  saveMarketplaceGovernanceSettings,
  uploadBrandingLogo,
} from '../app/Services/brandingService';
import { HomepageBannerError, homepageBannerService } from '../app/Services/homepageBannerService';
import { blogService } from '../app/Services/blogService';
import {
  marketFeedReportService,
  ModerationActionName,
  subscribeReportSseClient,
} from '../app/Services/marketFeedReportService';
import {
  AnalyticsModuleKey,
  getAnalyticsModuleData,
  getAnalyticsOverview,
  getDashboardOverview,
  hasAnalyticsPermission,
  hasFinancialAnalyticsPermission,
  invalidateAnalyticsCache,
  toBstDateStr,
} from '../app/Services/analyticsService';
import {
  LEVEL_PERMISSIONS,
  LevelChangeType,
  LevelRoleScope,
  LevelTierKey,
  QualifiedLevelTierKey,
  canSeeLevelMenu,
  evaluateAllLevels,
  evaluateUserLevel,
  getCustomerLevelAdminData,
  getCustomerOrderSummariesMap,
  getLevelConfigs,
  getLevelHistory,
  getLevelHistoryPaginated,
  getLevelOverviewData,
  getSellerLevelAdminData,
  getUserLevelPermissionsMap,
  hasLevelPermission,
  manualChangeUserLevel,
  updateCustomerLevelRequirements,
  updateGracePeriodConfig,
  updateSellerBadgeAsset,
  updateSellerLevelRequirements,
} from '../app/Services/levelService';
import { parsePaginationQuery, paginateArray } from '../app/Support/pagination';
import { validateImporterProductConfig } from '../src/utils/importShipping';
import { LOW_STOCK_THRESHOLD, getProductStockCount, isProductOutOfStock } from '../src/utils/inventory';
import {
  locationService,
  LOCATION_PERMISSIONS,
  LocationValidationError,
  canAccessLocationSection,
} from '../app/Services/locationService';
import {
  dispatchOrderEventEmail,
  dispatchOrderStatusNotifications,
  dispatchSellerStatusEmail,
} from '../app/Services/notificationDispatchService';
import {
  getCommunicationSettingsMasked,
  listCommunicationLogs,
  saveEmailGatewaySettings,
  saveSmsGatewaySettings,
} from '../app/Services/communicationSettingsService';
import { refreshSmsBalance } from '../app/Services/mimsmsService';
import { smsService } from '../app/Services/smsService';
import { emailService } from '../app/Services/emailService';
import { notificationQueueService } from '../app/Services/notificationQueueService';
import { hasPendingCourierReview } from '../app/Services/courier/courierShipmentService';
import { adminCourierRouter } from './courierRoutes';
import { adminDeductionRouter } from './deductionRoutes';

export const adminRouter = Router();

// Every state-changing admin action requires a matching CSRF cookie/header pair.
adminRouter.use(csrfProtection);

// Protect all admin routes with authentication and 'admin' role check
adminRouter.use(authMiddleware);
adminRouter.use(requireRole('admin'));

function hasAnyPerm(
  user: Express.Request['user'],
  checks: Array<[SidebarModuleKey, RbacAction]>
): boolean {
  return checks.some(([mod, act]) => hasModuleActionPermission(user, mod, act));
}

async function enforceGranularAdminRbac(req: Request, res: Response, next: NextFunction): Promise<void> {
  const actor = await hydrateUserEffectiveAccess(req.user) || req.user;
  req.user = actor;
  if (!actor || actor.role !== 'admin') {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return;
  }
  if (isFullAdminSubject(actor)) {
    next();
    return;
  }

  const p = String(req.path || '/');
  const m = String(req.method || 'GET').toUpperCase();
  const deny = (needed: string) => {
    res.status(403).json({
      success: false,
      error: `Forbidden: Missing required permission (${needed}).`,
      code: 'PERMISSION_DENIED',
    });
  };

  // Exempt shared notification inbox & explicit sub-module controllers that do their own granular RBAC
  if (
    p.startsWith('/notifications') ||
    p.startsWith('/analytics') ||
    p.startsWith('/levels') ||
    p.startsWith('/employees') ||
    p.startsWith('/marketplace-') ||
    p.startsWith('/deductions')
  ) {
    next();
    return;
  }

  if (p === '/overview-stats') {
    if (!hasModuleActionPermission(actor, 'overview', 'view')) {
      deny('overview:view');
      return;
    }
    next();
    return;
  }

  if (p === '/sellers') {
    if (!hasAnyPerm(actor, [['manage-sellers', 'view'], ['seller-verification', 'view']])) {
      deny('manage-sellers:view');
      return;
    }
    next();
    return;
  }

  if (/^\/sellers\/[^/]+\/status$/.test(p)) {
    if (!hasAnyPerm(actor, [['seller-verification', 'edit'], ['manage-sellers', 'edit']])) {
      deny('seller-verification:edit');
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/sellers/')) {
    const act: RbacAction = m === 'DELETE' ? 'delete' : 'edit';
    if (!hasModuleActionPermission(actor, 'manage-sellers', act)) {
      deny(`manage-sellers:${act}`);
      return;
    }
    next();
    return;
  }

  if (p === '/customers') {
    if (!hasModuleActionPermission(actor, 'manage-customers', 'view')) {
      deny('manage-customers:view');
      return;
    }
    next();
    return;
  }

  if (p === '/orders') {
    if (!hasAnyPerm(actor, [['order-management', 'view'], ['advance-payment-orders', 'view']])) {
      deny('order-management:view');
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/orders')) {
    if (p.endsWith('/verify-payment')) {
      if (!hasAnyPerm(actor, [['advance-payment-orders', 'edit'], ['order-management', 'edit']])) {
        deny('advance-payment-orders:edit');
        return;
      }
      next();
      return;
    }
    const act: RbacAction = m === 'DELETE' ? 'delete' : 'edit';
    if (!hasAnyPerm(actor, [['order-management', act], ['confirmation-calls', 'edit']])) {
      deny(`order-management:${act}`);
      return;
    }
    next();
    return;
  }

  if (p === '/verify-payment') {
    if (!hasAnyPerm(actor, [['advance-payment-orders', 'edit'], ['order-management', 'edit']])) {
      deny('advance-payment-orders:edit');
      return;
    }
    next();
    return;
  }

  if (p === '/platform-settings') {
    // The calling key has its own permission, whichever way it is sent. It gives no access to other settings.
    const section = String(req.body?.section ?? '');
    const sentKeys = Object.keys(req.body?.data ?? {});
    const changesCalling = m !== 'GET' && (section === 'ipNumberApi' || sentKeys.includes('ipNumberApi'));
    if (changesCalling && !hasModuleActionPermission(actor, 'ip-number-api', 'edit')) {
      deny('ip-number-api:edit');
      return;
    }
    const changesOnlyCalling = changesCalling && (section === 'ipNumberApi' || (!section && sentKeys.length === 1));
    if (changesOnlyCalling || (m === 'GET' && hasModuleActionPermission(actor, 'ip-number-api', 'view'))) {
      next();
      return;
    }
    const mods: SidebarModuleKey[] = [
      'advance-payment-settings',
      'website-seo',
      'social-footer',
      'marketplace-settings',
      'special-offers',
      'category',
      'brand',
      'overview',
    ];
    const allowed =
      m === 'GET'
        ? mods.some((mod) => hasModuleActionPermission(actor, mod, 'view'))
        : mods.some(
            (mod) =>
              hasModuleActionPermission(actor, mod, 'edit') ||
              hasModuleActionPermission(actor, mod, 'create') ||
              hasModuleActionPermission(actor, mod, 'delete')
          );
    if (!allowed) {
      deny(m === 'GET' ? 'platform-settings:view' : 'platform-settings:edit');
      return;
    }
    next();
    return;
  }

  if (p === '/delivery-settings') {
    const allowed =
      m === 'GET'
        ? hasModuleActionPermission(actor, 'delivery-settings', 'view')
        : hasAnyPerm(actor, [
            ['delivery-settings', 'edit'],
            ['delivery-settings', 'create'],
            ['delivery-settings', 'delete'],
          ]);
    if (!allowed) {
      deny(m === 'GET' ? 'delivery-settings:view' : 'delivery-settings:edit');
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/locations')) {
    // Allow legacy location:* keys checked inside route handlers, or granular module:location-management:*
    const perms = Array.isArray(actor.permissions) ? actor.permissions.map((x) => String(x).toLowerCase()) : [];
    const hasLegacyLoc = perms.some((k) => k === 'location-management' || k.startsWith('location:'));
    if (!hasLegacyLoc) {
      const act: RbacAction =
        m === 'GET' ? 'view' : m === 'POST' ? 'create' : m === 'DELETE' ? 'delete' : 'edit';
      if (!hasModuleActionPermission(actor, 'location-management', act)) {
        deny(`location-management:${act}`);
        return;
      }
    }
    next();
    return;
  }

  if (p.startsWith('/ivr/')) {
    const allowed =
      m === 'GET'
        ? hasAnyPerm(actor, [['confirmation-calls', 'view'], ['ip-number-api', 'view']])
        : hasAnyPerm(actor, [['confirmation-calls', 'edit'], ['ip-number-api', 'edit']]);
    if (!allowed) {
      deny(m === 'GET' ? 'confirmation-calls:view' : 'confirmation-calls:edit');
      return;
    }
    next();
    return;
  }

  if (p === '/activity-logs') {
    const act: RbacAction = m === 'DELETE' ? 'delete' : 'view';
    if (!hasModuleActionPermission(actor, 'activity-logs', act)) {
      deny(`activity-logs:${act}`);
      return;
    }
    next();
    return;
  }

  if (p === '/products/low-stock') {
    if (!hasAnyPerm(actor, [['low-stock-products', 'view'], ['manage-product', 'view']])) {
      deny('low-stock-products:view');
      return;
    }
    next();
    return;
  }

  if (/^\/products\/[^/]+\/low-stock-notify$/.test(p)) {
    if (!hasModuleActionPermission(actor, 'low-stock-products', 'edit')) {
      deny('low-stock-products:edit');
      return;
    }
    next();
    return;
  }

  if (/^\/products\/[^/]+\/courier-status$/.test(p)) {
    if (!hasAnyPerm(actor, [['manage-courier', 'edit'], ['manage-product', 'edit'], ['order-management', 'edit']])) {
      deny('manage-courier:edit');
      return;
    }
    next();
    return;
  }

  if (p === '/courier' || p.startsWith('/courier/')) {
    const act: RbacAction = m === 'GET' ? 'view' : 'edit';
    if (!hasModuleActionPermission(actor, 'manage-courier', act)) {
      deny(`manage-courier:${act}`);
      return;
    }
    next();
    return;
  }

  if (p === '/generate-product-meta') {
    if (!hasAnyPerm(actor, [['manage-product', 'create'], ['manage-product', 'edit']])) {
      deny('manage-product:edit');
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/products')) {
    if (m === 'GET') {
      if (!hasAnyPerm(actor, [['manage-product', 'view'], ['low-stock-products', 'view'], ['order-management', 'view']])) {
        deny('manage-product:view');
        return;
      }
      next();
      return;
    }
    const act: RbacAction = m === 'POST' ? 'create' : m === 'DELETE' ? 'delete' : 'edit';
    if (!hasModuleActionPermission(actor, 'manage-product', act)) {
      deny(`manage-product:${act}`);
      return;
    }
    next();
    return;
  }

  if (p === '/commission-settings') {
    const act: RbacAction = m === 'GET' ? 'view' : 'edit';
    if (!hasModuleActionPermission(actor, 'commission-settings', act)) {
      deny(`commission-settings:${act}`);
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/coupons')) {
    const act: RbacAction =
      m === 'GET' ? 'view' : m === 'POST' ? 'create' : m === 'DELETE' ? 'delete' : 'edit';
    if (!hasModuleActionPermission(actor, 'coupon', act)) {
      deny(`coupon:${act}`);
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/reviews')) {
    let act: RbacAction = 'view';
    if (m === 'DELETE') act = 'delete';
    else if (p.endsWith('/reply')) act = 'reply';
    else if (m !== 'GET') act = 'edit';
    if (!hasModuleActionPermission(actor, 'review-rating', act)) {
      deny(`review-rating:${act}`);
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/withdrawals')) {
    const act: RbacAction = m === 'GET' ? 'view' : 'edit';
    if (!hasModuleActionPermission(actor, 'payment-requests', act)) {
      deny(`payment-requests:${act}`);
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/posts')) {
    const act: RbacAction = m === 'GET' ? 'view' : m === 'DELETE' ? 'delete' : 'edit';
    if (!hasAnyPerm(actor, [['manage-feed-post', act], ['manage-market-feed', act]])) {
      deny(`manage-feed-post:${act}`);
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/homepage-banners')) {
    // The slider screen saves and deletes with the edit permission.
    const act: RbacAction = m === 'GET' ? 'view' : 'edit';
    if (!hasModuleActionPermission(actor, 'social-footer', act)) {
      deny(`social-footer:${act}`);
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/image-settings')) {
    const act: RbacAction = m === 'GET' ? 'view' : 'edit';
    if (!hasModuleActionPermission(actor, 'marketplace-settings', act)) {
      deny(`marketplace-settings:${act}`);
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/blogs') || p.startsWith('/blog-categories')) {
    const act: RbacAction =
      m === 'GET' ? 'view' : m === 'POST' ? 'create' : m === 'DELETE' ? 'delete' : 'edit';
    if (!hasModuleActionPermission(actor, 'blog-management', act)) {
      deny(`blog-management:${act}`);
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/market-feed-reports')) {
    if (m === 'GET') {
      if (!hasModuleActionPermission(actor, 'manage-market-feed', 'view')) {
        deny('manage-market-feed:view');
        return;
      }
      next();
      return;
    }
    if (!hasAnyPerm(actor, [['manage-market-feed', 'edit'], ['manage-market-feed', 'delete']])) {
      deny('manage-market-feed:edit');
      return;
    }
    next();
    return;
  }

  if (p === '/communication/logs') {
    if (!hasAnyPerm(actor, [['communication-logs', 'view'], ['communication-settings', 'view']])) {
      deny('communication-logs:view');
      return;
    }
    next();
    return;
  }

  if (p.startsWith('/communication')) {
    const act: RbacAction = m === 'GET' ? 'view' : 'edit';
    if (!hasModuleActionPermission(actor, 'communication-settings', act)) {
      deny(`communication-settings:${act}`);
      return;
    }
    next();
    return;
  }

  next();
}

adminRouter.use(enforceGranularAdminRbac);

/**
 * GET /api/admin/overview-stats
 * Returns overall marketplace statistics:
 * - totalSales: total completed revenue
 * - sellerCount: total registered sellers
 * - buyerCount: total registered buyers
 * - pendingVerifications: pending seller approvals and unverified accounts
 * - dashboard: the cards, charts and alerts this user may see (optional startDate and endDate)
 */
adminRouter.get('/overview-stats', async (req: Request, res: Response): Promise<void> => {
  try {
    const stats = db.getAdminOverviewStats();
    res.json({
      success: true,
      totalSales: stats.totalSales,
      sellerCount: stats.sellerCount,
      buyerCount: stats.buyerCount,
      pendingVerifications: stats.pendingVerifications,
      breakdown: stats.breakdown,
      dashboard: await getDashboardOverview(req.user!, {
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined,
      }),
    });
  } catch (error) {
    console.error('Error fetching admin overview stats:', error);
    res.status(500).json({
      error: 'Failed to retrieve admin overview statistics.',
    });
  }
});

/**
 * GET /api/admin/sellers
 * Returns list of all registered sellers with their account status,
 * verification state, product count, and sales volume
 */
adminRouter.get('/sellers', (req: Request, res: Response): void => {
  try {
    const sellers = db.getAllSellers();
    const pq = parsePaginationQuery(req);
    if (pq.isPaginated) {
      const { items, pagination } = paginateArray(sellers, pq);
      res.json({
        success: true,
        count: sellers.length,
        sellers: items,
        pagination,
      });
      return;
    }
    res.json({
      success: true,
      count: sellers.length,
      sellers,
    });
  } catch (error) {
    console.error('Error fetching seller list:', error);
    res.status(500).json({
      error: 'Failed to retrieve registered sellers.',
    });
  }
});

/**
 * GET /api/admin/customers
 * Returns list of all registered customers with their sequential Customer ID,
 * order volume, total expenditure, and contact info
 */
adminRouter.get('/customers', (req: Request, res: Response): void => {
  try {
    const customers = db.getAllCustomers();
    const pq = parsePaginationQuery(req);
    if (pq.isPaginated) {
      const { items, pagination } = paginateArray(customers, pq);
      res.json({
        success: true,
        count: customers.length,
        customers: items,
        pagination,
      });
      return;
    }
    res.json({
      success: true,
      count: customers.length,
      customers,
    });
  } catch (error) {
    console.error('Error fetching customer list:', error);
    res.status(500).json({
      error: 'Failed to retrieve registered customers.',
    });
  }
});

/**
 * PATCH /api/admin/sellers/:id/status
 * Updates a seller's merchant status and sends corresponding email/bell notification
 */
adminRouter.patch('/sellers/:id/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const allowedStatuses = ['approved', 'suspended', 'rejected', 'pending', 'need_docs', 'unverified'];
    if (!status || !allowedStatuses.includes(status)) {
      res.status(400).json({
        error: `Invalid status. Allowed values are: ${allowedStatuses.join(', ')}`,
      });
      return;
    }

    const seller = await db.findUserById(id);
    if (!seller || seller.role !== 'seller') {
      res.status(404).json({
        error: 'Seller not found or the specified user is not a seller.',
      });
      return;
    }

    const prevSellerStatus = String(seller.seller_status || 'pending');
    const reasonText = typeof req.body?.reason === 'string' ? req.body.reason.trim() : undefined;
    const updatedSeller = await db.updateSellerStatus(id, status);

    if (prevSellerStatus !== status) {
      // Send notification according to status update rule
      let notifTitle = 'KYC Update';
      let notifMsg = '';
      let notifType: 'success' | 'warning' | 'error' | 'info' = 'info';

      if (status === 'approved') {
        notifTitle = 'KYC Approved';
        notifMsg = 'Congratulations! Your KYC has been verified successfully. Your seller account is now approved and ready to use.';
        notifType = 'success';
      } else if (status === 'need_docs') {
        notifTitle = 'KYC Documents Required';
        notifMsg = reasonText
          ? `Additional documents are required to complete your KYC verification (${reasonText}). Please upload the requested documents from your seller dashboard.`
          : 'Additional documents are required to complete your KYC verification. Please upload the requested documents from your seller dashboard.';
        notifType = 'warning';
      } else if (status === 'rejected') {
        notifTitle = 'KYC Rejected';
        notifMsg = reasonText
          ? `Your KYC verification could not be approved (${reasonText}). Please review your documents, make the necessary corrections, and submit your KYC again.`
          : 'Your KYC verification could not be approved. Please review your documents, make the necessary corrections, and submit your KYC again.';
        notifType = 'error';
      } else if (status === 'suspended') {
        notifTitle = 'Account Suspended';
        notifMsg = reasonText
          ? `Your seller account has been suspended (${reasonText}). Please contact support.`
          : 'Your seller account has been suspended by the AR Market BD authority due to a policy or verification issue. Please contact support.';
        notifType = 'error';
      } else if (status === 'pending') {
        notifTitle = prevSellerStatus === 'suspended' ? 'Account Unsuspended' : 'KYC Under Review';
        notifMsg =
          prevSellerStatus === 'suspended'
            ? 'Your seller account suspension has been lifted. Your account status is now set to Pending Verification.'
            : 'Your seller account application is currently Pending Verification.';
        notifType = 'info';
      }

      if (notifMsg) {
        await db.addUserNotification(id, notifMsg, notifType, notifTitle);
      }

      await dispatchSellerStatusEmail({
        seller: updatedSeller || seller,
        previousStatus: prevSellerStatus,
        newStatus: status,
        reason: reasonText,
      });
    }

    res.json({
      success: true,
      message: `Seller status successfully updated to '${status}'.`,
      seller: {
        id: updatedSeller?.id,
        name: updatedSeller?.name,
        email: updatedSeller?.email,
        role: updatedSeller?.role,
        seller_status: updatedSeller?.seller_status,
        store_name: updatedSeller?.store_name,
        updated_at: updatedSeller?.updated_at,
      },
    });
  } catch (error) {
    console.error('Error updating seller status:', error);
    res.status(500).json({
      error: 'Failed to update seller status.',
    });
  }
});

/**
 * PATCH /api/admin/sellers/:id/transfer-role
 * Transfers a seller's business type and updates shop ID sequentially
 */
adminRouter.patch('/sellers/:id/transfer-role', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { business_type } = req.body;

    const allowedTypes = ['Retailer', 'Wholesaler', 'Importer'];
    if (!business_type || !allowedTypes.includes(business_type)) {
      res.status(400).json({
        error: `Invalid business type. Allowed values are: ${allowedTypes.join(', ')}`,
      });
      return;
    }

    const seller = await db.findUserById(id);
    if (!seller || seller.role !== 'seller') {
      res.status(404).json({
        error: 'Seller not found.',
      });
      return;
    }

    const updatedSeller = await db.transferSellerRole(id, business_type);
    await db.addUserNotification(id, `Your merchant role has been transferred to ${business_type}. New Shop ID is ${updatedSeller?.shop_id}.`, 'info');

    res.json({
      success: true,
      message: `Seller role transferred to ${business_type} successfully.`,
      seller: {
        id: updatedSeller?.id,
        name: updatedSeller?.name,
        business_type: updatedSeller?.business_type,
        shop_id: updatedSeller?.shop_id,
      },
    });
  } catch (error) {
    console.error('Error transferring seller role:', error);
    res.status(500).json({ error: 'Failed to transfer seller role.' });
  }
});

/**
 * PATCH /api/admin/sellers/:id/lock
 * Locks or unlocks a seller account
 */
adminRouter.patch('/sellers/:id/lock', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { is_locked, reason } = req.body;

    const seller = await db.findUserById(id);
    if (!seller || seller.role !== 'seller') {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    const prevLocked = Boolean(seller.is_locked);
    const locked = Boolean(is_locked);
    const updated = await db.lockSellerAccount(id, locked, reason);

    if (prevLocked !== locked) {
      if (locked) {
        await db.addUserNotification(
          id,
          'Your seller profile has been locked by the AR Market BD authority. Access to seller features has been restricted.',
          'error',
          'Account Locked'
        );
      } else {
        await db.addUserNotification(
          id,
          'Your seller profile has been unlocked by the AR Market BD authority. Full access has been restored.',
          'success',
          'Account Unlocked'
        );
      }

      await dispatchSellerStatusEmail({
        seller: updated || seller,
        previousStatus: prevLocked ? 'locked' : 'unlocked',
        newStatus: locked ? 'locked' : 'unlocked',
        reason,
      });
    }

    res.json({
      success: true,
      message: `Seller profile ${locked ? 'locked' : 'unlocked'} successfully.`,
      is_locked: locked,
      seller: updated,
    });
  } catch (error) {
    console.error('Error updating seller lock status:', error);
    res.status(500).json({ error: 'Failed to update seller lock status.' });
  }
});

/**
 * PUT /api/admin/sellers/:id
 * Updates full seller profile by Admin
 */
adminRouter.put('/sellers/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, store_name, email, phone, address, business_type, shop_id, bio, seller_status, present_address, permanent_address } = req.body;

    const seller = await db.findUserById(id);
    if (!seller || seller.role !== 'seller') {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    const prevSellerStatus = String(seller.seller_status || 'pending');
    const updated = await db.updateSellerAdmin(id, {
      name,
      store_name,
      email,
      phone,
      address,
      business_type,
      shop_id,
      bio,
      seller_status,
      present_address,
      permanent_address,
    });

    await db.addUserNotification(
      id,
      'Your seller profile details have been updated by the platform administrator.',
      'info'
    );

    if (seller_status && String(seller_status).trim() !== prevSellerStatus) {
      await dispatchSellerStatusEmail({
        seller: updated || seller,
        previousStatus: prevSellerStatus,
        newStatus: String(seller_status).trim(),
        reason: typeof req.body?.reason === 'string' ? req.body.reason.trim() : undefined,
      });
    }

    res.json({
      success: true,
      message: 'Seller profile updated successfully!',
      seller: updated,
    });
  } catch (error) {
    console.error('Error updating seller profile:', error);
    res.status(500).json({ error: 'Failed to update seller profile.' });
  }
});

/**
 * DELETE /api/admin/sellers/:id
 * Permanently deletes a seller account
 */
adminRouter.delete('/sellers/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const seller = await db.findUserById(id);
    if (!seller || seller.role !== 'seller') {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    const deleted = await db.deleteSellerAccount(id);
    if (!deleted) {
      res.status(404).json({ error: 'Failed to delete seller.' });
      return;
    }

    res.json({
      success: true,
      message: `Seller account "${seller.store_name || seller.name}" deleted permanently. The user can register again with the same credentials if needed.`,
    });
  } catch (error) {
    console.error('Error deleting seller:', error);
    res.status(500).json({ error: 'Failed to delete seller account.' });
  }
});

/**
 * GET /api/admin/orders
 * Returns all marketplace orders for super admin inspection
 */
adminRouter.get('/orders', async (req: Request, res: Response): Promise<void> => {
  try {
    const orders = db.getAllOrders();
    const pq = parsePaginationQuery(req);
    const targetOrders = pq.isPaginated ? paginateArray(orders, pq) : null;
    const sliceToEnrich = targetOrders ? targetOrders.items : orders;
    const customerSummaries = await getCustomerOrderSummariesMap(
      sliceToEnrich.map((o) => String(o.buyer_id || '')).filter(Boolean)
    );
    const enrichedOrders = sliceToEnrich.map((o) => {
      const custLevel = o.buyer_id ? customerSummaries.get(o.buyer_id) : undefined;
      return custLevel ? { ...o, customer_level_summary: custLevel } : o;
    });
    res.json({
      success: true,
      count: orders.length,
      orders: enrichedOrders,
      ...(targetOrders ? { pagination: targetOrders.pagination } : {}),
    });
  } catch (error) {
    console.error('Error fetching admin orders:', error);
    res.status(500).json({ error: 'Failed to retrieve orders.' });
  }
});

/**
/**
 * PATCH /api/admin/orders/:id/status (and POST/PUT aliases)
 * Updates status of any order ('confirmed', 'packing', 'ready_for_shipment', 'shipped', 'delivered', 'cancelled', etc.)
 */
const handleAdminOrderStatusUpdate = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawId = req.params?.id || req.body?.order_id || req.body?.id || req.body?.orderId;
    const { status: rawStatus } = req.body || {};

    if (!rawId) {
      res.status(400).json({ success: false, error: 'Order ID is required.' });
      return;
    }

    if (!rawStatus) {
      res.status(400).json({ success: false, error: 'Order status is required.' });
      return;
    }

    const cleanId = decodeURIComponent(String(rawId)).trim();
    const withHash = cleanId.startsWith('#') ? cleanId : `#${cleanId}`;
    const withoutHash = cleanId.replace(/^#/, '');

    // Resolve order from database (checking clean, hashed, and unhashed variations)
    let order =
      db.findOrderById(cleanId) ||
      db.findOrderById(withHash) ||
      db.findOrderById(withoutHash) ||
      db.getAllOrders().find((o) => o.id === cleanId || o.id === withHash || o.id === withoutHash);

    if (!order) {
      res.status(404).json({ success: false, error: `Order '${cleanId}' not found in database.` });
      return;
    }

    // Normalize status into standard system snake_case format
    let normalizedStatus = String(rawStatus)
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');

    if (normalizedStatus === 'ready_for_delivery') {
      normalizedStatus = 'ready_for_bangladesh_delivery';
    }

    const previousStatus = String(order.status || 'pending').trim().toLowerCase();

    if (['delivered', 'completed'].includes(normalizedStatus) && await hasPendingCourierReview(order.id)) {
      res.status(409).json({
        success: false,
        error: 'A returned or partly delivered parcel in this order needs a review first. Open Manage Courier to record the result.',
      });
      return;
    }

    // Update order status in database & SQLite
    let updated = await db.updateOrderStatus(order.id, normalizedStatus);
    if (!updated) {
      updated = await db.updateOrder(order.id, { status: normalizedStatus });
    }

    if (!updated) {
      res.status(500).json({ success: false, error: 'Failed to update order in database.' });
      return;
    }

    // Post-commit Customer & Seller in-app notifications + Email queue (suppressed automatically if status unchanged)
    await dispatchOrderStatusNotifications({
      order: updated,
      previousStatus,
      newStatus: normalizedStatus,
      actorRole: 'admin',
    });

    const sellerIds = new Set<string>();
    if ((updated as any).seller_id) {
      sellerIds.add((updated as any).seller_id);
    }
    updated.items?.forEach((item) => {
      const prod = db.getAllProducts().find((p) => p.id === item.product_id);
      const sId = prod?.seller_id || item.seller_id;
      if (sId) sellerIds.add(sId);
    });

    invalidateAnalyticsCache();

    // Real-time automated Seller & Customer Level re-evaluation on order status updates
    if (updated.buyer_id) {
      await evaluateUserLevel(updated.buyer_id);
    }
    for (const sId of sellerIds) await evaluateUserLevel(sId);

    res.json({
      success: true,
      message: `Order #${order.id.replace(/^#/, '')} status successfully updated to ${normalizedStatus.replace(/_/g, ' ').toUpperCase()}`,
      order: updated,
    });
  } catch (error: any) {
    console.error('Error updating admin order status:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to update order status in database.',
    });
  }
};

adminRouter.patch('/orders/:id/status', handleAdminOrderStatusUpdate);
adminRouter.post('/orders/:id/status', handleAdminOrderStatusUpdate);
adminRouter.put('/orders/:id/status', handleAdminOrderStatusUpdate);

adminRouter.patch('/orders/status', handleAdminOrderStatusUpdate);
adminRouter.post('/orders/status', handleAdminOrderStatusUpdate);
adminRouter.put('/orders/status', handleAdminOrderStatusUpdate);

adminRouter.patch('/orders/:id', handleAdminOrderStatusUpdate);
adminRouter.put('/orders/:id', handleAdminOrderStatusUpdate);

const SETTINGS_FILE = PLATFORM_SETTINGS_FILE;

// Platform Settings In-Memory Store
let platformSettings: Record<string, any> = {
  generalIdentity: {
    siteTitle: 'AR Market BD - Wholesale, Retail & Import Marketplace',
    siteTagline: 'Empowering Next-Gen E-commerce & Direct Factory Sourcing',
    contactEmail: 'support@armarket.com',
    supportHotline: '+880 1711-000000',
    address: 'Gulshan-2, Dhaka 1212, Bangladesh',
    copyright: '© 2026 AR Market BD. All rights reserved.',
  },
  seo: {
    metaTitle: 'AR Market BD | Retail, Wholesale & Direct Imports',
    metaDescription: 'Bangladesh premier multi-vendor marketplace connecting wholesale buyers, retail consumers, and international direct imports.',
    keywords: 'wholesale bangladesh, import china, ecommerce bd, retail marketplace',
    xmlSitemapEnabled: true,
    lastSitemapGenerated: new Date().toISOString(),
    sitemapUrlsCount: 142,
    robotsTxt: `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: https://armarket.com/sitemap.xml`,
  },
  paymentTax: {
    currency: 'BDT',
    currencySymbol: '৳',
    vatRatePercent: 7.5,
    advancePaymentRequired: true,
    advancePaymentPercent: 20,
    codEnabled: true,
    bkashEnabled: true,
    nagadEnabled: true,
    rocketEnabled: true,
    stripeEnabled: false,
    sslCommerzEnabled: true,
  },
  marketplace: {
    sellerCommissionPercent: 5.0,
    minWithdrawalAmount: 1000,
    autoApproveProducts: false,
    maintenanceMode: false,
    maintenanceMessage: 'System is undergoing scheduled security upgrades. Please check back shortly.',
    aiModerationSensitivity: 'High (Strict Filter)',
  },
  advancePayment: {
    minAdvancePercent: 20,
    allowFullPayment: true,
    accountsInfo: {
      bkashNumber: '01711-234567',
      bkashAccountType: 'Merchant',
      nagadNumber: '01811-987654',
      nagadAccountType: 'Personal',
      rocketNumber: '01911-554433-8',
      rocketAccountType: 'Personal',
      bankName: 'City Bank PLC',
      bankAccountName: 'AR MARKET BD LTD',
      bankAccountNumber: '1102983746001',
      bankBranch: 'Gulshan Branch, Dhaka',
      bankRoutingNumber: '225271890',
      instructionsBn: 'Complete payment to the designated account number above and provide your sender phone number and TrxID.',
      instructionsEn: 'Complete payment to the designated account number above and provide your sender phone number and TrxID.',
    },
  },
  ipNumberApi: {
    gatewayUrl: '',
    apiAuthKey: '',
    autoRetryPolicy: true,
    maxRetries: 3,
    retryInterval: 30,
    supportTransferExt: '101',
    autoDistribution: true,
  },
};

// Initialize platform settings from disk if available
try {
  if (fs.existsSync(SETTINGS_FILE)) {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    platformSettings = {
      ...platformSettings,
      ...parsed,
      ipNumberApi: {
        ...platformSettings.ipNumberApi,
        ...(parsed.ipNumberApi || {}),
      },
    };
  }
} catch (err) {
  console.error('Error loading platform settings from disk:', err);
}

function saveSettingsToDisk() {
  try {
    const dir = path.dirname(SETTINGS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    try {
      if (fs.existsSync(SETTINGS_FILE)) {
        const onDisk = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
        if (onDisk?.deliverySettings) {
          platformSettings.deliverySettings = onDisk.deliverySettings;
        }
      }
    } catch {}
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(platformSettings, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving platform settings to disk:', err);
  }
}

/**
 * GET /api/admin/platform-settings
 */
adminRouter.get('/platform-settings', (_req: Request, res: Response): void => {
  res.json({
    success: true,
    settings: { ...platformSettings, ipNumberApi: getIvrSettingsView() },
  });
});

/**
 * POST /api/admin/platform-settings
 */
adminRouter.post('/platform-settings', (req: Request, res: Response): void => {
  try {
    const { section, data } = req.body;
    if (section && (typeof section !== 'string' || section === '__proto__')) {
      res.status(400).json({ success: false, error: 'Unknown settings section.' });
      return;
    }
    if (section === 'ipNumberApi' && data) {
      const saved = saveIvrSettings(data);
      platformSettings.ipNumberApi = { ...hideIvrKey(saved), encryptedAuthKey: saved.encryptedAuthKey };
    } else if (section && data) {
      platformSettings[section] = {
        ...platformSettings[section],
        ...data,
      };
    } else if (data) {
      // Calling settings are checked first, so a refused key never reaches the shared settings.
      const { ipNumberApi, ...otherSettings } = data;
      const saved = ipNumberApi ? saveIvrSettings(ipNumberApi) : null;
      platformSettings = { ...platformSettings, ...otherSettings };
      if (saved) {
        platformSettings.ipNumberApi = { ...hideIvrKey(saved), encryptedAuthKey: saved.encryptedAuthKey };
      }
    }
    saveSettingsToDisk();
    res.json({
      success: true,
      message: 'Platform settings saved successfully.',
      settings: { ...platformSettings, ipNumberApi: getIvrSettingsView() },
    });
  } catch (error) {
    if (error instanceof IvrSettingsError || error instanceof EncryptionKeyError) {
      res.status(400).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ error: 'Failed to save settings.' });
  }
});

/**
 * GET /api/admin/delivery-settings
 * Returns live Bangladesh districts from Central Location DB merged with saved base charges
 */
adminRouter.get('/delivery-settings', async (_req: Request, res: Response): Promise<void> => {
  try {
    const synced = await locationService.getSyncedDeliverySettings({
      configuredOnly: false,
      includeInactive: false,
    });
    res.json({
      success: true,
      settings: synced,
    });
  } catch (error) {
    console.error('Error fetching admin delivery settings:', error);
    res.status(500).json({ error: 'Failed to retrieve delivery settings.' });
  }
});

/**
 * PUT /api/admin/delivery-settings
 * Persists Bangladesh district base charges (excluding non-BD districts) and global extra per KG rate
 */
const handleSaveDeliverySettings = async (req: Request, res: Response): Promise<void> => {
  try {
    const savedConfig = await locationService.saveSyncedDeliverySettings({
      global_extra_per_kg: Number(req.body?.global_extra_per_kg ?? 30),
      district_base_rates: Array.isArray(req.body?.district_base_rates)
        ? req.body.district_base_rates
        : [],
    });

    platformSettings.deliverySettings = savedConfig;

    res.json({
      success: true,
      message: 'Delivery settings saved successfully.',
      settings: savedConfig,
    });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Error saving delivery settings:', error);
    res.status(500).json({ error: 'Failed to save delivery settings.' });
  }
};
adminRouter.put('/delivery-settings', handleSaveDeliverySettings);
adminRouter.post('/delivery-settings', handleSaveDeliverySettings);

// ============================================================================
// CENTRAL LOCATION MANAGEMENT ADMIN ROUTES (RBAC PROTECTED)
// ============================================================================

adminRouter.get('/locations/countries', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user)) {
      res.status(403).json({ success: false, error: 'You do not have permission to view Location Management.' });
      return;
    }
    res.json({ success: true, countries: await locationService.listCountriesAdmin() });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Failed to load countries.' });
  }
});

adminRouter.post('/locations/countries', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'countries')) {
      res.status(403).json({ success: false, error: 'Permission denied for Country Management.' });
      return;
    }
    const country = await locationService.createCountry({
      name: req.body?.name,
      code: req.body?.code,
      is_active: req.body?.is_active !== false,
    });
    res.status(201).json({ success: true, country, message: `Country "${country.name}" added.` });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to create country.' });
  }
});

adminRouter.put('/locations/countries/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'countries')) {
      res.status(403).json({ success: false, error: 'Permission denied for Country Management.' });
      return;
    }
    const country = await locationService.updateCountry(req.params.id, req.body || {});
    res.json({ success: true, country, message: `Country "${country.name}" updated.` });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to update country.' });
  }
});

adminRouter.patch('/locations/countries/:id/status', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'countries')) {
      res.status(403).json({ success: false, error: 'Permission denied for Country Management.' });
      return;
    }
    const country = await locationService.updateCountry(req.params.id, {
      is_active: Boolean(req.body?.is_active),
    });
    res.json({
      success: true,
      country,
      message: `Country "${country.name}" is now ${country.is_active ? 'Active' : 'Inactive'}.`,
    });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to toggle country status.' });
  }
});

adminRouter.delete('/locations/countries/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'countries')) {
      res.status(403).json({ success: false, error: 'Permission denied for Country Management.' });
      return;
    }
    const result = await locationService.deleteCountry(req.params.id);
    res.json({ success: true, ...result, message: `Country "${result.name}" deleted.` });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to delete country.' });
  }
});

adminRouter.get('/locations/districts', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user)) {
      res.status(403).json({ success: false, error: 'You do not have permission to view Location Management.' });
      return;
    }
    const countryId = typeof req.query.country_id === 'string' ? req.query.country_id.trim() : undefined;
    res.json({ success: true, districts: await locationService.listDistrictsAdmin(countryId || undefined) });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Failed to load districts.' });
  }
});

adminRouter.post('/locations/districts', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'districts')) {
      res.status(403).json({ success: false, error: 'Permission denied for District Management.' });
      return;
    }
    const district = await locationService.createDistrict({
      country_id: req.body?.country_id,
      name: req.body?.name,
      bn_name: req.body?.bn_name,
      division: req.body?.division,
      is_inside_dhaka: Boolean(req.body?.is_inside_dhaka),
      is_active: req.body?.is_active !== false,
    });
    res.status(201).json({ success: true, district, message: `District "${district.name}" added.` });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to create district.' });
  }
});

adminRouter.put('/locations/districts/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'districts')) {
      res.status(403).json({ success: false, error: 'Permission denied for District Management.' });
      return;
    }
    const district = await locationService.updateDistrict(req.params.id, req.body || {});
    res.json({ success: true, district, message: `District "${district.name}" updated.` });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to update district.' });
  }
});

adminRouter.patch('/locations/districts/:id/status', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'districts')) {
      res.status(403).json({ success: false, error: 'Permission denied for District Management.' });
      return;
    }
    const district = await locationService.updateDistrict(req.params.id, {
      is_active: Boolean(req.body?.is_active),
    });
    res.json({
      success: true,
      district,
      message: `District "${district.name}" is now ${district.is_active ? 'Active' : 'Inactive'}.`,
    });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to toggle district status.' });
  }
});

adminRouter.delete('/locations/districts/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'districts')) {
      res.status(403).json({ success: false, error: 'Permission denied for District Management.' });
      return;
    }
    const result = await locationService.deleteDistrict(req.params.id);
    res.json({ success: true, ...result, message: `District "${result.name}" deleted.` });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to delete district.' });
  }
});

adminRouter.get('/locations/thanas', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user)) {
      res.status(403).json({ success: false, error: 'You do not have permission to view Location Management.' });
      return;
    }
    const districtId = typeof req.query.district_id === 'string' ? req.query.district_id.trim() : undefined;
    const countryId = typeof req.query.country_id === 'string' ? req.query.country_id.trim() : undefined;
    res.json({
      success: true,
      thanas: await locationService.listThanasAdmin(districtId || undefined, countryId || undefined),
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Failed to load thanas.' });
  }
});

adminRouter.post('/locations/thanas', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'thanas')) {
      res.status(403).json({ success: false, error: 'Permission denied for Thana Management.' });
      return;
    }
    const thana = await locationService.createThana({
      district_id: req.body?.district_id,
      name: req.body?.name,
      is_active: req.body?.is_active !== false,
    });
    res.status(201).json({ success: true, thana, message: `Thana "${thana.name}" added.` });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to create thana.' });
  }
});

adminRouter.put('/locations/thanas/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'thanas')) {
      res.status(403).json({ success: false, error: 'Permission denied for Thana Management.' });
      return;
    }
    const thana = await locationService.updateThana(req.params.id, req.body || {});
    res.json({ success: true, thana, message: `Thana "${thana.name}" updated.` });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to update thana.' });
  }
});

adminRouter.patch('/locations/thanas/:id/status', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'thanas')) {
      res.status(403).json({ success: false, error: 'Permission denied for Thana Management.' });
      return;
    }
    const thana = await locationService.updateThana(req.params.id, {
      is_active: Boolean(req.body?.is_active),
    });
    res.json({
      success: true,
      thana,
      message: `Thana "${thana.name}" is now ${thana.is_active ? 'Active' : 'Inactive'}.`,
    });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to toggle thana status.' });
  }
});

adminRouter.delete('/locations/thanas/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'thanas')) {
      res.status(403).json({ success: false, error: 'Permission denied for Thana Management.' });
      return;
    }
    const result = await locationService.deleteThana(req.params.id);
    res.json({ success: true, ...result, message: `Thana "${result.name}" deleted.` });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to delete thana.' });
  }
});

adminRouter.get('/locations/display-settings', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user)) {
      res.status(403).json({ success: false, error: 'You do not have permission to view Location Management.' });
      return;
    }
    res.json({ success: true, settings: await locationService.getDisplaySettings() });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Failed to load location display settings.' });
  }
});

adminRouter.put('/locations/display-settings', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLocationSection(req.user, 'display_settings')) {
      res.status(403).json({ success: false, error: 'Permission denied for Location Display Settings.' });
      return;
    }
    const updated = await locationService.updateDisplaySettings(req.body?.settings || []);
    res.json({
      success: true,
      settings: updated,
      message: 'Location display settings saved successfully.',
    });
  } catch (error: any) {
    if (error instanceof LocationValidationError) {
      res.status(error.status).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to update location display settings.' });
  }
});

/** Calling provider settings, without the key. */
adminRouter.get('/ivr/settings', (_req: Request, res: Response): void => {
  res.json({ success: true, settings: getIvrSettingsView() });
});

/** Call history. Phone numbers are masked. */
adminRouter.get('/ivr/calls', async (req: Request, res: Response): Promise<void> => {
  try {
    const { search, page, page_size: pageSize } = req.query;
    res.json({ success: true, ...await listCalls({ search: String(search || '').trim(), page: Number(page), pageSize: Number(pageSize) }) });
  } catch (error: any) {
    console.error('Error loading call history:', error?.name);
    res.status(500).json({ success: false, error: 'Failed to load the call history.' });
  }
});

/** Calls an admin's own number to check the provider. */
adminRouter.post('/ivr/test-call', async (req: Request, res: Response): Promise<void> => {
  try {
    const result = await triggerTestCall(String(req.body?.phone || ''), req.user?.email);
    res.status(result.success ? 200 : 400).json(result);
  } catch (error: any) {
    console.error('Test call error:', error?.name);
    res.status(500).json({ success: false, error: 'The test call failed.' });
  }
});

/** Calls the customer of an order. The number always comes from the order. */
adminRouter.post('/ivr/dispatch-call', async (req: Request, res: Response): Promise<void> => {
  try {
    const result = await dispatchOutboundIvrCall(String(req.body?.order_id || ''), { initiatedBy: req.user?.email });
    if (result.success) {
      await db.recordActivityLog({
        action: 'Called customer',
        category: 'order',
        actor_id: req.user?.id,
        actor_name: req.user?.name,
        actor_email: req.user?.email,
        actor_role: req.user?.admin_type || req.user?.role,
        ip: req.ip,
        details: `Called the customer of order ${req.body.order_id}`,
      });
    }
    res.status(result.success ? 200 : 400).json(result);
  } catch (error: any) {
    console.error('Call error:', error?.name);
    res.status(500).json({ success: false, error: 'The call failed.' });
  }
});

/**
 * GET /api/admin/ivr/live-monitor
 * Returns real-time active calls, waiting queue, failed calls, and stats
 */
adminRouter.get('/ivr/live-monitor', async (_req: Request, res: Response): Promise<void> => {
  try {
    const data = await getLiveCallMonitor();
    res.json(data);
  } catch (error) {
    console.error('Error fetching live call monitor:', error);
    res.status(500).json({ success: false, error: 'Failed to retrieve live call monitor data' });
  }
});

/**
 * POST /api/admin/ivr/manual-confirm
 * Super Admin manually confirms an order from Live Calls Panel
 */
adminRouter.post('/ivr/manual-confirm', async (req: Request, res: Response): Promise<void> => {
  try {
    const { order_id } = req.body;
    if (!order_id) {
      res.status(400).json({ success: false, error: 'Order ID is required' });
      return;
    }
    const result = await manualConfirmOrder(order_id);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Failed to confirm order' });
  }
});

/**
 * POST /api/admin/ivr/manual-cancel
 * Super Admin manually cancels an order from Live Calls Panel
 */
adminRouter.post('/ivr/manual-cancel', async (req: Request, res: Response): Promise<void> => {
  try {
    const { order_id, reason } = req.body;
    if (!order_id) {
      res.status(400).json({ success: false, error: 'Order ID is required' });
      return;
    }
    const result = await manualCancelOrder(order_id, reason);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Failed to cancel order' });
  }
});

/**
 * POST /api/admin/ivr/manual-unanswered
 * Super Admin manually marks an order unanswered from Live Calls Panel
 */
adminRouter.post('/ivr/manual-unanswered', async (req: Request, res: Response): Promise<void> => {
  try {
    const { order_id, reason } = req.body;
    if (!order_id) {
      res.status(400).json({ success: false, error: 'Order ID is required' });
      return;
    }
    const result = await manualMarkUnanswered(order_id, reason);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Failed to mark order unanswered' });
  }
});

/**
 * POST /api/admin/ivr/manual-retry
 * Super Admin manually retries calling an order from Live Calls Panel
 */
adminRouter.post('/ivr/manual-retry', async (req: Request, res: Response): Promise<void> => {
  try {
    const { order_id } = req.body;
    if (!order_id) {
      res.status(400).json({ success: false, error: 'Order ID is required' });
      return;
    }
    const result = await manualRetryCall(order_id);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Failed to retry call' });
  }
});


/**
 * GET /api/admin/activity-logs
 */
adminRouter.get('/activity-logs', async (req: Request, res: Response): Promise<void> => {
  const persistedLogs = (await db.getActivityLogs({ limit: 200 })).map((row) => ({
    id: row.id,
    action: row.action,
    category: row.category,
    user: row.actor_email || row.user || row.actor_name || 'System Admin',
    ip: row.ip || '127.0.0.1',
    timestamp: row.created_at,
    status: row.status || 'success',
    details: row.details || '',
    metadata: row.metadata,
  }));

  const baselineLogs = [
    {
      id: 'log_1',
      action: 'Super Admin Login',
      user: 'admin@armarket.com',
      ip: '103.145.23.10',
      timestamp: new Date().toISOString(),
      status: 'success',
      details: 'Super Admin authenticated via Argon2/bcrypt secure session',
    },
    {
      id: 'log_2',
      action: 'Seller Application Received',
      user: 'craftsman@greenworks.io',
      ip: '103.145.24.45',
      timestamp: new Date(Date.now() - 3600000).toISOString(),
      status: 'pending',
      details: 'Merchant verification documents submitted for GreenWorks Woodcraft',
    },
    {
      id: 'log_3',
      action: 'Robots.txt Protocol Checked',
      user: 'System Bot / Googlebot',
      ip: '66.249.66.1',
      timestamp: new Date(Date.now() - 7200000).toISOString(),
      status: 'success',
      details: 'Crawled 42 public store catalog pages',
    },
    {
      id: 'log_4',
      action: 'Product Catalog Synchronized',
      user: 'seller@armarketbd.com',
      ip: '103.145.19.88',
      timestamp: new Date(Date.now() - 14400000).toISOString(),
      status: 'success',
      details: 'Updated inventory for Handcrafted Ceramic Teapot Set',
    },
    {
      id: 'log_5',
      action: 'Security Audit Check',
      user: 'Security Sentinel Daemon',
      ip: '127.0.0.1',
      timestamp: new Date(Date.now() - 28800000).toISOString(),
      status: 'success',
      details: 'HTTP-Only cookies, CSRF protection, and Rate Limiting healthy',
    },
  ];

  const logs = [...persistedLogs, ...baselineLogs];

  const pq = parsePaginationQuery(req);
  if (pq.isPaginated) {
    const { items, pagination } = paginateArray(logs, pq);
    res.json({
      success: true,
      logs: items,
      pagination,
    });
    return;
  }

  res.json({
    success: true,
    logs,
  });
});

/**
 * GET /api/admin/notifications
 * Returns live admin notifications list (Strict Real-Time Status Updates Only, 100% English)
 */
adminRouter.get('/notifications', async (req: Request, res: Response): Promise<void> => {
  try {
    const adminUser = await db.findUserById(req.user!.id);
    const rawNotifications = adminUser?.notifications || [];
    const verifiedNotifications = db.sanitizeUserNotifications(rawNotifications);

    const sanitizeNotification = (n: any) => {
      const desc = n.description || n.message || '';
      const title = n.title || '';
      const category = n.category || 'order';
      const isRead = Boolean(n.read) || n.unread === false;

      // Normalize any legacy non-English order status update
      if (/[\u0980-\u09F2\u09F4-\u09FF]/.test(desc)) {
        const orderMatch = desc.match(/#([A-Za-z0-9_-]+)/);
        const orderId = orderMatch ? `#${orderMatch[1]}` : '';
        const statusMatch = desc.match(/:\s*([A-Za-z0-9_]+)/);
        const status = statusMatch ? statusMatch[1].toUpperCase() : 'UPDATED';
        return {
          id: n.id,
          title: `Order Status: ${status}`,
          description: orderId
            ? `Order ${orderId} status updated to: ${status}`
            : `Order status updated to: ${status}`,
          message: orderId
            ? `Order ${orderId} status updated to: ${status}`
            : `Order status updated to: ${status}`,
          category: 'order',
          targetView: 'orders',
          type: 'success' as const,
          unread: !isRead,
          read: isRead,
          time: n.time || 'Just now',
          created_at: n.created_at || new Date().toISOString(),
        };
      }

      // Check for English order status update pattern: "Seller [seller_id] updated order #[order_id] status to: [STATUS]"
      const englishMatch = desc.match(/Seller\s+([^\s]+)\s+updated order\s+(#[^\s]+|[^\s]+)\s+status to:\s*([A-Za-z0-9_]+)/i);
      if (englishMatch) {
        const sellerId = englishMatch[1];
        const orderId = englishMatch[2].startsWith('#') ? englishMatch[2] : `#${englishMatch[2]}`;
        const status = englishMatch[3].toUpperCase();
        return {
          id: n.id,
          title: `Order Status: ${status}`,
          description: `Seller ${sellerId} updated order ${orderId} status to: ${status}`,
          message: `Seller ${sellerId} updated order ${orderId} status to: ${status}`,
          category: 'order',
          targetView: 'orders',
          type: 'success' as const,
          unread: !isRead,
          read: isRead,
          time: n.time || 'Just now',
          created_at: n.created_at || new Date().toISOString(),
        };
      }

      // Accept valid real notification categories (order, verification, alert, payment, ticket, live_chat, etc.)
      if (['order', 'verification', 'alert', 'payment', 'ticket', 'live_chat'].includes(category) || title || desc) {
        return {
          id: n.id || `notif_${Math.random().toString(36).substring(2, 7)}`,
          title: title || 'System Notification',
          description: desc,
          message: desc,
          category: category || 'alert',
          targetView:
            (n.targetView === 'contact-support' ? 'support-tickets' : n.targetView) ||
            (category === 'live_chat'
              ? 'live-chat'
              : category === 'verification'
              ? 'seller-verification'
              : category === 'ticket'
              ? 'support-tickets'
              : 'orders'),
          sessionId: n.sessionId || undefined,
          type:
            (n.type as any) ||
            (category === 'verification'
              ? 'warning'
              : category === 'ticket'
              ? 'error'
              : 'info'),
          unread: !isRead,
          read: isRead,
          time: n.time || 'Just now',
          created_at: n.created_at || new Date().toISOString(),
        };
      }

      return null;
    };

    const sanitizedNotifications = verifiedNotifications
      .map(sanitizeNotification)
      .filter((n): n is NonNullable<typeof n> => n !== null);

    // Persist cleaned list if fake, orphaned, or unformatted notifications were purged
    if (adminUser && rawNotifications.length !== sanitizedNotifications.length) {
      adminUser.notifications = sanitizedNotifications;
      await db.updateUser(adminUser.id, { notifications: sanitizedNotifications });
    }

    res.json({
      success: true,
      notifications: sanitizedNotifications,
    });
  } catch (error) {
    console.error('Error fetching admin notifications:', error);
    res.status(500).json({ error: 'Failed to retrieve notifications.' });
  }
});

/**
 * PATCH /api/admin/notifications/mark-read
 * Marks all notifications or a specific notification as read for admin
 */
adminRouter.patch('/notifications/mark-read', async (req: Request, res: Response): Promise<void> => {
  try {
    const { notificationId, targetView } = req.body;
    const adminUser = await db.findUserById(req.user!.id);
    if (adminUser) {
      const matches = (n: any) => {
        if (notificationId) return n.id === notificationId;
        if (!targetView) return true;
        return (
          n.targetView === targetView ||
          ((targetView === 'order-management' || targetView === 'orders') &&
            (n.category === 'order' || n.targetView === 'order-management' || n.targetView === 'orders')) ||
          (targetView === 'seller-verification' && (n.category === 'verification' || n.targetView === 'seller-verification')) ||
          (targetView === 'advance-payment-orders' && (n.category === 'payment' || n.targetView === 'advance-payment-orders')) ||
          (targetView === 'confirmation-calls' && (n.category === 'alert' || n.targetView === 'confirmation-calls')) ||
          (targetView === 'live-chat' && (n.category === 'live_chat' || n.targetView === 'live-chat'))
        );
      };
      await db.changeUserList(adminUser.id, 'notifications', (current) =>
        current.map((n) => (matches(n) ? { ...n, unread: false, read: true } : n))
      );
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
});

/**
 * GET /api/admin/products
 */
adminRouter.get('/products', (req: Request, res: Response): void => {
  try {
    const products = db.getAllProducts();
    const pq = parsePaginationQuery(req);
    if (pq.isPaginated) {
      const { items, pagination } = paginateArray(products, pq);
      res.json({
        success: true,
        count: products.length,
        products: items,
        pagination,
      });
      return;
    }
    res.json({
      success: true,
      count: products.length,
      products,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve products.' });
  }
});

function canAccessLowStockProducts(user: Express.Request['user'] | undefined): boolean {
  if (!user || user.role !== 'admin') return false;
  const adminType = (user as any).admin_type;
  if (!adminType || adminType === 'super_admin') return true;
  const perms = Array.isArray(user.permissions)
    ? user.permissions.map((p) => String(p).toLowerCase().trim())
    : [];
  if (
    perms.includes('all') ||
    perms.includes('super_admin_access') ||
    perms.includes('low-stock-products') ||
    perms.includes('manage-product') ||
    Boolean((user as any).has_super_admin_access)
  ) {
    return true;
  }
  return adminType === 'general_admin' && perms.length === 0;
}

/**
 * GET /api/admin/products/low-stock
 * Returns all products with 0 < stock <= 10 enriched with complete seller details and notification logs
 */
adminRouter.get('/products/low-stock', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLowStockProducts(req.user)) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: You do not have permission to view Low Stock Products.',
      });
      return;
    }

    const lowStockItems = await db.getLowStockProductsWithSellers();
    const allProducts = db.getAllProducts();
    const outOfStockCount = allProducts.filter((p) => isProductOutOfStock(p) && p.status !== 'draft' && p.status !== 'archived').length;
    const criticalCount = lowStockItems.filter((item) => item.stock <= 3).length;

    res.json({
      success: true,
      threshold: LOW_STOCK_THRESHOLD,
      products: lowStockItems,
      summary: {
        lowStockCount: lowStockItems.length,
        criticalCount,
        outOfStockCount,
      },
    });
  } catch (error) {
    console.error('Error retrieving low stock products:', error);
    res.status(500).json({ success: false, error: 'Failed to retrieve low stock products.' });
  }
});

/**
 * POST /api/admin/products/:id/low-stock-notify
 * Manually triggers/refreshes a real-time low-stock reminder notification for the product's seller
 */
adminRouter.post('/products/:id/low-stock-notify', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canAccessLowStockProducts(req.user)) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: You do not have permission to notify sellers for low stock.',
      });
      return;
    }

    const productId = String(req.params.id || '').trim();
    if (!productId) {
      res.status(400).json({ success: false, error: 'Product ID is required.' });
      return;
    }

    const result = await db.sendManualLowStockNotification(productId, {
      id: req.user?.id,
      name: req.user?.name || req.user?.email || 'Admin',
    });

    if (!result.success) {
      res.status(result.statusCode || 400).json({
        success: false,
        error: result.error || 'Unable to send low stock notification.',
      });
      return;
    }

    const seller = result.product?.seller_id ? await db.findUserById(result.product.seller_id) : undefined;
    await db.recordActivityLog({
      action: `Sent Low Stock Notification for "${result.product?.title || productId}"`,
      category: 'inventory_alert',
      actor_id: req.user?.id,
      actor_name: req.user?.name || 'Admin',
      actor_email: req.user?.email,
      actor_role: (req.user as any)?.admin_type || req.user?.role,
      ip: req.ip,
      status: 'success',
      details: `Notified seller ${seller?.store_name || seller?.name || result.product?.seller_id} (Current stock: ${getProductStockCount(result.product)} units).`,
    });

    res.json({
      success: true,
      message: `Low stock notification sent to ${seller?.store_name || seller?.name || 'seller'}.`,
      product: result.product,
      meta: result.meta,
    });
  } catch (error) {
    console.error('Error sending low stock notification:', error);
    res.status(500).json({ success: false, error: 'Failed to send low stock notification.' });
  }
});

/**
 * POST /api/admin/products
 */
adminRouter.post('/products', async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      seller_id,
      title,
      description,
      price,
      old_price,
      category,
      stock,
      status,
      image_url,
      image_urls,
      images,
      video_url,
      vendor_type,
      sku,
      brand,
      badge,
      is_featured,
      special_offer_id,
      weight_kg,
      moq,
      country_source,
      import_cost_bdt,
      supplier_location,
      meta_title,
      meta_keywords,
      meta_description,
      courier_status,
    } = req.body;

    if (!title || price === undefined || !category) {
      res.status(400).json({ error: 'Product Title, Price, and Category are mandatory.' });
      return;
    }

    const seller = seller_id ? await db.findUserById(seller_id) : null;
    const seller_name = seller ? (seller.store_name || seller.name) : 'AR Market BD Direct';
    const resolvedVendorType = vendor_type || 'Retailer';
    const isImporter = String(resolvedVendorType).trim().toLowerCase() === 'importer';

    let importerNormalized: Record<string, any> = {};
    if (isImporter) {
      const impValidation = validateImporterProductConfig(req.body, {
        requireAtLeastOneShippingMode: true,
      });
      if (!impValidation.valid) {
        res.status(400).json({
          error: impValidation.errors[0] || 'Invalid importer shipping configuration.',
          errors: impValidation.errors,
          fieldErrors: impValidation.fieldErrors,
        });
        return;
      }
      importerNormalized = impValidation.normalized;
    }

    const mediaResult = normalizeProductMediaInput({
      image_url,
      image_urls,
      images,
    });
    if (mediaResult.exceededLimit) {
      res.status(400).json({ error: `Maximum ${MAX_PRODUCT_IMAGES} product images are allowed.` });
      return;
    }
    if (mediaResult.invalidUrls.length > 0) {
      res.status(400).json({ error: 'One or more product image URLs are invalid.' });
      return;
    }

    const newProduct = await db.createProduct({
      seller_id: seller_id || req.user!.id,
      seller_name,
      title: title.trim(),
      description: description || '',
      price: Number(price) || 0,
      old_price: old_price ? Number(old_price) : undefined,
      category: category || 'General',
      stock: Number(stock) || 0,
      status: status || 'active',
      image_url: mediaResult.image_url,
      image_urls: mediaResult.image_urls,
      video_url: video_url || '',
      vendor_type: resolvedVendorType,
      sku: sku || `ARM-${(resolvedVendorType || 'RTL').toUpperCase().slice(0, 3)}-${Math.floor(1000 + Math.random() * 9000)}`,
      brand: brand || 'Generic',
      badge: badge || '',
      is_featured: Boolean(is_featured),
      special_offer_id: special_offer_id || '',
      weight_kg: isImporter ? importerNormalized.weight_kg : (Number(weight_kg) || 0.5),
      moq: isImporter ? importerNormalized.minimum_order_quantity : (Number(moq) || 1),
      country_source: isImporter ? importerNormalized.origin_country : (country_source || 'Bangladesh'),
      import_cost_bdt: Number(import_cost_bdt) || 0,
      supplier_location: supplier_location || 'Dhaka',
      meta_title: meta_title || '',
      meta_keywords: meta_keywords || '',
      meta_description: meta_description || '',
      courier_status: courier_status || (resolvedVendorType === 'Importer' ? 'locked' : 'ready_for_delivery'),
      ...(isImporter ? importerNormalized : {}),
    });

    res.json({
      success: true,
      message: 'Product created successfully!',
      product: newProduct,
    });
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({ error: 'Failed to create product.' });
  }
});

/**
 * PUT /api/admin/products/:id
 */
adminRouter.put('/products/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existingProduct = db.getAllProducts().find((p) => p.id === id);
    if (!existingProduct) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const nextVendorType = req.body.vendor_type || existingProduct.vendor_type || 'Retailer';
    const isImporter = String(nextVendorType).trim().toLowerCase() === 'importer';
    const payload: Record<string, any> = { ...req.body };

    if (req.body.stock !== undefined) {
      const parsedStock = Number(req.body.stock);
      if (!Number.isFinite(parsedStock) || parsedStock < 0) {
        res.status(400).json({ error: 'Stock must be a valid non-negative integer.' });
        return;
      }
      payload.stock = Math.floor(parsedStock);
    }

    if (
      req.body.image_urls !== undefined ||
      req.body.images !== undefined ||
      req.body.image_url !== undefined
    ) {
      const mediaResult = normalizeProductMediaInput({
        image_url: req.body.image_url,
        image_urls: req.body.image_urls,
        images: req.body.images,
      });
      if (mediaResult.exceededLimit) {
        res.status(400).json({ error: `Maximum ${MAX_PRODUCT_IMAGES} product images are allowed.` });
        return;
      }
      if (mediaResult.invalidUrls.length > 0) {
        res.status(400).json({ error: 'One or more product image URLs are invalid.' });
        return;
      }
      payload.image_url = mediaResult.image_url;
      payload.image_urls = mediaResult.image_urls;
    }

    const importConfigKeys = [
      'origin_country',
      'packaging_type',
      'unit_weight',
      'carton_weight',
      'pieces_per_carton',
      'unit_cbm',
      'carton_cbm',
      'cbm_input_mode',
      'dim_length_cm',
      'dim_width_cm',
      'dim_height_cm',
      'minimum_order_quantity',
      'air_shipping_enabled',
      'air_calculation_method',
      'air_rate_per_kg',
      'air_rate_per_cbm',
      'air_fixed_cost',
      'sea_shipping_enabled',
      'sea_calculation_method',
      'sea_rate_per_kg',
      'sea_rate_per_cbm',
      'sea_fixed_cost',
    ];
    const touchesImportConfig = importConfigKeys.some((k) => req.body[k] !== undefined);

    if (isImporter && touchesImportConfig) {
      const mergedForValidation = {
        ...existingProduct,
        ...req.body,
        vendor_type: nextVendorType,
      };
      const requireModes = Boolean(
        req.body.air_shipping_enabled !== undefined ||
          req.body.sea_shipping_enabled !== undefined ||
          existingProduct.air_shipping_enabled ||
          existingProduct.sea_shipping_enabled ||
          mergedForValidation.air_shipping_enabled ||
          mergedForValidation.sea_shipping_enabled
      );
      const impValidation = validateImporterProductConfig(mergedForValidation, {
        requireAtLeastOneShippingMode: requireModes,
      });
      if (!impValidation.valid) {
        res.status(400).json({
          error: impValidation.errors[0] || 'Invalid importer shipping configuration.',
          errors: impValidation.errors,
          fieldErrors: impValidation.fieldErrors,
        });
        return;
      }
      Object.assign(payload, impValidation.normalized);
    }

    const updated = await db.updateProduct(id, payload);
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({
      success: true,
      message: 'Product updated successfully!',
      product: updated,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update product.' });
  }
});

/**
 * PATCH /api/admin/products/:id/courier-status
 */
adminRouter.patch('/products/:id/courier-status', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const updated = await db.updateProduct(id, {
      courier_status: status || 'ready_for_delivery',
    });

    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    res.json({
      success: true,
      message: `Courier status changed to '${status || 'ready_for_delivery'}'.`,
      product: updated,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update courier status.' });
  }
});

/**
 * DELETE /api/admin/products/:id
 */
adminRouter.delete('/products/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await db.deleteProductAdmin(id);
    if (!deleted) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ success: true, message: 'Product deleted successfully!' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete product.' });
  }
});

/**
 * POST /api/admin/generate-product-meta
 * Native AI Meta Generator Engine using @google/genai (model: gemini-3.8-flash)
 */
adminRouter.post('/generate-product-meta', async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, category, vendor_type, brand, image_url, extra_context } = req.body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Product Title is required to generate AI Meta data.' });
      return;
    }

    const memoryToken = `SEED_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const apiKey = process.env.GEMINI_API_KEY;

    let aiResult: {
      description: string;
      meta_title: string;
      meta_keywords: string;
      meta_description: string;
    } | null = null;

    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const prompt = `You are an expert E-Commerce Copywriter & SEO Specialist for AR Market BD (Bangladesh Multi-Vendor E-Commerce Platform).
Generate rich product description and SEO metadata for:
- Product Title: "${title.trim()}"
- Category: "${category || 'General'}"
- Vendor Type: "${vendor_type || 'Retailer'}"
- Brand: "${brand || 'Generic'}"
${image_url ? `- Image Reference: ${image_url}` : ''}
${extra_context ? `- Additional Context: ${extra_context}` : ''}
- Unique Memory Token Seed: ${memoryToken}

MANDATORY INSTRUCTIONS:
1. "description" MUST follow this exact 4-step structure in clear, professional English:
   1. Introduction & Product Overview: [Concise overview highlighting product quality and value]
   2. Key Features & Specifications: [Core functionality, build quality, and practical uses]
   3. Why Choose This Product: [Key advantages for everyday buyers or business buyers]
   4. Why Buy From AR Market BD: [Authenticity guarantee, fast nationwide delivery, and dedicated support]
2. "meta_title": Catchy, SEO-optimized title under 60 characters with brand/keyword.
3. "meta_keywords": AT LEAST 10 highly relevant, comma-separated keywords.
4. "meta_description": Engaging search engine snippet (120-160 characters).

Return ONLY a valid raw JSON object with keys: "description", "meta_title", "meta_keywords", "meta_description". Do NOT wrap in markdown code blocks.`;

        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: prompt,
        });

        const text = response.text?.trim() || '';
        const cleanedJson = text.replace(/^```json/i, '').replace(/^```/, '').replace(/```$/, '').trim();
        aiResult = JSON.parse(cleanedJson);
      } catch (err) {
        console.warn('Gemini API call failed, using intelligent fallback generator:', err);
      }
    }

    // Fallback Generator if API key is missing or failed
    if (!aiResult) {
      const pTitle = title.trim();
      const pCat = category || 'General';
      const pBrand = brand || 'AR Craft';
      const vType = vendor_type || 'Retailer';

      const desc = `1. Introduction & Product Overview:
${pTitle} is a premium-grade ${pCat} item by ${pBrand}. Crafted with modern design and durable materials, it ensures reliable everyday performance. (Memory Seed: ${memoryToken})

2. Key Features & Specifications:
• High-grade materials with precision finishing
• Authenticity verified by ${vType} merchant standards
• Ideal for everyday personal use, business sourcing, or gifting
• Lightweight and ergonomic modern build

3. Why Choose This Product:
If you are looking for dependable quality and long-term durability, ${pTitle} delivers exceptional value and consistent performance.

4. Why Buy From AR Market BD:
• 100% genuine product authenticity guarantee
• Fast nationwide delivery with Cash on Delivery (COD) support
• Responsive customer support and verified merchant accountability`;

      const keywords = `${pTitle.toLowerCase()}, ${pCat.toLowerCase()}, ${pBrand.toLowerCase()}, ${vType.toLowerCase()} BD, AR Market BD, buy ${pTitle.toLowerCase()} online, best ${pCat.toLowerCase()} price in BD, original ${pTitle.toLowerCase()}, BD online shopping, trusted seller BD`;

      aiResult = {
        description: desc,
        meta_title: `${pTitle} - ${pBrand} | Best Price in BD | AR Market BD`,
        meta_keywords: keywords,
        meta_description: `Buy original ${pTitle} by ${pBrand} at best price in Bangladesh on AR Market BD. Fast delivery & cash on delivery available.`,
      };
    }

    res.json({
      success: true,
      data: aiResult,
      memoryToken,
    });
  } catch (error) {
    console.error('Error in generate-product-meta:', error);
    res.status(500).json({ error: 'Failed to generate AI Meta data.' });
  }
});

function canManageCommissionSettings(user: Express.Request['user'] | undefined): boolean {
  if (!user || user.role !== 'admin') return false;
  const adminType = (user as any).admin_type;
  const perms = Array.isArray(user.permissions)
    ? user.permissions.map((p) => String(p).toLowerCase().trim())
    : [];
  const hasExplicitAccess =
    perms.includes('all') ||
    perms.includes('super_admin_access') ||
    perms.includes('commission-settings') ||
    Boolean((user as any).has_super_admin_access);

  if (adminType === 'general_admin' || adminType === 'employee') {
    return hasExplicitAccess;
  }
  return true;
}

/**
 * GET /api/admin/commission-settings
 * Restricted to Super Admin & Authorized Employees
 */
adminRouter.get('/commission-settings', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canManageCommissionSettings(req.user)) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: Only Super Admin & Authorized Employees can access Commission Settings.',
      });
      return;
    }
    const settings = await db.getCommissionSettings();
    const auditLogs = await db.getActivityLogs({ category: 'commission_settings', limit: 50 });
    res.json({
      success: true,
      settings,
      auditLogs,
    });
  } catch (error) {
    console.error('Error fetching commission settings:', error);
    res.status(500).json({ error: 'Failed to retrieve commission settings.' });
  }
});

/**
 * POST /api/admin/commission-settings
 * Update commission settings with input validation & persistent audit logging
 */
adminRouter.post('/commission-settings', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canManageCommissionSettings(req.user)) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: Only Super Admin & Authorized Employees can modify Commission Settings.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const sanitizedUpdates: Record<string, any> = { ...body };

    if (body.new_seller_commission_free_enabled !== undefined) {
      if (typeof body.new_seller_commission_free_enabled !== 'boolean') {
        res.status(400).json({
          success: false,
          error: 'Enable New Seller Commission-Free Period must be a boolean value.',
        });
        return;
      }
      sanitizedUpdates.new_seller_commission_free_enabled = body.new_seller_commission_free_enabled;
    }

    if (body.new_seller_commission_free_duration !== undefined) {
      const parsedDuration = Number(body.new_seller_commission_free_duration);
      if (
        !Number.isFinite(parsedDuration) ||
        !Number.isInteger(parsedDuration) ||
        parsedDuration < 1 ||
        parsedDuration > 3650
      ) {
        res.status(400).json({
          success: false,
          error: 'Commission-Free Period duration must be a positive whole number between 1 and 3650.',
        });
        return;
      }
      sanitizedUpdates.new_seller_commission_free_duration = parsedDuration;
    }

    if (body.new_seller_commission_free_unit !== undefined) {
      const rawUnit = String(body.new_seller_commission_free_unit).trim().toLowerCase();
      if (rawUnit !== 'days' && rawUnit !== 'months') {
        res.status(400).json({
          success: false,
          error: "Commission-Free duration unit must be 'days' or 'months'.",
        });
        return;
      }
      sanitizedUpdates.new_seller_commission_free_unit = rawUnit;
    }

    const percentFields = [
      'retailer_commission_percent',
      'wholesaler_commission_percent',
      'importer_commission_percent',
      'cod_commission_percent',
      'cod_fee',
    ] as const;
    for (const field of percentFields) {
      if (body[field] !== undefined) {
        const num = Number(body[field]);
        if (!Number.isFinite(num) || num < 0 || num > 100000) {
          res.status(400).json({
            success: false,
            error: `Invalid non-negative numeric value for ${field}.`,
          });
          return;
        }
        sanitizedUpdates[field] = num;
      }
    }

    const previous = await db.getCommissionSettings();
    const updated = await db.updateCommissionSettings(sanitizedUpdates);

    const changeParts: string[] = [];
    if (Boolean(previous.new_seller_commission_free_enabled) !== Boolean(updated.new_seller_commission_free_enabled)) {
      changeParts.push(
        `New Seller Commission-Free Period ${updated.new_seller_commission_free_enabled ? 'ENABLED' : 'DISABLED'}`
      );
    }
    if (
      previous.new_seller_commission_free_duration !== updated.new_seller_commission_free_duration ||
      previous.new_seller_commission_free_unit !== updated.new_seller_commission_free_unit
    ) {
      changeParts.push(
        `Duration changed from ${previous.new_seller_commission_free_duration ?? 30} ${previous.new_seller_commission_free_unit ?? 'days'} to ${updated.new_seller_commission_free_duration} ${updated.new_seller_commission_free_unit}`
      );
    }
    if (
      previous.retailer_commission_percent !== updated.retailer_commission_percent ||
      previous.wholesaler_commission_percent !== updated.wholesaler_commission_percent ||
      previous.importer_commission_percent !== updated.importer_commission_percent ||
      previous.cod_commission_percent !== updated.cod_commission_percent ||
      previous.cod_fee !== updated.cod_fee
    ) {
      changeParts.push(
        `Rates: Retail ${updated.retailer_commission_percent}%, Wholesale ${updated.wholesaler_commission_percent}%, Import ${updated.importer_commission_percent}%, COD ${updated.cod_commission_percent}%`
      );
    }
    if (changeParts.length === 0) {
      changeParts.push(
        `Saved Commission Settings (New Seller Commission-Free Period: ${updated.new_seller_commission_free_enabled ? 'ON' : 'OFF'}, ${updated.new_seller_commission_free_duration} ${updated.new_seller_commission_free_unit})`
      );
    }

    await db.recordActivityLog({
      action: 'Commission Settings Updated',
      category: 'commission_settings',
      actor_id: req.user?.id,
      actor_name: req.user?.name,
      actor_email: req.user?.email,
      actor_role: req.user?.admin_type || req.user?.role,
      ip: req.ip || '127.0.0.1',
      status: 'success',
      details: changeParts.join(' | '),
      metadata: {
        previous: {
          new_seller_commission_free_enabled: Boolean(previous.new_seller_commission_free_enabled),
          new_seller_commission_free_duration: previous.new_seller_commission_free_duration ?? 30,
          new_seller_commission_free_unit: previous.new_seller_commission_free_unit ?? 'days',
        },
        current: {
          new_seller_commission_free_enabled: Boolean(updated.new_seller_commission_free_enabled),
          new_seller_commission_free_duration: updated.new_seller_commission_free_duration,
          new_seller_commission_free_unit: updated.new_seller_commission_free_unit,
        },
      },
    });

    const auditLogs = await db.getActivityLogs({ category: 'commission_settings', limit: 50 });

    res.json({
      success: true,
      settings: updated,
      auditLogs,
      message: 'Commission settings updated successfully.',
    });
  } catch (error) {
    console.error('Error updating commission settings:', error);
    res.status(500).json({ error: 'Failed to update commission settings.' });
  }
});

/**
 * POST /api/admin/verify-payment
 * POST /api/admin/orders/:id/verify-payment
 * Verify or Reject Advance / Full Payment
 */
const handleVerifyPaymentRequest = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawId = req.params?.id || req.body?.order_id || req.body?.orderId || req.body?.id;
    if (!rawId) {
      res.status(400).json({ success: false, error: 'Order ID is required' });
      return;
    }
    const cleanId = decodeURIComponent(String(rawId)).trim();
    const { action = 'approve', notes } = req.body || {};

    const order =
      db.findOrderById(cleanId) ||
      db.findOrderById(cleanId.startsWith('#') ? cleanId : `#${cleanId}`) ||
      db.findOrderById(cleanId.replace(/^#/, ''));

    if (!order) {
      res.status(404).json({ success: false, error: `Order ${cleanId} not found` });
      return;
    }

    const isApprove = action === 'approve' || action === 'verify';
    const updatedStatus = isApprove ? 'paid_advance' : 'rejected';
    const updatedPaymentStatus = isApprove
      ? order.payment_choice === 'full'
        ? 'full_verified'
        : 'advance_verified'
      : 'rejected';

    const nowStr = new Date().toISOString();
    const updatedHistory = {
      ...(order.status_history || { ordered_at: order.created_at }),
      ...(isApprove
        ? {
            advance_verified_at: nowStr,
            paid_advance_at: nowStr,
          }
        : {
            rejected_at: nowStr,
          }),
    };

    const updated = await db.updateOrder(order.id, {
      payment_status: updatedPaymentStatus,
      status: updatedStatus,
      status_history: updatedHistory,
      is_advance_paid: isApprove ? true : order.is_advance_paid,
      payment_verified_at: nowStr,
      payment_verified_by: (req as any).user?.username || 'Super Admin',
      ivr_notes: notes
        ? `${order.ivr_notes || ''} [Payment Verification]: ${notes}`
        : order.ivr_notes,
    });

    await dispatchOrderEventEmail(updated, isApprove ? 'payment_approved' : 'payment_rejected');

    // Auto-transfer to Confirmation Calls / IVR Auto-Dialing Queue when advance payment is verified
    let ivrDispatchResult: any = null;
    if (isApprove) {
      try {
        ivrDispatchResult = await enqueueOrderForIvr(order.id, order.buyer_phone);
      } catch (ivrErr) {
        console.warn('IVR dispatch after payment verification notice:', ivrErr);
      }
    }

    invalidateAnalyticsCache();
    res.json({
      success: true,
      message: isApprove
        ? 'Payment Verified Successfully!'
        : `Payment for Order #${order.id} marked as rejected / invalid.`,
      order: updated,
      ivr_dispatch: ivrDispatchResult,
    });
  } catch (error) {
    console.error('Error verifying order payment:', error);
    res.status(500).json({ success: false, error: 'Failed to verify payment.' });
  }
};

adminRouter.post('/verify-payment', handleVerifyPaymentRequest);
adminRouter.post('/orders/:id/verify-payment', handleVerifyPaymentRequest);

// ==========================================
// COUPONS & VOUCHER ECOSYSTEM ENDPOINTS
// ==========================================

// ==========================================
// COUPONS & VOUCHER ECOSYSTEM ENDPOINTS
// ==========================================

/**
 * GET /api/admin/coupons
 * Returns all configured coupons (Active, Inactive, Expired) directly from SQLite DB
 */
adminRouter.get('/coupons', (_req: Request, res: Response): void => {
  try {
    const coupons = db.getAllCoupons();
    res.json({ success: true, coupons });
  } catch (error) {
    console.error('Error fetching admin coupons:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch coupons' });
  }
});

/**
 * POST /api/admin/coupons
 * Creates and persists a new coupon in SQLite database
 */
adminRouter.post('/coupons', async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      code,
      discountType,
      value,
      firstOrderOnly,
      fundedBy,
      sellerType,
      categoryRestriction,
      minPurchase,
      maxDiscount,
      totalUsageLimit,
      startDate,
      expiryDate,
      popupDeadlineHours,
      promoteBannerPopup,
      bannerImage,
      status,
    } = req.body;

    if (!code || !code.trim()) {
      res.status(400).json({ success: false, error: 'Coupon code is required.' });
      return;
    }

    const cleanCode = code.trim().toUpperCase();

    // Check duplicate code
    const existing = db.findCouponByCode(cleanCode);
    if (existing) {
      res.status(400).json({ success: false, error: `Coupon code "${cleanCode}" already exists.` });
      return;
    }

    const isFirstOrder = Boolean(firstOrderOnly);
    const resolvedStatus = status || 'active';
    if (isFirstOrder && resolvedStatus === 'active') {
      const activeFirstOrder = db.findActiveFirstOrderCoupon();
      if (activeFirstOrder) {
        res.status(409).json({
          success: false,
          code: 'ACTIVE_FIRST_ORDER_EXISTS',
          error: `Cannot enable First Order Only: active coupon "${activeFirstOrder.code}" already has First Order Only enabled. Turn off First Order Only on "${activeFirstOrder.code}" or set it to Inactive first.`,
        });
        return;
      }
    }

    const newCoupon = await db.createCoupon({
      code: cleanCode,
      discount_type: discountType || 'percentage',
      discountType: discountType || 'percentage',
      value: Number(value) || 0,
      first_order_only: isFirstOrder,
      firstOrderOnly: isFirstOrder,
      giftable_system: false,
      giftableSystem: false,
      intention_strategy: 'Manual Usage',
      intentionStrategy: 'Manual Usage',
      funded_by: fundedBy || 'Admin (Platform)',
      fundedBy: fundedBy || 'Admin (Platform)',
      seller_type: sellerType || 'All Merchants',
      sellerType: sellerType || 'All Merchants',
      category_restriction: categoryRestriction || 'All Categories',
      categoryRestriction: categoryRestriction || 'All Categories',
      min_purchase: Number(minPurchase) || 0,
      minPurchase: Number(minPurchase) || 0,
      max_discount: maxDiscount ? Number(maxDiscount) : undefined,
      maxDiscount: maxDiscount ? Number(maxDiscount) : undefined,
      total_usage_limit: Number(totalUsageLimit) || 100,
      totalUsageLimit: Number(totalUsageLimit) || 100,
      per_user_limit: 1,
      perUserLimit: 1,
      start_date: isFirstOrder ? '' : (startDate || new Date().toISOString().split('T')[0]),
      startDate: isFirstOrder ? '' : (startDate || new Date().toISOString().split('T')[0]),
      expiry_date: isFirstOrder ? '' : (expiryDate || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0]),
      expiryDate: isFirstOrder ? '' : (expiryDate || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0]),
      popup_deadline_hours: popupDeadlineHours !== undefined && popupDeadlineHours !== null && popupDeadlineHours !== '' ? Number(popupDeadlineHours) : (isFirstOrder ? 24 : undefined),
      popupDeadlineHours: popupDeadlineHours !== undefined && popupDeadlineHours !== null && popupDeadlineHours !== '' ? Number(popupDeadlineHours) : (isFirstOrder ? 24 : undefined),
      promote_banner_popup: Boolean(promoteBannerPopup),
      promoteBannerPopup: Boolean(promoteBannerPopup),
      banner_image: bannerImage || '',
      bannerImage: bannerImage || '',
      status: resolvedStatus,
    });

    res.json({
      success: true,
      message: `Coupon "${cleanCode}" launched into ecosystem successfully!`,
      coupon: newCoupon,
    });
  } catch (error: any) {
    if (error?.status === 409 || error?.code === 'ACTIVE_FIRST_ORDER_EXISTS') {
      res.status(409).json({ success: false, code: 'ACTIVE_FIRST_ORDER_EXISTS', error: error.message });
      return;
    }
    console.error('Error creating coupon:', error);
    res.status(500).json({ success: false, error: 'Failed to create coupon' });
  }
});

/**
 * PUT /api/admin/coupons/:id
 * Updates an existing coupon in SQLite database
 */
adminRouter.put('/coupons/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = db.findCouponById(id);
    if (!existing) {
      res.status(404).json({ success: false, error: 'Coupon not found.' });
      return;
    }

    const nextFirstOrder =
      req.body.firstOrderOnly !== undefined
        ? Boolean(req.body.firstOrderOnly)
        : Boolean(existing.first_order_only || existing.firstOrderOnly);
    const nextStatus =
      nextFirstOrder && (req.body.status || existing.status) === 'expired'
        ? 'active'
        : (req.body.status ?? existing.status);

    if (nextFirstOrder && nextStatus === 'active') {
      const activeFirstOrder = db.findActiveFirstOrderCoupon(id);
      if (activeFirstOrder) {
        res.status(409).json({
          success: false,
          code: 'ACTIVE_FIRST_ORDER_EXISTS',
          error: `Cannot save active First Order Only coupon: active coupon "${activeFirstOrder.code}" already has First Order Only enabled. Turn off First Order Only on "${activeFirstOrder.code}" or set it to Inactive first.`,
        });
        return;
      }
    }

    const nextPromoteBanner =
      req.body.promoteBannerPopup !== undefined
        ? Boolean(req.body.promoteBannerPopup)
        : Boolean(existing.promote_banner_popup || existing.promoteBannerPopup);

    const updated = await db.updateCoupon(id, {
      ...req.body,
      code: req.body.code ? req.body.code.trim().toUpperCase() : existing.code,
      first_order_only: nextFirstOrder,
      firstOrderOnly: nextFirstOrder,
      giftable_system: false,
      giftableSystem: false,
      per_user_limit: 1,
      perUserLimit: 1,
      start_date: nextFirstOrder ? '' : (req.body.startDate ?? req.body.start_date ?? existing.start_date),
      startDate: nextFirstOrder ? '' : (req.body.startDate ?? req.body.start_date ?? existing.startDate),
      expiry_date: nextFirstOrder ? '' : (req.body.expiryDate ?? req.body.expiry_date ?? existing.expiry_date),
      expiryDate: nextFirstOrder ? '' : (req.body.expiryDate ?? req.body.expiry_date ?? existing.expiryDate),
      promote_banner_popup: nextPromoteBanner,
      promoteBannerPopup: nextPromoteBanner,
    });

    res.json({ success: true, message: 'Coupon updated successfully.', coupon: updated });
  } catch (error: any) {
    if (error?.status === 409 || error?.code === 'ACTIVE_FIRST_ORDER_EXISTS') {
      res.status(409).json({ success: false, code: 'ACTIVE_FIRST_ORDER_EXISTS', error: error.message });
      return;
    }
    console.error('Error updating coupon:', error);
    res.status(500).json({ success: false, error: 'Failed to update coupon' });
  }
});

/**
 * PATCH /api/admin/coupons/:id/toggle
 * Toggles active / inactive status in SQLite database
 */
adminRouter.patch('/coupons/:id/toggle', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const toggled = await db.toggleCouponStatus(id);
    if (!toggled) {
      res.status(404).json({ success: false, error: 'Coupon not found.' });
      return;
    }

    res.json({
      success: true,
      message: `Coupon status changed to ${toggled.status.toUpperCase()}.`,
      coupon: toggled,
    });
  } catch (error: any) {
    if (error?.status === 409 || error?.code === 'ACTIVE_FIRST_ORDER_EXISTS') {
      res.status(409).json({ success: false, code: 'ACTIVE_FIRST_ORDER_EXISTS', error: error.message });
      return;
    }
    console.error('Error toggling coupon status:', error);
    res.status(500).json({ success: false, error: 'Failed to toggle coupon status' });
  }
});

/**
 * DELETE /api/admin/coupons/:id
 * Permanently deletes coupon from SQLite database (Admin manual deletion ONLY)
 */
adminRouter.delete('/coupons/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = db.findCouponById(id);
    if (!existing) {
      res.status(404).json({ success: false, error: 'Coupon not found.' });
      return;
    }

    const deleted = await db.deleteCoupon(id);
    if (!deleted) {
      res.status(500).json({ success: false, error: 'Failed to delete coupon from database.' });
      return;
    }

    res.json({ success: true, message: `Coupon "${existing.code}" deleted successfully.` });
  } catch (error) {
    console.error('Error deleting coupon:', error);
    res.status(500).json({ success: false, error: 'Failed to delete coupon' });
  }
});

// ==========================================
// ADMIN MULTI-TIER REVIEW MANAGEMENT HUB
// ==========================================

/**
 * GET /api/admin/reviews
 * Centralized list of all customer reviews on the platform with search, filters, and stats
 */
adminRouter.get('/reviews', (req: Request, res: Response): void => {
  try {
    const { q, status, rating, seller_id } = req.query;
    const allReviews = db.getAllReviews();
    const allProducts = db.getAllProducts();
    const allUsers = db.getAllUsers();

    // Enrich reviews with customer and product titles if needed
    const enriched = allReviews.map((r) => {
      const prod = allProducts.find((p) => p.id === r.product_id);
      const user = allUsers.find((u) => u.id === r.user_id);
      const seller = prod?.seller_id ? allUsers.find((u) => u.id === prod.seller_id) : undefined;
      return {
        ...r,
        user_name: r.user_name || user?.name || 'Customer',
        user_avatar: user?.avatar || '',
        user_email: user?.email || '',
        product_title: r.product_title || prod?.title || 'Product',
        product_image: prod?.image_url || '',
        seller_id: r.seller_id || prod?.seller_id || '',
        seller_name: seller?.store_name || seller?.name || prod?.seller_name || 'Merchant',
        status: r.status || 'published',
      };
    });

    let filtered = enriched;

    // Search filter
    if (q && typeof q === 'string' && q.trim()) {
      const term = q.trim().toLowerCase();
      filtered = filtered.filter(
        (r) =>
          r.product_title?.toLowerCase().includes(term) ||
          r.user_name?.toLowerCase().includes(term) ||
          r.user_email?.toLowerCase().includes(term) ||
          r.comment?.toLowerCase().includes(term) ||
          r.order_id?.toLowerCase().includes(term) ||
          r.seller_name?.toLowerCase().includes(term)
      );
    }

    // Status filter
    if (status && typeof status === 'string' && status !== 'all') {
      const targetStatus = status.toLowerCase();
      filtered = filtered.filter((r) => (r.status || 'published').toLowerCase() === targetStatus);
    }

    // Rating filter
    if (rating && typeof rating === 'string' && rating !== 'all') {
      const numRating = parseInt(rating, 10);
      if (!isNaN(numRating)) {
        filtered = filtered.filter((r) => r.rating === numRating);
      }
    }

    // Specific seller filter
    if (seller_id && typeof seller_id === 'string' && seller_id !== 'all') {
      filtered = filtered.filter((r) => r.seller_id === seller_id);
    }

    // Sort newest first
    filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    // Compute platform summary stats
    const totalCount = enriched.length;
    const publishedCount = enriched.filter((r) => (r.status || 'published') === 'published').length;
    const unpublishedCount = enriched.filter((r) => r.status === 'unpublished').length;
    const withAdminReplyCount = enriched.filter((r) => !!r.admin_reply).length;
    const withSellerReplyCount = enriched.filter((r) => !!r.seller_reply).length;
    const sumRatings = enriched.reduce((sum, r) => sum + (Number(r.rating) || 5), 0);
    const avgRating = totalCount > 0 ? Number((sumRatings / totalCount).toFixed(1)) : 5.0;

    const pq = parsePaginationQuery(req);
    const pagedReviews = pq.isPaginated ? paginateArray(filtered, pq) : null;

    res.json({
      success: true,
      reviews: pagedReviews ? pagedReviews.items : filtered,
      ...(pagedReviews ? { pagination: pagedReviews.pagination } : {}),
      stats: {
        total: totalCount,
        published: publishedCount,
        unpublished: unpublishedCount,
        averageRating: avgRating,
        withAdminReply: withAdminReplyCount,
        withSellerReply: withSellerReplyCount,
      },
    });
  } catch (error) {
    console.error('Error fetching admin reviews:', error);
    res.status(500).json({ success: false, error: 'Failed to retrieve reviews.' });
  }
});

/**
 * PATCH /api/admin/reviews/:id/status
 * Moderation control: Toggles review status between 'published' and 'unpublished' (Hidden)
 */
adminRouter.patch('/reviews/:id/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (status !== 'published' && status !== 'unpublished') {
      res.status(400).json({
        success: false,
        error: 'Status must be either "published" or "unpublished".',
      });
      return;
    }

    const updated = await db.updateReviewStatus(id, status);
    if (!updated) {
      res.status(404).json({ success: false, error: 'Review not found.' });
      return;
    }

    if (updated.seller_id) {
      await evaluateUserLevel(updated.seller_id);
    }

    res.json({
      success: true,
      message: `Review status successfully updated to ${status.toUpperCase()}.`,
      review: updated,
    });
  } catch (error) {
    console.error('Error updating review status:', error);
    res.status(500).json({ success: false, error: 'Failed to update review status.' });
  }
});

/**
 * POST /api/admin/reviews/:id/reply
 * Admin official platform response to a customer review
 */
adminRouter.post('/reviews/:id/reply', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { reply } = req.body;

    if (!reply || typeof reply !== 'string' || !reply.trim()) {
      res.status(400).json({ success: false, error: 'Reply text is required.' });
      return;
    }

    const result = await db.addReviewReply(id, reply.trim(), 'admin');
    if (!result.success) {
      res.status(result.error?.includes('not found') ? 404 : 400).json({
        success: false,
        error: result.error || 'Failed to submit admin reply.',
      });
      return;
    }

    const review = db.findReviewById(id);
    if (review && review.user_id) {
      await db.addUserNotification(
        review.user_id,
        `AR Market BD Platform Official replied to your review on "${review.product_title || 'your purchased product'}".`,
        'info',
        'Review Reply Received'
      );
    }

    res.json({
      success: true,
      message: 'Admin reply posted successfully.',
      review: result.review,
    });
  } catch (error) {
    console.error('Error posting admin review reply:', error);
    res.status(500).json({ success: false, error: 'Failed to submit admin reply.' });
  }
});

/**
 * DELETE /api/admin/reviews/:id
 * Permanent deletion of a review from SQLite and JSON storage
 */
adminRouter.delete('/reviews/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = db.findReviewById(id);
    if (!existing) {
      res.status(404).json({ success: false, error: 'Review not found.' });
      return;
    }

    const deleted = await db.deleteReview(id);
    if (!deleted) {
      res.status(500).json({ success: false, error: 'Failed to delete review from database.' });
      return;
    }

    res.json({
      success: true,
      message: 'Review permanently deleted successfully.',
    });
  } catch (error) {
    console.error('Error deleting review:', error);
    res.status(500).json({ success: false, error: 'Failed to delete review.' });
  }
});

/**
 * GET /api/admin/withdrawals
 * Returns all seller withdrawal requests with pending/ready/paid summary aggregates
 */
adminRouter.get('/withdrawals', (req: Request, res: Response): void => {
  try {
    const withdrawals = db.getAllSellerWithdrawals();
    let pendingAmount = 0;
    let pendingCount = 0;
    let readyAmount = 0;
    let readyCount = 0;
    let paidAmount = 0;
    let paidCount = 0;

    for (const w of withdrawals) {
      const st = String(w.status || 'pending').toLowerCase();
      const amt = Number(w.amount || 0);
      if (st === 'pending') {
        pendingAmount += amt;
        pendingCount++;
      } else if (st === 'ready') {
        readyAmount += amt;
        readyCount++;
      } else if (st === 'completed' || st === 'approved' || st === 'paid') {
        paidAmount += amt;
        paidCount++;
      }
    }

    const pq = parsePaginationQuery(req);
    const pagedWithdrawals = pq.isPaginated ? paginateArray(withdrawals, pq) : null;

    res.json({
      success: true,
      withdrawals: pagedWithdrawals ? pagedWithdrawals.items : withdrawals,
      ...(pagedWithdrawals ? { pagination: pagedWithdrawals.pagination } : {}),
      pendingAmount: Math.round((pendingAmount + readyAmount) * 100) / 100,
      pendingCount: pendingCount + readyCount,
      awaitingReviewAmount: Math.round(pendingAmount * 100) / 100,
      awaitingReviewCount: pendingCount,
      readyAmount: Math.round(readyAmount * 100) / 100,
      readyCount,
      paidAmount: Math.round(paidAmount * 100) / 100,
      paidCount,
    });
  } catch (error) {
    console.error('Error fetching seller withdrawals for admin:', error);
    res.status(500).json({ success: false, error: 'Failed to load seller withdrawal requests.' });
  }
});

/**
 * PATCH /api/admin/withdrawals/:id/status
 * Updates seller payment request status across Pending, Ready, Paid (completed), or Rejected
 */
adminRouter.patch('/withdrawals/:id/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const rawStatus = String(req.body?.status || '').trim().toLowerCase();
    const adminNote = req.body?.adminNote ? String(req.body.adminNote).trim() : undefined;

    let normalizedStatus: 'pending' | 'ready' | 'completed' | 'rejected' | null = null;
    if (rawStatus === 'pending') {
      normalizedStatus = 'pending';
    } else if (rawStatus === 'ready') {
      normalizedStatus = 'ready';
    } else if (rawStatus === 'completed' || rawStatus === 'paid' || rawStatus === 'approved') {
      normalizedStatus = 'completed';
    } else if (rawStatus === 'rejected') {
      normalizedStatus = 'rejected';
    }

    if (!normalizedStatus) {
      res.status(400).json({
        success: false,
        error: 'Invalid status. Use pending, ready, completed (paid), or rejected.',
      });
      return;
    }

    // Compute seller's strictly delivery-gated net revenue in case transitioning out of rejected back to active
    const targetRow = db.getAllSellerWithdrawals().find((w) => w.id === id);
    let availableNetRevenue: number | undefined;
    if (targetRow && String(targetRow.status).toLowerCase() === 'rejected' && normalizedStatus !== 'rejected') {
      availableNetRevenue = (await db.computeSellerFinancialSnapshot(targetRow.seller_id)).netRevenue;
    }

    const result = await db.updateSellerWithdrawalStatus({
      id,
      status: normalizedStatus,
      adminNote,
      availableNetRevenue,
    });

    if (!result.success || !result.withdrawal) {
      res.status(result.error?.includes('not found') ? 404 : 400).json({
        success: false,
        error: result.error || 'Failed to update withdrawal request status.',
      });
      return;
    }

    const reqCode = result.withdrawal.request_code || result.withdrawal.id;
    const statusLabelMap: Record<'pending' | 'ready' | 'completed' | 'rejected', string> = {
      pending: `Payment Request ${reqCode} moved back to Pending.`,
      ready: `Payment Request ${reqCode} marked as Ready for payout! Seller notified.`,
      completed: `Payment Request ${reqCode} marked as Paid! Seller notified.`,
      rejected: `Payment Request ${reqCode} rejected, balance refunded, and seller notified.`,
    };

    invalidateAnalyticsCache();
    res.json({
      success: true,
      message: statusLabelMap[normalizedStatus],
      withdrawal: result.withdrawal,
      withdrawals: db.getAllSellerWithdrawals(),
    });
  } catch (error) {
    console.error('Error updating seller withdrawal status:', error);
    res.status(500).json({ success: false, error: 'Failed to update withdrawal status.' });
  }
});

// ==========================================
// FEED POSTS MODERATION MANAGEMENT
// ==========================================

/**
 * GET /api/admin/posts
 * Returns all feed posts (including Unpublished / Hidden) with status filtering, search, and aggregate counts
 */
adminRouter.get('/posts', (req: Request, res: Response): void => {
  try {
    const rawStatus = String(req.query.status || 'all').trim().toLowerCase();
    const searchQuery = String(req.query.q || '').trim().toLowerCase();

    const allPosts = db.getAllPosts({ includeUnpublished: true, status: 'all' });

    const totalCount = allPosts.length;
    const publishedCount = allPosts.filter((p) => p.status === 'published').length;
    const unpublishedCount = allPosts.filter((p) => p.status === 'unpublished').length;
    const pinnedCount = allPosts.filter((p) => Boolean(p.is_pinned)).length;

    let filtered = allPosts;
    if (rawStatus === 'published') {
      filtered = filtered.filter((p) => p.status === 'published');
    } else if (rawStatus === 'unpublished' || rawStatus === 'hidden') {
      filtered = filtered.filter((p) => p.status === 'unpublished');
    }

    if (searchQuery) {
      filtered = filtered.filter((p) => {
        const haystack = [
          p.id,
          p.article_title,
          p.content,
          p.group,
          p.tag,
          p.author_name,
          p.author_email,
          p.author_store_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(searchQuery);
      });
    }

    const pq = parsePaginationQuery(req);
    const pagedPosts = pq.isPaginated ? paginateArray(filtered, pq) : null;

    res.json({
      success: true,
      posts: pagedPosts ? pagedPosts.items : filtered,
      ...(pagedPosts ? { pagination: pagedPosts.pagination } : {}),
      stats: {
        total: totalCount,
        published: publishedCount,
        unpublished: unpublishedCount,
        pinned: pinnedCount,
      },
    });
  } catch (error) {
    console.error('Error fetching admin feed posts:', error);
    res.status(500).json({ success: false, error: 'Failed to retrieve feed posts.' });
  }
});

/**
 * PATCH /api/admin/posts/:id/status
 * Toggles feed post visibility between 'published' and 'unpublished' (Hidden)
 */
adminRouter.patch('/posts/:id/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const rawStatus = String(req.body?.status || '').trim().toLowerCase();

    if (rawStatus !== 'published' && rawStatus !== 'unpublished') {
      res.status(400).json({
        success: false,
        error: 'Status must be either "published" or "unpublished".',
      });
      return;
    }

    const updated = await db.updatePostModeration(id, { status: rawStatus });
    if (!updated) {
      res.status(404).json({ success: false, error: 'Feed post not found.' });
      return;
    }

    res.json({
      success: true,
      message:
        rawStatus === 'unpublished'
          ? 'Post unpublished and hidden from the public Market Feed.'
          : 'Post published and restored to the public Market Feed.',
      post: updated,
    });
  } catch (error) {
    console.error('Error updating feed post status:', error);
    res.status(500).json({ success: false, error: 'Failed to update feed post status.' });
  }
});

/**
 * PATCH /api/admin/posts/:id/pin
 * Pins or unpins a feed post to prioritize it on the feed
 */
adminRouter.patch('/posts/:id/pin', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = db.findPostById(id);
    if (!existing) {
      res.status(404).json({ success: false, error: 'Feed post not found.' });
      return;
    }

    const nextPinned =
      typeof req.body?.is_pinned === 'boolean'
        ? req.body.is_pinned
        : !Boolean(existing.post.is_pinned);

    const updated = await db.updatePostModeration(id, { is_pinned: nextPinned });
    if (!updated) {
      res.status(404).json({ success: false, error: 'Feed post not found.' });
      return;
    }

    res.json({
      success: true,
      message: nextPinned
        ? 'Feed post pinned to top of the stream.'
        : 'Feed post unpinned.',
      post: updated,
    });
  } catch (error) {
    console.error('Error pinning feed post:', error);
    res.status(500).json({ success: false, error: 'Failed to update post pin state.' });
  }
});

/**
 * DELETE /api/admin/posts/:id
 * Permanently removes a feed post from storage
 */
adminRouter.delete('/posts/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await db.deleteFeedPost(id);
    if (!deleted) {
      res.status(404).json({ success: false, error: 'Feed post not found.' });
      return;
    }

    res.json({
      success: true,
      message: 'Feed post permanently deleted.',
    });
  } catch (error) {
    console.error('Error deleting feed post:', error);
    res.status(500).json({ success: false, error: 'Failed to delete feed post.' });
  }
});

/**
 * GET /api/admin/image-settings
 * Returns current backend image optimization quality settings and conversion queue statistics
 */
adminRouter.get('/image-settings', async (_req: Request, res: Response): Promise<void> => {
  try {
    const settings = getImageSettings();
    const stats = await getImageQueueStats();
    res.json({
      success: true,
      settings,
      stats,
    });
  } catch (error) {
    console.error('Error fetching image optimization settings:', error);
    res.status(500).json({ success: false, error: 'Failed to retrieve image optimization settings.' });
  }
});

const handleUpdateImageSettings = async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body || {};
    const updated = updateImageSettings({
      avifQuality: body.avifQuality,
      avifEffort: body.avifEffort,
      webpQuality: body.webpQuality,
      webpAlphaQuality: body.webpAlphaQuality,
      webpEffort: body.webpEffort,
      responsiveWidths: body.responsiveWidths,
      maxDimension: body.maxDimension,
    });

    let reprocessResult: { queuedCount: number; qualityVersion: number } | undefined;
    if (body.reprocessExisting === true) {
      reprocessResult = await enqueueReprocessAllAssets();
    }

    res.json({
      success: true,
      settings: updated,
      reprocess: reprocessResult,
      stats: await getImageQueueStats(),
    });
  } catch (error) {
    console.error('Error updating image optimization settings:', error);
    res.status(500).json({ success: false, error: 'Failed to update image optimization settings.' });
  }
};

adminRouter.put('/image-settings', handleUpdateImageSettings);
adminRouter.post('/image-settings', handleUpdateImageSettings);

/**
 * POST /api/admin/image-settings/reprocess
 * Re-queues existing non-KYC raster assets for conversion from preserved originals using current quality settings
 */
adminRouter.post('/image-settings/reprocess', async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await enqueueReprocessAllAssets();
    res.json({
      success: true,
      ...result,
      stats: await getImageQueueStats(),
    });
  } catch (error) {
    console.error('Error triggering image reprocessing:', error);
    res.status(500).json({ success: false, error: 'Failed to queue image reprocessing.' });
  }
});

// ==========================================
// BLOG MANAGEMENT ENDPOINTS (ADMIN ONLY)
// ==========================================

adminRouter.get('/blogs', async (req: Request, res: Response): Promise<void> => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const blogs = await blogService.listAdminBlogs({ status, search });
    const categories = await blogService.listCategories(false);
    const pq = parsePaginationQuery(req);
    const pagedBlogs = pq.isPaginated ? paginateArray(blogs, pq) : null;
    res.json({
      success: true,
      blogs: pagedBlogs ? pagedBlogs.items : blogs,
      ...(pagedBlogs ? { pagination: pagedBlogs.pagination } : {}),
      categories,
    });
  } catch (error) {
    console.error('Error listing admin blogs:', error);
    res.status(500).json({ success: false, error: 'Failed to load blog posts.' });
  }
});

adminRouter.get('/blogs/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const blog = await blogService.getAdminBlogById(req.params.id);
    if (!blog) {
      res.status(404).json({ success: false, error: 'Blog post not found.' });
      return;
    }
    res.json({ success: true, blog });
  } catch (error) {
    console.error('Error fetching admin blog detail:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch blog post.' });
  }
});

adminRouter.post('/blogs', async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body || {};
    const blog = await blogService.createBlog({
      title: body.title,
      slug: body.slug,
      short_description: body.short_description,
      content_html: body.content_html,
      featured_image: body.featured_image,
      category_id: body.category_id,
      category_name: body.category_name,
      author_name: body.author_name,
      status: body.status === 'published' ? 'published' : 'unpublished',
      seo_title: body.seo_title,
      meta_description: body.meta_description,
    });

    res.status(201).json({
      success: true,
      blog,
      categories: await blogService.listCategories(false),
    });
  } catch (error: any) {
    const message = error?.message || 'Failed to create blog post.';
    const statusCode = /required|empty|minimum|exceed/i.test(message) ? 400 : 500;
    res.status(statusCode).json({ success: false, error: message });
  }
});

adminRouter.put('/blogs/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body || {};
    const blog = await blogService.updateBlog(req.params.id, {
      title: body.title,
      slug: body.slug,
      short_description: body.short_description,
      content_html: body.content_html,
      featured_image: body.featured_image,
      category_id: body.category_id,
      category_name: body.category_name,
      author_name: body.author_name,
      status: body.status,
      seo_title: body.seo_title,
      meta_description: body.meta_description,
    });

    res.json({
      success: true,
      blog,
      categories: await blogService.listCategories(false),
    });
  } catch (error: any) {
    const message = error?.message || 'Failed to update blog post.';
    const statusCode = /not found/i.test(message)
      ? 404
      : /required|empty|minimum|exceed/i.test(message)
      ? 400
      : 500;
    res.status(statusCode).json({ success: false, error: message });
  }
});

adminRouter.patch('/blogs/:id/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const requestedStatus = req.body?.status === 'published' ? 'published' : 'unpublished';
    const blog = await blogService.updateBlogStatus(req.params.id, requestedStatus);
    res.json({ success: true, blog });
  } catch (error: any) {
    const message = error?.message || 'Failed to update blog publish status.';
    const statusCode = /not found/i.test(message) ? 404 : 500;
    res.status(statusCode).json({ success: false, error: message });
  }
});

adminRouter.delete('/blogs/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const deleted = await blogService.deleteBlog(req.params.id);
    if (!deleted) {
      res.status(404).json({ success: false, error: 'Blog post not found.' });
      return;
    }
    res.json({ success: true, message: 'Blog post deleted successfully.' });
  } catch (error) {
    console.error('Error deleting blog post:', error);
    res.status(500).json({ success: false, error: 'Failed to delete blog post.' });
  }
});

adminRouter.get('/blog-categories', async (_req: Request, res: Response): Promise<void> => {
  try {
    const categories = await blogService.listCategories(false);
    res.json({ success: true, categories });
  } catch (error) {
    console.error('Error listing blog categories:', error);
    res.status(500).json({ success: false, error: 'Failed to load blog categories.' });
  }
});

adminRouter.post('/blog-categories', async (req: Request, res: Response): Promise<void> => {
  try {
    const name = String(req.body?.name || '');
    const result = await blogService.createCategory(name);
    res.status(result.created ? 201 : 200).json({
      success: true,
      category: result.category,
      created: result.created,
      categories: await blogService.listCategories(false),
    });
  } catch (error: any) {
    const message = error?.message || 'Failed to create blog category.';
    const statusCode = /character|required/i.test(message) ? 400 : 500;
    res.status(statusCode).json({ success: false, error: message });
  }
});

// ==========================================
// REAL-TIME MARKET FEED REPORT MANAGEMENT (ADMIN ONLY)
// ==========================================

/**
 * GET /api/admin/market-feed-reports/stream
 * Server-Sent Events (SSE) live push stream for real-time post & comment reports
 */
adminRouter.get('/market-feed-reports/stream', (req: Request, res: Response): void => {
  const unsubscribe = subscribeReportSseClient(res);
  req.on('close', () => {
    unsubscribe();
  });
});

/**
 * GET /api/admin/market-feed-reports
 * Lists all post and comment reports with filtering and aggregate counts
 */
adminRouter.get('/market-feed-reports', async (req: Request, res: Response): Promise<void> => {
  try {
    const rawType = String(req.query.report_type || 'all').trim().toLowerCase();
    const rawStatus = String(req.query.status || 'all').trim().toLowerCase();
    const search = typeof req.query.search === 'string' ? req.query.search : '';

    const reportType =
      rawType === 'post' || rawType === 'comment' ? rawType : 'all';
    const status =
      rawStatus === 'pending' ||
      rawStatus === 'resolved' ||
      rawStatus === 'dismissed' ||
      rawStatus === 'escalated'
        ? rawStatus
        : 'all';

    const result = await marketFeedReportService.listReports({
      reportType,
      status,
      search,
    });

    const pq = parsePaginationQuery(req);
    const pagedReports = pq.isPaginated ? paginateArray(result.reports, pq) : null;

    res.json({
      success: true,
      reports: pagedReports ? pagedReports.items : result.reports,
      ...(pagedReports ? { pagination: pagedReports.pagination } : {}),
      counts: result.counts,
    });
  } catch (error) {
    console.error('Error listing market feed reports:', error);
    res.status(500).json({ success: false, error: 'Failed to load market feed reports.' });
  }
});

/**
 * GET /api/admin/market-feed-reports/:id
 * Fetches a single report with live content and reported user moderation state
 */
adminRouter.get('/market-feed-reports/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const report = await marketFeedReportService.getReportById(req.params.id);
    if (!report) {
      res.status(404).json({ success: false, error: 'Report not found.' });
      return;
    }
    res.json({ success: true, report });
  } catch (error) {
    console.error('Error fetching market feed report detail:', error);
    res.status(500).json({ success: false, error: 'Failed to load report details.' });
  }
});

/**
 * POST /api/admin/market-feed-reports/:id/action
 * Executes one of the 12 admin moderation actions on a post or comment report
 */
adminRouter.post('/market-feed-reports/:id/action', async (req: Request, res: Response): Promise<void> => {
  try {
    const action = String(req.body?.action || '').trim() as ModerationActionName;
    const validActions: ModerationActionName[] = [
      'view_content',
      'remove_content',
      'restore_content',
      'send_warning',
      'restrict_user',
      'suspend_user',
      'unsuspend_user',
      'ban_user',
      'unban_user',
      'suspend_content',
      'delete_permanently',
      'dismiss_report',
      'mark_resolved',
      'escalate_report',
    ];

    if (!validActions.includes(action)) {
      res.status(400).json({ success: false, error: 'Invalid moderation action.' });
      return;
    }

    const result = await marketFeedReportService.executeAction({
      reportId: req.params.id,
      action,
      adminUser: req.user!,
      note: req.body?.note ? String(req.body.note) : '',
      warningMessage: req.body?.warningMessage ? String(req.body.warningMessage) : '',
    });

    res.json({
      success: true,
      report: result.report,
      message: result.message,
      targetContent: result.targetContent,
    });
  } catch (error: any) {
    const statusCode = Number(error?.statusCode) || 500;
    res.status(statusCode).json({
      success: false,
      error: error?.message || 'Failed to execute moderation action.',
    });
  }
});

// ============================================================================
// PREMIUM ANALYTICS & REPORTS ENDPOINTS (RBAC-Protected, BST UTC+6)
// ============================================================================

const VALID_ANALYTICS_MODULES: AnalyticsModuleKey[] = [
  'business-overview',
  'sales',
  'revenue-profit',
  'orders',
  'sellers',
  'customers',
  'products-categories',
  'payment-financial',
  'delivery-operations',
  'marketing-traffic',
];

adminRouter.get('/analytics/overview', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!hasAnalyticsPermission(req.user)) {
      res.status(403).json({
        success: false,
        code: 'ANALYTICS_PERMISSION_REQUIRED',
        error: 'You do not have permission to view Analytics & Reports.',
      });
      return;
    }

    const q = req.query as Record<string, string | undefined>;
    const payload = await getAnalyticsOverview(
      {
        preset: q.preset,
        startDate: q.startDate,
        endDate: q.endDate,
      },
      req.user
    );
    res.json(payload);
  } catch (error: any) {
    console.error('Error computing analytics overview:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to compute analytics overview.',
    });
  }
});

adminRouter.get('/analytics/module/:moduleKey', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!hasAnalyticsPermission(req.user)) {
      res.status(403).json({
        success: false,
        code: 'ANALYTICS_PERMISSION_REQUIRED',
        error: 'You do not have permission to access Analytics & Reports.',
      });
      return;
    }

    const moduleKey = String(req.params.moduleKey || '').trim() as AnalyticsModuleKey;
    if (!VALID_ANALYTICS_MODULES.includes(moduleKey)) {
      res.status(400).json({
        success: false,
        error: 'Invalid analytics module key.',
      });
      return;
    }

    const q = req.query as Record<string, string | undefined>;
    const payload = await getAnalyticsModuleData(
      moduleKey,
      {
        preset: q.preset,
        startDate: q.startDate,
        endDate: q.endDate,
        orderType: q.orderType,
        sellerType: q.sellerType,
        paymentMethod: q.paymentMethod,
        orderStatus: q.orderStatus,
        category: q.category,
        district: q.district,
        sellerId: q.sellerId,
      },
      req.user
    );
    res.json(payload);
  } catch (error: any) {
    const statusCode = Number(error?.statusCode) || 500;
    if (statusCode === 403) {
      res.status(403).json({
        success: false,
        code: error?.code || 'FINANCIAL_PERMISSION_REQUIRED',
        error: error?.message || 'Financial Analytics permission required.',
      });
      return;
    }
    console.error('Error computing module analytics:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to compute module analytics.',
    });
  }
});

adminRouter.get('/analytics/expenses', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!hasFinancialAnalyticsPermission(req.user)) {
      res.status(403).json({
        success: false,
        code: 'FINANCIAL_PERMISSION_REQUIRED',
        error: 'Financial Analytics permission required to view expenses ledger.',
      });
      return;
    }
    const expenses = await db.getPlatformExpenses();
    res.json({ success: true, expenses });
  } catch (error) {
    console.error('Error fetching expenses:', error);
    res.status(500).json({ success: false, error: 'Failed to load expenses.' });
  }
});

adminRouter.post('/analytics/expenses', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!hasFinancialAnalyticsPermission(req.user)) {
      res.status(403).json({
        success: false,
        code: 'FINANCIAL_PERMISSION_REQUIRED',
        error: 'Financial Analytics permission required to record expenses.',
      });
      return;
    }
    const category = String(req.body?.category || 'operational').toLowerCase();
    const title = String(req.body?.title || '').trim();
    const amount = Number(req.body?.amount);
    const expenseDate = String(req.body?.expense_date || toBstDateStr(new Date())).trim();
    const notes = req.body?.notes ? String(req.body.notes).trim() : undefined;

    if (!['operational', 'marketing', 'refund', 'other'].includes(category)) {
      res.status(400).json({ success: false, error: 'Invalid expense category.' });
      return;
    }
    if (!title || title.length < 2) {
      res.status(400).json({ success: false, error: 'Expense title is required.' });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ success: false, error: 'Expense amount must be greater than 0.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
      res.status(400).json({ success: false, error: 'Expense date must be YYYY-MM-DD.' });
      return;
    }

    const expense = await db.createPlatformExpense({
      category: category as 'operational' | 'marketing' | 'refund' | 'other',
      title,
      amount,
      expense_date: expenseDate,
      notes,
      created_by: req.user?.email || req.user?.id,
    });
    invalidateAnalyticsCache();
    res.status(201).json({ success: true, expense });
  } catch (error) {
    console.error('Error creating expense:', error);
    res.status(500).json({ success: false, error: 'Failed to create expense entry.' });
  }
});

adminRouter.delete('/analytics/expenses/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!hasFinancialAnalyticsPermission(req.user)) {
      res.status(403).json({
        success: false,
        code: 'FINANCIAL_PERMISSION_REQUIRED',
        error: 'Financial Analytics permission required to delete expenses.',
      });
      return;
    }
    const deleted = await db.deletePlatformExpense(String(req.params.id || ''));
    if (!deleted) {
      res.status(404).json({ success: false, error: 'Expense entry not found.' });
      return;
    }
    invalidateAnalyticsCache();
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting expense:', error);
    res.status(500).json({ success: false, error: 'Failed to delete expense.' });
  }
});

// ============================================================================
// SELLER & CUSTOMER LEVEL MANAGEMENT ROUTES (Strict Server-Side RBAC)
// ============================================================================

const badgeUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

function isSuperAdminActor(user: Express.Request['user'] | undefined): boolean {
  return isFullAdminSubject(user);
}

function sendLevelForbidden(res: Response, permission: string) {
  res.status(403).json({
    success: false,
    code: 'LEVEL_PERMISSION_REQUIRED',
    requiredPermission: permission,
    error: `Access denied: Missing required permission (${permission}).`,
  });
}

adminRouter.get('/levels/permissions', (req: Request, res: Response): void => {
  res.json({
    success: true,
    canSeeMenu: canSeeLevelMenu(req.user),
    permissions: getUserLevelPermissionsMap(req.user),
    definitions: LEVEL_PERMISSIONS,
  });
});

adminRouter.get('/levels/overview', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!hasLevelPermission(req.user, 'level:view_dashboard') && !hasLevelPermission(req.user, 'level:view_reports')) {
      sendLevelForbidden(res, 'level:view_dashboard');
      return;
    }
    const data = await getLevelOverviewData();
    res.json({
      success: true,
      ...data,
      permissions: getUserLevelPermissionsMap(req.user),
    });
  } catch (error: any) {
    console.error('Error loading level overview:', error);
    res.status(500).json({ success: false, error: error?.message || 'Failed to load level overview.' });
  }
});

adminRouter.get('/levels/seller', async (req: Request, res: Response): Promise<void> => {
  try {
    const allowed =
      hasLevelPermission(req.user, 'level:view_seller') ||
      hasLevelPermission(req.user, 'level:view_dashboard') ||
      hasLevelPermission(req.user, 'level:manage_seller_requirements') ||
      hasLevelPermission(req.user, 'level:manage_badges') ||
      hasLevelPermission(req.user, 'level:manual_seller_change') ||
      hasLevelPermission(req.user, 'level:manage_grace_period');
    if (!allowed) {
      sendLevelForbidden(res, 'level:view_seller');
      return;
    }
    const data = await getSellerLevelAdminData();
    res.json({
      success: true,
      ...data,
      permissions: getUserLevelPermissionsMap(req.user),
    });
  } catch (error: any) {
    console.error('Error loading seller level management:', error);
    res.status(500).json({ success: false, error: error?.message || 'Failed to load seller level data.' });
  }
});

adminRouter.get('/levels/customer', async (req: Request, res: Response): Promise<void> => {
  try {
    const allowed =
      hasLevelPermission(req.user, 'level:view_dashboard') ||
      hasLevelPermission(req.user, 'level:manage_customer_requirements') ||
      hasLevelPermission(req.user, 'level:manual_customer_change') ||
      hasLevelPermission(req.user, 'level:view_reports') ||
      hasLevelPermission(req.user, 'level:manage_grace_period');
    if (!allowed) {
      sendLevelForbidden(res, 'level:view_dashboard');
      return;
    }
    const data = await getCustomerLevelAdminData();
    res.json({
      success: true,
      ...data,
      permissions: getUserLevelPermissionsMap(req.user),
    });
  } catch (error: any) {
    console.error('Error loading customer level management:', error);
    res.status(500).json({ success: false, error: error?.message || 'Failed to load customer level data.' });
  }
});

adminRouter.get('/levels/settings', async (req: Request, res: Response): Promise<void> => {
  try {
    const allowed =
      hasLevelPermission(req.user, 'level:manage_seller_requirements') ||
      hasLevelPermission(req.user, 'level:manage_customer_requirements') ||
      hasLevelPermission(req.user, 'level:manage_badges') ||
      hasLevelPermission(req.user, 'level:manage_grace_period') ||
      hasLevelPermission(req.user, 'level:view_dashboard');
    if (!allowed) {
      sendLevelForbidden(res, 'level:manage_seller_requirements');
      return;
    }
    const configs = await getLevelConfigs();
    res.json({
      success: true,
      sellerConfig: configs.seller,
      customerConfig: configs.customer,
      permissions: getUserLevelPermissionsMap(req.user),
    });
  } catch (error: any) {
    console.error('Error loading level settings:', error);
    res.status(500).json({ success: false, error: error?.message || 'Failed to load level settings.' });
  }
});

adminRouter.put('/levels/seller/requirements', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!hasLevelPermission(req.user, 'level:manage_seller_requirements')) {
      sendLevelForbidden(res, 'level:manage_seller_requirements');
      return;
    }
    const { bronze, silver, gold } = req.body || {};
    const config = await updateSellerLevelRequirements(
      { bronze, silver, gold },
      req.user?.name || req.user?.email || req.user?.id
    );
    res.json({ success: true, config, message: 'Seller level requirements updated and recalculated.' });
  } catch (error: any) {
    console.error('Error updating seller requirements:', error);
    res.status(500).json({ success: false, error: error?.message || 'Failed to update seller requirements.' });
  }
});

adminRouter.put('/levels/customer/requirements', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!hasLevelPermission(req.user, 'level:manage_customer_requirements')) {
      sendLevelForbidden(res, 'level:manage_customer_requirements');
      return;
    }
    const { bronze, silver, gold } = req.body || {};
    const config = await updateCustomerLevelRequirements(
      { bronze, silver, gold },
      req.user?.name || req.user?.email || req.user?.id
    );
    res.json({ success: true, config, message: 'Customer level requirements updated and recalculated.' });
  } catch (error: any) {
    console.error('Error updating customer requirements:', error);
    res.status(500).json({ success: false, error: error?.message || 'Failed to update customer requirements.' });
  }
});

adminRouter.put('/levels/grace-period', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!hasLevelPermission(req.user, 'level:manage_grace_period')) {
      sendLevelForbidden(res, 'level:manage_grace_period');
      return;
    }
    const roleScopeRaw = String(req.body?.roleScope || 'seller').trim().toLowerCase();
    const roleScope: LevelRoleScope = roleScopeRaw === 'customer' ? 'customer' : 'seller';
    const days = Number(req.body?.days);
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      res.status(400).json({ success: false, error: 'Grace period must be between 1 and 365 days.' });
      return;
    }
    const savedDays = await updateGracePeriodConfig(
      roleScope,
      days,
      req.user?.name || req.user?.email || req.user?.id
    );
    res.json({ success: true, roleScope, days: savedDays, message: `Grace period updated to ${savedDays} days.` });
  } catch (error: any) {
    console.error('Error updating grace period:', error);
    res.status(500).json({ success: false, error: error?.message || 'Failed to update grace period.' });
  }
});

adminRouter.post(
  '/levels/badges/:tier/upload',
  (req: Request, res: Response, next: NextFunction) => {
    badgeUploadMiddleware.single('file')(req, res, (err: any) => {
      if (err) {
        res.status(400).json({ success: false, error: err.message || 'Badge upload failed.' });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response): Promise<void> => {
    try {
      if (!hasLevelPermission(req.user, 'level:manage_badges')) {
        sendLevelForbidden(res, 'level:manage_badges');
        return;
      }
      const tier = String(req.params.tier || '').trim().toLowerCase() as QualifiedLevelTierKey;
      if (!['bronze', 'silver', 'gold'].includes(tier)) {
        res.status(400).json({ success: false, error: 'Invalid seller badge tier. Use bronze, silver, or gold.' });
        return;
      }
      if (!req.file || !req.file.buffer?.length) {
        res.status(400).json({ success: false, error: 'Badge image file is required.' });
        return;
      }

      // Validate authentic image via Sharp WITHOUT transforming or altering original 3D artwork
      const metadata = await sharp(req.file.buffer).metadata();
      const format = String(metadata.format || '').toLowerCase();
      if (!['jpeg', 'jpg', 'png', 'webp', 'avif'].includes(format)) {
        res.status(400).json({
          success: false,
          error: 'Unsupported badge image format. Upload JPEG, PNG, WebP, or AVIF.',
        });
        return;
      }

      const ext = format === 'jpeg' ? 'jpg' : format;
      const badgesDir = path.resolve(UPLOADS_DIR, 'badges');
      if (!fs.existsSync(badgesDir)) {
        fs.mkdirSync(badgesDir, { recursive: true });
      }
      const fileName = `badge-${tier}-${crypto.randomUUID()}.${ext}`;
      const targetPath = path.resolve(badgesDir, fileName);
      if (!targetPath.startsWith(badgesDir + path.sep)) {
        res.status(400).json({ success: false, error: 'Invalid badge storage path.' });
        return;
      }

      // Write exact original uploaded bytes verbatim (0 pixel/shape/texture alteration)
      fs.writeFileSync(targetPath, req.file.buffer);

      const badgeUrl = `/uploads/badges/${fileName}`;
      const config = await updateSellerBadgeAsset(
        tier,
        badgeUrl,
        req.user?.name || req.user?.email || req.user?.id
      );

      res.json({
        success: true,
        tier,
        badgeUrl,
        config,
        message: `Original 3D badge uploaded and connected to ${tier.toUpperCase()} Seller level.`,
      });
    } catch (error: any) {
      console.error('Error uploading badge asset:', error);
      res.status(400).json({
        success: false,
        error: error?.message || 'Failed to validate and store badge image.',
      });
    }
  }
);

adminRouter.put('/levels/badges', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!hasLevelPermission(req.user, 'level:manage_badges')) {
      sendLevelForbidden(res, 'level:manage_badges');
      return;
    }
    const { tier, badgeUrl } = req.body || {};
    const cleanTier = String(tier || '').trim().toLowerCase() as QualifiedLevelTierKey;
    const cleanUrl = String(badgeUrl || '').trim();
    if (!['bronze', 'silver', 'gold'].includes(cleanTier)) {
      res.status(400).json({ success: false, error: 'Invalid seller badge tier.' });
      return;
    }
    const isAllowedPath =
      cleanUrl.startsWith('/assets/badges/') ||
      cleanUrl.startsWith('/uploads/badges/') ||
      cleanUrl.startsWith('https://');
    if (!cleanUrl || !isAllowedPath) {
      res.status(400).json({ success: false, error: 'Invalid badge asset path.' });
      return;
    }
    const config = await updateSellerBadgeAsset(
      cleanTier,
      cleanUrl,
      req.user?.name || req.user?.email || req.user?.id
    );
    res.json({ success: true, config, message: 'Badge asset updated.' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Failed to update badge asset.' });
  }
});

adminRouter.post('/levels/manual-change', async (req: Request, res: Response): Promise<void> => {
  try {
    const roleScopeRaw = String(req.body?.roleScope || '').trim().toLowerCase();
    const roleScope: LevelRoleScope = roleScopeRaw === 'customer' ? 'customer' : 'seller';
    const requiredPerm =
      roleScope === 'seller' ? 'level:manual_seller_change' : 'level:manual_customer_change';

    if (!hasLevelPermission(req.user, requiredPerm)) {
      sendLevelForbidden(res, requiredPerm);
      return;
    }

    const userId = String(req.body?.userId || '').trim();
    const newLevel = String(req.body?.newLevel || '').trim().toLowerCase() as LevelTierKey;
    const reason = String(req.body?.reason || '').trim();

    if (!userId) {
      res.status(400).json({ success: false, error: 'Target userId is required.' });
      return;
    }

    const state = await manualChangeUserLevel({
      userId,
      roleScope,
      newLevel,
      reason,
      adminUser: req.user!,
    });

    res.json({
      success: true,
      state,
      message: `Manually updated ${roleScope} level with audit history recorded.`,
    });
  } catch (error: any) {
    const statusCode = Number(error?.statusCode) || 500;
    res.status(statusCode).json({
      success: false,
      error: error?.message || 'Failed to perform manual level change.',
    });
  }
});

adminRouter.get('/levels/history', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!hasLevelPermission(req.user, 'level:view_history')) {
      sendLevelForbidden(res, 'level:view_history');
      return;
    }
    const roleScope = String(req.query.roleScope || 'all').trim() as LevelRoleScope | 'all';
    const changeType = String(req.query.changeType || 'all').trim() as LevelChangeType | 'all';
    const search = typeof req.query.q === 'string'
      ? req.query.q
      : typeof req.query.search === 'string'
      ? req.query.search
      : undefined;
    const pq = parsePaginationQuery(req, 25);
    const { history, pagination } = await getLevelHistoryPaginated({
      roleScope,
      changeType,
      search,
      page: pq.page,
      limit: pq.pageSize,
    });
    res.json({ success: true, history, pagination });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Failed to fetch level history.' });
  }
});

adminRouter.post('/levels/recalculate', async (req: Request, res: Response): Promise<void> => {
  try {
    const allowed =
      hasLevelPermission(req.user, 'level:view_dashboard') ||
      hasLevelPermission(req.user, 'level:manage_seller_requirements') ||
      hasLevelPermission(req.user, 'level:manage_customer_requirements');
    if (!allowed) {
      sendLevelForbidden(res, 'level:view_dashboard');
      return;
    }
    const result = await evaluateAllLevels();
    res.json({
      success: true,
      ...result,
      message: `Recalculated levels for ${result.sellersEvaluated} sellers and ${result.customersEvaluated} customers.`,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Failed to recalculate levels.' });
  }
});

// ============================================================================
// EMPLOYEE ADMIN & SMART ACCESS CONTROL RBAC ROUTES
// ============================================================================

const CORE_ADMIN_PERMISSIONS = [
  { key: 'overview', label: 'Dashboard Overview', group: 'Core Admin' },
  { key: 'analytics-reports', label: 'Analytics & Reports', group: 'Core Admin' },
  { key: 'analytics-financial', label: 'Financial & Net Profit Analytics', group: 'Core Admin' },
  { key: 'order-management', label: 'Order Management', group: 'Marketplace' },
  { key: 'seller-verification', label: 'Seller Verification (KYC)', group: 'Marketplace' },
  { key: 'manage-sellers', label: 'Manage Sellers', group: 'Marketplace' },
  { key: 'manage-customers', label: 'Manage Customers', group: 'Marketplace' },
  { key: 'manage-product', label: 'Manage Products', group: 'Marketplace' },
  { key: 'low-stock-products', label: 'Low Stock Products', group: 'Marketplace' },
  { key: 'manage-market-feed', label: 'Manage Market Feed', group: 'Marketplace' },
  { key: 'payment-requests', label: 'Seller Payment Requests', group: 'Finance' },
  { key: 'commission-settings', label: 'Commission Settings', group: 'Finance' },
  { key: 'marketplace-settings', label: 'Marketplace Settings', group: 'Marketplace' },
  { key: 'live-chat', label: 'Live Chat Support', group: 'Support & Chat' },
  { key: 'chat-settings', label: 'Chat Settings & FAQ', group: 'Support & Chat' },
];

adminRouter.get('/employees', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await hydrateUserEffectiveAccess(req.user) || req.user;
    if (!hasModuleActionPermission(actor, 'admin-management', 'view')) {
      res.status(403).json({
        success: false,
        error: 'Only authorized staff managers or Super Admin can view employee accounts.',
      });
      return;
    }

    const admins = (await listAllStaffMembers()).map((s) => ({
      id: s.id,
      employee_id: s.employee_id,
      name: s.name,
      email: s.email,
      phone: s.phone,
      admin_type: s.admin_type,
      designation: s.designation,
      permissions: s.effective_permissions,
      role_id: s.role_id,
      role_name: s.role_name,
      account_status: s.account_status,
      is_super_admin_protected: s.is_super_admin_protected,
      created_at: s.created_at,
    }));

    const catalog = [
      ...CORE_ADMIN_PERMISSIONS,
      ...LOCATION_PERMISSIONS.map((p) => ({
        key: p.key,
        label: p.label,
        group: p.group,
      })),
      ...LEVEL_PERMISSIONS.map((p) => ({
        key: p.key,
        label: p.label,
        group: 'Level Management',
      })),
    ];

    res.json({
      success: true,
      employees: admins,
      permissionCatalog: catalog,
      granularKeys: ALL_GRANULAR_PERMISSION_KEYS,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Failed to load employees.' });
  }
});

adminRouter.post('/employees', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await hydrateUserEffectiveAccess(req.user) || req.user;
    if (!actor || !hasModuleActionPermission(actor, 'admin-management', 'create')) {
      res.status(403).json({
        success: false,
        error: 'Only Super Admin or authorized staff managers can create employee accounts.',
      });
      return;
    }

    const permissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions.map((p: unknown) => String(p).trim()).filter(Boolean)
      : [];

    const created = await createEmployeeAccount({
      name: req.body?.name,
      email: req.body?.email,
      phone: req.body?.phone || '+8801700000000',
      designation: req.body?.designation || 'Operations Specialist',
      nidNumber: req.body?.nid_number || `NID-${Date.now()}`,
      password: req.body?.password,
      roleId: req.body?.role_id || null,
      directPermissions: permissions,
      actor,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.status(201).json({
      success: true,
      employee: {
        id: created.id,
        employee_id: created.employee_id,
        name: created.name,
        email: created.email,
        admin_type: created.admin_type,
        designation: created.designation,
        permissions: created.effective_permissions,
        created_at: created.created_at,
      },
      message: `Employee account "${created.name}" created with ${created.effective_permissions.length} assigned permissions.`,
    });
  } catch (error: any) {
    if (error instanceof StaffRbacError) {
      res.status(error.status).json({ success: false, error: error.message, code: error.code });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to create employee.' });
  }
});

adminRouter.put('/employees/:id/permissions', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await hydrateUserEffectiveAccess(req.user) || req.user;
    if (!actor || !hasModuleActionPermission(actor, 'admin-management', 'edit')) {
      res.status(403).json({
        success: false,
        error: 'Only Super Admin or authorized staff managers can update employee permissions.',
      });
      return;
    }

    const permissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions.map((p: unknown) => String(p).trim()).filter(Boolean)
      : undefined;

    const updated = await updateEmployeeAccount({
      targetUserId: req.params.id,
      designation: req.body?.designation,
      roleId: req.body?.role_id,
      directPermissions: permissions,
      actor,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({
      success: true,
      employee: {
        id: updated.id,
        employee_id: updated.employee_id,
        name: updated.name,
        email: updated.email,
        admin_type: updated.admin_type,
        designation: updated.designation,
        permissions: updated.effective_permissions,
      },
      message: 'Employee permissions and designation updated successfully.',
    });
  } catch (error: any) {
    if (error instanceof StaffRbacError) {
      res.status(error.status).json({ success: false, error: error.message, code: error.code });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to update permissions.' });
  }
});

adminRouter.delete('/employees/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await hydrateUserEffectiveAccess(req.user) || req.user;
    if (!actor || !hasModuleActionPermission(actor, 'admin-management', 'delete')) {
      res.status(403).json({
        success: false,
        error: 'Only Super Admin or authorized staff managers can delete employee accounts.',
      });
      return;
    }
    await permanentlyDeleteEmployeeAccount({
      targetUserId: req.params.id,
      actor,
      ipAddress: req.ip || '127.0.0.1',
    });
    res.json({ success: true, message: 'Employee account removed.' });
  } catch (error: any) {
    if (error instanceof StaffRbacError) {
      res.status(error.status).json({ success: false, error: error.message, code: error.code });
      return;
    }
    res.status(500).json({ success: false, error: error?.message || 'Failed to delete employee.' });
  }
});

// ============================================================================
// MARKETPLACE BRANDING & GOVERNANCE SETTINGS ROUTES
// ============================================================================

export function canManageMarketplaceSettings(
  user: Express.Request['user'] | undefined,
  action: 'view' | 'edit' = 'edit'
): boolean {
  return (
    hasModuleActionPermission(user, 'marketplace-settings', action) ||
    hasModuleActionPermission(user, 'social-footer', action)
  );
}

const brandingUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_BRANDING_FILE_BYTES,
    files: 1,
  },
});

adminRouter.get('/marketplace-branding', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canManageMarketplaceSettings(req.user, 'view')) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: Only Super Admin & Authorized Staff can access Marketplace Settings.',
      });
      return;
    }
    const state = await getMarketplaceAdminState();
    res.json({
      success: true,
      branding: state.branding,
      governance: state.governance,
    });
  } catch (error: any) {
    console.error('Error loading marketplace branding:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to load marketplace branding settings.',
    });
  }
});

adminRouter.post(
  '/marketplace-branding/upload',
  (req: Request, res: Response, next: NextFunction): void => {
    if (!canManageMarketplaceSettings(req.user, 'edit')) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: Only Super Admin & Authorized Staff can upload Marketplace logos.',
      });
      return;
    }
    brandingUploadMiddleware.single('file')(req, res, (err: any) => {
      if (err) {
        const statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        res.status(statusCode).json({
          success: false,
          error:
            err.code === 'LIMIT_FILE_SIZE'
              ? 'Logo file size must not exceed 5 MB.'
              : err.message || 'Invalid multipart upload payload.',
        });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response): Promise<void> => {
    try {
      const slotRaw = String(req.body?.slot || req.query?.slot || '').trim();
      if (!isValidBrandingSlot(slotRaw)) {
        res.status(400).json({
          success: false,
          error:
            "Invalid branding slot. Must be 'dashboard_logo', 'storefront_logo', 'invoice_logo', or 'favicon'.",
        });
        return;
      }
      const file = req.file;
      if (!file || !file.buffer) {
        res.status(400).json({
          success: false,
          error: 'No logo file provided. Please select a PNG, SVG, WebP, or ICO file.',
        });
        return;
      }

      const result = await uploadBrandingLogo({
        slot: slotRaw,
        fileBuffer: file.buffer,
        originalName: file.originalname,
        mimeType: file.mimetype,
        actor: {
          id: req.user?.id,
          name: req.user?.name,
          email: req.user?.email,
          role: req.user?.admin_type || req.user?.role,
        },
        ip: req.ip || '127.0.0.1',
      });

      res.json({
        success: true,
        slot: slotRaw,
        uploadedUrl: result.uploadedUrl,
        branding: result.branding,
        message: 'Logo uploaded and synchronized successfully.',
      });
    } catch (error: any) {
      if (error instanceof BrandingValidationError) {
        res.status(error.statusCode).json({
          success: false,
          error: error.message,
        });
        return;
      }
      console.error('Error uploading branding logo:', error);
      res.status(500).json({
        success: false,
        error: error?.message || 'Failed to upload branding logo.',
      });
    }
  }
);

adminRouter.delete('/marketplace-branding/:slot', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canManageMarketplaceSettings(req.user)) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: Only Super Admin & Authorized Staff can reset Marketplace logos.',
      });
      return;
    }
    const slotRaw = String(req.params.slot || '').trim();
    if (!isValidBrandingSlot(slotRaw)) {
      res.status(400).json({
        success: false,
        error:
          "Invalid branding slot. Must be 'dashboard_logo', 'storefront_logo', 'invoice_logo', or 'favicon'.",
      });
      return;
    }

    const branding = await resetBrandingLogo({
      slot: slotRaw,
      actor: {
        id: req.user?.id,
        name: req.user?.name,
        email: req.user?.email,
        role: req.user?.admin_type || req.user?.role,
      },
      ip: req.ip || '127.0.0.1',
    });

    res.json({
      success: true,
      slot: slotRaw,
      branding,
      message: 'Logo reset to default AR Market BD branding.',
    });
  } catch (error: any) {
    console.error('Error resetting branding logo:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to reset branding logo.',
    });
  }
});

adminRouter.post('/marketplace-settings', async (req: Request, res: Response): Promise<void> => {
  try {
    if (!canManageMarketplaceSettings(req.user)) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: Only Super Admin & Authorized Staff can modify Marketplace Settings.',
      });
      return;
    }

    const currentState = await getMarketplaceAdminState();
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const isActive =
      typeof body.isActive === 'boolean' ? body.isActive : currentState.governance.isActive;
    const primaryValue =
      typeof body.primaryValue === 'string'
        ? body.primaryValue.trim()
        : currentState.governance.primaryValue;
    const auditNotes =
      typeof body.auditNotes === 'string'
        ? body.auditNotes.trim()
        : currentState.governance.auditNotes;

    const hasFooterLegalLinks = Object.prototype.hasOwnProperty.call(body, 'footerLegalLinks');
    const hasFooterCopyrightText = Object.prototype.hasOwnProperty.call(body, 'footerCopyrightText');
    const hasFooterBrandDescription = Object.prototype.hasOwnProperty.call(body, 'footerBrandDescription');
    const hasFooterCompanyAddress = Object.prototype.hasOwnProperty.call(body, 'footerCompanyAddress');
    const hasFooterContactPhone = Object.prototype.hasOwnProperty.call(body, 'footerContactPhone');
    const hasFooterContactEmail = Object.prototype.hasOwnProperty.call(body, 'footerContactEmail');
    const hasFooterContactHours = Object.prototype.hasOwnProperty.call(body, 'footerContactHours');
    const hasFooterSocialLinks = Object.prototype.hasOwnProperty.call(body, 'footerSocialLinks');

    const state = await saveMarketplaceGovernanceSettings({
      isActive,
      primaryValue: primaryValue || 'Marketplace Commission & Vendor Terms Active',
      auditNotes,
      ...(hasFooterLegalLinks ? { footerLegalLinks: body.footerLegalLinks } : {}),
      ...(hasFooterCopyrightText ? { footerCopyrightText: body.footerCopyrightText } : {}),
      ...(hasFooterBrandDescription ? { footerBrandDescription: body.footerBrandDescription } : {}),
      ...(hasFooterCompanyAddress ? { footerCompanyAddress: body.footerCompanyAddress } : {}),
      ...(hasFooterContactPhone ? { footerContactPhone: body.footerContactPhone } : {}),
      ...(hasFooterContactEmail ? { footerContactEmail: body.footerContactEmail } : {}),
      ...(hasFooterContactHours ? { footerContactHours: body.footerContactHours } : {}),
      ...(hasFooterSocialLinks ? { footerSocialLinks: body.footerSocialLinks } : {}),
      actor: {
        id: req.user?.id,
        name: req.user?.name,
        email: req.user?.email,
        role: req.user?.admin_type || req.user?.role,
      },
      ip: req.ip || '127.0.0.1',
    });

    platformSettings.marketplace = {
      ...platformSettings.marketplace,
      governanceActive: state.governance.isActive,
      primaryParameterValue: state.governance.primaryValue,
      auditNotes: state.governance.auditNotes,
      footerLegalLinks: state.branding.footerLegalLinks,
      footerCopyrightText: state.branding.footerCopyrightText,
      footerBrandDescription: state.branding.footerBrandDescription,
      footerCompanyAddress: state.branding.footerCompanyAddress,
      footerContactPhone: state.branding.footerContactPhone,
      footerContactEmail: state.branding.footerContactEmail,
      footerContactHours: state.branding.footerContactHours,
      footerSocialLinks: state.branding.footerSocialLinks,
      updatedAt: state.governance.updatedAt,
    };
    saveSettingsToDisk();

    res.json({
      success: true,
      branding: state.branding,
      governance: state.governance,
      message: 'Marketplace Settings saved successfully.',
    });
  } catch (error: any) {
    if (error instanceof BrandingValidationError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.message,
      });
      return;
    }
    console.error('Error saving marketplace settings:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to save marketplace settings.',
    });
  }
});

// ==========================================
// CENTRALIZED COMMUNICATION SETTINGS & LOGS
// ==========================================

adminRouter.get('/communication/settings', async (_req: Request, res: Response): Promise<void> => {
  try {
    res.json({
      success: true,
      settings: await getCommunicationSettingsMasked(),
      queueStats: await notificationQueueService.getJobStats(),
    });
  } catch (error: any) {
    console.error('Error retrieving communication settings:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to retrieve communication settings.',
    });
  }
});

/** Homepage sliders and banners, shared by every visitor. */
const handleHomepageBanners = (action: string | null, run: (req: Request) => Promise<Record<string, unknown>>) => {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await run(req);
      if (action) {
        await db.recordActivityLog({
          action,
          category: 'system',
          actor_id: req.user?.id,
          actor_name: req.user?.name,
          actor_email: req.user?.email,
          actor_role: req.user?.admin_type || req.user?.role,
          ip: req.ip,
          details: `${action}: ${(result.banner as { id: string }).id}`,
        });
      }
      res.json({ success: true, ...result });
    } catch (error) {
      if (error instanceof HomepageBannerError) {
        res.status(error.status).json({ success: false, error: error.message });
        return;
      }
      console.error('Homepage banner error:', error);
      res.status(500).json({ success: false, error: 'Failed to update homepage banners.' });
    }
  };
};
adminRouter.get('/homepage-banners', handleHomepageBanners(null, async () => ({ banners: await homepageBannerService.list() })));
adminRouter.post(
  '/homepage-banners/:kind',
  handleHomepageBanners('Added homepage banner', async (req) => ({
    banner: await homepageBannerService.create(req.params.kind, req.body || {}),
  }))
);
adminRouter.patch(
  '/homepage-banners/:id',
  handleHomepageBanners('Updated homepage banner', async (req) => ({
    banner: await homepageBannerService.update(req.params.id, req.body || {}),
  }))
);
adminRouter.delete(
  '/homepage-banners/:id',
  handleHomepageBanners('Deleted homepage banner', async (req) => ({ banner: await homepageBannerService.delete(req.params.id) }))
);

adminRouter.put('/communication/sms', async (req: Request, res: Response): Promise<void> => {
  try {
    const settings = await saveSmsGatewaySettings(req.body || {}, {
      id: req.user?.id,
      name: req.user?.name,
      email: req.user?.email,
      role: req.user?.admin_type || req.user?.role,
      ip: req.ip || '127.0.0.1',
    });
    res.json({
      success: true,
      settings,
      message: 'SMS Gateway settings saved successfully.',
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      error: error?.message || 'Failed to save SMS Gateway settings.',
    });
  }
});

adminRouter.put('/communication/email', async (req: Request, res: Response): Promise<void> => {
  try {
    const settings = await saveEmailGatewaySettings(req.body || {}, {
      id: req.user?.id,
      name: req.user?.name,
      email: req.user?.email,
      role: req.user?.admin_type || req.user?.role,
      ip: req.ip || '127.0.0.1',
    });
    res.json({
      success: true,
      settings,
      message: 'Email Gateway settings saved successfully.',
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      error: error?.message || 'Failed to save Email Gateway settings.',
    });
  }
});

adminRouter.post('/communication/sms/test', async (req: Request, res: Response): Promise<void> => {
  try {
    const testPhone = typeof req.body?.testPhone === 'string' ? req.body.testPhone : '';
    const result = await smsService.testSmsConnection({
      testPhone,
      actor: {
        id: req.user?.id,
        name: req.user?.name,
        email: req.user?.email,
        role: req.user?.admin_type || req.user?.role,
        ip: req.ip || '127.0.0.1',
      },
    });
    res.status(result.success ? 200 : 400).json({
      success: result.success,
      status: result.status,
      provider: result.provider,
      message: result.message,
      error: result.error,
      settings: await getCommunicationSettingsMasked(),
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      status: 'error',
      error: error?.message || 'Failed to run SMS connection test.',
      settings: await getCommunicationSettingsMasked(),
    });
  }
});

adminRouter.post('/communication/sms/balance', async (_req: Request, res: Response): Promise<void> => {
  try {
    await refreshSmsBalance();
    res.json({ success: true, settings: await getCommunicationSettingsMasked() });
  } catch (error: any) {
    res.status(502).json({ success: false, error: error?.message || 'Failed to check the SMS balance.' });
  }
});

adminRouter.post('/communication/email/test', async (req: Request, res: Response): Promise<void> => {
  try {
    const testEmail = typeof req.body?.testEmail === 'string' ? req.body.testEmail : '';
    const result = await emailService.testEmailConnection({
      testEmail,
      actor: {
        id: req.user?.id,
        name: req.user?.name,
        email: req.user?.email,
        role: req.user?.admin_type || req.user?.role,
        ip: req.ip || '127.0.0.1',
      },
    });
    res.status(result.success ? 200 : 400).json({
      success: result.success,
      status: result.status,
      provider: result.provider,
      message: result.message,
      error: result.error,
      settings: await getCommunicationSettingsMasked(),
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      status: 'error',
      error: error?.message || 'Failed to run Email connection test.',
      settings: await getCommunicationSettingsMasked(),
    });
  }
});

adminRouter.get('/communication/logs', async (req: Request, res: Response): Promise<void> => {
  try {
    const channel = typeof req.query?.channel === 'string' ? req.query.channel : undefined;
    const category = typeof req.query?.category === 'string' ? req.query.category : undefined;
    const status = typeof req.query?.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query?.search === 'string' ? req.query.search : undefined;
    const limit = req.query?.limit ? Number(req.query.limit) : 50;
    const offset = req.query?.offset ? Number(req.query.offset) : 0;

    const { logs, total } = await listCommunicationLogs({
      channel,
      category,
      status,
      search,
      limit,
      offset,
    });

    res.json({
      success: true,
      logs,
      total,
      queueStats: await notificationQueueService.getJobStats(),
    });
  } catch (error: any) {
    console.error('Error listing communication logs:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to load communication logs.',
    });
  }
});

adminRouter.post('/communication/queue/flush', async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await notificationQueueService.processPendingJobs(25, false);
    res.json({
      success: true,
      ...result,
      queueStats: await notificationQueueService.getJobStats(),
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to flush notification queue.',
    });
  }
});

adminRouter.use('/deductions', adminDeductionRouter);
adminRouter.use('/courier', adminCourierRouter);








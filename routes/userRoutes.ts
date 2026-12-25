import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import path from 'path';
import multer from 'multer';
import { db, User, Review } from '../app/Repositories/db';
import { authMiddleware } from '../app/Http/Middleware/security';
import {
  validateFeedPostText,
  validateFeedPollInput,
  isSafeFeedImageSrc,
  POST_RESTRICTION_ERROR,
} from '../src/utils/feedPostValidation';

import fs from 'fs';
import crypto from 'crypto';
import {
  ensureScopeDir,
  prepareUploadedImage,
  persistPreparedUpload,
  ImageValidationError,
  ALLOWED_IMAGE_MIME_TYPES,
} from '../app/Services/imageOptimizationService';
import { marketFeedReportService } from '../app/Services/marketFeedReportService';
import {
  resolveAllowedLinkContextFromRequest,
  hydratePollStateForPosts,
  castPollVote,
} from '../app/Services/marketFeedPollService';
import { evaluateUserLevel, getCustomerLevelProgress } from '../app/Services/levelService';
import { parsePaginationQuery, paginateArray } from '../app/Support/pagination';
import { database } from '../database/drizzle';
import { classifyFeedContentType } from '../src/utils/feedContentClassifier';
import { createFeedNotification } from '../app/Services/marketFeedNotificationService';
import {
  upsertFeedPostRecord,
  deleteFeedPostRecord,
  updatePostEngagementCounters,
  syncUserFollowRecord,
  syncGroupMembershipRecord,
} from '../app/Services/marketFeedSyncService';
import { invalidateFeedRankingCache, recordUserInterestSignal } from '../app/Services/marketFeedRankingService';

const ticketsUploadDir = ensureScopeDir('tickets');

const uploadTicket = multer({
  storage: multer.memoryStorage(),
});

export const userRouter = Router();

// Protect all user profile endpoints with authentication
userRouter.use(authMiddleware);

// Helper to sanitize user object for client response
function sanitizeUserProfile(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    is_verified: user.is_verified,
    two_factor_enabled: user.two_factor_enabled,
    seller_status: user.seller_status,
    business_type: user.business_type,
    shop_id: user.shop_id,
    store_name: user.store_name,
    store_description: user.store_description,
    phone: user.phone || '',
    avatar: user.avatar || '',
    cover_photo: user.cover_photo || '',
    address: user.address || '',
    bio: user.bio || '',
    is_locked: Boolean(user.is_locked),
    lock_reason: user.lock_reason || '',
    is_suspended: Boolean(user.is_suspended),
    suspension_reason: user.suspension_reason || '',
    is_banned: Boolean(user.is_banned),
    ban_reason: user.ban_reason || '',
    feed_restricted: Boolean(user.feed_restricted),
    feed_restriction_reason: user.feed_restriction_reason || '',
    cashback_balance: user.cashback_balance ?? 0,
    reward_points: user.reward_points ?? 0,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

/**
 * GET /api/user/profile
 * Returns the current authenticated user's profile details
 */
userRouter.get('/profile', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({
        error: 'User profile not found.',
      });
      return;
    }

    res.json({
      success: true,
      user: sanitizeUserProfile(user),
    });
  } catch (error) {
    console.error('Error fetching user profile:', error);
    res.status(500).json({
      error: 'Failed to retrieve profile.',
    });
  }
});

/**
 * PUT /api/user/profile
 * Updates allowed profile fields for the authenticated user
 */
userRouter.put('/profile', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { name, email, phone, avatar, cover_photo, address, bio, store_name, store_description } = req.body;

    const updates: Partial<User> = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2) {
        res.status(400).json({
          error: 'Name must be at least 2 characters long.',
        });
        return;
      }
      updates.name = name.trim();
    }

    if (email !== undefined) {
      const normalizedEmail = String(email).trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(normalizedEmail)) {
        res.status(400).json({
          error: 'Please enter a valid email address.',
        });
        return;
      }
      const existing = await db.findUserByEmail(normalizedEmail);
      if (existing && existing.id !== userId) {
        res.status(409).json({
          error: 'This email address is already in use by another account.',
        });
        return;
      }
      updates.email = normalizedEmail;
    }

    if (phone !== undefined) updates.phone = String(phone).trim();
    if (avatar !== undefined) {
      const avatarStr = String(avatar).trim();
      if (avatarStr.startsWith('data:image/')) {
        const base64Data = avatarStr.split(',')[1] || avatarStr;
        const approxBytes = Math.ceil((base64Data.length * 3) / 4);
        if (approxBytes > 8 * 1024 * 1024) {
          res.status(400).json({
            error: 'Avatar image size must be less than 8MB. Please choose a smaller image.',
          });
          return;
        }
      }
      updates.avatar = avatarStr;
    }
    if (address !== undefined) updates.address = String(address).trim();
    if (bio !== undefined) updates.bio = String(bio).trim();

    if (cover_photo !== undefined) {
      const coverStr = String(cover_photo).trim();
      if (coverStr.startsWith('data:image/')) {
        const base64Data = coverStr.split(',')[1] || coverStr;
        const approxBytes = Math.ceil((base64Data.length * 3) / 4);
        if (approxBytes > 8 * 1024 * 1024) {
          res.status(400).json({
            error: 'Cover image size must be less than 8MB. Please choose a smaller image.',
          });
          return;
        }
      }
      updates.cover_photo = coverStr;
    }

    // Store & seller profile fields
    if (store_name !== undefined) {
      updates.store_name = String(store_name).trim();
    }
    if (store_description !== undefined) {
      updates.store_description = String(store_description).trim();
    }

    const updatedUser = await db.updateUser(userId, updates);
    if (!updatedUser) {
      res.status(404).json({
        error: 'User account not found.',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Profile updated successfully.',
      user: sanitizeUserProfile(updatedUser),
    });
  } catch (error) {
    console.error('Error updating user profile:', error);
    res.status(500).json({
      error: 'Failed to update profile.',
    });
  }
});

/**
 * PUT /api/user/security
 * Allows authenticated user / admin to update their Email and Password anytime
 */
userRouter.put('/security', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { email, current_password, new_password } = req.body;

    const user = await db.findUserById(userId);
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    const updates: Partial<User> = {};

    // 1. Email update
    if (email && typeof email === 'string') {
      const normalizedEmail = email.trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(normalizedEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      const existing = await db.findUserByEmail(normalizedEmail);
      if (existing && existing.id !== userId) {
        res.status(409).json({ error: 'This email is already in use by another account.' });
        return;
      }
      updates.email = normalizedEmail;
    }

    // 2. Password update
    if (new_password) {
      if (typeof new_password !== 'string' || new_password.length < 8) {
        res.status(400).json({ error: 'New password must be at least 8 characters long.' });
        return;
      }

      // If current password was provided, verify it (unless user is admin performing reset)
      if (current_password) {
        const matches = await bcrypt.compare(current_password, user.password_hash);
        if (!matches) {
          res.status(400).json({ error: 'Current password is incorrect.' });
          return;
        }
      }

      const salt = await bcrypt.genSalt(12);
      updates.password_hash = await bcrypt.hash(new_password, salt);
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: 'No security fields provided for update.' });
      return;
    }

    const updatedUser = await db.updateUser(userId, updates);
    res.json({
      success: true,
      message: 'Security credentials updated successfully.',
      user: sanitizeUserProfile(updatedUser!),
    });
  } catch (error) {
    console.error('Error updating security credentials:', error);
    res.status(500).json({ error: 'Failed to update security credentials.' });
  }
});

// GET /api/user/orders - Returns logged-in user's orders with real-time status
userRouter.get('/orders', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const allOrders = db.getAllOrders();
    const allProducts = db.getAllProducts();

    // Match orders by buyer_id, or buyer phone/customer_id
    const userOrders = allOrders.filter(
      (o) =>
        o.buyer_id === user.id ||
        (user.customer_id && o.buyer_customer_id === user.customer_id) ||
        (user.phone && (o.buyer_phone === user.phone || o.sender_number === user.phone))
    );

    // Enrich order items with dynamic product image from product catalog if missing or static
    const enrichedUserOrders = userOrders.map((o) => {
      return {
        ...o,
        items: (o.items || []).map((item: any) => {
          const prod = allProducts.find((p) => p.id === item.product_id);
          const dynamicImg =
            item.image ||
            item.image_url ||
            item.thumbnail ||
            prod?.image_url ||
            (prod as any)?.image ||
            ((prod as any)?.images && (prod as any).images[0]) ||
            '';
          return {
            ...item,
            image: dynamicImg,
            image_url: dynamicImg,
          };
        }),
      };
    });

    const pq = parsePaginationQuery(req);
    if (pq.isPaginated) {
      const { items, pagination } = paginateArray(enrichedUserOrders, pq);
      res.json({
        success: true,
        orders: items,
        pagination,
      });
      return;
    }

    res.json({
      success: true,
      orders: enrichedUserOrders,
    });
  } catch (error) {
    console.error('Error fetching user orders:', error);
    res.status(500).json({ error: 'Failed to fetch user orders.' });
  }
});

// GET /api/user/cart - Returns logged-in user's saved cart items
userRouter.get('/cart', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({
      success: true,
      cart: Array.isArray(user.cart) ? user.cart : [],
    });
  } catch (error) {
    console.error('Error fetching user cart:', error);
    res.status(500).json({ error: 'Failed to fetch cart.' });
  }
});

// PUT /api/user/cart - Saves logged-in user's cart items in database
userRouter.put('/cart', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { cart } = req.body;
    if (!Array.isArray(cart)) {
      res.status(400).json({ error: 'Cart must be an array of items.' });
      return;
    }
    const updatedUser = await db.updateUser(userId, { cart });
    res.json({
      success: true,
      cart: updatedUser?.cart || [],
    });
  } catch (error) {
    console.error('Error saving user cart:', error);
    res.status(500).json({ error: 'Failed to save cart.' });
  }
});

// GET /api/user/wishlist - Returns logged-in user's saved wishlist product IDs
userRouter.get('/wishlist', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({
      success: true,
      wishlist: Array.isArray(user.wishlist) ? user.wishlist : [],
    });
  } catch (error) {
    console.error('Error fetching user wishlist:', error);
    res.status(500).json({ error: 'Failed to fetch wishlist.' });
  }
});

// PUT /api/user/wishlist - Saves logged-in user's wishlist in database
userRouter.put('/wishlist', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { wishlist } = req.body;
    if (!Array.isArray(wishlist)) {
      res.status(400).json({ error: 'Wishlist must be an array of product IDs.' });
      return;
    }
    const updatedUser = await db.updateUser(userId, { wishlist });
    res.json({
      success: true,
      wishlist: updatedUser?.wishlist || [],
    });
  } catch (error) {
    console.error('Error saving user wishlist:', error);
    res.status(500).json({ error: 'Failed to save wishlist.' });
  }
});

// GET /api/user/notifications - Returns real notifications from database
userRouter.get('/notifications', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const rawNotifs = Array.isArray(user.notifications) ? user.notifications : [];
    const realNotifs = db.sanitizeUserNotifications(rawNotifs);

    // If dummy or orphaned notifications were purged, persist the clean real-only list
    if (rawNotifs.length !== realNotifs.length) {
      await db.changeUserList(user.id, 'notifications', (current) => db.sanitizeUserNotifications(current));
    }

    const notifs = realNotifs;

    // Strictly convert any existing stored non-English notifications into standard English
    let hasNonEnglish = false;
    const sanitizedNotifs = notifs.map((n) => {
      let msg = n.message || n.msg || '';
      let title = n.title || 'Notification';
      if (/[\u0980-\u09F2\u09F4-\u09FF]/.test(msg)) {
        hasNonEnglish = true;
        const orderMatch = msg.match(/#([A-Za-z0-9_-]+)/);
        const orderId = orderMatch ? orderMatch[1] : '';
        const statusMatch = msg.match(/:\s*([A-Za-z0-9_\s-]+)/);
        const status = statusMatch ? statusMatch[1].trim() : 'UPDATED';
        if (orderId) {
          title = `Order Status: ${status}`;
          msg = `Your order #${orderId} status has been updated to: ${status}`;
        } else {
          title = 'Order Update';
          msg = 'Your order status has been updated.';
        }
      }
      return {
        ...n,
        title,
        message: msg,
        msg,
      };
    });

    if (hasNonEnglish) {
      const cleaned = new Map(sanitizedNotifs.map((n) => [n.id, n]));
      await db.changeUserList(user.id, 'notifications', (current) => current.map((n) => cleaned.get(n.id) || n));
    }

    res.json({
      success: true,
      notifications: sanitizedNotifs,
    });
  } catch (error) {
    console.error('Error fetching user notifications:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch notifications.' });
  }
});

// PATCH /api/user/notifications/mark-read - Marks notifications read
userRouter.patch('/notifications/mark-read', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (user && Array.isArray(user.notifications)) {
      const { id } = req.body;
      const updated = await db.changeUserList(user.id, 'notifications', (current) =>
        current.map((n) => (!id || n.id === id ? { ...n, read: true, unread: false } : n))
      );
      res.json({ success: true, notifications: updated });
      return;
    }
    res.json({ success: true, notifications: [] });
  } catch (error) {
    console.error('Error marking notifications as read:', error);
    res.status(500).json({ success: false, error: 'Failed to mark notifications read.' });
  }
});

// GET /api/user/support-tickets - Returns customer's real support tickets
userRouter.get('/support-tickets', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    // Fetch all tickets from central persistent database matching this user
    const centralTickets = db.getAllTickets().filter(
      (t) => t.user_id === user.id || (user.email && t.user_email?.toLowerCase() === user.email.toLowerCase())
    );
    const mappedCentral = centralTickets.map((t) => ({
      id: t.id,
      title: t.subject || t.title,
      subject: t.subject || t.title,
      category: t.category || 'General Inquiry & Support',
      description: t.message,
      message: t.message,
      attachment_url: t.attachment_url,
      status: t.status === 'resolved' ? 'Resolved' : t.status === 'rejected' ? 'Rejected' : 'Pending',
      date: t.created_at ? t.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
      created_at: t.created_at,
    }));

    const userTickets = Array.isArray(user.tickets) ? user.tickets : [];
    const allTickets = [...mappedCentral];
    for (const ut of userTickets) {
      if (!allTickets.some((ct) => ct.id === ut.id)) {
        allTickets.push(ut);
      }
    }

    res.json({
      success: true,
      tickets: allTickets,
    });
  } catch (error) {
    console.error('Error fetching support tickets:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch support tickets.' });
  }
});

// POST /api/user/support-tickets - Files a new support ticket in database with 100% persistence
userRouter.post('/support-tickets', uploadTicket.single('attachment'), async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }

    // Support both 'title' and 'subject' keys to guarantee zero validation mismatch
    const rawTitle = req.body.title !== undefined ? req.body.title : req.body.subject;
    const finalTitle = String(rawTitle || '').trim();
    if (!finalTitle) {
      res.status(400).json({ success: false, error: 'Ticket title is required.' });
      return;
    }

    const rawMessage = req.body.message !== undefined ? req.body.message : req.body.description;
    const finalMessage = String(rawMessage || '').trim();
    const category = req.body.category || 'General Inquiry & Support';
    let attachmentUrl: string | undefined = req.body.attachment_url || undefined;

    if (req.file) {
      const mime = String(req.file.mimetype || '').toLowerCase();
      const ext = path.extname(req.file.originalname || '').toLowerCase();
      const looksLikeImage =
        mime.startsWith('image/') ||
        ALLOWED_IMAGE_MIME_TYPES.has(mime) ||
        ['.png', '.jpg', '.jpeg', '.jfif', '.webp', '.avif', '.gif', '.bmp', '.tif', '.tiff', '.heic', '.heif', '.ico', '.svg'].includes(ext);

      if (looksLikeImage) {
        try {
          const prepared = await prepareUploadedImage({
            buffer: req.file.buffer,
            reportedMime: req.file.mimetype,
            originalName: req.file.originalname,
            scope: 'tickets',
          });
          const persisted = await persistPreparedUpload({
            prepared,
            scope: 'tickets',
            prefix: 'ticket',
          });
          attachmentUrl = persisted.hostedUrl;
        } catch (optErr: any) {
          if (optErr instanceof ImageValidationError) {
            res.status(optErr.statusCode).json({ success: false, error: optErr.message });
            return;
          }
          throw optErr;
        }
      } else {
        const cleanExt = ext.replace(/[^a-z0-9.]/gi, '') || '.bin';
        const safeName = `ticket-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${cleanExt}`;
        const targetPath = path.join(ticketsUploadDir, safeName);
        await fs.promises.writeFile(targetPath, req.file.buffer);
        attachmentUrl = `/uploads/tickets/${safeName}`;
      }
    }

    // 1. Strictly persist in central SQLite database & disk storage for Super Admin visibility
    const created = await db.createTicket({
      user_id: user.id,
      user_name: user.name || 'Customer',
      user_email: user.email || '',
      subject: finalTitle,
      title: finalTitle,
      category,
      message: finalMessage,
      attachment_url: attachmentUrl,
    });

    const newTicketItem = {
      id: created.id,
      title: created.subject,
      subject: created.subject,
      category: created.category || category,
      description: created.message,
      message: created.message,
      attachment_url: created.attachment_url,
      status: created.status === 'resolved' ? 'Resolved' : created.status === 'rejected' ? 'Rejected' : 'Pending',
      date: created.created_at.split('T')[0],
      created_at: created.created_at,
    };

    // 2. Also keep user profile ticket history updated
    const updatedUserTickets = await db.changeUserList(user.id, 'tickets', (current) => [newTicketItem, ...current.filter((t) => t.id !== created.id)]);

    // 3. Return full updated list
    const centralTickets = db.getAllTickets().filter(
      (t) => t.user_id === user.id || (user.email && t.user_email?.toLowerCase() === user.email.toLowerCase())
    );
    const mappedList = centralTickets.map((t) => ({
      id: t.id,
      title: t.subject || t.title,
      subject: t.subject || t.title,
      category: t.category || 'General Inquiry & Support',
      description: t.message,
      message: t.message,
      attachment_url: t.attachment_url,
      status: t.status === 'resolved' ? 'Resolved' : t.status === 'rejected' ? 'Rejected' : 'Pending',
      date: t.created_at ? t.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
      created_at: t.created_at,
    }));

    res.status(201).json({
      success: true,
      ticket: newTicketItem,
      tickets: mappedList.length > 0 ? mappedList : updatedUserTickets,
    });
  } catch (error) {
    console.error('Error creating support ticket:', error);
    res.status(500).json({ success: false, error: 'Failed to create support ticket.' });
  }
});

// GET /api/user/addresses - Returns customer's real delivery addresses
userRouter.get('/addresses', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    let addresses = Array.isArray(user?.addresses) ? user!.addresses : [];
    // If user has a default address in profile but no address book list, provide primary address
    if (addresses.length === 0 && user?.address) {
      addresses = [
        {
          id: 'primary_addr',
          label: 'Home Address',
          name: user.name || 'Customer',
          phone: user.phone || '',
          district: 'Dhaka',
          thana: 'Uttara',
          text: user.address,
          created_at: new Date().toISOString(),
        },
      ];
    }
    res.json({ success: true, addresses });
  } catch (error) {
    console.error('Error fetching addresses:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch addresses.' });
  }
});

// POST /api/user/addresses - Adds a new delivery address
userRouter.post('/addresses', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { label, name, phone, district, thana, text, street_address } = req.body;
    const addressText = String(text || street_address || '').trim();
    if (!addressText) {
      res.status(400).json({ success: false, error: 'Full street address is required.' });
      return;
    }

    const cleanPhone = String(phone || user.phone || '').trim().replace(/[\s-]/g, '');
    const cleanName = String(name || user.name || 'Customer').trim();
    const cleanDistrict = String(district || 'Dhaka').trim();
    const cleanThana = String(thana || '').trim();
    const cleanLabel = label ? (label.endsWith('Address') ? label : `${label} Address`) : 'Home Address';

    const newAddr = {
      id: `addr_${Date.now()}`,
      label: cleanLabel,
      name: cleanName,
      phone: cleanPhone,
      district: cleanDistrict,
      thana: cleanThana,
      text: addressText,
      street_address: addressText,
      created_at: new Date().toISOString(),
    };

    const updated = await db.changeUserList(user.id, 'addresses', (current) => [...current, newAddr]);
    res.json({ success: true, address: newAddr, addresses: updated });
  } catch (error) {
    console.error('Error saving address:', error);
    res.status(500).json({ success: false, error: 'Failed to save address.' });
  }
});

// DELETE /api/user/addresses/:id - Removes a delivery address
userRouter.delete('/addresses/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { id } = req.params;
    const updated = await db.changeUserList(user.id, 'addresses', (current) => current.filter((a) => a.id !== id));
    res.json({ success: true, addresses: updated });
  } catch (error) {
    console.error('Error deleting address:', error);
    res.status(500).json({ success: false, error: 'Failed to delete address.' });
  }
});

// GET /api/user/payment-methods - Returns customer's real payment methods
userRouter.get('/payment-methods', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    res.json({
      success: true,
      paymentMethods: Array.isArray(user?.payment_methods) ? user!.payment_methods : [],
    });
  } catch (error) {
    console.error('Error fetching payment methods:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch payment methods.' });
  }
});

// POST /api/user/payment-methods - Adds a new payment method
userRouter.post('/payment-methods', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { type, number } = req.body;
    if (!number || !String(number).trim()) {
      res.status(400).json({ success: false, error: 'Account/Card number is required.' });
      return;
    }
    const newMethod = {
      id: `pm_${Date.now()}`,
      type: type || 'bKash',
      number: String(number).trim(),
      logo: type || 'bKash',
    };
    const updated = await db.changeUserList(user.id, 'payment_methods', (current) => [...current, newMethod]);
    res.json({ success: true, paymentMethod: newMethod, paymentMethods: updated });
  } catch (error) {
    console.error('Error saving payment method:', error);
    res.status(500).json({ success: false, error: 'Failed to save payment method.' });
  }
});

// DELETE /api/user/payment-methods/:id - Removes a payment method
userRouter.delete('/payment-methods/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { id } = req.params;
    const updated = await db.changeUserList(user.id, 'payment_methods', (current) => current.filter((pm) => pm.id !== id));
    res.json({ success: true, paymentMethods: updated });
  } catch (error) {
    console.error('Error deleting payment method:', error);
    res.status(500).json({ success: false, error: 'Failed to delete payment method.' });
  }
});

// GET /api/user/following - Returns followed sellers
userRouter.get('/following', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    res.json({
      success: true,
      following: Array.isArray(user?.following_sellers) ? user!.following_sellers : [],
    });
  } catch (error) {
    console.error('Error fetching followed sellers:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch followed sellers.' });
  }
});

// POST /api/user/following - Mutual-free 4-way follow (Seller↔Seller, Seller→Customer, Customer→Seller, Customer→Customer)
userRouter.post('/following', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }

    const rawTargetId = String(req.body?.sellerId || req.body?.targetId || req.body?.id || '').trim();
    if (!rawTargetId) {
      res.status(400).json({ success: false, error: 'Target user or seller ID is required.' });
      return;
    }

    const target = await db.findUserById(rawTargetId) || db.getAllUsers().find((u) => u.shop_id === rawTargetId || u.customer_id === rawTargetId);
    if (!target || target.is_banned) {
      res.status(404).json({ success: false, error: 'Account not found.' });
      return;
    }
    if (target.id === user.id) {
      res.status(400).json({ success: false, error: 'You cannot follow your own profile.' });
      return;
    }

    const existing = Array.isArray(user.following_sellers) ? [...user.following_sellers] : [];
    const isTarget = (s: any) => {
      const entryId = typeof s === 'string' ? s : String(s?.id || s?.seller_id || '');
      return entryId === target.id || Boolean(target.shop_id && entryId === target.shop_id);
    };
    const alreadyFollowing = existing.some(isTarget);

    await syncUserFollowRecord(user.id, target.id, 'follow');
    invalidateFeedRankingCache(user.id);

    if (alreadyFollowing) {
      res.json({ success: true, following: existing });
      return;
    }

    const newEntry = {
      id: target.id,
      name: target.role === 'seller' ? (target.store_name || target.name) : target.name,
      store_name: target.store_name || '',
      avatar: target.avatar || '',
      role: target.business_type || target.role,
      shop_id: target.shop_id || '',
      customer_id: target.customer_id || '',
      followed_at: new Date().toISOString(),
    };
    const updated = await db.changeUserList(user.id, 'following_sellers', (current) =>
      current.some(isTarget) ? current : [newEntry, ...current]
    );

    await recordUserInterestSignal(user.id, 'seller', `seller:${target.id}`, 2.5);
    if (target.business_type) {
      await recordUserInterestSignal(user.id, 'topic', target.business_type, 1.4);
    }

    const actorDisplay = user.role === 'seller' ? user.store_name || user.name : user.name;
    await createFeedNotification({
      userId: target.id,
      actorId: user.id,
      actorName: actorDisplay,
      actorAvatar: user.avatar || null,
      eventType: 'follow',
      title: 'New Follower',
      body: `${actorDisplay} started following your Market Feed updates.`,
      targetType: 'profile',
      targetId: user.id,
      targetUrl: `/profile/${encodeURIComponent(user.id)}`,
      idempotencyKey: `follow:${user.id}:${target.id}`,
    });

    res.json({ success: true, following: updated });
  } catch (error) {
    console.error('Error following user:', error);
    res.status(500).json({ success: false, error: 'Failed to follow account.' });
  }
});

// DELETE /api/user/following/:id - Unfollows a seller or customer
userRouter.delete('/following/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { id } = req.params;
    const target = await db.findUserById(id) || db.getAllUsers().find((u) => u.shop_id === id || u.customer_id === id);
    const updated = await db.changeUserList(user.id, 'following_sellers', (current) =>
      current.filter((s) => {
        const entryId = typeof s === 'string' ? s : String(s?.id || s?.seller_id || '');
        if (entryId === String(id)) return false;
        if (target && (entryId === target.id || (target.shop_id && entryId === target.shop_id))) return false;
        return true;
      })
    );
    await syncUserFollowRecord(user.id, target?.id || String(id), 'unfollow');
    invalidateFeedRankingCache(user.id);
    res.json({ success: true, following: updated });
  } catch (error) {
    console.error('Error unfollowing user:', error);
    res.status(500).json({ success: false, error: 'Failed to unfollow user.' });
  }
});

// GET /api/user/reviews - Returns reviews submitted by the user
userRouter.get('/reviews', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    res.json({
      success: true,
      reviews: Array.isArray(user?.reviews) ? user!.reviews : [],
    });
  } catch (error) {
    console.error('Error fetching user reviews:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch reviews.' });
  }
});

// GET /api/user/reviews/eligibility/:productId - Checks if user can review a product
userRouter.get('/reviews/eligibility/:productId', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(401).json({ success: false, error: 'Authentication required.' });
      return;
    }

    // Strict Seller Account Permanent Block
    if (user.role === 'seller') {
      res.json({
        success: true,
        isEligible: false,
        hasReviewed: false,
        isSeller: true,
        eligibleOrderIds: [],
        message: 'Seller accounts are strictly prohibited from submitting reviews.',
      });
      return;
    }

    const { productId } = req.params;
    
    // Check if the user has ordered the product and the status is strictly 'delivered' or 'cancelled'
    const allOrders = db.getAllOrders();
    const userOrders = allOrders.filter(
      (o) =>
        o.buyer_id === user.id ||
        (user.customer_id && o.buyer_customer_id === user.customer_id) ||
        (user.phone && (o.buyer_phone === user.phone || o.sender_number === user.phone))
    );

    const eligibleOrders = userOrders.filter(
      (o) =>
        (o.status === 'delivered' || o.status === 'cancelled') &&
        o.items.some((item) => item.product_id === productId)
    );

    if (eligibleOrders.length === 0) {
      res.json({
        success: true,
        isEligible: false,
        hasReviewed: false,
        isSeller: false,
        eligibleOrderIds: [],
        message: 'No delivered or cancelled order found for this product.',
      });
      return;
    }

    // Check for an existing review submitted by this user for this product across eligible orders
    const allReviews = db.getAllReviews();
    const existingReview = allReviews.find(
      (r) =>
        r.product_id === productId &&
        (r.user_id === user.id || eligibleOrders.some((o) => o.id === r.order_id))
    );

    res.json({
      success: true,
      isEligible: true,
      hasReviewed: Boolean(existingReview),
      isSeller: false,
      existingReview: existingReview || null,
      eligibleOrderIds: eligibleOrders.map((o) => o.id),
      activeOrderId: existingReview?.order_id || eligibleOrders[0]?.id,
    });
  } catch (error) {
    console.error('Error checking review eligibility:', error);
    res.status(500).json({ success: false, error: 'Failed to check review eligibility.' });
  }
});

// POST /api/user/reviews - Submits or updates a verified review
userRouter.post('/reviews', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }

    // Strict Seller Account Permanent Block
    if (user.role === 'seller') {
      res.status(403).json({
        success: false,
        error: 'Sellers are strictly prohibited from submitting reviews or ratings.',
      });
      return;
    }

    const { order_id, product_id, rating, comment, image_urls } = req.body;

    if (!order_id || !product_id || !rating) {
      res.status(400).json({ success: false, error: 'Order ID, Product ID, and Rating are required.' });
      return;
    }

    const numRating = Number(rating);
    if (isNaN(numRating) || numRating < 1 || numRating > 5) {
      res.status(400).json({ success: false, error: 'Rating must be a number between 1 and 5.' });
      return;
    }

    // 1. Strict Eligibility Validation
    const allOrders = db.getAllOrders();
    const order = allOrders.find(
      (o) =>
        o.id === order_id &&
        (o.buyer_id === user.id ||
          (user.customer_id && o.buyer_customer_id === user.customer_id) ||
          (user.phone && (o.buyer_phone === user.phone || o.sender_number === user.phone)))
    );
    
    if (!order) {
      res.status(404).json({ success: false, error: 'Order not found or does not belong to your account.' });
      return;
    }

    if (order.status !== 'delivered' && order.status !== 'cancelled') {
      res.status(400).json({ success: false, error: 'Reviews are only allowed for Delivered or Cancelled orders.' });
      return;
    }

    const hasItem = order.items.some((item) => item.product_id === product_id);
    if (!hasItem) {
      res.status(400).json({ success: false, error: 'Product not found in this order.' });
      return;
    }

    const orderItem = order.items.find((item) => item.product_id === product_id);
    const allProducts = db.getAllProducts();
    const product = allProducts.find((p) => p.id === product_id);
    const sellerId = orderItem?.seller_id || product?.seller_id || '';
    const productTitle = orderItem?.title || product?.title || 'Product';

    // 2. Check if a review already exists (Edit vs Create)
    const existingReview = db.findReview(order_id, product_id);
    if (existingReview) {
      existingReview.rating = numRating;
      existingReview.comment = comment ? String(comment).trim() : '';
      if (image_urls) {
        existingReview.image_urls = Array.isArray(image_urls) ? image_urls : [];
      }
      if (!existingReview.user_name) existingReview.user_name = user.name;
      if (!existingReview.product_title) existingReview.product_title = productTitle;
      if (!existingReview.seller_id) existingReview.seller_id = sellerId;
      existingReview.updated_at = new Date().toISOString();
      await db.saveReview(existingReview);
      if (sellerId) {
        await evaluateUserLevel(sellerId);
      }

      res.json({
        success: true,
        isEdit: true,
        review: existingReview,
        message: 'Review updated successfully.',
      });
      return;
    }

    // 3. Save New Review
    const newRev: Review = {
      id: `rev_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      user_id: user.id,
      user_name: user.name || 'Customer',
      product_id,
      product_title: productTitle,
      seller_id: sellerId,
      order_id,
      rating: numRating,
      comment: comment ? String(comment).trim() : undefined,
      image_urls: Array.isArray(image_urls) ? image_urls : [],
      status: 'published',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await db.saveReview(newRev);
    if (sellerId) {
      await evaluateUserLevel(sellerId);
    }

    res.json({
      success: true,
      isEdit: false,
      review: newRev,
      message: 'Review submitted successfully.',
    });
  } catch (error) {
    console.error('Error submitting review:', error);
    res.status(500).json({ success: false, error: 'Failed to submit review.' });
  }
});

// GET /api/user/groups - Returns followed groups/channels from database
userRouter.get('/groups', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    res.json({
      success: true,
      groups: Array.isArray(user?.joined_groups) ? user!.joined_groups : [],
    });
  } catch (error) {
    console.error('Error fetching user groups:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch groups.' });
  }
});

// POST /api/user/groups - Joins or creates a community group in database
userRouter.post('/groups', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { name, description, category, members, isNewGroup, icon, bg_color, image_url } = req.body;
    if (!name || !String(name).trim()) {
      res.status(400).json({ success: false, error: 'Group name is required.' });
      return;
    }
    const existing = Array.isArray(user.joined_groups) ? user.joined_groups : [];
    const cleanName = String(name).trim();

    if (existing.some((g: any) => g.name === cleanName)) {
      res.json({ success: true, message: 'Already joined this group.', groups: existing });
      return;
    }

    const newGroup = {
      id: `grp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: cleanName,
      description: description ? String(description).trim() : 'Community group for traders and shoppers.',
      category: category || 'General Discussion',
      members: Number(members) || 1,
      isCreator: Boolean(isNewGroup),
      created_by: user.id,
      created_by_name: user.name || 'Customer',
      icon: icon || 'Users',
      bg_color: bg_color || 'bg-teal-500',
      image_url: image_url ? String(image_url).trim() : undefined,
      created_at: new Date().toISOString(),
    };

    const updated = await db.changeUserList(user.id, 'joined_groups', (current) =>
      current.some((g) => g.name === cleanName) ? current : [...current, newGroup]
    );

    const syncedGroupId = await syncGroupMembershipRecord(user.id, newGroup, 'join');
    await recordUserInterestSignal(user.id, 'group', cleanName, 3.0);
    if (newGroup.category) {
      await recordUserInterestSignal(user.id, 'topic', String(newGroup.category), 2.0);
    }
    invalidateFeedRankingCache(user.id);

    if (syncedGroupId && !isNewGroup) {
      const grpRow = await database.prepare('SELECT created_by FROM feed_groups WHERE id = ?').get(syncedGroupId) as { created_by?: string } | undefined;
      if (grpRow?.created_by && grpRow.created_by !== user.id) {
        const actorDisplay = user.role === 'seller' ? user.store_name || user.name : user.name;
        await createFeedNotification({
          userId: grpRow.created_by,
          actorId: user.id,
          actorName: actorDisplay,
          actorAvatar: user.avatar || null,
          eventType: 'group_activity',
          title: 'New Member Joined Group',
          body: `${actorDisplay} joined "${cleanName}".`,
          targetType: 'group',
          targetId: syncedGroupId,
          targetUrl: `/market-feed#group-${encodeURIComponent(syncedGroupId)}`,
          groupId: syncedGroupId,
          idempotencyKey: `group_join:${syncedGroupId}:${user.id}`,
        });
      }
    }

    res.json({
      success: true,
      message: isNewGroup ? 'Community group created successfully!' : 'Joined group successfully!',
      group: { ...newGroup, id: syncedGroupId || newGroup.id },
      groups: updated,
    });
  } catch (error) {
    console.error('Error joining or creating group:', error);
    res.status(500).json({ success: false, error: 'Failed to save group.' });
  }
});

// DELETE /api/user/groups/:id - Leaves or permanently deletes a group
userRouter.delete('/groups/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const groupId = req.params.id;
    const isPermanent = req.query.permanent === 'true';
    const existing = Array.isArray(user.joined_groups) ? user.joined_groups : [];
    const targetGroup = existing.find((g: any) => String(g.id) === String(groupId) || g.name === groupId);

    // If permanent deletion is requested, verify the user is creator or admin
    if (isPermanent && targetGroup) {
      const isCreator = targetGroup.isCreator || targetGroup.created_by === user.id;
      const isAdmin = user.role === 'admin';
      if (!isCreator && !isAdmin) {
        res.status(403).json({ success: false, error: 'Only the group creator or admin can permanently delete this group.' });
        return;
      }
    }

    const updated = await db.changeUserList(user.id, 'joined_groups', (current) =>
      current.filter((g) => String(g.id) !== String(groupId) && g.name !== groupId)
    );

    await syncGroupMembershipRecord(
      user.id,
      { id: String(targetGroup?.id || groupId), name: String(targetGroup?.name || groupId) },
      isPermanent ? 'delete' : 'leave'
    );
    invalidateFeedRankingCache(user.id);

    // Also remove from all other users if deleted permanently
    if (isPermanent && targetGroup) {
      try {
        const allUsers = typeof (db as any).getAllUsers === 'function' ? (db as any).getAllUsers() : [];
        for (const u of allUsers) {
          if (u.id !== user.id && Array.isArray(u.joined_groups)) {
            const hasGroup = u.joined_groups.some((g: any) => String(g.id) === String(groupId) || g.name === targetGroup.name);
            if (hasGroup) {
              await db.changeUserList(u.id, 'joined_groups', (current) =>
                current.filter((g) => String(g.id) !== String(groupId) && g.name !== targetGroup.name)
              );
            }
          }
        }
      } catch (err) {
        console.error('Error syncing deleted group across users:', err);
      }
    }

    res.json({
      success: true,
      message: isPermanent ? 'Group deleted permanently.' : 'Left group successfully.',
      groups: updated,
    });
  } catch (error) {
    console.error('Error leaving or deleting group:', error);
    res.status(500).json({ success: false, error: 'Failed to process group action.' });
  }
});

// GET /api/user/posts - Returns posts authored by the user from database
userRouter.get('/posts', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    const rawPosts = Array.isArray(user?.posts)
      ? user!.posts.map((p: any) => ({
          ...p,
          status:
            String(p?.status || '').toLowerCase() === 'unpublished' || p?.is_hidden === true
              ? 'unpublished'
              : 'published',
          is_pinned: Boolean(p?.is_pinned),
        }))
      : [];
    const posts = await hydratePollStateForPosts(rawPosts, user?.id);
    res.json({
      success: true,
      posts,
    });
  } catch (error) {
    console.error('Error fetching posts:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch posts.' });
  }
});

// POST /api/user/posts - Publishes a new post in market feed in database (Published immediately; admin can hide anytime)
userRouter.post('/posts', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    if (user.is_banned) {
      res.status(403).json({
        success: false,
        error: user.ban_reason || 'Your account has been permanently banned.',
        code: 'ACCOUNT_BANNED',
      });
      return;
    }
    if (user.is_suspended) {
      res.status(403).json({
        success: false,
        error: user.suspension_reason
          ? `Your Market Feed access is suspended: ${user.suspension_reason}`
          : 'Your account is temporarily suspended from creating Market Feed posts and comments.',
        code: 'ACCOUNT_SUSPENDED',
      });
      return;
    }
    if (user.feed_restricted) {
      res.status(403).json({
        success: false,
        error: user.feed_restriction_reason
          ? `Your account is restricted from creating Market Feed posts and comments: ${user.feed_restriction_reason}`
          : 'Your account is restricted from creating Market Feed posts and comments.',
        code: 'FEED_RESTRICTED',
      });
      return;
    }
    const {
      group,
      tag,
      content,
      image_url,
      image_urls,
      video_url,
      article_title,
      status,
      poll,
      linked_product_id,
      product_segment,
      content_type,
    } = req.body;
    const linkContext = resolveAllowedLinkContextFromRequest(req);
    const cleanContent = String(content || '').trim();
    const cleanTitle = article_title ? String(article_title).trim() : '';
    const cleanGroup = typeof group === 'string' && group.trim() && group.trim() !== 'General Discussion'
      ? group.trim()
      : undefined;
    const cleanTag = typeof tag === 'string' && tag.trim()
      ? tag.trim()
      : cleanGroup || 'Community Feed';
    const normalizedStatus: 'published' | 'unpublished' =
      String(status || 'published').toLowerCase() === 'unpublished' ? 'unpublished' : 'published';

    // Validate optional poll payload (with preset durations or custom end date)
    let normalizedPoll:
      | {
          question: string;
          options: Array<{ id: string; text: string }>;
          allowMultiple: false;
          durationLabel?: string;
          startsAt?: string;
          endsAt?: string;
          isClosed: boolean;
        }
      | undefined;
    if (poll !== undefined && poll !== null) {
      const pollCheck = validateFeedPollInput(poll, linkContext);
      if (!pollCheck.valid) {
        res.status(400).json({
          success: false,
          error: pollCheck.error || POST_RESTRICTION_ERROR,
          code: 'CONTENT_POLICY_VIOLATION',
        });
        return;
      }
      normalizedPoll = {
        question: pollCheck.question,
        options: pollCheck.options,
        allowMultiple: false,
        durationLabel: pollCheck.durationLabel,
        startsAt: pollCheck.startsAt,
        endsAt: pollCheck.endsAt,
        isClosed: false,
      };
    }

    // Collect & validate attached images
    const rawImages: string[] = [];
    if (Array.isArray(image_urls)) {
      for (const item of image_urls) {
        if (typeof item === 'string' && item.trim()) {
          rawImages.push(item.trim());
        }
      }
    }
    if (typeof image_url === 'string' && image_url.trim()) {
      const single = image_url.trim();
      if (!rawImages.includes(single)) {
        rawImages.unshift(single);
      }
    }

    const cleanVideoUrl = typeof video_url === 'string' && video_url.trim() ? video_url.trim() : '';
    if (cleanVideoUrl) {
      // Allow strictly safe own-origin /uploads/ video paths; reject 3rd-party video links
      const isSafeLocalVideo =
        cleanVideoUrl.startsWith('/uploads/') && /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(cleanVideoUrl);
      if (!isSafeLocalVideo) {
        res.status(400).json({
          success: false,
          error: 'Only platform-hosted MP4/WebM video uploads or image uploads are permitted.',
        });
        return;
      }
    }

    const hasImages = rawImages.length > 0;
    const hasVideo = Boolean(cleanVideoUrl);
    if (!cleanContent && !hasImages && !hasVideo && !normalizedPoll) {
      res.status(400).json({
        success: false,
        error: 'Please enter some text, upload media, or create a poll.',
      });
      return;
    }

    for (const imgSrc of rawImages) {
      if (!isSafeFeedImageSrc(imgSrc)) {
        res.status(400).json({
          success: false,
          error: POST_RESTRICTION_ERROR,
        });
        return;
      }
    }

    if (cleanContent) {
      // Strict validation: Block phone numbers & external 3rd-party links in text
      const contentCheck = validateFeedPostText(cleanContent, linkContext);
      if (!contentCheck.valid) {
        res.status(400).json({
          success: false,
          error: contentCheck.error || POST_RESTRICTION_ERROR,
          code: 'CONTENT_POLICY_VIOLATION',
        });
        return;
      }
    }
    if (cleanTitle) {
      const titleCheck = validateFeedPostText(cleanTitle, linkContext);
      if (!titleCheck.valid) {
        res.status(400).json({
          success: false,
          error: titleCheck.error || POST_RESTRICTION_ERROR,
          code: 'CONTENT_POLICY_VIOLATION',
        });
        return;
      }
    }

    const resolvedContentType =
      typeof content_type === 'string' && content_type.trim()
        ? content_type.trim()
        : classifyFeedContentType({
            content: cleanContent,
            title: cleanTitle,
            tag: cleanTag,
            group: cleanGroup,
            linked_product_id: linked_product_id || null,
            product_segment: product_segment || null,
            author_role: user.role,
            author_business_type: user.business_type,
            has_images: hasImages,
            has_video: hasVideo,
            has_poll: Boolean(normalizedPoll),
          });

    const now = new Date().toISOString();
    const newPost = {
      id: String(Date.now()),
      group: cleanGroup,
      tag: cleanTag,
      content: cleanContent,
      content_type: resolvedContentType,
      linked_product_id: linked_product_id ? String(linked_product_id) : undefined,
      product_segment: product_segment ? String(product_segment) : undefined,
      author_id: user.id,
      author_name: user.role === 'seller' ? (user.store_name || user.name || 'Seller') : (user.name || 'Customer'),
      author_avatar: user.avatar || '',
      author_role: user.role,
      image_url: rawImages[0] || undefined,
      image_urls: rawImages.length > 0 ? rawImages : undefined,
      video_url: cleanVideoUrl || undefined,
      article_title: cleanTitle || undefined,
      poll: normalizedPoll,
      status: normalizedStatus,
      is_pinned: false,
      created_at: now,
      updated_at: now,
    };
    const updated = await db.changeUserList(user.id, 'posts', (current) => [newPost, ...current]);
    await upsertFeedPostRecord(newPost, user);
    await recordUserInterestSignal(user.id, 'tag', cleanTag, 1.2);
    invalidateFeedRankingCache();

    const [hydratedPost] = await hydratePollStateForPosts([newPost], user.id);
    res.json({ success: true, post: hydratedPost || newPost, posts: updated });
  } catch (error) {
    console.error('Error creating post:', error);
    res.status(500).json({ success: false, error: 'Failed to create post.' });
  }
});

/**
 * PUT /api/user/posts/:id
 * Updates an existing feed post authored by the user
 */
userRouter.put('/posts/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const postId = req.params.id;
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }

    const found = db.findPostById(postId);
    if (!found) {
      res.status(404).json({ success: false, error: 'Post not found.' });
      return;
    }

    if (found.user.id !== user.id && user.role !== 'admin') {
      res.status(403).json({ success: false, error: 'Forbidden: You can only edit your own posts.' });
      return;
    }

    const { content, image_url, image_urls, article_title, poll } = req.body;
    const linkContext = resolveAllowedLinkContextFromRequest(req);
    const cleanContent = String(content || '').trim();
    const cleanTitle = article_title ? String(article_title).trim() : '';

    const existingPosts = Array.isArray(found.user.posts) ? [...found.user.posts] : [];
    const currentPost = existingPosts[found.index];

    let normalizedPoll:
      | {
          question: string;
          options: Array<{ id: string; text: string }>;
          allowMultiple: false;
          durationLabel?: string;
          startsAt?: string;
          endsAt?: string;
          isClosed?: boolean;
        }
      | null
      | undefined;

    if (poll === null) {
      normalizedPoll = null;
    } else if (poll !== undefined) {
      const pollCheck = validateFeedPollInput(
        {
          ...poll,
          startsAt: poll.startsAt || currentPost?.poll?.startsAt,
          endsAt: poll.endsAt || (!poll.durationPreset && !poll.customEndDate ? currentPost?.poll?.endsAt : undefined),
          durationLabel: poll.durationLabel || currentPost?.poll?.durationLabel,
        },
        linkContext
      );
      if (!pollCheck.valid) {
        res.status(400).json({
          success: false,
          error: pollCheck.error || POST_RESTRICTION_ERROR,
          code: 'CONTENT_POLICY_VIOLATION',
        });
        return;
      }
      normalizedPoll = {
        question: pollCheck.question,
        options: pollCheck.options,
        allowMultiple: false,
        durationLabel: pollCheck.durationLabel,
        startsAt: pollCheck.startsAt,
        endsAt: pollCheck.endsAt,
        isClosed: Boolean(currentPost?.poll?.isClosed),
      };
    }

    const rawImages: string[] = [];
    if (Array.isArray(image_urls)) {
      for (const item of image_urls) {
        if (typeof item === 'string' && item.trim()) {
          rawImages.push(item.trim());
        }
      }
    }
    if (typeof image_url === 'string' && image_url.trim()) {
      const single = image_url.trim();
      if (!rawImages.includes(single)) {
        rawImages.unshift(single);
      }
    }

    const effectivePoll =
      normalizedPoll === null ? undefined : normalizedPoll || currentPost?.poll;

    const hasImages = rawImages.length > 0;
    const hasVideo = Boolean(currentPost?.video_url);
    if (!cleanContent && !hasImages && !hasVideo && !effectivePoll) {
      res.status(400).json({
        success: false,
        error: 'Please enter some text, upload an image, or create a poll.',
      });
      return;
    }

    for (const imgSrc of rawImages) {
      if (!isSafeFeedImageSrc(imgSrc)) {
        res.status(400).json({ success: false, error: POST_RESTRICTION_ERROR });
        return;
      }
    }

    if (cleanContent) {
      const contentCheck = validateFeedPostText(cleanContent, linkContext);
      if (!contentCheck.valid) {
        res.status(400).json({
          success: false,
          error: contentCheck.error || POST_RESTRICTION_ERROR,
          code: 'CONTENT_POLICY_VIOLATION',
        });
        return;
      }
    }
    if (cleanTitle) {
      const titleCheck = validateFeedPostText(cleanTitle, linkContext);
      if (!titleCheck.valid) {
        res.status(400).json({
          success: false,
          error: titleCheck.error || POST_RESTRICTION_ERROR,
          code: 'CONTENT_POLICY_VIOLATION',
        });
        return;
      }
    }

    const now = new Date().toISOString();
    const resolvedContentType = classifyFeedContentType({
      content: cleanContent,
      title: cleanTitle,
      tag: currentPost?.tag,
      group: currentPost?.group,
      linked_product_id: currentPost?.linked_product_id || null,
      product_segment: currentPost?.product_segment || null,
      author_role: found.user.role,
      author_business_type: found.user.business_type,
      has_images: hasImages,
      has_video: hasVideo,
      has_poll: Boolean(effectivePoll),
    });

    const updatedPost = {
      ...currentPost,
      content: cleanContent,
      content_type: resolvedContentType,
      article_title: cleanTitle || undefined,
      image_url: rawImages[0] || undefined,
      image_urls: rawImages.length > 0 ? rawImages : undefined,
      poll: effectivePoll,
      updated_at: now,
    };

    await db.changeUserList(found.user.id, 'posts', (current) =>
      current.map((post) => (String(post.id) === String(currentPost?.id) ? updatedPost : post))
    );
    await upsertFeedPostRecord({ ...updatedPost, author_id: found.user.id }, found.user);
    invalidateFeedRankingCache();

    const [hydratedUpdated] = await hydratePollStateForPosts(
      [
        {
          ...updatedPost,
          author_id: found.user.id,
          author_name: found.user.name,
          author_avatar: found.user.avatar || '',
          author_role: found.user.role,
        },
      ],
      user.id
    );

    res.json({
      success: true,
      post: hydratedUpdated,
    });
  } catch (error) {
    console.error('Error updating post:', error);
    res.status(500).json({ success: false, error: 'Failed to update post.' });
  }
});

/**
 * DELETE /api/user/posts/:id
 * Deletes a feed post authored by the user
 */
userRouter.delete('/posts/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const postId = req.params.id;
    const user = req.user ? await db.findUserById(req.user.id) : null;

    const found = db.findPostById(postId);
    if (!found) {
      res.status(404).json({ success: false, error: 'Post not found.' });
      return;
    }

    if (!user || (found.user.id !== user.id && user.role !== 'admin')) {
      res.status(403).json({ success: false, error: 'Forbidden: You can only delete your own posts.' });
      return;
    }

    const deleted = await db.deleteFeedPost(postId);
    await deleteFeedPostRecord(postId);
    invalidateFeedRankingCache();
    if (deleted) {
      res.json({ success: true, message: 'Post deleted successfully.' });
    } else {
      res.status(400).json({ success: false, error: 'Failed to delete post.' });
    }
  } catch (error) {
    console.error('Error deleting post:', error);
    res.status(500).json({ success: false, error: 'Failed to delete post.' });
  }
});

/**
 * POST /api/user/posts/:postId/react
 * Toggles like reaction on a Market Feed post with feed notification & cache invalidation
 */
userRouter.post('/posts/:postId/react', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const postId = String(req.params.postId || '').trim();
    const existing = await database
      .prepare('SELECT post_id FROM feed_reactions WHERE post_id = ? AND user_id = ?')
      .get(postId, user.id);

    let liked = false;
    if (existing) {
      await database.prepare('DELETE FROM feed_reactions WHERE post_id = ? AND user_id = ?').run(postId, user.id);
      liked = false;
    } else {
      await database
        .prepare('INSERT OR IGNORE INTO feed_reactions (post_id, user_id, reaction_type, created_at) VALUES (?, ?, ?, ?)')
        .run(postId, user.id, 'like', new Date().toISOString());
      liked = true;

      const found = db.findPostById(postId);
      await recordUserInterestSignal(user.id, 'interaction', 'like', 1.2);
      if (found?.post?.tag) await recordUserInterestSignal(user.id, 'tag', String(found.post.tag), 1.4);
      if (found?.user?.id) await recordUserInterestSignal(user.id, 'seller', `seller:${found.user.id}`, 1.1);

      if (found?.user && found.user.id !== user.id) {
        const actorDisplay = user.role === 'seller' ? user.store_name || user.name : user.name;
        const isGroupPost = Boolean(found.post.group && String(found.post.group).trim() !== 'General Discussion');
        await createFeedNotification({
          userId: found.user.id,
          actorId: user.id,
          actorName: actorDisplay,
          actorAvatar: user.avatar || null,
          eventType: isGroupPost ? 'group_post_interaction' : 'like',
          title: isGroupPost ? 'Reaction on Group Post' : 'New Like on Your Post',
          body: `${actorDisplay} liked your Market Feed post.`,
          targetType: 'post',
          targetId: postId,
          targetUrl: `/market-feed#post-${encodeURIComponent(postId)}`,
          postId,
          idempotencyKey: `like:${postId}:${user.id}`,
        });
      }
    }

    await updatePostEngagementCounters(postId);
    invalidateFeedRankingCache(user.id);
    const cntRow = await database.prepare('SELECT COUNT(*) as cnt FROM feed_reactions WHERE post_id = ?').get(postId) as { cnt?: number };
    res.json({ success: true, liked, likes_count: Number(cntRow?.cnt || 0) });
  } catch (error) {
    console.error('Error toggling post reaction:', error);
    res.status(500).json({ success: false, error: 'Failed to update reaction.' });
  }
});

/**
 * POST /api/user/posts/:postId/save
 * Toggles bookmark save state on a Market Feed post
 */
userRouter.post('/posts/:postId/save', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const postId = String(req.params.postId || '').trim();
    const existing = await database
      .prepare('SELECT post_id FROM feed_saves WHERE post_id = ? AND user_id = ?')
      .get(postId, user.id);

    let saved = false;
    if (existing) {
      await database.prepare('DELETE FROM feed_saves WHERE post_id = ? AND user_id = ?').run(postId, user.id);
      saved = false;
    } else {
      await database
        .prepare('INSERT OR IGNORE INTO feed_saves (post_id, user_id, created_at) VALUES (?, ?, ?)')
        .run(postId, user.id, new Date().toISOString());
      saved = true;
      const found = db.findPostById(postId);
      if (found?.post?.tag) await recordUserInterestSignal(user.id, 'tag', String(found.post.tag), 2.0);
      if (found?.user?.id) await recordUserInterestSignal(user.id, 'seller', `seller:${found.user.id}`, 1.6);
    }

    await updatePostEngagementCounters(postId);
    invalidateFeedRankingCache(user.id);
    res.json({ success: true, saved });
  } catch (error) {
    console.error('Error toggling saved post:', error);
    res.status(500).json({ success: false, error: 'Failed to save post.' });
  }
});

/**
 * POST /api/user/posts/:postId/share
 * Records post share telemetry and triggers feed notification
 */
userRouter.post('/posts/:postId/share', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const postId = String(req.params.postId || '').trim();
    const shareId = `fsh_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    await database
      .prepare('INSERT INTO feed_shares (id, post_id, user_id, created_at) VALUES (?, ?, ?, ?)')
      .run(shareId, postId, user.id, new Date().toISOString());

    await updatePostEngagementCounters(postId);
    invalidateFeedRankingCache(user.id);

    const found = db.findPostById(postId);
    if (found?.post?.tag) await recordUserInterestSignal(user.id, 'tag', String(found.post.tag), 1.8);
    if (found?.user && found.user.id !== user.id) {
      const actorDisplay = user.role === 'seller' ? user.store_name || user.name : user.name;
      const isGroupPost = Boolean(found.post.group && String(found.post.group).trim() !== 'General Discussion');
      await createFeedNotification({
        userId: found.user.id,
        actorId: user.id,
        actorName: actorDisplay,
        actorAvatar: user.avatar || null,
        eventType: isGroupPost ? 'group_post_interaction' : 'share',
        title: isGroupPost ? 'Group Post Shared' : 'Your Post Was Shared',
        body: `${actorDisplay} shared your Market Feed post.`,
        targetType: 'post',
        targetId: postId,
        targetUrl: `/market-feed#post-${encodeURIComponent(postId)}`,
        postId,
        idempotencyKey: `share:${postId}:${user.id}`,
      });
    }

    const cntRow = await database.prepare('SELECT COUNT(*) as cnt FROM feed_shares WHERE post_id = ?').get(postId) as { cnt?: number };
    res.json({ success: true, shares_count: Number(cntRow?.cnt || 0) });
  } catch (error) {
    console.error('Error recording share:', error);
    res.status(500).json({ success: false, error: 'Failed to record share.' });
  }
});

/**
 * POST /api/user/posts/:postId/hide
 * Hides a post permanently from this viewer's feed
 */
userRouter.post('/posts/:postId/hide', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const postId = String(req.params.postId || '').trim();
    await database
      .prepare('INSERT OR IGNORE INTO feed_hides (post_id, user_id, created_at) VALUES (?, ?, ?)')
      .run(postId, user.id, new Date().toISOString());
    invalidateFeedRankingCache(user.id);
    res.json({ success: true, hidden: true });
  } catch (error) {
    console.error('Error hiding post:', error);
    res.status(500).json({ success: false, error: 'Failed to hide post.' });
  }
});

/**
 * POST /api/user/posts/:postId/poll-vote
 * Casts or switches a single-choice vote on a Market Feed poll
 */
userRouter.post('/posts/:postId/poll-vote', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }

    const optionId = String(req.body?.optionId || req.body?.option_id || '').trim();
    const poll = await castPollVote({
      postId: req.params.postId,
      user,
      optionId,
    });

    res.json({
      success: true,
      poll,
    });
  } catch (error: any) {
    const statusCode = Number(error?.statusCode) || 500;
    res.status(statusCode).json({
      success: false,
      error: error?.message || 'Failed to record poll vote.',
      code: error?.code,
    });
  }
});

/**
 * POST /api/user/posts/:postId/comments
 * Persists a comment on a Market Feed post (blocks feed_restricted users, phone numbers & external links)
 */
userRouter.post('/posts/:postId/comments', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }

    const content = String(req.body?.content || '').trim();
    const linkContext = resolveAllowedLinkContextFromRequest(req);
    const comment = await marketFeedReportService.createComment({
      postId: req.params.postId,
      user,
      content,
      linkContext,
    });

    res.status(201).json({
      success: true,
      comment,
    });
  } catch (error: any) {
    const statusCode = Number(error?.statusCode) || (/required|empty|character/i.test(error?.message || '') ? 400 : 500);
    res.status(statusCode).json({
      success: false,
      error: error?.message || 'Failed to add comment.',
      code: error?.code,
    });
  }
});

/**
 * DELETE /api/user/posts/:postId/comments/:commentId
 * Deletes the authenticated user's own comment
 */
userRouter.delete('/posts/:postId/comments/:commentId', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }

    const deleted = await marketFeedReportService.deleteOwnComment(req.params.commentId, user);
    if (!deleted) {
      res.status(404).json({ success: false, error: 'Comment not found.' });
      return;
    }

    res.json({ success: true, message: 'Comment deleted successfully.' });
  } catch (error: any) {
    const statusCode = Number(error?.statusCode) || 500;
    res.status(statusCode).json({
      success: false,
      error: error?.message || 'Failed to delete comment.',
    });
  }
});

/**
 * POST /api/user/market-feed-reports
 * Submits a real-time Post or Comment report to the database & broadcasts via SSE to Admin Dashboard
 */
userRouter.post('/market-feed-reports', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'Reporter account not found.' });
      return;
    }

    const body = req.body || {};
    const reportType = body.report_type === 'comment' ? 'comment' : 'post';

    const report = await marketFeedReportService.submitReport({
      reporterUser: user,
      reportType,
      postId: String(body.post_id || ''),
      commentId: body.comment_id ? String(body.comment_id) : null,
      reason: String(body.reason || ''),
      details: body.details ? String(body.details) : '',
      targetSnapshot: {
        reported_user_id: body.reported_user_id ? String(body.reported_user_id) : undefined,
        reported_name: body.reported_name ? String(body.reported_name) : undefined,
        reported_phone: body.reported_phone ? String(body.reported_phone) : undefined,
        reported_email: body.reported_email ? String(body.reported_email) : undefined,
        content_title: body.content_title ? String(body.content_title) : undefined,
        content_snapshot: body.content_snapshot ? String(body.content_snapshot) : undefined,
        content_media: Array.isArray(body.content_media) ? body.content_media : undefined,
      },
    });

    res.status(201).json({
      success: true,
      report,
      message: 'Report submitted successfully. Admin will review this shortly.',
    });
  } catch (error: any) {
    const statusCode = Number(error?.statusCode) || 500;
    res.status(statusCode).json({
      success: false,
      error: error?.message || 'Failed to submit report.',
    });
  }
});

/**
 * GET /api/user/level-progress
 * Strictly private endpoint for the authenticated customer's own Level Progress Card.
 */
userRouter.get('/level-progress', async (req: Request, res: Response): Promise<void> => {
  try {
    const progress = await getCustomerLevelProgress(req.user!.id);
    if (!progress) {
      res.status(404).json({ success: false, error: 'Customer level progress is only available for buyer accounts.' });
      return;
    }
    res.json({ success: true, progress });
  } catch (error) {
    console.error('Error fetching customer level progress:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch customer level progress.' });
  }
});





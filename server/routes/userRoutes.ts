import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { db, User } from '../db';
import { authMiddleware } from '../middleware/security';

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
userRouter.get('/profile', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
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
userRouter.put('/profile', (req: Request, res: Response): void => {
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
      const existing = db.findUserByEmail(normalizedEmail);
      if (existing && existing.id !== userId) {
        res.status(409).json({
          error: 'This email address is already in use by another account.',
        });
        return;
      }
      updates.email = normalizedEmail;
    }

    if (phone !== undefined) updates.phone = String(phone).trim();
    if (avatar !== undefined) updates.avatar = String(avatar).trim();
    if (address !== undefined) updates.address = String(address).trim();
    if (bio !== undefined) updates.bio = String(bio).trim();

    if (cover_photo !== undefined) updates.cover_photo = String(cover_photo).trim();

    // Seller-specific profile fields
    if (req.user!.role === 'seller' || req.user!.role === 'admin') {
      if (store_name !== undefined) updates.store_name = String(store_name).trim();
      if (store_description !== undefined) updates.store_description = String(store_description).trim();
    }

    const updatedUser = db.updateUser(userId, updates);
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

    const user = db.findUserById(userId);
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
      const existing = db.findUserByEmail(normalizedEmail);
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

    const updatedUser = db.updateUser(userId, updates);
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

    // Match orders by buyer_id, or buyer phone/customer_id
    const userOrders = allOrders.filter(
      (o) =>
        o.buyer_id === user.id ||
        (user.customer_id && o.buyer_customer_id === user.customer_id) ||
        (user.phone && (o.buyer_phone === user.phone || o.sender_number === user.phone))
    );

    res.json({
      success: true,
      orders: userOrders,
    });
  } catch (error) {
    console.error('Error fetching user orders:', error);
    res.status(500).json({ error: 'Failed to fetch user orders.' });
  }
});

// GET /api/user/cart - Returns logged-in user's saved cart items
userRouter.get('/cart', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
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
userRouter.put('/cart', (req: Request, res: Response): void => {
  try {
    const userId = req.user!.id;
    const { cart } = req.body;
    if (!Array.isArray(cart)) {
      res.status(400).json({ error: 'Cart must be an array of items.' });
      return;
    }
    const updatedUser = db.updateUser(userId, { cart });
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
userRouter.get('/wishlist', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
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
userRouter.put('/wishlist', (req: Request, res: Response): void => {
  try {
    const userId = req.user!.id;
    const { wishlist } = req.body;
    if (!Array.isArray(wishlist)) {
      res.status(400).json({ error: 'Wishlist must be an array of product IDs.' });
      return;
    }
    const updatedUser = db.updateUser(userId, { wishlist });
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
userRouter.get('/notifications', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    res.json({
      success: true,
      notifications: Array.isArray(user?.notifications) ? user!.notifications : [],
    });
  } catch (error) {
    console.error('Error fetching user notifications:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch notifications.' });
  }
});

// PATCH /api/user/notifications/mark-read - Marks notifications read
userRouter.patch('/notifications/mark-read', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    if (user && Array.isArray(user.notifications)) {
      const { id } = req.body;
      const updated = user.notifications.map((n) => (!id || n.id === id ? { ...n, read: true } : n));
      db.updateUser(user.id, { notifications: updated });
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
userRouter.get('/support-tickets', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    res.json({
      success: true,
      tickets: Array.isArray(user?.tickets) ? user!.tickets : [],
    });
  } catch (error) {
    console.error('Error fetching support tickets:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch support tickets.' });
  }
});

// POST /api/user/support-tickets - Files a new support ticket in database
userRouter.post('/support-tickets', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { title, category, description } = req.body;
    if (!title || !String(title).trim()) {
      res.status(400).json({ success: false, error: 'Ticket title is required.' });
      return;
    }
    const newTicket = {
      id: `TKT-${Math.floor(100 + Math.random() * 900)}`,
      title: String(title).trim(),
      category: category || 'General',
      description: description || '',
      status: 'Open',
      date: new Date().toISOString().split('T')[0],
      created_at: new Date().toISOString(),
    };
    const existingTickets = Array.isArray(user.tickets) ? user.tickets : [];
    const updatedTickets = [newTicket, ...existingTickets];
    db.updateUser(user.id, { tickets: updatedTickets });
    res.json({ success: true, ticket: newTicket, tickets: updatedTickets });
  } catch (error) {
    console.error('Error creating support ticket:', error);
    res.status(500).json({ success: false, error: 'Failed to create support ticket.' });
  }
});

// GET /api/user/addresses - Returns customer's real delivery addresses
userRouter.get('/addresses', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    let addresses = Array.isArray(user?.addresses) ? user!.addresses : [];
    // If user has a default address in profile but no address book list, provide primary address
    if (addresses.length === 0 && user?.address) {
      addresses = [
        {
          id: 'primary_addr',
          label: 'Home Address',
          name: user.name || 'Customer',
          phone: user.phone || '',
          text: user.address,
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
userRouter.post('/addresses', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { label, text, phone } = req.body;
    if (!text || !String(text).trim()) {
      res.status(400).json({ success: false, error: 'Full street address is required.' });
      return;
    }
    const newAddr = {
      id: `addr_${Date.now()}`,
      label: label ? `${label} Address` : 'Home Address',
      name: user.name || 'Customer',
      phone: phone || user.phone || '',
      text: String(text).trim(),
    };
    const existing = Array.isArray(user.addresses) ? user.addresses : [];
    const updated = [...existing, newAddr];
    db.updateUser(user.id, { addresses: updated });
    res.json({ success: true, address: newAddr, addresses: updated });
  } catch (error) {
    console.error('Error saving address:', error);
    res.status(500).json({ success: false, error: 'Failed to save address.' });
  }
});

// DELETE /api/user/addresses/:id - Removes a delivery address
userRouter.delete('/addresses/:id', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { id } = req.params;
    const existing = Array.isArray(user.addresses) ? user.addresses : [];
    const updated = existing.filter((a: any) => a.id !== id);
    db.updateUser(user.id, { addresses: updated });
    res.json({ success: true, addresses: updated });
  } catch (error) {
    console.error('Error deleting address:', error);
    res.status(500).json({ success: false, error: 'Failed to delete address.' });
  }
});

// GET /api/user/payment-methods - Returns customer's real payment methods
userRouter.get('/payment-methods', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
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
userRouter.post('/payment-methods', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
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
    const existing = Array.isArray(user.payment_methods) ? user.payment_methods : [];
    const updated = [...existing, newMethod];
    db.updateUser(user.id, { payment_methods: updated });
    res.json({ success: true, paymentMethod: newMethod, paymentMethods: updated });
  } catch (error) {
    console.error('Error saving payment method:', error);
    res.status(500).json({ success: false, error: 'Failed to save payment method.' });
  }
});

// DELETE /api/user/payment-methods/:id - Removes a payment method
userRouter.delete('/payment-methods/:id', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { id } = req.params;
    const existing = Array.isArray(user.payment_methods) ? user.payment_methods : [];
    const updated = existing.filter((pm: any) => pm.id !== id);
    db.updateUser(user.id, { payment_methods: updated });
    res.json({ success: true, paymentMethods: updated });
  } catch (error) {
    console.error('Error deleting payment method:', error);
    res.status(500).json({ success: false, error: 'Failed to delete payment method.' });
  }
});

// GET /api/user/following - Returns followed sellers
userRouter.get('/following', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    res.json({
      success: true,
      following: Array.isArray(user?.following_sellers) ? user!.following_sellers : [],
    });
  } catch (error) {
    console.error('Error fetching followed sellers:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch followed sellers.' });
  }
});

// DELETE /api/user/following/:id - Unfollows a seller
userRouter.delete('/following/:id', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { id } = req.params;
    const existing = Array.isArray(user.following_sellers) ? user.following_sellers : [];
    const updated = existing.filter((s: any) => String(s.id) !== String(id));
    db.updateUser(user.id, { following_sellers: updated });
    res.json({ success: true, following: updated });
  } catch (error) {
    console.error('Error unfollowing seller:', error);
    res.status(500).json({ success: false, error: 'Failed to unfollow seller.' });
  }
});

// GET /api/user/reviews - Returns reviews submitted by the user
userRouter.get('/reviews', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    res.json({
      success: true,
      reviews: Array.isArray(user?.reviews) ? user!.reviews : [],
    });
  } catch (error) {
    console.error('Error fetching user reviews:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch reviews.' });
  }
});

// POST /api/user/reviews - Submits a review
userRouter.post('/reviews', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { productName, rating, comment } = req.body;
    if (!comment || !String(comment).trim()) {
      res.status(400).json({ success: false, error: 'Review comment is required.' });
      return;
    }
    const newRev = {
      id: `rev_${Date.now()}`,
      productName: productName || 'Marketplace Item',
      rating: Number(rating) || 5,
      comment: String(comment).trim(),
      created_at: new Date().toISOString(),
    };
    const existing = Array.isArray(user.reviews) ? user.reviews : [];
    const updated = [newRev, ...existing];
    db.updateUser(user.id, { reviews: updated });
    res.json({ success: true, review: newRev, reviews: updated });
  } catch (error) {
    console.error('Error submitting review:', error);
    res.status(500).json({ success: false, error: 'Failed to submit review.' });
  }
});

// GET /api/user/groups - Returns followed groups/channels from database
userRouter.get('/groups', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    res.json({
      success: true,
      groups: Array.isArray(user?.joined_groups) ? user!.joined_groups : [],
    });
  } catch (error) {
    console.error('Error fetching user groups:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch groups.' });
  }
});

// POST /api/user/groups - Joins/follows a market channel in database
userRouter.post('/groups', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { name, members } = req.body;
    if (!name || !String(name).trim()) {
      res.status(400).json({ success: false, error: 'Channel name is required.' });
      return;
    }
    const existing = Array.isArray(user.joined_groups) ? user.joined_groups : [];
    if (existing.some((g: any) => g.name === name)) {
      res.json({ success: true, groups: existing });
      return;
    }
    const newGroup = {
      id: Date.now(),
      name: String(name).trim(),
      members: Number(members) || 1,
    };
    const updated = [...existing, newGroup];
    db.updateUser(user.id, { joined_groups: updated });
    res.json({ success: true, group: newGroup, groups: updated });
  } catch (error) {
    console.error('Error following channel:', error);
    res.status(500).json({ success: false, error: 'Failed to follow channel.' });
  }
});

// GET /api/user/posts - Returns posts authored by the user from database
userRouter.get('/posts', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    res.json({
      success: true,
      posts: Array.isArray(user?.posts) ? user!.posts : [],
    });
  } catch (error) {
    console.error('Error fetching posts:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch posts.' });
  }
});

// POST /api/user/posts - Publishes a new post in market feed in database
userRouter.post('/posts', (req: Request, res: Response): void => {
  try {
    const user = db.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    const { group, content } = req.body;
    if (!content || !String(content).trim()) {
      res.status(400).json({ success: false, error: 'Post content is required.' });
      return;
    }
    const newPost = {
      id: Date.now(),
      group: group || 'General Discussion',
      content: String(content).trim(),
      author_name: user.name || 'Customer',
      created_at: new Date().toISOString(),
    };
    const existing = Array.isArray(user.posts) ? user.posts : [];
    const updated = [newPost, ...existing];
    db.updateUser(user.id, { posts: updated });
    res.json({ success: true, post: newPost, posts: updated });
  } catch (error) {
    console.error('Error creating post:', error);
    res.status(500).json({ success: false, error: 'Failed to create post.' });
  }
});




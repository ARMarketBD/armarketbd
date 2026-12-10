import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { db } from '../app/Repositories/db';
import { authMiddleware, requirePermission, requireRole } from '../app/Http/Middleware/security';
import multer from 'multer';
import {
  ensureScopeDir,
  prepareUploadedImage,
  persistPreparedUpload,
  ImageValidationError,
  ALLOWED_IMAGE_MIME_TYPES,
} from '../app/Services/imageOptimizationService';
import { parsePaginationQuery, paginateArray } from '../app/Support/pagination';

const ticketsUploadDir = ensureScopeDir('tickets');
const upload = multer({ storage: multer.memoryStorage() });

export const ticketRouter = Router();

// Endpoint for users to submit tickets
ticketRouter.post('/', authMiddleware, upload.single('attachment'), async (req: Request, res: Response): Promise<void> => {
  try {
    const rawTitle = req.body.title !== undefined ? req.body.title : req.body.subject;
    const finalTitle = String(rawTitle || '').trim();
    if (!finalTitle) {
      res.status(400).json({ success: false, error: 'Ticket title is required.' });
      return;
    }

    const rawMessage = req.body.message !== undefined ? req.body.message : req.body.description;
    const finalMessage = String(rawMessage || '').trim();
    const category = req.body.category || 'General Inquiry & Support';
    let attachment_url: string | undefined = req.body.attachment_url || undefined;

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
          attachment_url = persisted.hostedUrl;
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
        attachment_url = `/uploads/tickets/${safeName}`;
      }
    }

    const user = req.user;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const ticket = db.createTicket({
      user_id: user.id,
      user_name: user.name,
      user_email: user.email,
      subject: finalTitle,
      title: finalTitle,
      category,
      message: finalMessage,
      attachment_url,
    });

    db.notifyAdmins(
      'New Support Ticket',
      `New support ticket (${ticket.id}) submitted by ${user.name}: "${finalTitle}"`,
      'alert',
      'support-tickets'
    );

    // Also sync to user object if user exists
    const userObj = db.findUserById(user.id);
    if (userObj) {
      const existing = Array.isArray(userObj.tickets) ? userObj.tickets : [];
      const userItem = {
        id: ticket.id,
        title: ticket.subject,
        subject: ticket.subject,
        category: ticket.category || category,
        description: ticket.message,
        message: ticket.message,
        attachment_url: ticket.attachment_url,
        status: ticket.status === 'resolved' ? 'Resolved' : 'Pending',
        date: ticket.created_at.split('T')[0],
        created_at: ticket.created_at,
      };
      db.updateUser(user.id, { tickets: [userItem, ...existing.filter((t: any) => t.id !== ticket.id)] });
    }

    res.status(201).json({ success: true, ticket });
  } catch (error) {
    console.error('Error creating ticket:', error);
    res.status(500).json({ error: 'Failed to create ticket.' });
  }
});

// Admin routes
ticketRouter.use(authMiddleware, requireRole('admin'));

ticketRouter.get('/admin/all', requirePermission('support-tickets', 'view'), (req: Request, res: Response): void => {
  try {
    const tickets = db.getAllTickets();
    const pq = parsePaginationQuery(req);
    if (pq.isPaginated) {
      const { items, pagination } = paginateArray(tickets, pq);
      res.json({ success: true, tickets: items, pagination });
      return;
    }
    res.json({ success: true, tickets });
  } catch (error) {
    console.error('Error fetching tickets:', error);
    res.status(500).json({ error: 'Failed to fetch tickets.' });
  }
});

ticketRouter.patch('/admin/:id/status', requirePermission('support-tickets', 'edit'), (req: Request, res: Response): void => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const normalizedStatus = String(status || 'pending').toLowerCase();
    const updated = db.updateTicketStatus(id, normalizedStatus);
    if (!updated) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    // Update user tickets array and dispatch real event notification to customer in strict English
    if (updated.user_id) {
      const user = db.findUserById(updated.user_id);
      if (user && Array.isArray(user.tickets)) {
        const mapped = user.tickets.map((t: any) =>
          t.id === id ? { ...t, status: normalizedStatus === 'resolved' ? 'Resolved' : normalizedStatus === 'rejected' ? 'Rejected' : 'Pending' } : t
        );
        db.updateUser(user.id, { tickets: mapped });
      }

      let notifMsg = '';
      let notifTitle = '';
      let notifType: 'success' | 'error' | 'info' | 'warning' = 'info';

      if (normalizedStatus === 'resolved') {
        notifMsg = `Your support ticket (ID: ${id}) has been marked as Resolved by Admin.`;
        notifTitle = 'Support Ticket Resolved';
        notifType = 'success';
      } else if (normalizedStatus === 'rejected') {
        notifMsg = `Your support ticket (ID: ${id}) has been Rejected by Admin.`;
        notifTitle = 'Support Ticket Rejected';
        notifType = 'error';
      } else {
        notifMsg = `Your support ticket (ID: ${id}) status has been updated to: ${normalizedStatus.toUpperCase()}.`;
        notifTitle = 'Support Ticket Updated';
        notifType = 'info';
      }

      db.addUserNotification(updated.user_id, notifMsg, notifType, notifTitle);
    }
    res.json({ success: true, ticket: updated });
  } catch (error) {
    console.error('Error updating ticket status:', error);
    res.status(500).json({ error: 'Failed to update ticket status.' });
  }
});

ticketRouter.delete('/admin/:id', requirePermission('support-tickets', 'delete'), (req: Request, res: Response): void => {
  try {
    const { id } = req.params;
    const success = db.deleteTicket(id);
    if (!success) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting ticket:', error);
    res.status(500).json({ error: 'Failed to delete ticket.' });
  }
});

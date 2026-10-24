import { Router, Request, Response } from 'express';
import { db } from '../db';
import { authMiddleware, requireRole } from '../middleware/security';
import multer from 'multer';

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});
const upload = multer({ storage });

export const ticketRouter = Router();

// Endpoint for users to submit tickets
ticketRouter.post('/', authMiddleware, upload.single('attachment'), (req: Request, res: Response): void => {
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
    const attachment_url = req.file ? `/uploads/${req.file.filename}` : (req.body.attachment_url || undefined);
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

ticketRouter.get('/admin/all', (_req: Request, res: Response): void => {
  try {
    const tickets = db.getAllTickets();
    res.json({ success: true, tickets });
  } catch (error) {
    console.error('Error fetching tickets:', error);
    res.status(500).json({ error: 'Failed to fetch tickets.' });
  }
});

ticketRouter.patch('/admin/:id/status', (req: Request, res: Response): void => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const updated = db.updateTicketStatus(id, status);
    if (!updated) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    // Update user tickets array if present
    if (updated.user_id) {
      const user = db.findUserById(updated.user_id);
      if (user && Array.isArray(user.tickets)) {
        const mapped = user.tickets.map((t: any) =>
          t.id === id ? { ...t, status: status === 'resolved' ? 'Resolved' : 'Pending' } : t
        );
        db.updateUser(user.id, { tickets: mapped });
      }
    }
    res.json({ success: true, ticket: updated });
  } catch (error) {
    console.error('Error updating ticket status:', error);
    res.status(500).json({ error: 'Failed to update ticket status.' });
  }
});

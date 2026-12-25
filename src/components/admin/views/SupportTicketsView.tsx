import React, { useState, useEffect } from 'react';
import { RefreshCw, CheckCircle, Clock, XCircle, Trash2, ShieldAlert, AlertTriangle, ChevronDown } from 'lucide-react';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { cn } from '../../../lib/utils';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

export const SupportTicketsView: React.FC = () => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'support-tickets', 'edit') || hasModuleActionPermission(user, 'support-tickets', 'reply');
  const canDelete = hasModuleActionPermission(user, 'support-tickets', 'delete');
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCategoryOrStatus, setFilterCategoryOrStatus] = useState<string>('all');
  const [ticketToDelete, setTicketToDelete] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeDropdownId, setActiveDropdownId] = useState<string | null>(null);
  const [dropdownPosition, setDropdownPosition] = useState<{
    top?: number;
    bottom?: number;
    right: number;
    openUpward: boolean;
  } | null>(null);

  const handleToggleDropdown = (e: React.MouseEvent<HTMLButtonElement>, ticketId: string) => {
    e.stopPropagation();
    if (activeDropdownId === ticketId) {
      setActiveDropdownId(null);
      setDropdownPosition(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const menuHeight = 150; // estimated dropdown menu height
    const openUpward = spaceBelow < menuHeight && rect.top > menuHeight;

    setDropdownPosition({
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
      right: Math.max(16, window.innerWidth - rect.right),
      openUpward,
    });
    setActiveDropdownId(ticketId);
  };

  useEffect(() => {
    const handleScrollOrResize = () => {
      if (activeDropdownId) {
        setActiveDropdownId(null);
        setDropdownPosition(null);
      }
    };
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [activeDropdownId]);

  const fetchTickets = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/tickets/admin/all');
      const data = await response.json();
      if (data.success) {
        setTickets(data.tickets);
      }
    } catch (err) {
      console.error('Error fetching tickets:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, []);

  const updateStatus = async (id: string, status: string) => {
    try {
      await fetch(`/api/tickets/admin/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      fetchTickets();
    } catch (err) {
      console.error('Error updating ticket:', err);
    }
  };

  const handleDeleteTicket = async () => {
    if (!ticketToDelete) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/tickets/admin/${ticketToDelete.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        setTickets(tickets.filter(t => t.id !== ticketToDelete.id));
        setTicketToDelete(null);
      } else {
        alert(data.error || 'Failed to delete ticket.');
      }
    } catch (err) {
      console.error('Error deleting ticket:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  const totalTickets = tickets.length;
  const pendingTickets = tickets.filter(t => {
    const s = (t.status || 'pending').toLowerCase();
    return s !== 'resolved' && s !== 'rejected';
  }).length;
  const resolvedTickets = tickets.filter(t => (t.status || '').toLowerCase() === 'resolved').length;
  const rejectedTickets = tickets.filter(t => (t.status || '').toLowerCase() === 'rejected').length;
  const accountLogisticsCount = tickets.filter(t => {
    const c = (t.category || '').toLowerCase();
    return c.includes('account') || c.includes('logistics') || c.includes('delivery');
  }).length;

  const filteredTickets = tickets.filter(t => {
    const s = (t.status || 'pending').toLowerCase();
    if (filterCategoryOrStatus === 'pending') {
      return s !== 'resolved' && s !== 'rejected';
    }
    if (filterCategoryOrStatus === 'resolved') {
      return s === 'resolved';
    }
    if (filterCategoryOrStatus === 'rejected') {
      return s === 'rejected';
    }
    if (filterCategoryOrStatus === 'account-logistics') {
      const c = (t.category || '').toLowerCase();
      return c.includes('account') || c.includes('logistics') || c.includes('delivery');
    }
    return true;
  });

  const ticketPagination = usePagination({
    totalItems: filteredTickets.length,
    resetKey: [filterCategoryOrStatus],
  });
  const paginatedTickets = ticketPagination.paginateItems(filteredTickets);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Support Tickets</h2>
          <p className="text-xs text-muted-foreground mt-1">Real-time customer inquiries, logistics disputes, and support tickets</p>
        </div>
        <div className="flex items-center gap-2">
          {filterCategoryOrStatus !== 'all' && (
            <Button
              onClick={() => setFilterCategoryOrStatus('all')}
              variant="secondary"
            >
              Clear Filter
            </Button>
          )}
          <Button
            onClick={fetchTickets}
            variant="secondary"
          >
            <RefreshCw data-icon="inline-start" />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Summary Metric Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Tickets */}
        <div
          onClick={() => setFilterCategoryOrStatus('all')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer bg-card ${
            filterCategoryOrStatus === 'all'
              ? 'border-primary ring-2 ring-ring/20 shadow-md'
              : 'border-border hover:border-border shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Total Tickets</p>
              <h3 className="text-2xl font-extrabold text-foreground mt-1">{totalTickets}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
              <RefreshCw className="w-5 h-5" />
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground mt-2 flex items-center gap-1">
            <span className="font-bold text-primary">All inquiries</span> in system
          </p>
        </div>

        {/* Pending Tickets */}
        <div
          onClick={() => setFilterCategoryOrStatus('pending')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer bg-card ${
            filterCategoryOrStatus === 'pending'
              ? 'border-warning ring-2 ring-warning/20 shadow-md'
              : 'border-border hover:border-border shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-warning uppercase tracking-wider">Pending Tickets</p>
              <h3 className="text-2xl font-extrabold text-foreground mt-1">{pendingTickets}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-warning/8 text-warning flex items-center justify-center font-bold">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground mt-2 flex items-center gap-1">
            <span className="font-bold text-warning">Awaiting resolution</span>
          </p>
        </div>

        {/* Resolved Tickets */}
        <div
          onClick={() => setFilterCategoryOrStatus('resolved')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer bg-card ${
            filterCategoryOrStatus === 'resolved'
              ? 'border-success ring-2 ring-success/20 shadow-md'
              : 'border-border hover:border-border shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-success uppercase tracking-wider">Resolved Tickets</p>
              <h3 className="text-2xl font-extrabold text-foreground mt-1">{resolvedTickets}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-success/8 text-success flex items-center justify-center font-bold">
              <CheckCircle className="w-5 h-5" />
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground mt-2 flex items-center gap-1">
            <span className="font-bold text-success">Successfully closed</span>
          </p>
        </div>

        {/* Rejected Tickets */}
        <div
          onClick={() => setFilterCategoryOrStatus('rejected')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer bg-card ${
            filterCategoryOrStatus === 'rejected'
              ? 'border-destructive ring-2 ring-destructive/20 shadow-md'
              : 'border-border hover:border-border shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-destructive uppercase tracking-wider">Rejected Tickets</p>
              <h3 className="text-2xl font-extrabold text-foreground mt-1">{rejectedTickets}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-destructive/8 text-destructive flex items-center justify-center font-bold">
              <XCircle className="w-5 h-5" />
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground mt-2 flex items-center gap-1">
            <span className="font-bold text-destructive">Rejected inquiries</span>
          </p>
        </div>

        {/* Account & Logistics Issues */}
        <div
          onClick={() => setFilterCategoryOrStatus('account-logistics')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer bg-card ${
            filterCategoryOrStatus === 'account-logistics'
              ? 'border-primary ring-2 ring-ring/20 shadow-md'
              : 'border-border hover:border-border shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-primary uppercase tracking-wider">Account & Logistics</p>
              <h3 className="text-2xl font-extrabold text-foreground mt-1">{accountLogisticsCount}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-primary/8 text-primary flex items-center justify-center font-bold">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground mt-2 flex items-center gap-1">
            <span className="font-bold text-primary">Delivery & account</span> issues
          </p>
        </div>
      </div>

      {loading ? (
        <div className="text-center p-12 text-muted-foreground text-sm">Loading tickets from database...</div>
      ) : filteredTickets.length === 0 ? (
        <div className="text-center p-12 bg-card rounded-2xl border border-border text-muted-foreground text-sm">
          No support tickets match the selected filter.
        </div>
      ) : (
        <div className="bg-card rounded-2xl shadow-sm border border-border">
          <div className="overflow-x-auto overflow-y-visible">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Category & Subject</TableHead>
                  <TableHead>Message</TableHead>
                  <TableHead>Attachment</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedTickets.map((t) => {
                  const status = (t.status || 'pending').toLowerCase();
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="align-top whitespace-normal">
                        <div className="font-bold text-foreground">{t.user_name || 'Customer'}</div>
                        <div className="text-muted-foreground text-[11px]">{t.user_email}</div>
                        <div className="text-[10px] text-muted-foreground font-mono mt-0.5">ID: {t.id}</div>
                      </TableCell>
                      <TableCell className="align-top max-w-xs whitespace-normal">
                        {t.category && (
                          <span className="inline-block px-2 py-0.5 rounded-md bg-primary/8 text-primary font-semibold text-[10px] mb-1">
                            {t.category}
                          </span>
                        )}
                        <div className="font-semibold text-foreground">{t.subject || t.title}</div>
                      </TableCell>
                      <TableCell className="align-top max-w-xs text-muted-foreground whitespace-normal">
                        <div className="line-clamp-3 whitespace-pre-wrap">{t.message || 'No description provided'}</div>
                      </TableCell>
                      <TableCell className="align-top whitespace-nowrap">
                        {t.attachment_url?.trim() ? (
                          <a
                            href={t.attachment_url.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/8 text-primary hover:bg-primary/14 font-bold text-[11px] transition-colors"
                          >
                            <img
                              src={t.attachment_url.trim()}
                              alt="Screenshot"
                              className="w-6 h-6 object-cover rounded border border-primary/30"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                            <span>View Image</span>
                          </a>
                        ) : (
                          <span className="text-muted-foreground text-[11px]">None</span>
                        )}
                      </TableCell>
                      <TableCell className="align-top whitespace-nowrap text-muted-foreground">
                        {t.created_at ? new Date(t.created_at).toLocaleString() : 'N/A'}
                      </TableCell>
                      <TableCell className="align-top whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            status === 'resolved'
                              ? 'bg-success/8 text-success border border-success/30'
                              : status === 'rejected'
                              ? 'bg-destructive/8 text-destructive border border-destructive/30'
                              : 'bg-warning/8 text-warning border border-warning/30'
                          }`}
                        >
                          {(t.status || 'Pending').toUpperCase()}
                        </span>
                      </TableCell>
                      <TableCell className="align-top text-right whitespace-nowrap">
                        {canEdit || canDelete ? (
                          <div className="relative inline-block text-right">
                            <Button
                              type="button"
                              onClick={(e) => handleToggleDropdown(e, t.id)}
                              variant="secondary" size="sm"
                            >
                              <span>Actions</span>
                              <ChevronDown data-icon="inline-end" className={cn('transition-transform', activeDropdownId === t.id ? 'rotate-180' : '')} />
                            </Button>
                            {activeDropdownId === t.id && dropdownPosition && (
                              <>
                                <div
                                  className="fixed inset-0 z-40 bg-transparent"
                                  onClick={() => {
                                    setActiveDropdownId(null);
                                    setDropdownPosition(null);
                                  }}
                                />
                                <div
                                  style={{
                                    position: 'fixed',
                                    top: dropdownPosition.top !== undefined ? `${dropdownPosition.top}px` : 'auto',
                                    bottom: dropdownPosition.bottom !== undefined ? `${dropdownPosition.bottom}px` : 'auto',
                                    right: `${dropdownPosition.right}px`,
                                  }}
                                  className={`w-48 rounded-2xl bg-card shadow-2xl border border-border z-50 py-1.5 text-left animate-in fade-in zoom-in-95 duration-100 ${
                                    dropdownPosition.openUpward ? 'origin-bottom-right' : 'origin-top-right'
                                  }`}
                                >
                                  {canEdit && status !== 'resolved' && (
                                    <Button
                                      type="button"
                                      onClick={() => {
                                        updateStatus(t.id, 'resolved');
                                        setActiveDropdownId(null);
                                        setDropdownPosition(null);
                                      }}
                                      variant="ghost" className="w-full"
                                    >
                                      <CheckCircle data-icon="inline-start" />
                                      <span>Mark Resolved</span>
                                    </Button>
                                  )}
                                  {canEdit && status !== 'rejected' && (
                                    <Button
                                      type="button"
                                      onClick={() => {
                                        updateStatus(t.id, 'rejected');
                                        setActiveDropdownId(null);
                                        setDropdownPosition(null);
                                      }}
                                      variant="ghost" className="w-full"
                                    >
                                      <XCircle data-icon="inline-start" />
                                      <span>Mark Rejected</span>
                                    </Button>
                                  )}
                                  {canDelete && (
                                    <Button
                                      type="button"
                                      onClick={() => {
                                        setTicketToDelete(t);
                                        setActiveDropdownId(null);
                                        setDropdownPosition(null);
                                      }}
                                      variant="destructive" className="w-full"
                                    >
                                      <Trash2 data-icon="inline-start" />
                                      <span>Delete Ticket</span>
                                    </Button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-muted-foreground font-medium">View Only</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <PaginationControl
            page={ticketPagination.page}
            pageSize={ticketPagination.pageSize}
            totalItems={ticketPagination.totalItems}
            totalPages={ticketPagination.totalPages}
            onPageChange={ticketPagination.setPage}
            onPageSizeChange={ticketPagination.setPageSize}
            itemLabel="tickets"
            loading={loading}
            hideWhenEmpty
            className="rounded-b-2xl"
          />
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {ticketToDelete && (
        <Dialog open onOpenChange={(open) => !open && setTicketToDelete(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 space-y-4 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-destructive/8 text-destructive flex items-center justify-center font-bold">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-foreground">Delete Support Ticket</DialogTitle>
                <p className="text-xs text-muted-foreground">ID: {ticketToDelete.id}</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Are you sure you want to delete the support ticket &quot;<span className="font-semibold text-foreground">{ticketToDelete.subject || ticketToDelete.title}</span>&quot;? This action cannot be undone and will remove it permanently from the database.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                onClick={() => setTicketToDelete(null)}
                disabled={isDeleting}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleDeleteTicket}
                disabled={isDeleting}
                variant="destructive"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Delete</span>
                  </>
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

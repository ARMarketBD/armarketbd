import React, { useState, useEffect } from 'react';
import { RefreshCw, CheckCircle, Clock, XCircle, Trash2, ShieldAlert, AlertTriangle, ChevronDown } from 'lucide-react';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';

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
          <h2 className="text-2xl font-bold text-slate-800">Support Tickets</h2>
          <p className="text-xs text-slate-500 mt-1">Real-time customer inquiries, logistics disputes, and support tickets</p>
        </div>
        <div className="flex items-center gap-2">
          {filterCategoryOrStatus !== 'all' && (
            <button
              onClick={() => setFilterCategoryOrStatus('all')}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
            >
              Clear Filter
            </button>
          )}
          <button
            onClick={fetchTickets}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-50 text-[#008080] hover:bg-teal-100 font-semibold text-xs transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Summary Metric Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Tickets */}
        <div
          onClick={() => setFilterCategoryOrStatus('all')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer bg-white ${
            filterCategoryOrStatus === 'all'
              ? 'border-[#008080] ring-2 ring-[#008080]/20 shadow-md'
              : 'border-slate-200 hover:border-slate-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Tickets</p>
              <h3 className="text-2xl font-extrabold text-slate-900 mt-1">{totalTickets}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#008080]/10 text-[#008080] flex items-center justify-center font-bold">
              <RefreshCw className="w-5 h-5" />
            </div>
          </div>
          <p className="text-[10px] text-slate-500 mt-2 flex items-center gap-1">
            <span className="font-bold text-[#008080]">All inquiries</span> in system
          </p>
        </div>

        {/* Pending Tickets */}
        <div
          onClick={() => setFilterCategoryOrStatus('pending')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer bg-white ${
            filterCategoryOrStatus === 'pending'
              ? 'border-amber-500 ring-2 ring-amber-500/20 shadow-md'
              : 'border-slate-200 hover:border-slate-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">Pending Tickets</p>
              <h3 className="text-2xl font-extrabold text-slate-900 mt-1">{pendingTickets}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <p className="text-[10px] text-slate-500 mt-2 flex items-center gap-1">
            <span className="font-bold text-amber-600">Awaiting resolution</span>
          </p>
        </div>

        {/* Resolved Tickets */}
        <div
          onClick={() => setFilterCategoryOrStatus('resolved')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer bg-white ${
            filterCategoryOrStatus === 'resolved'
              ? 'border-emerald-500 ring-2 ring-emerald-500/20 shadow-md'
              : 'border-slate-200 hover:border-slate-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">Resolved Tickets</p>
              <h3 className="text-2xl font-extrabold text-slate-900 mt-1">{resolvedTickets}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <CheckCircle className="w-5 h-5" />
            </div>
          </div>
          <p className="text-[10px] text-slate-500 mt-2 flex items-center gap-1">
            <span className="font-bold text-emerald-600">Successfully closed</span>
          </p>
        </div>

        {/* Rejected Tickets */}
        <div
          onClick={() => setFilterCategoryOrStatus('rejected')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer bg-white ${
            filterCategoryOrStatus === 'rejected'
              ? 'border-rose-500 ring-2 ring-rose-500/20 shadow-md'
              : 'border-slate-200 hover:border-slate-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-rose-600 uppercase tracking-wider">Rejected Tickets</p>
              <h3 className="text-2xl font-extrabold text-slate-900 mt-1">{rejectedTickets}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
              <XCircle className="w-5 h-5" />
            </div>
          </div>
          <p className="text-[10px] text-slate-500 mt-2 flex items-center gap-1">
            <span className="font-bold text-rose-600">Rejected inquiries</span>
          </p>
        </div>

        {/* Account & Logistics Issues */}
        <div
          onClick={() => setFilterCategoryOrStatus('account-logistics')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer bg-white ${
            filterCategoryOrStatus === 'account-logistics'
              ? 'border-[#008080] ring-2 ring-[#008080]/20 shadow-md'
              : 'border-slate-200 hover:border-slate-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-[#008080] uppercase tracking-wider">Account & Logistics</p>
              <h3 className="text-2xl font-extrabold text-slate-900 mt-1">{accountLogisticsCount}</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center font-bold">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </div>
          <p className="text-[10px] text-slate-500 mt-2 flex items-center gap-1">
            <span className="font-bold text-[#008080]">Delivery & account</span> issues
          </p>
        </div>
      </div>

      {loading ? (
        <div className="text-center p-12 text-slate-500 text-sm">Loading tickets from database...</div>
      ) : filteredTickets.length === 0 ? (
        <div className="text-center p-12 bg-white rounded-2xl border border-slate-200 text-slate-400 text-sm">
          No support tickets match the selected filter.
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200">
          <div className="overflow-x-auto overflow-y-visible">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Category & Subject</th>
                  <th className="px-5 py-3.5">Message</th>
                  <th className="px-5 py-3.5">Attachment</th>
                  <th className="px-5 py-3.5">Submitted</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150">
                {paginatedTickets.map((t) => {
                  const status = (t.status || 'pending').toLowerCase();
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-5 py-4 align-top">
                        <div className="font-bold text-slate-900">{t.user_name || 'Customer'}</div>
                        <div className="text-slate-500 text-[11px]">{t.user_email}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">ID: {t.id}</div>
                      </td>
                      <td className="px-5 py-4 align-top max-w-xs">
                        {t.category && (
                          <span className="inline-block px-2 py-0.5 rounded-md bg-teal-50 text-[#008080] font-semibold text-[10px] mb-1">
                            {t.category}
                          </span>
                        )}
                        <div className="font-semibold text-slate-800">{t.subject || t.title}</div>
                      </td>
                      <td className="px-5 py-4 align-top max-w-xs text-slate-600 leading-relaxed">
                        <div className="line-clamp-3 whitespace-pre-wrap">{t.message || 'No description provided'}</div>
                      </td>
                      <td className="px-5 py-4 align-top whitespace-nowrap">
                        {t.attachment_url?.trim() ? (
                          <a
                            href={t.attachment_url.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 text-[#008080] hover:bg-teal-100 font-bold text-[11px] transition-colors"
                          >
                            <img
                              src={t.attachment_url.trim()}
                              alt="Screenshot"
                              className="w-6 h-6 object-cover rounded border border-teal-200"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                            <span>View Image</span>
                          </a>
                        ) : (
                          <span className="text-slate-400 text-[11px]">None</span>
                        )}
                      </td>
                      <td className="px-5 py-4 align-top whitespace-nowrap text-slate-500 text-[11px]">
                        {t.created_at ? new Date(t.created_at).toLocaleString() : 'N/A'}
                      </td>
                      <td className="px-5 py-4 align-top whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            status === 'resolved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : status === 'rejected'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {(t.status || 'Pending').toUpperCase()}
                        </span>
                      </td>
                      <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                        {canEdit || canDelete ? (
                          <div className="relative inline-block text-right">
                            <button
                              type="button"
                              onClick={(e) => handleToggleDropdown(e, t.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition-colors cursor-pointer border border-transparent hover:border-slate-300"
                            >
                              <span>Actions</span>
                              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${activeDropdownId === t.id ? 'rotate-180 text-[#008080]' : ''}`} />
                            </button>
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
                                  className={`w-48 rounded-2xl bg-white shadow-2xl border border-slate-200 z-50 py-1.5 text-left animate-in fade-in zoom-in-95 duration-100 ${
                                    dropdownPosition.openUpward ? 'origin-bottom-right' : 'origin-top-right'
                                  }`}
                                >
                                  {canEdit && status !== 'resolved' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        updateStatus(t.id, 'resolved');
                                        setActiveDropdownId(null);
                                        setDropdownPosition(null);
                                      }}
                                      className="w-full px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-teal-50 hover:text-[#008080] flex items-center gap-2 transition-colors cursor-pointer"
                                    >
                                      <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Mark Resolved</span>
                                    </button>
                                  )}
                                  {canEdit && status !== 'rejected' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        updateStatus(t.id, 'rejected');
                                        setActiveDropdownId(null);
                                        setDropdownPosition(null);
                                      }}
                                      className="w-full px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-600 flex items-center gap-2 transition-colors cursor-pointer"
                                    >
                                      <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                      <span>Mark Rejected</span>
                                    </button>
                                  )}
                                  {canDelete && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTicketToDelete(t);
                                        setActiveDropdownId(null);
                                        setDropdownPosition(null);
                                      }}
                                      className="w-full px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer border-t border-slate-100"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Delete Ticket</span>
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">View Only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Support Ticket</h3>
                <p className="text-xs text-slate-500">ID: {ticketToDelete.id}</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to delete the support ticket &quot;<span className="font-semibold text-slate-800">{ticketToDelete.subject || ticketToDelete.title}</span>&quot;? This action cannot be undone and will remove it permanently from the database.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTicketToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteTicket}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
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
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

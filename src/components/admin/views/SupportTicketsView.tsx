import React, { useState, useEffect } from 'react';
import { RefreshCw, CheckCircle, Clock } from 'lucide-react';

export const SupportTicketsView: React.FC = () => {
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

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

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Support Tickets</h2>
          <p className="text-xs text-slate-500 mt-1">Real-time customer inquiries, logistics disputes, and support tickets</p>
        </div>
        <button
          onClick={fetchTickets}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-50 text-[#008080] hover:bg-teal-100 font-semibold text-xs transition-colors cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div className="text-center p-12 text-slate-500 text-sm">Loading tickets from database...</div>
      ) : tickets.length === 0 ? (
        <div className="text-center p-12 bg-white rounded-2xl border border-slate-200 text-slate-400 text-sm">
          No support tickets found in system.
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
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
                {tickets.map((t) => (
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
                      {t.attachment_url ? (
                        <a
                          href={t.attachment_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 text-[#008080] hover:bg-teal-100 font-bold text-[11px] transition-colors"
                        >
                          <img
                            src={t.attachment_url}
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
                          (t.status || '').toLowerCase() === 'resolved'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {(t.status || 'Pending').toUpperCase()}
                      </span>
                    </td>
                    <td className="px-5 py-4 align-top text-right whitespace-nowrap">
                      {(t.status || '').toLowerCase() === 'pending' ? (
                        <button
                          onClick={() => updateStatus(t.id, 'resolved')}
                          className="px-3 py-1 rounded-lg bg-[#008080] hover:bg-[#006666] text-white font-bold text-[11px] transition-colors cursor-pointer"
                        >
                          Mark Resolved
                        </button>
                      ) : (
                        <span className="text-emerald-600 font-bold text-[11px]">Resolved</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

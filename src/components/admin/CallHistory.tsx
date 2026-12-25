import React, { useEffect, useState } from 'react';
import { adminApi, CallHistoryItem } from '../../services/adminApi';
import { PaginationControl } from '../PaginationControl';

const STATUS_LABELS: Record<string, string> = {
  starting: 'Starting',
  initiated: 'Calling',
  ringing: 'Ringing',
  answered: 'Answered',
  completed: 'Finished',
  no_answer: 'No answer',
  busy: 'Busy',
  failed: 'Failed',
  unknown: 'No clear result',
};
const PURPOSE_LABELS: Record<string, string> = {
  confirmation: 'Order confirmation',
  retry: 'Automatic retry',
  test: 'Test call',
  inbound: 'Incoming call',
};
const KEY_LABELS: Record<string, string> = { '1': '1 (confirm)', '2': '2 (cancel)', '9': '9 (support)' };

export const CallHistory: React.FC<{ search: string }> = ({ search }) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [calls, setCalls] = useState<CallHistoryItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => setPage(1), [search]);
  useEffect(() => {
    let isCurrent = true;
    const timer = setTimeout(async () => {
      const res = await adminApi.getCallHistory({ search, page, pageSize });
      if (!isCurrent) return;
      setError(res.success ? '' : res.error || 'Failed to load the call history.');
      if (res.success) {
        setCalls(res.calls || []);
        setTotal(res.total || 0);
      }
    }, 250);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [search, page, pageSize]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {error && <p className="p-4 text-xs font-semibold text-rose-700">{error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {['Time', 'Type', 'Order', 'Phone', 'Result', 'Key pressed', 'Length', 'Started by'].map((title) => (
                <th key={title} className="px-4 py-3 font-bold whitespace-nowrap">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {calls?.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                  No calls yet.
                </td>
              </tr>
            )}
            {calls?.map((call) => (
              <tr key={call.id} className="align-top">
                <td className="px-4 py-3 whitespace-nowrap">{new Date(call.created_at).toLocaleString()}</td>
                <td className="px-4 py-3">{PURPOSE_LABELS[call.purpose] || call.purpose}</td>
                <td className="px-4 py-3 font-mono font-bold">{call.order_id || '—'}</td>
                <td className="px-4 py-3 font-mono whitespace-nowrap">{call.phone_masked}</td>
                <td className="px-4 py-3 max-w-64">
                  <span className="font-bold text-slate-800">{STATUS_LABELS[call.status] || call.status}</span>
                  {call.error && <div className="text-rose-700">{call.error}</div>}
                </td>
                <td className="px-4 py-3">{call.digits ? KEY_LABELS[call.digits] || call.digits : '—'}</td>
                <td className="px-4 py-3 tabular-nums">{call.duration_seconds === null ? '—' : `${call.duration_seconds}s`}</td>
                <td className="px-4 py-3">{call.initiated_by || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PaginationControl
        page={page}
        pageSize={pageSize}
        totalItems={total}
        totalPages={Math.max(1, Math.ceil(total / pageSize))}
        itemLabel="calls"
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        hideWhenEmpty
      />
    </div>
  );
};

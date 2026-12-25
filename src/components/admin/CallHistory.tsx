import React, { useEffect, useState } from 'react';
import { adminApi, CallHistoryItem } from '../../services/adminApi';
import { PaginationControl } from '../PaginationControl';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { Card } from '../ui/card';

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
    <Card className="block overflow-hidden gap-0 py-0">
      {error && <p className="p-4 text-xs font-semibold text-destructive">{error}</p>}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {['Time', 'Type', 'Order', 'Phone', 'Result', 'Key pressed', 'Length', 'Started by'].map((title) => (
                <TableHead key={title} className="whitespace-nowrap">
                  {title}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {calls?.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center text-muted-foreground whitespace-normal">
                  No calls yet.
                </TableCell>
              </TableRow>
            )}
            {calls?.map((call) => (
              <TableRow key={call.id} className="align-top">
                <TableCell className="whitespace-nowrap">{new Date(call.created_at).toLocaleString()}</TableCell>
                <TableCell className="whitespace-normal">{PURPOSE_LABELS[call.purpose] || call.purpose}</TableCell>
                <TableCell className="font-mono font-bold whitespace-normal">{call.order_id || '—'}</TableCell>
                <TableCell className="font-mono whitespace-nowrap">{call.phone_masked}</TableCell>
                <TableCell className="max-w-64 whitespace-normal">
                  <span className="font-bold text-foreground">{STATUS_LABELS[call.status] || call.status}</span>
                  {call.error && <div className="text-destructive">{call.error}</div>}
                </TableCell>
                <TableCell className="whitespace-normal">{call.digits ? KEY_LABELS[call.digits] || call.digits : '—'}</TableCell>
                <TableCell className="tabular-nums whitespace-normal">{call.duration_seconds === null ? '—' : `${call.duration_seconds}s`}</TableCell>
                <TableCell className="whitespace-normal">{call.initiated_by || '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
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
    </Card>
  );
};

import React, { useState, useEffect } from 'react';
import { ScrollText, RefreshCw, Search, ShieldCheck, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import { adminApi, ActivityLog } from '../../../services/adminApi';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';

interface ActivityLogsViewProps {
  onShowToast: (msg: string) => void;
}

export const ActivityLogsView: React.FC<ActivityLogsViewProps> = ({ onShowToast }) => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const loadLogs = async () => {
    try {
      const res = await adminApi.getActivityLogs();
      if (res.success && res.logs) {
        setLogs(res.logs);
      }
    } catch {
      onShowToast('Failed to load activity logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const filtered = logs.filter(
    (l) =>
      !searchQuery.trim() ||
      l.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.user.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.details.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const logPagination = usePagination({
    totalItems: filtered.length,
    resetKey: [searchQuery],
  });
  const paginatedLogs = logPagination.paginateItems(filtered);

  return (
    <div className="space-y-6">
      <div className="bg-card rounded-2xl p-6 border border-border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-primary bg-primary/8 px-2 py-0.5 rounded">
              Core Analytics & Security
            </span>
          </div>
          <h2 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <ScrollText className="w-5 h-5 text-primary" />
            Security & System Activity Logs
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Real-time audit log of administrative actions, merchant verifications, authentication attempts, and crawler protocol queries.
          </p>
        </div>

        <Button
          type="button"
          onClick={loadLogs}
          variant="secondary" className="self-start sm:self-auto"
        >
          <RefreshCw data-icon="inline-start" />
          <span>Refresh Logs</span>
        </Button>
      </div>

      <div className="bg-card rounded-2xl p-4 border border-border shadow-xs flex items-center justify-between">
        <div className="relative w-full max-w-sm">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search action, email, or IP..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>Action / Event</TableHead>
                <TableHead>User</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead>Event Details</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedLogs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="font-mono text-muted-foreground whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleTimeString()} · {new Date(log.timestamp).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="font-bold text-foreground whitespace-normal">{log.action}</TableCell>
                  <TableCell className="font-mono text-muted-foreground whitespace-normal">{log.user}</TableCell>
                  <TableCell className="font-mono text-muted-foreground whitespace-normal">{log.ip}</TableCell>
                  <TableCell className="text-muted-foreground max-w-sm truncate">{log.details}</TableCell>
                  <TableCell className="text-right whitespace-normal">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        log.status === 'success'
                          ? 'bg-success/8 text-success border border-success/30'
                          : log.status === 'pending'
                          ? 'bg-warning/8 text-warning border border-warning/30'
                          : 'bg-destructive/8 text-destructive border border-destructive/30'
                      }`}
                    >
                      {log.status.toUpperCase()}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <PaginationControl
          page={logPagination.page}
          pageSize={logPagination.pageSize}
          totalItems={logPagination.totalItems}
          totalPages={logPagination.totalPages}
          onPageChange={logPagination.setPage}
          onPageSizeChange={logPagination.setPageSize}
          itemLabel="logs"
          loading={loading}
          hideWhenEmpty
        />
      </div>
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import {
  User,
  Search,
  Filter,
  RefreshCw,
  Mail,
  Phone,
  Calendar,
  ShoppingBag,
  DollarSign,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { adminApi, CustomerRecord } from '../../../services/adminApi';
import { PaginationControl } from '../../PaginationControl';
import { usePagination } from '../../../hooks/usePagination';
import { DateFilterExportBar } from '../DateFilterExportBar';
import {
  DateRangeFilter,
  buildCsvContent,
  triggerCsvDownload,
  isDateWithinRange,
  generateExportFileName,
} from '../../../utils/csvExport';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { cn } from '../../../lib/utils';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';

interface ManageCustomersViewProps {
  onShowToast: (msg: string) => void;
}

export const ManageCustomersView: React.FC<ManageCustomersViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canExport = hasModuleActionPermission(user, 'manage-customers', 'export_csv');
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeFilter>({ startDate: '', endDate: '' });

  const loadCustomers = async () => {
    try {
      const res = await adminApi.getCustomers();
      if (res.success && res.customers) {
        setCustomers(res.customers);
      }
      // Automatically mark customer registration notifications as read
      adminApi.markNotificationsRead(undefined, 'manage-customers');
    } catch {
      onShowToast('Failed to load registered customers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  // Records filtered by date range only (used for CSV export and active range counts)
  const dateFilteredCustomers = customers.filter((c) =>
    isDateWithinRange(c.created_at, dateRange)
  );

  const filtered = dateFilteredCustomers.filter((c) => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;
    return (
      c.name.toLowerCase().includes(query) ||
      c.email.toLowerCase().includes(query) ||
      (c.customer_id && c.customer_id.toLowerCase().includes(query)) ||
      (c.phone && c.phone.toLowerCase().includes(query))
    );
  });

  const customersPagination = usePagination({
    totalItems: filtered.length,
    resetKey: [searchQuery, dateRange.startDate, dateRange.endDate],
  });
  const paginatedCustomers = customersPagination.paginateItems(filtered);

  // CSV Export strictly by All Data OR Date Filter only (ignoring active search query)
  const handleExportCustomersCsv = () => {
    if (dateFilteredCustomers.length === 0) {
      onShowToast('No customers found in selected date range to export.');
      return;
    }

    const headers = [
      'Customer ID',
      'Account ID',
      'Customer Name',
      'Email',
      'Phone Number',
      'Verification Status',
      'Total Orders',
      'Total Spent (BDT)',
      'Joined Date',
      'Address',
    ];

    const rows = dateFilteredCustomers.map((c) => [
      c.customer_id,
      c.id,
      c.name,
      c.email,
      c.phone || 'Not provided',
      c.is_verified ? 'Verified' : 'Unverified',
      c.orderCount || 0,
      c.totalSpent || 0,
      new Date(c.created_at).toLocaleDateString('en-GB'),
      c.address || 'Not provided',
    ]);

    const filename = generateExportFileName('customers', dateRange);
    const csvContent = buildCsvContent(headers, rows);
    triggerCsvDownload(filename, csvContent);
    onShowToast(`Exported ${dateFilteredCustomers.length} customers to CSV.`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-card rounded-2xl p-6 border border-border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-primary bg-primary/8 px-2 py-0.5 rounded">
              User & Admin Management
            </span>
          </div>
          <h2 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-primary" />
            Manage Registered Customers & Buyers
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Browse all verified and active consumer accounts with sequential Customer IDs, order volume, and expenditure metrics.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <DateFilterExportBar
            dateRange={dateRange}
            onApplyDateRange={setDateRange}
            onResetDateRange={() => setDateRange({ startDate: '', endDate: '' })}
            onExportCsv={handleExportCustomersCsv}
            filteredCount={dateFilteredCustomers.length}
            totalAvailableCount={customers.length}
            sectionName="Customers"
            canExport={canExport}
          />
          <Button
            type="button"
            onClick={loadCustomers}
            variant="secondary" className="self-start sm:self-auto"
          >
            <RefreshCw data-icon="inline-start" className={cn(loading ? 'animate-spin' : '')} />
            <span>Refresh Customers</span>
          </Button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-card rounded-2xl p-4 border border-border shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground font-medium">
          Total Customers: <span className="font-bold text-foreground">{customers.length}</span>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Customer ID, name, email..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Customers Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer ID</TableHead>
                <TableHead>Customer Details</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Order History</TableHead>
                <TableHead>Total Spent</TableHead>
                <TableHead>Joined Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedCustomers.map((cust) => (
                <TableRow key={cust.id}>
                  <TableCell className="whitespace-normal">
                    <span className="text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-md bg-foreground text-background/85 border border-primary/30 shadow-2xs">
                      {cust.customer_id}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-primary/8 text-primary flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden border border-primary/20">
                        {cust.avatar && cust.avatar.trim() ? (
                          <img src={cust.avatar} alt="" className="w-full h-full object-cover" />
                        ) : (
                          cust.name.charAt(0)
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-foreground flex items-center gap-1.5">
                          <span>{cust.name}</span>
                          {cust.is_verified && (
                            <span className="text-[9px] font-semibold text-success bg-success/8 px-1 py-0.2 rounded border border-success/30 flex items-center gap-0.5">
                              <ShieldCheck className="w-2.5 h-2.5 text-success" /> Verified
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono">{cust.email}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-normal">
                    {cust.phone ? cust.phone : 'Not provided'}
                  </TableCell>
                  <TableCell className="text-foreground font-semibold whitespace-normal">
                    <span className="inline-flex items-center gap-1">
                      <ShoppingBag className="w-3.5 h-3.5 text-primary" />
                      <span>{cust.orderCount} Orders</span>
                    </span>
                  </TableCell>
                  <TableCell className="font-bold text-foreground whitespace-normal">
                    ৳{cust.totalSpent.toFixed(2)}
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-normal">
                    {new Date(cust.created_at).toLocaleDateString()}
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground whitespace-normal">
                    No customers found matching your criteria.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <PaginationControl
          page={customersPagination.page}
          pageSize={customersPagination.pageSize}
          totalItems={filtered.length}
          totalPages={customersPagination.totalPages}
          itemLabel="customers"
          onPageChange={customersPagination.setPage}
          onPageSizeChange={customersPagination.setPageSize}
        />
      </div>
    </div>
  );
};

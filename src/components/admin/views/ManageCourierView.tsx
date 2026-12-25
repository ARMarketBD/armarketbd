import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Truck } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  courierApi,
  CourierSeller,
  CourierSettingsView,
  CourierShipmentView,
  CourierThana,
  PickupDetails,
} from '../../../services/courierApi';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { EMPTY_PICKUP, PickupDetailsForm } from '../../PickupDetailsForm';
import PaginationControl from '../../PaginationControl';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Checkbox } from '../../ui/checkbox';
import { Button } from '../../ui/button';

interface ViewProps {
  canEdit: boolean;
  onShowToast: (message: string) => void;
}

const TABS = [
  { key: 'shipments', label: 'Shipments' },
  { key: 'sellers', label: 'Sellers' },
  { key: 'thanas', label: 'Thana matching' },
  { key: 'settings', label: 'Settings' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

const inputClass =
  'w-full px-3.5 py-2.5 text-xs border border-border rounded-xl bg-card focus:outline-none focus:border-primary disabled:opacity-60';
const primaryButton =
  'px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold disabled:opacity-60 cursor-pointer';
const plainButton =
  'px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-bold text-foreground disabled:opacity-60 cursor-pointer';
const cardClass = 'bg-card rounded-2xl border border-border p-5 space-y-4';

const STATUS_LABELS: Record<string, string> = {
  pending: 'Waiting',
  processing: 'Sending',
  submitted: 'Waiting for pickup',
  picked: 'Picked up',
  in_transit: 'On the way',
  out_for_delivery: 'Out for delivery',
  on_hold: 'On hold',
  delivered: 'Delivered',
  partial: 'Partly delivered',
  returned: 'Returned',
  cancelled: 'Cancelled',
  failed: 'Failed',
  registered: 'Registered',
  needs_code: 'Needs code',
};

function Status({ value }: { value: string }) {
  const color = ['delivered', 'registered'].includes(value)
    ? 'bg-success/8 text-success border-success/30'
    : ['failed', 'returned'].includes(value)
      ? 'bg-destructive/8 text-destructive border-destructive/30'
      : ['partial', 'needs_code', 'on_hold'].includes(value)
        ? 'bg-warning/8 text-warning border-warning/30'
        : 'bg-muted text-foreground border-border';
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap ${color}`}>
      {STATUS_LABELS[value] || value}
    </span>
  );
}

/** Runs an action, shows its result, and stops a second click while it runs. */
function useAction(onShowToast: (message: string) => void) {
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>, success?: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    try {
      await action();
      if (success) onShowToast(success);
      return true;
    } catch (err: any) {
      onShowToast(err?.message || 'Something went wrong. Please try again.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/** A one-line input with a save button, for a value copied from the Paperfly panel. */
function InlineValue({ label, busy, onSave }: { label: string; busy: boolean; onSave: (value: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSave(value.trim());
      }}
    >
      <input aria-label={label} placeholder={label} value={value} onChange={(e) => setValue(e.target.value)} className={`${inputClass} min-w-32`} />
      <button type="submit" disabled={busy || !value.trim()} className={plainButton}>
        Save
      </button>
    </form>
  );
}

function ReviewForm({ busy, onSave }: { busy: boolean; onSave: (outcome: string, note: string) => void }) {
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  return (
    <form
      className="flex flex-col gap-2 min-w-56"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(outcome, note);
      }}
    >
      <select aria-label="Review result" required value={outcome} onChange={(e) => setOutcome(e.target.value)} className={inputClass}>
        <option value="">Choose the result</option>
        <option value="delivered">Count as delivered (release earnings)</option>
        <option value="returned">Count as returned (no earnings)</option>
      </select>
      <input aria-label="Review note" required value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened?" className={inputClass} />
      <button type="submit" disabled={busy} className={plainButton}>
        Finish review
      </button>
    </form>
  );
}

const ShipmentsTab: React.FC<ViewProps> = ({ canEdit, onShowToast }) => {
  const [status, setStatus] = useState('attention');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [data, setData] = useState<{ shipments: CourierShipmentView[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const { busy, run } = useAction(onShowToast);

  const load = useCallback(async () => {
    try {
      setData(await courierApi.getShipments({ status, search, page, pageSize }));
      setError('');
    } catch (err: any) {
      setError(err.message);
    }
  }, [status, search, page, pageSize]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);

  const act = async (action: () => Promise<unknown>, success: string) => {
    if (await run(action, success)) await load();
  };

  return (
    <div className={cardClass}>
      <div className="flex flex-wrap gap-3">
        <input
          aria-label="Search shipments"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Order ID or tracking number"
          className={`${inputClass} sm:max-w-64`}
        />
        <select
          aria-label="Shipment status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className={`${inputClass} sm:max-w-52`}
        >
          <option value="attention">Needs attention</option>
          <option value="">All shipments</option>
          {['pending', 'submitted', 'picked', 'in_transit', 'out_for_delivery', 'on_hold', 'delivered', 'partial', 'returned', 'cancelled', 'failed'].map(
            (value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            )
          )}
        </select>
        <button type="button" onClick={() => void load()} className={`${plainButton} inline-flex items-center gap-1.5`}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>
      {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
      <div className="overflow-x-auto border border-border rounded-xl">
        <Table>
          <TableHeader>
            <TableRow>
              {['Order', 'Seller', 'Tracking number', 'To collect', 'Status', 'Action'].map((title) => (
                <TableHead key={title}>
                  {title}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.shipments.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground whitespace-normal">
                  {status === 'attention' ? 'No shipment needs attention.' : 'No shipments found.'}
                </TableCell>
              </TableRow>
            )}
            {data?.shipments.map((row) => (
              <TableRow key={row.id} className="align-top">
                <TableCell className="font-mono font-bold text-foreground whitespace-normal">{row.order_id}</TableCell>
                <TableCell className="whitespace-normal">
                  {row.seller_name}
                  <div className="text-muted-foreground">Pickup: {row.pickup_type === 'warehouse' ? 'AR Market warehouse' : 'seller'}</div>
                </TableCell>
                <TableCell className="font-mono whitespace-normal">{row.tracking_number || '—'}</TableCell>
                <TableCell className="tabular-nums whitespace-normal">৳{row.cod_amount.toLocaleString()}</TableCell>
                <TableCell className="max-w-64 whitespace-normal">
                  <Status value={row.status} />
                  {row.cancel_state === 'requested' && <div className="text-warning">Cancelling...</div>}
                  {row.last_error && <div className="text-destructive">{row.last_error}</div>}
                  {row.review_status === 'resolved' && (
                    <div className="text-muted-foreground">
                      Reviewed as {row.review_outcome}: {row.review_note}
                    </div>
                  )}
                </TableCell>
                <TableCell className="whitespace-normal">
                  {canEdit && row.review_status === 'pending' && (
                    <ReviewForm
                      busy={busy}
                      onSave={(outcome, note) => void act(() => courierApi.reviewShipment(row.id, outcome, note), 'Review saved.')}
                    />
                  )}
                  {canEdit && row.status === 'failed' && !row.cancel_state && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act(() => courierApi.retryShipment(row.id), 'The shipment will be sent again.')}
                      className={plainButton}
                    >
                      Send again
                    </button>
                  )}
                  {canEdit && !row.cancel_state && ['submitted', 'picked', 'in_transit', 'out_for_delivery', 'on_hold'].includes(row.status) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act(() => courierApi.checkShipment(row.id), 'Parcel status is up to date.')}
                      className={plainButton}
                    >
                      Check now
                    </button>
                  )}
                  {canEdit && row.cancel_state === 'failed' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act(() => courierApi.retryCancel(row.id), 'The cancellation will be tried again.')}
                      className={plainButton}
                    >
                      Cancel again
                    </button>
                  )}
                  {canEdit && row.submitted_at && !row.tracking_number && row.status !== 'cancelled' && (
                    <InlineValue
                      label="Tracking number"
                      busy={busy}
                      onSave={(value) => void act(() => courierApi.setTrackingNumber(row.id, value), 'Tracking number saved.')}
                    />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <PaginationControl
        page={page}
        pageSize={pageSize}
        totalItems={data?.total || 0}
        totalPages={Math.max(1, Math.ceil((data?.total || 0) / pageSize))}
        itemLabel="shipments"
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
    </div>
  );
};

const SellersTab: React.FC<ViewProps> = ({ canEdit, onShowToast }) => {
  const [status, setStatus] = useState('');
  const [data, setData] = useState<Awaited<ReturnType<typeof courierApi.getSellers>> | null>(null);
  const [editing, setEditing] = useState<{ sellerId: string; name: string; details: PickupDetails } | null>(null);
  const [error, setError] = useState('');
  const { busy, run } = useAction(onShowToast);

  const load = useCallback(async () => {
    try {
      setData(await courierApi.getSellers(status));
      setError('');
    } catch (err: any) {
      setError(err.message);
    }
  }, [status]);
  useEffect(() => void load(), [load]);

  const act = async (action: () => Promise<unknown>, success: string) => {
    if (await run(action, success)) await load();
  };
  const edit = (seller: CourierSeller) =>
    setEditing({
      sellerId: seller.seller_id,
      name: seller.seller_name,
      details: Object.fromEntries(
        (Object.keys(EMPTY_PICKUP) as Array<keyof PickupDetails>).map((field) => [field, seller[field] || ''])
      ) as unknown as PickupDetails,
    });

  if (editing) {
    return (
      <div className={cardClass}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-extrabold text-foreground">Pickup details: {editing.name}</h2>
          <button type="button" onClick={() => setEditing(null)} className={plainButton}>
            Back
          </button>
        </div>
        <PickupDetailsForm
          initial={editing.details}
          onSave={async (details) => {
            await courierApi.saveSellerPickup(editing.sellerId, details);
            onShowToast('Pickup details saved.');
            setEditing(null);
            await load();
          }}
        />
      </div>
    );
  }

  return (
    <div className={cardClass}>
      <select aria-label="Registration status" value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputClass} sm:max-w-52`}>
        <option value="">All sellers</option>
        {['pending', 'registered', 'needs_code', 'failed'].map((value) => (
          <option key={value} value={value}>
            {STATUS_LABELS[value]}
          </option>
        ))}
      </select>
      {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
      <div className="overflow-x-auto border border-border rounded-xl">
        <Table>
          <TableHeader>
            <TableRow>
              {['Seller', 'Pickup', 'Merchant code', 'Status', 'Action'].map((title) => (
                <TableHead key={title}>
                  {title}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.merchants.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground whitespace-normal">
                  No sellers found.
                </TableCell>
              </TableRow>
            )}
            {data?.merchants.map((seller) => (
              <TableRow key={seller.seller_id} className="align-top">
                <TableCell className="font-bold text-foreground whitespace-normal">{seller.seller_name}</TableCell>
                <TableCell className="text-muted-foreground whitespace-normal">
                  {seller.pickup_address}, {seller.pickup_thana}, {seller.pickup_district}
                </TableCell>
                <TableCell className="font-mono whitespace-normal">{seller.merchant_code || '—'}</TableCell>
                <TableCell className="max-w-64 whitespace-normal">
                  <Status value={seller.status} />
                  {seller.status === 'pending' && seller.seller_status !== 'approved' && (
                    <div className="text-muted-foreground">Waiting for seller approval</div>
                  )}
                  {seller.last_error && <div className="text-destructive">{seller.last_error}</div>}
                </TableCell>
                <TableCell className="whitespace-normal">
                  {canEdit && (
                    <div className="flex flex-col items-start gap-2">
                      <button type="button" onClick={() => edit(seller)} className={plainButton}>
                        Edit pickup
                      </button>
                      {seller.status === 'failed' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void act(() => courierApi.retrySeller(seller.seller_id), 'The registration will be tried again.')}
                          className={plainButton}
                        >
                          Register again
                        </button>
                      )}
                      {(seller.status === 'failed' || seller.status === 'needs_code') && (
                        <InlineValue
                          label="Merchant code"
                          busy={busy}
                          onSave={(value) => void act(() => courierApi.setSellerCode(seller.seller_id, value), 'Merchant code saved.')}
                        />
                      )}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {!status && data && data.missing_details.length > 0 && (
        <div className="p-4 rounded-xl bg-warning/8 border border-warning/30 text-xs text-warning space-y-2">
          <p className="font-bold">Approved sellers without pickup details ({data.missing_details.length}):</p>
          <ul className="flex flex-wrap gap-2">
            {data.missing_details.map((seller) => (
              <li key={seller.seller_id}>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setEditing({ sellerId: seller.seller_id, name: seller.seller_name, details: EMPTY_PICKUP })}
                  className={plainButton}
                >
                  {seller.seller_name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

const ThanasTab: React.FC<ViewProps> = ({ canEdit, onShowToast }) => {
  const [thanas, setThanas] = useState<CourierThana[]>([]);
  const [areas, setAreas] = useState<Array<{ district: string; thana: string }>>([]);
  const [text, setText] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [search, setSearch] = useState('');
  const { busy, run } = useAction(onShowToast);

  const load = async () => {
    const data = await courierApi.getThanas();
    setThanas(data.thanas);
    setAreas(data.areas);
  };
  useEffect(() => {
    void run(load);
    // Load once when the tab opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unmatched = thanas.filter((row) => !row.courier_thana).length;
  const visible = thanas
    .filter((row) => showAll || !row.courier_thana)
    .filter((row) => `${row.district} ${row.thana}`.toLowerCase().includes(search.trim().toLowerCase()))
    .slice(0, 100);

  return (
    <div className="space-y-5">
      {canEdit && (
        <form
          className={cardClass}
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const { result } = await courierApi.importThanas(text);
              setText('');
              await load();
              onShowToast(`Imported ${result.imported} thanas. ${result.unmatched} of ours still need a match.`);
            });
          }}
        >
          <div>
            <h2 className="text-sm font-extrabold text-foreground">Import Paperfly&apos;s thana list</h2>
            <p className="text-xs text-muted-foreground mt-1">
              Paste one &quot;District, Thana&quot; pair on each line. This replaces the earlier list and keeps matches that are still valid.
            </p>
          </div>
          <textarea
            aria-label="Paperfly thana list"
            rows={5}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'Dhaka, Dhanmondi\nDhaka, Adabor'}
            className={`${inputClass} font-mono`}
          />
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? 'Working...' : 'Import and match'}
          </button>
        </form>
      )}
      <div className={cardClass}>
        <p className="text-xs font-semibold text-foreground">
          {areas.length === 0
            ? 'Import the list first. Orders cannot be sent until thanas are matched.'
            : `${thanas.length - unmatched} of ${thanas.length} thanas are matched.`}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <input aria-label="Search thanas" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className={`${inputClass} sm:max-w-64`} />
          <label className="inline-flex items-center gap-2 text-xs text-foreground">
            <Checkbox checked={showAll} onCheckedChange={(checked) => setShowAll(checked === true)} />
            Show matched thanas too
          </label>
        </div>
        <ul className="divide-y divide-border">
          {visible.map((row) => {
            const inDistrict = areas.filter((area) => area.district === (row.courier_district || row.district));
            const options = inDistrict.length > 0 ? inDistrict : areas;
            const value = row.courier_thana ? JSON.stringify({ district: row.courier_district, thana: row.courier_thana }) : '';
            return (
              <li key={row.thana_id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-foreground">
                  {row.thana}, {row.district}
                </span>
                <select
                  aria-label={`Paperfly name for ${row.thana}, ${row.district}`}
                  value={value}
                  disabled={!canEdit || busy || areas.length === 0}
                  onChange={(e) => {
                    const area = JSON.parse(e.target.value);
                    void run(async () => {
                      await courierApi.matchThana(row.thana_id, area);
                      await load();
                    }, 'Match saved.');
                  }}
                  className={`${inputClass} sm:max-w-64`}
                >
                  <option value="" disabled>
                    No match
                  </option>
                  {options.map((area) => (
                    <option key={`${area.district}|${area.thana}`} value={JSON.stringify({ district: area.district, thana: area.thana })}>
                      {area.thana}, {area.district}
                    </option>
                  ))}
                </select>
              </li>
            );
          })}
        </ul>
        {visible.length === 100 && <p className="text-xs text-muted-foreground">Showing the first 100. Search to find others.</p>}
      </div>
    </div>
  );
};

const SettingsTab: React.FC<ViewProps> = ({ canEdit, onShowToast }) => {
  const [settings, setSettings] = useState<CourierSettingsView | null>(null);
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [test, setTest] = useState<{ success: boolean; message: string } | null>(null);
  const { busy, run } = useAction(onShowToast);

  useEffect(() => {
    void run(async () => setSettings((await courierApi.getSettings()).settings));
    // Load once when the tab opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!settings) return <div className={cardClass}>{busy ? 'Loading...' : 'The settings could not be loaded.'}</div>;

  const save = (values: Record<string, unknown>, message: string) =>
    run(async () => {
      setSettings((await courierApi.saveSettings(values)).settings);
      setChanges({});
      setTest(null);
    }, message);
  const field = (name: keyof CourierSettingsView, label: string, placeholder = '') => (
    <label className="block text-xs font-bold text-foreground space-y-1.5">
      <span>{label}</span>
      <input
        value={changes[name] ?? String(settings[name] ?? '')}
        onChange={(e) => setChanges((prev) => ({ ...prev, [name]: e.target.value }))}
        placeholder={placeholder}
        className={inputClass}
      />
    </label>
  );
  const secret = (name: 'username' | 'password' | 'api_key' | 'payout_account_number', label: string) => (
    <label className="block text-xs font-bold text-foreground space-y-1.5">
      <span>{label}</span>
      <input
        type="password"
        autoComplete="new-password"
        value={changes[name] ?? ''}
        onChange={(e) => setChanges((prev) => ({ ...prev, [name]: e.target.value }))}
        placeholder={settings[`has_${name}`] ? `Saved (${settings[`${name}_masked`]}). Type to replace` : 'Not set'}
        className={inputClass}
      />
    </label>
  );
  const hasChanges = Object.keys(changes).length > 0;

  return (
    <div className="space-y-5">
      <div className={`${cardClass} sm:flex sm:items-center sm:justify-between sm:space-y-0 gap-4`}>
        <div>
          <h2 className="text-sm font-extrabold text-foreground">Paperfly is {settings.is_enabled ? 'on' : 'off'}</h2>
          <p className="text-xs text-muted-foreground mt-1">
            {settings.is_enabled
              ? 'Orders are sent automatically when they are ready for delivery.'
              : 'No orders are sent to Paperfly. Parcels already sent are not tracked while it is off.'}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || hasChanges}
              onClick={() =>
                void run(async () => {
                  const data = await courierApi.testConnection();
                  setTest(data.result);
                  setSettings(data.settings);
                })
              }
              className={plainButton}
            >
              Test connection
            </button>
            <button
              type="button"
              disabled={busy || hasChanges}
              onClick={() =>
                void save({ is_enabled: !settings.is_enabled }, settings.is_enabled ? 'Paperfly is off.' : 'Paperfly is on.')
              }
              className={primaryButton}
            >
              Turn {settings.is_enabled ? 'off' : 'on'}
            </button>
          </div>
        )}
      </div>
      {test && (
        <p
          role="status"
          className={`p-3 rounded-xl border text-xs font-semibold ${
            test.success ? 'bg-success/8 border-success/30 text-success' : 'bg-destructive/8 border-destructive/30 text-destructive'
          }`}
        >
          {test.message}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(changes, 'Courier settings saved.');
        }}
      >
        <fieldset disabled={!canEdit} className="space-y-5">
          <div className={cardClass}>
            <h2 className="text-sm font-extrabold text-foreground">Paperfly account</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {secret('username', 'Panel username')}
              {secret('password', 'Panel password')}
              {secret('api_key', 'API key (Paperflykey)')}
              {field('merchant_code', 'AR Market merchant code', 'M-1-0000')}
              {field('api_base_url', 'API address')}
            </div>
          </div>
          <div className={cardClass}>
            <div>
              <h2 className="text-sm font-extrabold text-foreground">Payout account</h2>
              <p className="text-xs text-muted-foreground mt-1">Paperfly pays the collected cash here. Every seller is registered with this account.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs font-bold text-foreground space-y-1.5">
                <span>Payout method</span>
                <select
                  value={changes.payout_mode ?? settings.payout_mode}
                  onChange={(e) => setChanges((prev) => ({ ...prev, payout_mode: e.target.value }))}
                  className={inputClass}
                >
                  <option value="">Choose a method</option>
                  <option value="beftn">Bank transfer (BEFTN)</option>
                  <option value="cash">Cash</option>
                  <option value="bkash">bKash</option>
                  <option value="rocket">Rocket</option>
                  <option value="nagad">Nagad</option>
                </select>
              </label>
              {field('payout_account_name', 'Account name')}
              {secret('payout_account_number', 'Account number')}
              {field('payout_bank_name', 'Bank name')}
              {field('payout_bank_branch', 'Branch')}
              {field('payout_routing_number', 'Routing number')}
            </div>
          </div>
          <div className={cardClass}>
            <div>
              <h2 className="text-sm font-extrabold text-foreground">Warehouse pickup for imports</h2>
              <p className="text-xs text-muted-foreground mt-1">Leave the address empty to use the address registered with Paperfly.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {field('warehouse_contact_name', 'Contact name')}
              {field('warehouse_phone', 'Phone number', '01712345678')}
              {field('warehouse_address', 'Address')}
              {field('warehouse_district', 'District', 'Dhaka')}
              {field('warehouse_thana', 'Thana')}
            </div>
          </div>
          {canEdit && (
            <button type="submit" disabled={busy || !hasChanges} className={primaryButton}>
              Save settings
            </button>
          )}
        </fieldset>
      </form>
    </div>
  );
};

export const ManageCourierView: React.FC<{ onShowToast: (message: string) => void }> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'manage-courier', 'edit');
  const [tab, setTab] = useState<TabKey>('shipments');

  useEffect(() => {
    // Earlier versions kept courier keys in the browser.
    localStorage.removeItem('armarket_courier_settings_v1');
  }, []);

  const Tab = { shipments: ShipmentsTab, sellers: SellersTab, thanas: ThanasTab, settings: SettingsTab }[tab];
  return (
    <div className="space-y-5 pb-16">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-foreground flex items-center gap-2">
          <Truck className="w-6 h-6 text-primary" />
          Manage Courier
        </h1>
        <p className="text-xs text-muted-foreground mt-1">Send orders with Paperfly and follow every parcel.</p>
      </div>
      <div role="tablist" aria-label="Courier sections" className="flex gap-2 overflow-x-auto">
        {TABS.map((item) => (
          <Button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            variant={tab === item.key ? 'default' : 'outline'}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <Tab canEdit={canEdit} onShowToast={onShowToast} />
    </div>
  );
};

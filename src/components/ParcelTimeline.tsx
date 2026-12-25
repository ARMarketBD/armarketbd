import React from 'react';
import { Truck } from 'lucide-react';

export interface CustomerParcel {
  parcel: number;
  courier: string;
  tracking_number: string | null;
  status: string;
  events: Array<{ type: string; occurred_at: string }>;
}

const EVENT_LABELS: Record<string, string> = {
  picked: 'Picked up from the seller',
  in_transit: 'On the way',
  received_at_point: 'Arrived at the local delivery point',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  returned: 'Returned',
  partial: 'Partly delivered',
  on_hold: 'Delivery is on hold',
  closed: 'Closed by the courier',
};

const STATUS_LABELS: Record<string, string> = { ...EVENT_LABELS, submitted: 'Waiting for pickup', picked: 'Picked up' };

export const ParcelTimeline: React.FC<{ parcels?: CustomerParcel[] }> = ({ parcels }) => {
  if (!parcels || parcels.length === 0) return null;
  return (
    <section className="bg-card rounded-3xl border border-border p-4 sm:p-6 shadow-sm space-y-4">
      <h3 className="text-sm font-black text-foreground flex items-center gap-2">
        <Truck className="w-4 h-4 text-primary" />
        <span>{parcels.length === 1 ? 'Your parcel' : `Your ${parcels.length} parcels`}</span>
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {parcels.map((parcel) => (
          <article key={parcel.parcel} className="rounded-2xl border border-border p-4 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <strong className="text-foreground">
                {parcels.length > 1 ? `Parcel ${parcel.parcel}: ` : ''}
                {STATUS_LABELS[parcel.status] || 'In progress'}
              </strong>
              <span className="text-muted-foreground">{parcel.courier}</span>
            </div>
            <p className="text-xs text-muted-foreground break-all">
              Tracking number: <span className="font-mono font-bold text-foreground">{parcel.tracking_number || 'Not available yet'}</span>
            </p>
            {parcel.events.length > 0 && (
              <ol className="border-l-2 border-primary/20 pl-4 space-y-3">
                {[...parcel.events].reverse().map((event, index) => (
                  <li key={`${event.type}-${event.occurred_at}`} className="relative text-xs">
                    <span
                      className={`absolute -left-[21px] top-1 w-2 h-2 rounded-full ${index === 0 ? 'bg-primary' : 'bg-muted-foreground/30'}`}
                    />
                    <div className="font-semibold text-foreground">{EVENT_LABELS[event.type] || 'Update'}</div>
                    <time dateTime={event.occurred_at} className="text-muted-foreground">
                      {new Date(event.occurred_at).toLocaleString()}
                    </time>
                  </li>
                ))}
              </ol>
            )}
          </article>
        ))}
      </div>
    </section>
  );
};

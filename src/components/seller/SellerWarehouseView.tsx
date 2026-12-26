import React, { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { CentralWarehouse, courierApi } from '../../services/courierApi';
import { Card } from '../ui/card';

/** Shows sellers where to send their parcels. The courier collects every parcel from there. */
export const SellerWarehouseView: React.FC = () => {
  const [warehouse, setWarehouse] = useState<CentralWarehouse | null>();
  const [error, setError] = useState('');

  useEffect(() => {
    courierApi
      .getCentralWarehouse()
      .then((res) => setWarehouse(res.warehouse))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <Card className="block p-5 sm:p-6 space-y-5 max-w-3xl gap-0 overflow-visible">
      <div>
        <h2 className="text-base font-bold text-foreground flex items-center gap-2">
          <MapPin className="w-5 h-5 text-primary" />
          AR Market BD Central Warehouse
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Send every order's parcel to this address. The courier collects it from here and delivers it to the customer. You do not need a courier account.
        </p>
      </div>
      {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
      {warehouse === undefined && !error && <p className="text-xs text-muted-foreground">Loading...</p>}
      {warehouse === null && (
        <p className="text-xs text-muted-foreground">The warehouse address is not available yet. Contact support before you send a parcel.</p>
      )}
      {warehouse && (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          {[
            ['Contact name', warehouse.name],
            ['Phone number', warehouse.phone],
            ['Address', warehouse.address],
            ['Thana and district', `${warehouse.thana}, ${warehouse.district}`],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-bold text-muted-foreground">{label}</dt>
              <dd className="font-semibold text-foreground break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
};

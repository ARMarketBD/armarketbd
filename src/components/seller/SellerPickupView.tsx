import React, { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { courierApi, PickupDetails } from '../../services/courierApi';
import { PickupDetailsForm } from '../PickupDetailsForm';
import { Card } from '../ui/card';

export const SellerPickupView: React.FC<{ onShowToast: (msg: string) => void }> = ({ onShowToast }) => {
  const [pickup, setPickup] = useState<PickupDetails | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    courierApi
      .getOwnPickup()
      .then((res) => setPickup(res.pickup))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <Card className="block p-5 sm:p-6 space-y-5 max-w-3xl gap-0 overflow-visible">
      <div>
        <h2 className="text-base font-bold text-foreground flex items-center gap-2">
          <MapPin className="w-5 h-5 text-primary" />
          Pickup details
        </h2>
        <p className="text-xs text-muted-foreground mt-1">Optional contact and address details for our team. The courier collects every parcel from the AR Market BD central warehouse, not from this address.</p>
      </div>
      {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
      {!pickup && !error && <p className="text-xs text-muted-foreground">Loading...</p>}
      {pickup && (
        <>
          <PickupDetailsForm
            initial={pickup}
            onSave={async (details) => {
              setPickup((await courierApi.saveOwnPickup(details)).pickup);
              onShowToast('Pickup details saved.');
            }}
          />
        </>
      )}
    </Card>
  );
};

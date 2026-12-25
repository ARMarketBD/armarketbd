import React, { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { courierApi, PickupDetails } from '../../services/courierApi';
import { PickupDetailsForm } from '../PickupDetailsForm';
import { Button } from '../ui/button';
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
        <p className="text-xs text-muted-foreground mt-1">The courier uses this address to collect your parcels.</p>
      </div>
      {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
      {!pickup && !error && <p className="text-xs text-muted-foreground">Loading...</p>}
      {pickup && (
        <>
          {!pickup.is_complete && (
            <p className="p-3 rounded-xl text-xs font-semibold bg-warning/8 border border-warning/30 text-warning">
              Add your pickup details. Your orders cannot be sent with the courier until then.
            </p>
          )}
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

/** Asks an approved seller to add pickup details. Shows nothing once they are complete. */
export const PickupReminder: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const [isMissing, setIsMissing] = useState(false);
  useEffect(() => {
    courierApi
      .getOwnPickup()
      .then((res) => setIsMissing(!res.pickup.is_complete))
      .catch(() => undefined);
  }, []);
  if (!isMissing) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-warning/8 border border-warning/30 text-warning">
      <p className="text-xs font-semibold">Add your pickup address so the courier can collect your parcels.</p>
      <Button
        type="button"
        onClick={onOpen}
      >
        Add pickup details
      </Button>
    </div>
  );
};

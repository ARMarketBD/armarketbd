import React, { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { courierApi, PickupDetails } from '../../services/courierApi';
import { PickupDetailsForm } from '../PickupDetailsForm';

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
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 max-w-3xl">
      <div>
        <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
          <MapPin className="w-5 h-5 text-[#008080]" />
          Pickup details
        </h2>
        <p className="text-xs text-slate-500 mt-1">The courier uses this address to collect your parcels.</p>
      </div>
      {error && <p className="text-xs font-semibold text-rose-700">{error}</p>}
      {!pickup && !error && <p className="text-xs text-slate-500">Loading...</p>}
      {pickup && (
        <>
          {!pickup.is_complete && (
            <p className="p-3 rounded-xl text-xs font-semibold bg-amber-50 border border-amber-200 text-amber-900">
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
    </div>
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
    <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900">
      <p className="text-xs font-semibold">Add your pickup address so the courier can collect your parcels.</p>
      <button
        type="button"
        onClick={onOpen}
        className="px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold cursor-pointer"
      >
        Add pickup details
      </button>
    </div>
  );
};

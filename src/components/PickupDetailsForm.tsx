import React, { useState } from 'react';
import { PickupDetails } from '../services/courierApi';
import { resolveActiveThanasForDistrict, usePublicLocations } from '../services/locationService';

const inputClass =
  'w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-[#008080] disabled:opacity-60';

export const EMPTY_PICKUP: PickupDetails = {
  contact_name: '',
  contact_phone: '',
  pickup_address: '',
  pickup_district: '',
  pickup_thana: '',
  product_nature: '',
};

interface PickupDetailsFormProps {
  initial: PickupDetails;
  onSave: (details: PickupDetails) => Promise<void>;
}

/** Used by sellers for their own details, and by admins to correct them. */
export const PickupDetailsForm: React.FC<PickupDetailsFormProps> = ({ initial, onSave }) => {
  const [details, setDetails] = useState<PickupDetails>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { locations } = usePublicLocations();
  const thanas = resolveActiveThanasForDistrict(locations, details.pickup_district);
  const set = (field: keyof PickupDetails, value: string) => setDetails((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSave(details);
    } catch (err: any) {
      setError(err?.message || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const text = (field: keyof PickupDetails, label: string, placeholder: string, type = 'text') => (
    <label className="block text-xs font-bold text-slate-700 space-y-1.5">
      <span>{label}</span>
      <input
        type={type}
        required
        value={String(details[field] || '')}
        onChange={(e) => set(field, e.target.value)}
        placeholder={placeholder}
        className={inputClass}
      />
    </label>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {text('contact_name', 'Contact name', 'Who hands over the parcels')}
        {text('contact_phone', 'Phone number', '01712345678', 'tel')}
        <label className="block text-xs font-bold text-slate-700 space-y-1.5">
          <span>District</span>
          <select
            required
            value={details.pickup_district}
            onChange={(e) => setDetails((prev) => ({ ...prev, pickup_district: e.target.value, pickup_thana: '' }))}
            className={inputClass}
          >
            <option value="">Choose a district</option>
            {locations.bdDistricts.map((district) => (
              <option key={district.id} value={district.name}>
                {district.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-bold text-slate-700 space-y-1.5">
          <span>Thana</span>
          <select
            required
            value={details.pickup_thana}
            disabled={!details.pickup_district}
            onChange={(e) => set('pickup_thana', e.target.value)}
            className={inputClass}
          >
            <option value="">{details.pickup_district ? 'Choose a thana' : 'Choose a district first'}</option>
            {thanas.map((thana) => (
              <option key={thana} value={thana}>
                {thana}
              </option>
            ))}
          </select>
        </label>
      </div>
      {text('pickup_address', 'Pickup address', 'House, road and area')}
      {text('product_nature', 'Product type', 'For example clothes or electronics')}
      {error && (
        <p role="alert" className="p-3 rounded-xl text-xs font-semibold bg-rose-50 border border-rose-200 text-rose-800">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={saving}
        className="px-5 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
      >
        {saving ? 'Saving...' : 'Save pickup details'}
      </button>
    </form>
  );
};

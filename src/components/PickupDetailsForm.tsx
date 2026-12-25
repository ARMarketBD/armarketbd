import React, { useState } from 'react';
import { PickupDetails } from '../services/courierApi';
import { resolveActiveThanasForDistrict, usePublicLocations } from '../services/locationService';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { NativeSelect, NativeSelectOption } from './ui/native-select';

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
    <label className="block text-xs font-bold text-foreground space-y-1.5">
      <span>{label}</span>
      <Input
        type={type}
        required
        value={String(details[field] || '')}
        onChange={(e) => set(field, e.target.value)}
        placeholder={placeholder}
        
      />
    </label>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {text('contact_name', 'Contact name', 'Who hands over the parcels')}
        {text('contact_phone', 'Phone number', '01712345678', 'tel')}
        <label className="block text-xs font-bold text-foreground space-y-1.5">
          <span>District</span>
          <NativeSelect
            required
            value={details.pickup_district}
            onChange={(e) => setDetails((prev) => ({ ...prev, pickup_district: e.target.value, pickup_thana: '' }))}
            className="w-full"
          >
            <NativeSelectOption value="">Choose a district</NativeSelectOption>
            {locations.bdDistricts.map((district) => (
              <NativeSelectOption key={district.id} value={district.name}>
                {district.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className="block text-xs font-bold text-foreground space-y-1.5">
          <span>Thana</span>
          <NativeSelect
            required
            value={details.pickup_thana}
            disabled={!details.pickup_district}
            onChange={(e) => set('pickup_thana', e.target.value)}
            className="w-full"
          >
            <NativeSelectOption value="">{details.pickup_district ? 'Choose a thana' : 'Choose a district first'}</NativeSelectOption>
            {thanas.map((thana) => (
              <NativeSelectOption key={thana} value={thana}>
                {thana}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
      </div>
      {text('pickup_address', 'Pickup address', 'House, road and area')}
      {text('product_nature', 'Product type', 'For example clothes or electronics')}
      {error && (
        <p role="alert" className="p-3 rounded-xl text-xs font-semibold bg-destructive/8 border border-destructive/30 text-destructive">
          {error}
        </p>
      )}
      <Button
        type="submit"
        disabled={saving}
        size="lg"
      >
        {saving ? 'Saving...' : 'Save pickup details'}
      </Button>
    </form>
  );
};

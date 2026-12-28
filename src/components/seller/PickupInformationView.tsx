import React, { useEffect, useState } from 'react';
import { MapPin, Phone, Save, RefreshCw } from 'lucide-react';
import { secureFetch } from '../../services/authApi';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';

interface PickupInformationViewProps {
  onShowToast: (message: string) => void;
  onSaved?: (pickup: { pickup_address: string; pickup_phone: string }) => void;
}

export const PickupInformationView: React.FC<PickupInformationViewProps> = ({ onShowToast, onSaved }) => {
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await secureFetch('/api/seller/pickup-information');
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not load Pickup Information.');
      setAddress(data.pickup?.pickup_address || '');
      setPhone(data.pickup?.pickup_phone || '');
    } catch (err: any) {
      setError(err?.message || 'Could not load Pickup Information.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!address.trim() || !phone.trim()) {
      onShowToast('Pickup Address and Pickup Phone Number are required.');
      return;
    }
    setSaving(true);
    try {
      const response = await secureFetch('/api/seller/pickup-information', {
        method: 'PUT',
        body: JSON.stringify({ pickup_address: address.trim(), pickup_phone: phone.trim() }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not save Pickup Information.');
      setAddress(data.pickup.pickup_address);
      setPhone(data.pickup.pickup_phone);
      onSaved?.(data.pickup);
      onShowToast('Pickup Information updated successfully.');
    } catch (err: any) {
      onShowToast(err?.message || 'Could not save Pickup Information.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="block max-w-3xl space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
          <MapPin className="h-5 w-5 text-primary" /> Pickup Information
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Keep your current pickup address and phone number here. Admin exports the latest saved information with orders already sent to the courier.
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          This information is used only for manual Excel/CSV export. It is not sent to Paperfly or any other courier API.
        </p>
      </div>
      {error && <p className="text-sm font-medium text-destructive">{error}</p>}
      {loading ? <p className="text-sm text-muted-foreground">Loading Pickup Information...</p> : (
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="seller-pickup-address">Pickup Address</Label>
            <Textarea id="seller-pickup-address" required maxLength={300} rows={4}
              value={address} onChange={(event) => setAddress(event.target.value)}
              placeholder="House, road, area, district" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="seller-pickup-phone">Pickup Phone Number</Label>
            <div className="relative">
              <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input id="seller-pickup-phone" required type="tel" maxLength={20} className="pl-9"
                value={phone} onChange={(event) => setPhone(event.target.value)}
                placeholder="01XXXXXXXXX" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Pickup Information'}
            </Button>
            <Button type="button" variant="outline" disabled={saving} onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
};

import React, { useState, useEffect, useCallback } from 'react';
import {
  Truck,
  Scale,
  Search,
  RotateCcw,
  Save,
  MapPin,
  Sparkles,
  Zap,
  AlertTriangle,
} from 'lucide-react';
import {
  deliverySettingsService,
  DeliverySettingsConfig,
  DistrictDeliveryRate,
  INITIAL_DISTRICTS,
} from '../../../services/deliverySettings';
import { secureFetch } from '../../../services/authApi';
import { LOCATION_UPDATED_EVENT, notifyLocationsUpdated } from '../../../services/locationService';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';

interface DeliverySettingsViewProps {
  onShowToast: (message: string) => void;
}

export const DeliverySettingsView: React.FC<DeliverySettingsViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'delivery-settings', 'edit');
  const [config, setConfig] = useState<DeliverySettingsConfig>(deliverySettingsService.getSettings());
  const [globalExtraPerKg, setGlobalExtraPerKg] = useState<number>(30);
  const [districts, setDistricts] = useState<DistrictDeliveryRate[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedDivision, setSelectedDivision] = useState<string>('all');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const loadDeliverySettings = useCallback(async () => {
    const loaded = deliverySettingsService.getSettings();
    setConfig(loaded);
    setGlobalExtraPerKg(loaded.global_extra_per_kg || 30);
    setDistricts(loaded.district_base_rates || INITIAL_DISTRICTS);

    try {
      let res = await secureFetch('/api/admin/delivery-settings');
      if (!res.ok) {
        res = await fetch('/api/delivery-settings');
      }
      if (res.ok) {
        const data = await res.json();
        if (data?.success && data?.settings && Array.isArray(data.settings.district_base_rates)) {
          const configuredOnlySettings: DeliverySettingsConfig = {
            ...data.settings,
            district_base_rates: data.settings.district_base_rates.filter(
              (d: DistrictDeliveryRate) => d.is_charge_configured !== false
            ),
          };
          if (configuredOnlySettings.district_base_rates.length > 0) {
            deliverySettingsService.saveSettings(configuredOnlySettings);
          }
          setConfig(data.settings);
          setGlobalExtraPerKg(data.settings.global_extra_per_kg ?? 30);
          setDistricts(data.settings.district_base_rates);
        }
      }
    } catch {
      // Fallback to local cached settings
    }
  }, []);

  useEffect(() => {
    loadDeliverySettings();
    window.addEventListener(LOCATION_UPDATED_EVENT, loadDeliverySettings);
    return () => window.removeEventListener(LOCATION_UPDATED_EVENT, loadDeliverySettings);
  }, [loadDeliverySettings]);

  const unconfiguredCount = districts.filter((d) => d.is_charge_configured === false).length;
  const configuredCount = districts.length - unconfiguredCount;

  // Filtered districts list based on search and division
  const filteredDistricts = districts.filter((d) => {
    const matchSearch =
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.bn_name || '').includes(searchQuery) ||
      (d.division || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchDivision =
      selectedDivision === 'all' ||
      (d.division || '').toLowerCase() === selectedDivision.toLowerCase();
    return matchSearch && matchDivision;
  });

  // Handle individual district base charge change (supports clearing to Not Configured)
  const handleDistrictChargeInput = (id: string, rawVal: string) => {
    const trimmed = rawVal.trim();
    setDistricts((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d;
        if (trimmed === '') {
          return {
            ...d,
            base_charge: 0,
            configured_charge: null,
            is_charge_configured: false,
          };
        }
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed) || parsed < 0) return d;
        const val = Math.max(0, parsed);
        return {
          ...d,
          base_charge: val,
          configured_charge: val,
          is_charge_configured: true,
        };
      })
    );
  };

  // Quick Bulk Actions
  const handleSetBulkOutsideDhaka = (amount: number) => {
    setDistricts((prev) =>
      prev.map((d) =>
        d.is_inside_dhaka
          ? d
          : {
              ...d,
              base_charge: amount,
              configured_charge: amount,
              is_charge_configured: true,
            }
      )
    );
    onShowToast(`Updated base charge to ৳${amount} for all districts outside Dhaka!`);
  };

  const handleResetDefaults = () => {
    const defaultById = new Map(INITIAL_DISTRICTS.map((d) => [d.id.toLowerCase(), d.base_charge]));
    setDistricts((prev) =>
      prev.map((d) => {
        const defCharge = defaultById.get(d.id.toLowerCase());
        if (defCharge !== undefined) {
          return {
            ...d,
            base_charge: defCharge,
            configured_charge: defCharge,
            is_charge_configured: true,
          };
        }
        return d;
      })
    );
    setGlobalExtraPerKg(30);
    onShowToast('Reset Bangladesh districts & weight charges to standard defaults!');
  };

  const handleSaveSettings = async () => {
    setIsSaving(true);
    const updatedConfig: DeliverySettingsConfig = {
      global_extra_per_kg: globalExtraPerKg,
      district_base_rates: districts,
      updated_at: new Date().toISOString(),
    };
    try {
      const res = await secureFetch('/api/admin/delivery-settings', {
        method: 'PUT',
        body: JSON.stringify(updatedConfig),
      });
      const data = await res.json().catch(() => ({}));
      const persisted: DeliverySettingsConfig =
        data?.success && data?.settings ? data.settings : updatedConfig;
      const checkoutConfigured = {
        ...persisted,
        district_base_rates: persisted.district_base_rates.filter(
          (d) => d.is_charge_configured !== false
        ),
      };
      if (checkoutConfigured.district_base_rates.length > 0) {
        deliverySettingsService.saveSettings(checkoutConfigured);
      }
      setConfig(persisted);
      setDistricts(persisted.district_base_rates);
      setGlobalExtraPerKg(persisted.global_extra_per_kg ?? globalExtraPerKg);
      notifyLocationsUpdated();
      onShowToast('Delivery Settings & Smart Grouping engine rules saved successfully!');
    } catch {
      deliverySettingsService.saveSettings(updatedConfig);
      setConfig(updatedConfig);
      onShowToast('Delivery Settings saved locally.');
    } finally {
      setIsSaving(false);
    }
  };

  const divisionsList = [
    'all',
    ...Array.from(
      new Set([
        'Dhaka',
        'Chattogram',
        'Rajshahi',
        'Khulna',
        'Barishal',
        'Sylhet',
        'Rangpur',
        'Mymensingh',
        ...districts.map((d) => d.division).filter(Boolean),
      ])
    ),
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-200 pb-12">
      {/* 1. Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 mb-1.5">
            <Truck className="w-3.5 h-3.5" />
            <span>Shipping & Logistics Settings</span>
          </div>
          <h1 className="text-2xl font-black text-foreground tracking-tight font-display">
            Advanced District & Weight-Based Delivery Settings
          </h1>
          <p className="text-xs text-muted-foreground max-w-2xl mt-1">
            Configure base delivery rates for all active Bangladesh districts ({districts.length} synced from Central Location Management), set global extra per-KG weight charges, and manage smart order grouping checkout calculations.
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2 self-start md:self-auto">
            <Button
              type="button"
              onClick={handleResetDefaults}
              variant="secondary" size="lg"
            >
              <RotateCcw data-icon="inline-start" />
              <span>Reset Defaults</span>
            </Button>

            <Button
              type="button"
              onClick={handleSaveSettings}
              disabled={isSaving}
              size="lg"
            >
              {isSaving ? (
                <RotateCcw data-icon="inline-start" className="animate-spin" />
              ) : (
                <Save data-icon="inline-start" />
              )}
              <span>Save Settings</span>
            </Button>
          </div>
        )}
      </div>

      {unconfiguredCount > 0 && (
        <div className="p-4 rounded-2xl bg-warning/8 border border-warning/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-warning">
          <div className="flex items-start sm:items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>{unconfiguredCount}</strong> Bangladesh district{unconfiguredCount === 1 ? ' is' : 's are'} synced as <strong>Not Configured</strong>. Unconfigured districts stay hidden on the Checkout page until a delivery charge is entered and saved.
            </span>
          </div>
          <span className="font-mono font-bold text-warning shrink-0">
            {configuredCount}/{districts.length} Ready
          </span>
        </div>
      )}

      {/* 2. Global Extra Weight & Formula Explainer Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Global Weight Charge Input Card */}
        <div className="bg-card p-6 rounded-2xl border border-border shadow-2xs space-y-4">
          <div className="flex items-center gap-2.5 text-primary">
            <div className="p-2.5 rounded-xl bg-primary/8 border border-primary/30">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-foreground">Global Extra Per KG Charge</h3>
              <p className="text-[11px] text-muted-foreground">Applied when shipment weight exceeds 1.0 KG</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1.5">
              Extra Charge per Additional KG (BDT / ৳)
            </label>
            <div className="relative">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 font-extrabold text-primary text-sm">
                ৳
              </div>
              <Input
                type="number"
                min="0"
                step="1"
                disabled={!canEdit}
                value={globalExtraPerKg}
                onChange={(e) => setGlobalExtraPerKg(Math.max(0, Number(e.target.value)))}
                className="pl-8 pr-16"
              />
              <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                / KG
              </div>
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground leading-relaxed bg-warning/6 border border-warning/30 p-3 rounded-xl text-warning">
            <strong>Note:</strong> The first <strong>1.0 KG</strong> is included in the District Base Charge. Weights above 1.0 KG incur this <strong>৳{globalExtraPerKg}/KG</strong> rate across all configured Bangladesh districts.
          </p>
        </div>

        {/* Dynamic Formula Explainer */}
        <div className="lg:col-span-2 bg-foreground text-background p-6 rounded-2xl shadow-md relative overflow-hidden flex flex-col justify-between">
          <div className="absolute -right-10 -top-10 w-40 h-40 bg-primary/20 rounded-full blur-2xl pointer-events-none" />

          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-background/85 font-extrabold text-xs uppercase tracking-wider">
                <Zap className="w-4 h-4 text-background/85" />
                <span>Server-Side Delivery Formula Rules</span>
              </div>
              <span className="text-[10px] bg-primary/20 text-background/85 border border-primary/30 px-2 py-0.5 rounded-full font-mono">
                Smart Grouping Engine Active
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs mt-2">
              <div className="p-3.5 rounded-xl bg-black/80 border border-border space-y-1">
                <div className="font-bold text-white/80 text-xs">Retail & Wholesale Products</div>
                <div className="font-mono text-[11px] text-white/80">
                  Delivery = District Base Charge + ((Total Weight - 1) × ৳{globalExtraPerKg})
                </div>
                <div className="text-[10px] text-white/65">
                  (If Total Weight ≤ 1.0 KG, Extra Weight Charge is ৳0)
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-black/80 border border-border space-y-1">
                <div className="font-bold text-white/80 text-xs">Importer Segment Products</div>
                <div className="font-mono text-[11px] text-rating">
                  Total Delivery = BD Import Cost + BD Delivery Charge
                </div>
                <div className="text-[10px] text-white/65">
                  (Includes Bonded customs clearance + door-to-door courier)
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-background/20 flex flex-wrap items-center justify-between text-[11px] text-background/65 gap-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-background/85" />
              <span>Items from the same seller share 1 Base Charge & combined weight at Checkout</span>
            </div>
            <span className="font-mono text-background/85 font-bold">
              {configuredCount} / {districts.length} Bangladesh Districts Configured
            </span>
          </div>
        </div>
      </div>

      {/* 3. District Base Delivery Charge Table Section */}
      <div className="bg-card rounded-2xl border border-border shadow-2xs overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-5 border-b border-border bg-muted/50 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-base text-foreground flex items-center gap-2">
                <MapPin className="w-4 h-4 text-primary" />
                <span>Bangladesh District Base Delivery Charge Table ({districts.length} Districts)</span>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Auto-synced with active Bangladesh districts from Location Management (international districts are excluded automatically).
              </p>
            </div>

            {/* Quick Bulk Setting Presets */}
            {canEdit && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  Quick Presets:
                </span>
                <Button
                  type="button"
                  onClick={() => handleSetBulkOutsideDhaka(120)}
                  variant="outline" size="sm"
                >
                  Outside Dhaka = ৳120
                </Button>
                <Button
                  type="button"
                  onClick={() => handleSetBulkOutsideDhaka(130)}
                  variant="outline" size="sm"
                >
                  Outside Dhaka = ৳130
                </Button>
              </div>
            )}
          </div>

          {/* Filter and Search Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 relative">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search district name (e.g. Rajshahi, Dhaka, Chattogram)..."
                className="pl-10"
              />
            </div>

            <div>
              <NativeSelect
                value={selectedDivision}
                onChange={(e) => setSelectedDivision(e.target.value)}
                className="w-full"
              >
                <NativeSelectOption value="all">All Divisions / Regions</NativeSelectOption>
                {divisionsList.slice(1).map((div) => (
                  <NativeSelectOption key={div} value={div}>
                    {div} Division
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          </div>
        </div>

        {/* Districts Table */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>District Name</TableHead>
                <TableHead>Division</TableHead>
                <TableHead>Zone & Status</TableHead>
                <TableHead className="text-right">Base Charge (1st 1.0 KG Included)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDistricts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground font-semibold whitespace-normal">
                    No active Bangladesh district found matching "{searchQuery}".
                  </TableCell>
                </TableRow>
              ) : (
                filteredDistricts.map((district, idx) => {
                  const isUnconfigured = district.is_charge_configured === false;
                  return (
                    <TableRow
                      key={district.id}
                    >
                      <TableCell className="font-mono text-muted-foreground whitespace-normal">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-extrabold text-foreground whitespace-normal">
                        <span>{district.name}</span>
                      </TableCell>
                      <TableCell className="text-muted-foreground font-semibold whitespace-normal">
                        {district.division ? `${district.division} Division` : 'Bangladesh'}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {district.is_inside_dhaka ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-primary/14 text-primary border border-primary/30">
                              Inside Dhaka
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-muted text-muted-foreground border border-border">
                              Outside Dhaka
                            </span>
                          )}
                          {isUnconfigured && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-warning/14 text-warning border border-warning/30">
                              Not Configured
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right whitespace-normal">
                        <div className="inline-flex items-center gap-1">
                          <span className="font-extrabold text-muted-foreground text-xs">৳</span>
                          <Input
                            type="number"
                            min="0"
                            step="5"
                            disabled={!canEdit}
                            placeholder="Not set"
                            value={isUnconfigured ? '' : district.base_charge}
                            onChange={(e) =>
                              handleDistrictChargeInput(district.id, e.target.value)
                            }
                            className="w-24 text-right"
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Table Footer */}
        <div className="p-4 bg-muted border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <div>
            Showing <strong>{filteredDistricts.length}</strong> of <strong>{districts.length} Active BD Districts</strong>
          </div>
          {canEdit && (
            <Button
              type="button"
              onClick={handleSaveSettings}
              disabled={isSaving}
            >
              <Save data-icon="inline-start" />
              <span>Save Delivery Settings</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};


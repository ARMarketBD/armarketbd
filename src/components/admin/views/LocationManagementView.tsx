import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  MapPin,
  Globe,
  Building2,
  Navigation,
  Sliders,
  Plus,
  Edit3,
  Trash2,
  Search,
  Save,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  X,
  Lock,
} from 'lucide-react';
import {
  locationAdminApi,
  LocationCountry,
  LocationDistrict,
  LocationThana,
  LocationDisplaySettingRow,
  LocationPageKey,
} from '../../../services/locationService';
import { AdminViewKey } from '../AdminSidebar';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Checkbox } from '../../ui/checkbox';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';
import { Card } from '../../ui/card';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '../../ui/empty';
import { Badge } from '../../ui/badge';
import { Label } from '../../ui/label';

export type LocationSectionMode =
  | 'countries'
  | 'districts'
  | 'thanas'
  | 'display-settings';

interface LocationManagementViewProps {
  mode: LocationSectionMode;
  onNavigateView: (view: AdminViewKey) => void;
  onShowToast: (msg: string) => void;
}

export const LocationManagementView: React.FC<LocationManagementViewProps> = ({
  mode,
  onNavigateView,
  onShowToast,
}) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [countries, setCountries] = useState<LocationCountry[]>([]);
  const [districts, setDistricts] = useState<LocationDistrict[]>([]);
  const [thanas, setThanas] = useState<LocationThana[]>([]);
  const [displaySettings, setDisplaySettings] = useState<LocationDisplaySettingRow[]>([]);

  // Scoped selections & search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [selectedCountryId, setSelectedCountryId] = useState<string>('bd');
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('dhaka');

  // Country Add/Edit modal state
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [editingCountry, setEditingCountry] = useState<LocationCountry | null>(null);
  const [countryNameInput, setCountryNameInput] = useState('');
  const [countryCodeInput, setCountryCodeInput] = useState('');
  const [countryActiveInput, setCountryActiveInput] = useState(true);

  // District Add/Edit modal state
  const [districtModalOpen, setDistrictModalOpen] = useState(false);
  const [editingDistrict, setEditingDistrict] = useState<LocationDistrict | null>(null);
  const [distNameInput, setDistNameInput] = useState('');
  const [distBnNameInput, setDistBnNameInput] = useState('');
  const [distDivisionInput, setDistDivisionInput] = useState('');
  const [distInsideDhakaInput, setDistInsideDhakaInput] = useState(false);
  const [distActiveInput, setDistActiveInput] = useState(true);

  // Thana Add/Edit modal state
  const [thanaModalOpen, setThanaModalOpen] = useState(false);
  const [editingThana, setEditingThana] = useState<LocationThana | null>(null);
  const [thanaNameInput, setThanaNameInput] = useState('');
  const [thanaActiveInput, setThanaActiveInput] = useState(true);

  // RBAC tab permissions
  const perms = useMemo(
    () =>
      Array.isArray(user?.permissions)
        ? user.permissions.map((p) => String(p).toLowerCase().trim())
        : [],
    [user]
  );
  const hasGranularLocationView = hasModuleActionPermission(user, 'location-management', 'view');
  const canCreate = hasModuleActionPermission(user, 'location-management', 'create');
  const canEdit = hasModuleActionPermission(user, 'location-management', 'edit');
  const canDelete = hasModuleActionPermission(user, 'location-management', 'delete');
  const canViewDeliverySettings = hasModuleActionPermission(user, 'delivery-settings', 'view');

  const isFullAdmin =
    !user?.admin_type ||
    user.admin_type === 'super_admin' ||
    user.admin_type === 'general_admin' ||
    perms.includes('all') ||
    perms.includes('super_admin_access') ||
    perms.includes('location:manage') ||
    perms.includes('location-management') ||
    hasGranularLocationView;

  const canCountries =
    isFullAdmin || perms.includes('location:countries') || perms.includes('location-management-countries');
  const canDistricts =
    isFullAdmin || perms.includes('location:districts') || perms.includes('location-management-districts');
  const canThanas =
    isFullAdmin || perms.includes('location:thanas') || perms.includes('location-management-thanas');
  const canDisplaySettings =
    isFullAdmin ||
    perms.includes('location:display_settings') ||
    perms.includes('location-management-display');

  const loadCountriesAndDisplay = useCallback(async () => {
    setLoading(true);
    try {
      const [countryList, displayList] = await Promise.all([
        locationAdminApi.getCountries(),
        locationAdminApi.getDisplaySettings(),
      ]);
      setCountries(countryList);
      setDisplaySettings(displayList);

      if (countryList.length > 0) {
        setSelectedCountryId((prev) => {
          if (prev && countryList.some((c) => c.id === prev)) return prev;
          const bd = countryList.find((c) => c.code === 'BD' || c.id === 'bd');
          return bd ? bd.id : countryList[0].id;
        });
      }
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to load Central Location Data.');
    } finally {
      setLoading(false);
    }
  }, [onShowToast]);

  const loadDistrictsForCountry = useCallback(
    async (countryId: string) => {
      if (!countryId) {
        setDistricts([]);
        return;
      }
      try {
        const list = await locationAdminApi.getDistricts(countryId);
        setDistricts(list);
        setSelectedDistrictId((prev) => {
          if (prev && list.some((d) => d.id === prev)) return prev;
          return list[0]?.id || '';
        });
      } catch (err: any) {
        onShowToast(err?.message || 'Failed to load districts.');
      }
    },
    [onShowToast]
  );

  const loadThanasForDistrict = useCallback(
    async (districtId: string) => {
      if (!districtId) {
        setThanas([]);
        return;
      }
      try {
        const list = await locationAdminApi.getThanas(districtId);
        setThanas(list);
      } catch (err: any) {
        onShowToast(err?.message || 'Failed to load thanas.');
      }
    },
    [onShowToast]
  );

  useEffect(() => {
    loadCountriesAndDisplay();
  }, [loadCountriesAndDisplay]);

  useEffect(() => {
    if (selectedCountryId) {
      loadDistrictsForCountry(selectedCountryId);
    }
  }, [selectedCountryId, loadDistrictsForCountry]);

  useEffect(() => {
    if (mode === 'thanas' && selectedDistrictId) {
      loadThanasForDistrict(selectedDistrictId);
    }
  }, [mode, selectedDistrictId, loadThanasForDistrict]);

  useEffect(() => {
    setSearchQuery('');
    setStatusFilter('all');
  }, [mode]);

  const selectedCountry = useMemo(
    () => countries.find((c) => c.id === selectedCountryId) || null,
    [countries, selectedCountryId]
  );

  const selectedDistrict = useMemo(
    () => districts.find((d) => d.id === selectedDistrictId) || null,
    [districts, selectedDistrictId]
  );

  // Filtered collections
  const filteredCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return countries.filter((c) => {
      if (statusFilter === 'active' && !c.is_active) return false;
      if (statusFilter === 'inactive' && c.is_active) return false;
      if (q) {
        return c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
      }
      return true;
    });
  }, [countries, searchQuery, statusFilter]);

  const filteredDistricts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return districts.filter((d) => {
      if (statusFilter === 'active' && !d.is_active) return false;
      if (statusFilter === 'inactive' && d.is_active) return false;
      if (q) {
        return (
          d.name.toLowerCase().includes(q) ||
          String(d.bn_name || '').toLowerCase().includes(q) ||
          String(d.division || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [districts, searchQuery, statusFilter]);

  const filteredThanas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return thanas.filter((t) => {
      if (statusFilter === 'active' && !t.is_active) return false;
      if (statusFilter === 'inactive' && t.is_active) return false;
      if (q) return t.name.toLowerCase().includes(q);
      return true;
    });
  }, [thanas, searchQuery, statusFilter]);

  // Country handlers
  const openAddCountry = () => {
    if (!canCreate) return;
    setEditingCountry(null);
    setCountryNameInput('');
    setCountryCodeInput('');
    setCountryActiveInput(true);
    setCountryModalOpen(true);
  };

  const openEditCountry = (c: LocationCountry) => {
    if (!canEdit) return;
    setEditingCountry(c);
    setCountryNameInput(c.name);
    setCountryCodeInput(c.code);
    setCountryActiveInput(c.is_active);
    setCountryModalOpen(true);
  };

  const handleSaveCountry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCountry ? !canEdit : !canCreate) return;
    setSubmitting(true);
    try {
      if (editingCountry) {
        await locationAdminApi.updateCountry(editingCountry.id, {
          name: countryNameInput.trim(),
          code: countryCodeInput.trim().toUpperCase(),
          is_active: countryActiveInput,
        });
        onShowToast(`Country "${countryNameInput.trim()}" updated.`);
      } else {
        await locationAdminApi.createCountry({
          name: countryNameInput.trim(),
          code: countryCodeInput.trim().toUpperCase(),
          is_active: countryActiveInput,
        });
        onShowToast(`Country "${countryNameInput.trim()}" added.`);
      }
      setCountryModalOpen(false);
      await loadCountriesAndDisplay();
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to save country.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleCountry = async (c: LocationCountry) => {
    if (!canEdit) return;
    try {
      await locationAdminApi.toggleCountryStatus(c.id, !c.is_active);
      onShowToast(`Country "${c.name}" marked as ${!c.is_active ? 'Active' : 'Inactive'}.`);
      await loadCountriesAndDisplay();
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to update status.');
    }
  };

  const handleDeleteCountry = async (c: LocationCountry) => {
    if (!canDelete) return;
    try {
      await locationAdminApi.deleteCountry(c.id);
      onShowToast(`Country "${c.name}" deleted.`);
      await loadCountriesAndDisplay();
    } catch (err: any) {
      onShowToast(err?.message || 'Cannot delete country.');
    }
  };

  // District handlers
  const openAddDistrict = () => {
    if (!canCreate) return;
    setEditingDistrict(null);
    setDistNameInput('');
    setDistBnNameInput('');
    setDistDivisionInput(selectedCountry?.code === 'BD' ? 'Dhaka' : selectedCountry?.name || '');
    setDistInsideDhakaInput(false);
    setDistActiveInput(true);
    setDistrictModalOpen(true);
  };

  const openEditDistrict = (d: LocationDistrict) => {
    if (!canEdit) return;
    setEditingDistrict(d);
    setDistNameInput(d.name);
    setDistBnNameInput(d.bn_name || '');
    setDistDivisionInput(d.division || '');
    setDistInsideDhakaInput(Boolean(d.is_inside_dhaka));
    setDistActiveInput(d.is_active);
    setDistrictModalOpen(true);
  };

  const handleSaveDistrict = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingDistrict ? !canEdit : !canCreate) return;
    setSubmitting(true);
    try {
      if (editingDistrict) {
        await locationAdminApi.updateDistrict(editingDistrict.id, {
          name: distNameInput.trim(),
          bn_name: distBnNameInput.trim(),
          division: distDivisionInput.trim(),
          is_inside_dhaka: distInsideDhakaInput,
          is_active: distActiveInput,
        });
        onShowToast(`District "${distNameInput.trim()}" updated.`);
      } else {
        await locationAdminApi.createDistrict({
          country_id: selectedCountryId,
          name: distNameInput.trim(),
          bn_name: distBnNameInput.trim(),
          division: distDivisionInput.trim(),
          is_inside_dhaka: distInsideDhakaInput,
          is_active: distActiveInput,
        });
        onShowToast(`District "${distNameInput.trim()}" added.`);
      }
      setDistrictModalOpen(false);
      await loadDistrictsForCountry(selectedCountryId);
      await loadCountriesAndDisplay();
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to save district.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleDistrict = async (d: LocationDistrict) => {
    if (!canEdit) return;
    try {
      await locationAdminApi.toggleDistrictStatus(d.id, !d.is_active);
      onShowToast(`District "${d.name}" marked as ${!d.is_active ? 'Active' : 'Inactive'}.`);
      await loadDistrictsForCountry(selectedCountryId);
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to update district status.');
    }
  };

  const handleDeleteDistrict = async (d: LocationDistrict) => {
    if (!canDelete) return;
    try {
      await locationAdminApi.deleteDistrict(d.id);
      onShowToast(`District "${d.name}" deleted.`);
      await loadDistrictsForCountry(selectedCountryId);
      await loadCountriesAndDisplay();
    } catch (err: any) {
      onShowToast(err?.message || 'Cannot delete district.');
    }
  };

  // Thana handlers
  const openAddThana = () => {
    if (!canCreate) return;
    setEditingThana(null);
    setThanaNameInput('');
    setThanaActiveInput(true);
    setThanaModalOpen(true);
  };

  const openEditThana = (t: LocationThana) => {
    if (!canEdit) return;
    setEditingThana(t);
    setThanaNameInput(t.name);
    setThanaActiveInput(t.is_active);
    setThanaModalOpen(true);
  };

  const handleSaveThana = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingThana ? !canEdit : !canCreate) return;
    if (!selectedDistrictId) {
      onShowToast('Please select a District first.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingThana) {
        await locationAdminApi.updateThana(editingThana.id, {
          name: thanaNameInput.trim(),
          is_active: thanaActiveInput,
        });
        onShowToast(`Thana "${thanaNameInput.trim()}" updated.`);
      } else {
        await locationAdminApi.createThana({
          district_id: selectedDistrictId,
          name: thanaNameInput.trim(),
          is_active: thanaActiveInput,
        });
        onShowToast(`Thana "${thanaNameInput.trim()}" added.`);
      }
      setThanaModalOpen(false);
      await loadThanasForDistrict(selectedDistrictId);
      await loadDistrictsForCountry(selectedCountryId);
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to save thana.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleThana = async (t: LocationThana) => {
    if (!canEdit) return;
    try {
      await locationAdminApi.toggleThanaStatus(t.id, !t.is_active);
      onShowToast(`Thana "${t.name}" marked as ${!t.is_active ? 'Active' : 'Inactive'}.`);
      await loadThanasForDistrict(selectedDistrictId);
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to update thana status.');
    }
  };

  const handleDeleteThana = async (t: LocationThana) => {
    if (!canDelete) return;
    try {
      await locationAdminApi.deleteThana(t.id);
      onShowToast(`Thana "${t.name}" deleted.`);
      await loadThanasForDistrict(selectedDistrictId);
      await loadDistrictsForCountry(selectedCountryId);
    } catch (err: any) {
      onShowToast(err?.message || 'Cannot delete thana.');
    }
  };

  // Display Settings handlers
  const handleToggleDisplayField = (
    pageKey: LocationPageKey,
    field: 'show_country' | 'show_district' | 'show_thana'
  ) => {
    if (!canEdit) return;
    if (pageKey === 'checkout' && field === 'show_country') return;
    setDisplaySettings((prev) =>
      prev.map((row) =>
        row.page_key === pageKey ? { ...row, [field]: !row[field] } : row
      )
    );
  };

  const handleSaveDisplaySettings = async () => {
    if (!canEdit) return;
    setSubmitting(true);
    try {
      const updated = await locationAdminApi.updateDisplaySettings(
        displaySettings.map((s) => ({
          page_key: s.page_key,
          show_country: s.page_key === 'checkout' ? false : s.show_country,
          show_district: s.show_district,
          show_thana: s.show_thana,
        }))
      );
      setDisplaySettings(updated);
      onShowToast('Location Display Settings saved and synced across storefront & checkout!');
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to save Location Display Settings.');
    } finally {
      setSubmitting(false);
    }
  };

  const sectionTabs: Array<{
    key: LocationSectionMode;
    viewKey: AdminViewKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    allowed: boolean;
  }> = [
    {
      key: 'countries',
      viewKey: 'location-management-countries',
      label: 'Country Management',
      icon: Globe,
      allowed: canCountries,
    },
    {
      key: 'districts',
      viewKey: 'location-management-districts',
      label: 'District Management',
      icon: Building2,
      allowed: canDistricts,
    },
    {
      key: 'thanas',
      viewKey: 'location-management-thanas',
      label: 'Thana Management',
      icon: Navigation,
      allowed: canThanas,
    },
    {
      key: 'display-settings',
      viewKey: 'location-management-display',
      label: 'Location Display Settings',
      icon: Sliders,
      allowed: canDisplaySettings,
    },
  ];

  const activeTabAllowed =
    (mode === 'countries' && canCountries) ||
    (mode === 'districts' && canDistricts) ||
    (mode === 'thanas' && canThanas) ||
    (mode === 'display-settings' && canDisplaySettings);

  if (loading) {
    return (
      <Card className="p-12 flex flex-col items-center justify-center gap-3 overflow-visible">
        <RefreshCw className="w-7 h-7 text-primary animate-spin" />
        <p className="text-xs font-bold text-muted-foreground">Loading Central Location Database...</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Header & Section Tabs */}
      <Card className="block p-6 space-y-5 gap-0 overflow-visible">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-2xs font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 mb-2">
              <MapPin className="w-3.5 h-3.5" />
              <span>Central Location Management</span>
            </div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight font-display">
              Location Database & Storefront Display Control
            </h1>
            <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
              Manage all active Countries, Districts, Thanas, and per-page location filters from one single source of truth synced with Delivery Settings and Checkout.
            </p>
          </div>

          {canViewDeliverySettings && (
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                onClick={() => onNavigateView('delivery-settings')}
                variant="outline" size="lg"
              >
                Open Delivery Settings →
              </Button>
            </div>
          )}
        </div>

        {/* 4 Navigation Tabs */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
          {sectionTabs
            .filter((t) => t.allowed)
            .map((tab) => {
              const Icon = tab.icon;
              const isActive = mode === tab.key;
              return (
                <Button
                  key={tab.key}
                  type="button"
                  onClick={() => onNavigateView(tab.viewKey)}
                  variant={isActive ? 'default' : 'outline'} size="lg"
                >
                  <Icon data-icon="inline-start" />
                  <span>{tab.label}</span>
                </Button>
              );
            })}
        </div>
      </Card>

      {!activeTabAllowed && (
        <Empty className="bg-card rounded-3xl border border-destructive/30">
<EmptyHeader>
<EmptyMedia variant="icon">
<Lock />
</EmptyMedia>
<EmptyTitle>Permission Restricted</EmptyTitle>
<EmptyDescription>
            You do not have permission to access this Location Management section. Contact a Super Admin.
          </EmptyDescription>
</EmptyHeader>
</Empty>
      )}

      {/* ===================================================================== */}
      {/* SECTION 1: COUNTRY MANAGEMENT                                         */}
      {/* ===================================================================== */}
      {mode === 'countries' && canCountries && (
        <Card className="block overflow-hidden gap-0 py-0">
          <div className="p-5 border-b border-border bg-muted flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-base text-foreground flex items-center gap-2">
                <Globe className="w-4 h-4 text-primary" />
                <span>Country Management ({countries.length} Countries)</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Countries marked Inactive are hidden from product/seller filters and Importer origin forms. Used countries cannot be deleted.
              </p>
            </div>
            {canCreate && (
              <Button
                type="button"
                onClick={openAddCountry}
                size="lg" className="self-start md:self-auto"
              >
                <Plus data-icon="inline-start" />
                <span>Add Country</span>
              </Button>
            )}
          </div>

          <div className="p-4 border-b border-border flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search country name or ISO code..."
                className="pl-10"
              />
            </div>
            <NativeSelect aria-label="All Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
            >
              <NativeSelectOption value="all">All Status</NativeSelectOption>
              <NativeSelectOption value="active">Active Only</NativeSelectOption>
              <NativeSelectOption value="inactive">Inactive Only</NativeSelectOption>
            </NativeSelect>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Country Name</TableHead>
                  <TableHead>ISO Code</TableHead>
                  <TableHead>Districts</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCountries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground font-semibold whitespace-normal">
                      No matching countries found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredCountries.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-bold text-foreground whitespace-normal">{c.name}</TableCell>
                      <TableCell className="whitespace-normal">
                        <Badge variant="secondary" className="font-mono">
                          {c.code}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-bold text-muted-foreground tabular-nums whitespace-normal">
                        {c.active_districts_count ?? 0} / {c.districts_count ?? 0} active
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <Button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleToggleCountry(c)}
                          variant="outline" size="xs"
                        >
                          {c.is_active ? (
                            <CheckCircle2 data-icon="inline-start" />
                          ) : (
                            <XCircle data-icon="inline-start" />
                          )}
                          <span>{c.is_active ? 'Active' : 'Inactive'}</span>
                        </Button>
                      </TableCell>
                      <TableCell className="text-right whitespace-normal">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            onClick={() => {
                              setSelectedCountryId(c.id);
                              onNavigateView('location-management-districts');
                            }}
                            variant="secondary" size="sm"
                          >
                            Districts
                          </Button>
                          {canEdit && (
                            <Button
                              type="button"
                              onClick={() => openEditCountry(c)}
                              title="Edit Country"
                              variant="outline" size="icon-sm" aria-label="Edit Country"
                            >
                              <Edit3 />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              type="button"
                              onClick={() => handleDeleteCountry(c)}
                              title="Delete Country"
                              variant="destructive" size="icon-sm" aria-label="Delete Country"
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* ===================================================================== */}
      {/* SECTION 2: DISTRICT MANAGEMENT                                        */}
      {/* ===================================================================== */}
      {mode === 'districts' && canDistricts && (
        <Card className="block overflow-hidden gap-0 py-0">
          <div className="p-5 border-b border-border bg-muted flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-base text-foreground flex items-center gap-2">
                <Building2 className="w-4 h-4 text-primary" />
                <span>
                  District Management ({filteredDistricts.length} Districts
                  {selectedCountry ? ` in ${selectedCountry.name}` : ''})
                </span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Select a Country to view or add districts. Duplicate district names within the same Country are blocked.
              </p>
            </div>
            {canCreate && (
              <Button
                type="button"
                onClick={openAddDistrict}
                disabled={!selectedCountryId}
                size="lg" className="self-start md:self-auto"
              >
                <Plus data-icon="inline-start" />
                <span>Add District</span>
              </Button>
            )}
          </div>

          {selectedCountry?.code === 'BD' && (
            <div className="mx-5 mt-4 p-3 rounded-xl bg-primary/6 border border-primary/30 text-xs text-primary flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <span>
                <strong>Bangladesh Delivery Sync:</strong> Newly added Bangladesh districts automatically appear in <strong>Delivery Settings</strong> and stay hidden from Checkout until their Base Delivery Charge is configured.
              </span>
            </div>
          )}

          <div className="p-4 border-b border-border grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Country
              </label>
              <NativeSelect
                aria-label="Select Country for District Management"
                value={selectedCountryId}
                onChange={(e) => setSelectedCountryId(e.target.value)}
                className="w-full"
              >
                {countries.map((c) => (
                  <NativeSelectOption key={c.id} value={c.id}>
                    {c.name} ({c.code}){!c.is_active ? ' [Inactive]' : ''}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>

            <div className="md:col-span-2">
              <label className="block text-2xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Search District
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search district name..."
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="location-management-status" className="block text-2xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Status
              </Label>
              <NativeSelect id="location-management-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full"
              >
                <NativeSelectOption value="all">All Status</NativeSelectOption>
                <NativeSelectOption value="active">Active Only</NativeSelectOption>
                <NativeSelectOption value="inactive">Inactive Only</NativeSelectOption>
              </NativeSelect>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>District Name</TableHead>
                  <TableHead>Region / Division</TableHead>
                  <TableHead>Thanas</TableHead>
                  {selectedCountry?.code === 'BD' && <TableHead>Delivery Charge</TableHead>}
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDistricts.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={selectedCountry?.code === 'BD' ? 6 : 5}
                      className="text-center text-muted-foreground font-semibold whitespace-normal"
                    >
                      No districts found under this country.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredDistricts.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-bold text-foreground whitespace-normal">
                        <span>{d.name}</span>
                      </TableCell>
                      <TableCell className="font-semibold text-muted-foreground whitespace-normal">
                        {d.division || selectedCountry?.name || '—'}
                      </TableCell>
                      <TableCell className="font-bold text-muted-foreground tabular-nums whitespace-normal">
                        {d.active_thanas_count ?? 0} / {d.thanas_count ?? 0}
                      </TableCell>
                      {selectedCountry?.code === 'BD' && (
                        <TableCell className="whitespace-normal">
                          {d.is_charge_configured ? (
                            <Badge variant="soft" className="tabular-nums">
                              ৳{d.base_charge}
                            </Badge>
                          ) : (
                            <Badge variant="warning" >
                              Not Configured
                            </Badge>
                          )}
                        </TableCell>
                      )}
                      <TableCell className="whitespace-normal">
                        <Button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleToggleDistrict(d)}
                          variant="outline" size="xs"
                        >
                          {d.is_active ? (
                            <CheckCircle2 data-icon="inline-start" />
                          ) : (
                            <XCircle data-icon="inline-start" />
                          )}
                          <span>{d.is_active ? 'Active' : 'Inactive'}</span>
                        </Button>
                      </TableCell>
                      <TableCell className="text-right whitespace-normal">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            onClick={() => {
                              setSelectedDistrictId(d.id);
                              onNavigateView('location-management-thanas');
                            }}
                            variant="secondary" size="sm"
                          >
                            Thanas
                          </Button>
                          {canEdit && (
                            <Button
                              type="button"
                              onClick={() => openEditDistrict(d)}
                              title="Edit District"
                              variant="outline" size="icon-sm" aria-label="Edit District"
                            >
                              <Edit3 />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              type="button"
                              onClick={() => handleDeleteDistrict(d)}
                              title="Delete District"
                              variant="destructive" size="icon-sm" aria-label="Delete District"
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* ===================================================================== */}
      {/* SECTION 3: THANA MANAGEMENT                                           */}
      {/* ===================================================================== */}
      {mode === 'thanas' && canThanas && (
        <Card className="block overflow-hidden gap-0 py-0">
          <div className="p-5 border-b border-border bg-muted flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-base text-foreground flex items-center gap-2">
                <Navigation className="w-4 h-4 text-primary" />
                <span>
                  Thana Management
                  {selectedDistrict ? ` — ${selectedDistrict.name}` : ''}
                </span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Select a Country and District to view, add, edit, or deactivate Thanas under that District. Duplicate Thana names within the same District are blocked.
              </p>
            </div>
            {canCreate && (
              <Button
                type="button"
                onClick={openAddThana}
                disabled={!selectedDistrictId}
                size="lg" className="self-start md:self-auto"
              >
                <Plus data-icon="inline-start" />
                <span>Add Thana</span>
              </Button>
            )}
          </div>

          <div className="p-4 border-b border-border grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Country
              </label>
              <NativeSelect
                aria-label="Select Country for Thana Management"
                value={selectedCountryId}
                onChange={(e) => setSelectedCountryId(e.target.value)}
                className="w-full"
              >
                {countries.map((c) => (
                  <NativeSelectOption key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>

            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                District
              </label>
              <NativeSelect
                aria-label="Select District for Thana Management"
                value={selectedDistrictId}
                onChange={(e) => setSelectedDistrictId(e.target.value)}
                className="w-full"
              >
                {districts.length === 0 ? (
                  <NativeSelectOption value="">No districts available</NativeSelectOption>
                ) : (
                  districts.map((d) => (
                    <NativeSelectOption key={d.id} value={d.id}>
                      {d.name}
                      {!d.is_active ? ' [Inactive]' : ''}
                    </NativeSelectOption>
                  ))
                )}
              </NativeSelect>
            </div>

            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Search Thana
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search thana..."
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="location-management-status-2" className="block text-2xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Status
              </Label>
              <NativeSelect id="location-management-status-2"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full"
              >
                <NativeSelectOption value="all">All Status</NativeSelectOption>
                <NativeSelectOption value="active">Active Only</NativeSelectOption>
                <NativeSelectOption value="inactive">Inactive Only</NativeSelectOption>
              </NativeSelect>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Thana / Upazila Name</TableHead>
                  <TableHead>Parent District</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredThanas.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground font-semibold whitespace-normal">
                      {selectedDistrictId
                        ? 'No thanas found for this district. Click "Add Thana" to create one.'
                        : 'Select a District first.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredThanas.map((t, idx) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-mono text-muted-foreground whitespace-normal">{idx + 1}</TableCell>
                      <TableCell className="font-bold text-foreground whitespace-normal">{t.name}</TableCell>
                      <TableCell className="font-semibold text-muted-foreground whitespace-normal">
                        {t.district_name || selectedDistrict?.name}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <Button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleToggleThana(t)}
                          variant="outline" size="xs"
                        >
                          {t.is_active ? (
                            <CheckCircle2 data-icon="inline-start" />
                          ) : (
                            <XCircle data-icon="inline-start" />
                          )}
                          <span>{t.is_active ? 'Active' : 'Inactive'}</span>
                        </Button>
                      </TableCell>
                      <TableCell className="text-right whitespace-normal">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && (
                            <Button
                              type="button"
                              onClick={() => openEditThana(t)}
                              title="Edit Thana"
                              variant="outline" size="icon-sm" aria-label="Edit Thana"
                            >
                              <Edit3 />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              type="button"
                              onClick={() => handleDeleteThana(t)}
                              title="Delete Thana"
                              variant="destructive" size="icon-sm" aria-label="Delete Thana"
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* ===================================================================== */}
      {/* SECTION 4: LOCATION DISPLAY SETTINGS                                  */}
      {/* ===================================================================== */}
      {mode === 'display-settings' && canDisplaySettings && (
        <Card className="block overflow-hidden gap-0 py-0">
          <div className="p-5 border-b border-border bg-muted flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-base text-foreground flex items-center gap-2">
                <Sliders className="w-4 h-4 text-primary" />
                <span>Location Display Settings</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Control which Location fields (Country, District, Thana) appear on each storefront page, Checkout, and Importer forms.
              </p>
            </div>
            {canEdit && (
              <Button
                type="button"
                onClick={handleSaveDisplaySettings}
                disabled={submitting}
                size="lg"
              >
                {submitting ? (
                  <RefreshCw data-icon="inline-start" className="animate-spin" />
                ) : (
                  <Save data-icon="inline-start" />
                )}
                <span>Save Display Settings</span>
              </Button>
            )}
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Page / Form Module</TableHead>
                  <TableHead className="text-center">Show Country</TableHead>
                  <TableHead className="text-center">Show District</TableHead>
                  <TableHead className="text-center">Show Thana</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displaySettings.map((row) => {
                  const isCheckout = row.page_key === 'checkout';
                  return (
                    <TableRow key={row.page_key}>
                      <TableCell className="whitespace-normal">
                        <div className="font-bold text-foreground">{row.label}</div>
                        {isCheckout && (
                          <span className="inline-block mt-0.5 text-2xs font-bold text-primary">
                            Country locked to Bangladesh automatically
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-center whitespace-normal">
                        {isCheckout ? (
                          <Badge variant="secondary" >
                            <Lock className="w-3 h-3" />
                            <span>Hidden (BD Only)</span>
                          </Badge>
                        ) : (
                          <Button
                            type="button"
                            disabled={!canEdit}
                            aria-label={`${row.label} Show Country`}
                            onClick={() => handleToggleDisplayField(row.page_key, 'show_country')}
                            variant={row.show_country ? 'default' : 'outline'} size="xs"
                          >
                            {row.show_country ? 'ON' : 'OFF'}
                          </Button>
                        )}
                      </TableCell>
                      <TableCell className="text-center whitespace-normal">
                        <Button
                          type="button"
                          disabled={!canEdit}
                          aria-label={`${row.label} Show District`}
                          onClick={() => handleToggleDisplayField(row.page_key, 'show_district')}
                          variant={row.show_district ? 'default' : 'outline'} size="xs"
                        >
                          {row.show_district ? 'ON' : 'OFF'}
                        </Button>
                      </TableCell>
                      <TableCell className="text-center whitespace-normal">
                        <Button
                          type="button"
                          disabled={!canEdit}
                          aria-label={`${row.label} Show Thana`}
                          onClick={() => handleToggleDisplayField(row.page_key, 'show_thana')}
                          variant={row.show_thana ? 'default' : 'outline'} size="xs"
                        >
                          {row.show_thana ? 'ON' : 'OFF'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* ===================================================================== */}
      {/* MODALS: ADD/EDIT COUNTRY, DISTRICT, THANA                             */}
      {/* ===================================================================== */}
      {countryModalOpen && (
        <Dialog open onOpenChange={(open) => !open && setCountryModalOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <form onSubmit={handleSaveCountry} className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <DialogTitle className="font-bold text-base text-foreground">
                {editingCountry ? 'Edit Country' : 'Add New Country'}
              </DialogTitle>
              <Button aria-label="Close"
                type="button"
                onClick={() => setCountryModalOpen(false)}
                variant="ghost" size="icon-xs"
              >
                <X />
              </Button>
            </div>

            <div>
              <Label htmlFor="location-management-country-name" className="block text-xs font-bold text-foreground mb-1">
                Country Name <span className="text-destructive">*</span>
              </Label>
              <Input id="location-management-country-name"
                type="text"
                required
                value={countryNameInput}
                onChange={(e) => setCountryNameInput(e.target.value)}
                placeholder="e.g. Bangladesh, China, Turkey"
              />
            </div>

            <div>
              <Label htmlFor="location-management-country-iso-code" className="block text-xs font-bold text-foreground mb-1">
                Country ISO Code <span className="text-destructive">*</span>
              </Label>
              <Input id="location-management-country-iso-code"
                type="text"
                required
                maxLength={5}
                value={countryCodeInput}
                onChange={(e) => setCountryCodeInput(e.target.value.toUpperCase())}
                placeholder="e.g. BD, CN, TR"
                className="font-mono uppercase"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
              <Checkbox
                checked={countryActiveInput}
                onCheckedChange={(checked) => setCountryActiveInput(checked === true)}
              />
              <span>Active (visible in storefront & product forms)</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                onClick={() => setCountryModalOpen(false)}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
              >
                {submitting ? 'Saving...' : editingCountry ? 'Save Changes' : 'Add Country'}
              </Button>
            </div>
          </form>
          </DialogContent>
        </Dialog>
      )}

      {districtModalOpen && (
        <Dialog open onOpenChange={(open) => !open && setDistrictModalOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <form onSubmit={handleSaveDistrict} className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <DialogTitle className="font-bold text-base text-foreground">
                {editingDistrict
                  ? 'Edit District'
                  : `Add District under ${selectedCountry?.name || ''}`}
              </DialogTitle>
              <Button aria-label="Close"
                type="button"
                onClick={() => setDistrictModalOpen(false)}
                variant="ghost" size="icon-xs"
              >
                <X />
              </Button>
            </div>

            <div>
              <Label htmlFor="location-management-district-name" className="block text-xs font-bold text-foreground mb-1">
                District Name <span className="text-destructive">*</span>
              </Label>
              <Input id="location-management-district-name"
                type="text"
                required
                value={distNameInput}
                onChange={(e) => setDistNameInput(e.target.value)}
                placeholder="e.g. Dhaka, Shenzhen, Keraniganj"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="location-management-alternative-name" className="block text-xs font-bold text-foreground mb-1">
                  Alternative Name
                </Label>
                <Input id="location-management-alternative-name"
                  type="text"
                  value={distBnNameInput}
                  onChange={(e) => setDistBnNameInput(e.target.value)}
                  placeholder="Optional"
                />
              </div>

              <div>
                <Label htmlFor="location-management-region-division" className="block text-xs font-bold text-foreground mb-1">
                  Region / Division
                </Label>
                <Input id="location-management-region-division"
                  type="text"
                  value={distDivisionInput}
                  onChange={(e) => setDistDivisionInput(e.target.value)}
                  placeholder="e.g. Dhaka"
                />
              </div>
            </div>

            {selectedCountry?.code === 'BD' && (
              <label className="flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
                <Checkbox
                  checked={distInsideDhakaInput}
                  onCheckedChange={(checked) => setDistInsideDhakaInput(checked === true)}
                />
                <span>Inside Dhaka delivery zone</span>
              </label>
            )}

            <label className="flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
              <Checkbox
                checked={distActiveInput}
                onCheckedChange={(checked) => setDistActiveInput(checked === true)}
              />
              <span>Active (visible when Country is selected)</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                onClick={() => setDistrictModalOpen(false)}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
              >
                {submitting ? 'Saving...' : editingDistrict ? 'Save Changes' : 'Add District'}
              </Button>
            </div>
          </form>
          </DialogContent>
        </Dialog>
      )}

      {thanaModalOpen && (
        <Dialog open onOpenChange={(open) => !open && setThanaModalOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <form onSubmit={handleSaveThana} className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <DialogTitle className="font-bold text-base text-foreground">
                {editingThana
                  ? 'Edit Thana'
                  : `Add Thana under ${selectedDistrict?.name || ''}`}
              </DialogTitle>
              <Button aria-label="Close"
                type="button"
                onClick={() => setThanaModalOpen(false)}
                variant="ghost" size="icon-xs"
              >
                <X />
              </Button>
            </div>

            <div>
              <Label htmlFor="location-management-thana-upazila-name" className="block text-xs font-bold text-foreground mb-1">
                Thana / Upazila Name <span className="text-destructive">*</span>
              </Label>
              <Input id="location-management-thana-upazila-name"
                type="text"
                required
                value={thanaNameInput}
                onChange={(e) => setThanaNameInput(e.target.value)}
                placeholder="e.g. Uttara East, Mirpur, Savar"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
              <Checkbox
                checked={thanaActiveInput}
                onCheckedChange={(checked) => setThanaActiveInput(checked === true)}
              />
              <span>Active (visible at Checkout & Saved Addresses)</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                onClick={() => setThanaModalOpen(false)}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
              >
                {submitting ? 'Saving...' : editingThana ? 'Save Changes' : 'Add Thana'}
              </Button>
            </div>
          </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

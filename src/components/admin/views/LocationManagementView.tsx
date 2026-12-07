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
      <div className="bg-white rounded-3xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-3 shadow-xs">
        <RefreshCw className="w-7 h-7 text-[#008080] animate-spin" />
        <p className="text-xs font-bold text-slate-500">Loading Central Location Database...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Header & Section Tabs */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-2xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-[#008080]/10 text-[#008080] border border-[#008080]/20 mb-2">
              <MapPin className="w-3.5 h-3.5" />
              <span>Central Location Management</span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight font-display">
              Location Database & Storefront Display Control
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              Manage all active Countries, Districts, Thanas, and per-page location filters from one single source of truth synced with Delivery Settings and Checkout.
            </p>
          </div>

          {canViewDeliverySettings && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigateView('delivery-settings')}
                className="px-3.5 py-2.5 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100 text-[#008080] text-xs font-bold transition-colors cursor-pointer"
              >
                Open Delivery Settings →
              </button>
            </div>
          )}
        </div>

        {/* 4 Navigation Tabs */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          {sectionTabs
            .filter((t) => t.allowed)
            .map((tab) => {
              const Icon = tab.icon;
              const isActive = mode === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onNavigateView(tab.viewKey)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#008080] text-white shadow-sm'
                      : 'bg-slate-50 text-slate-600 hover:bg-teal-50 hover:text-[#008080] border border-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
        </div>
      </div>

      {!activeTabAllowed && (
        <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center shadow-xs">
          <Lock className="w-8 h-8 text-rose-500 mx-auto mb-2" />
          <h3 className="font-extrabold text-sm text-slate-900">Permission Restricted</h3>
          <p className="text-xs text-slate-500 mt-1">
            You do not have permission to access this Location Management section. Contact a Super Admin.
          </p>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 1: COUNTRY MANAGEMENT                                         */}
      {/* ===================================================================== */}
      {mode === 'countries' && canCountries && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 bg-slate-50/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#008080]" />
                <span>Country Management ({countries.length} Countries)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Countries marked Inactive are hidden from product/seller filters and Importer origin forms. Used countries cannot be deleted.
              </p>
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={openAddCountry}
                className="px-4 py-2.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer self-start md:self-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Add Country</span>
              </button>
            )}
          </div>

          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search country name or ISO code..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#008080]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-white focus:outline-none focus:border-[#008080]"
            >
              <option value="all">All Status</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500 tracking-wider">
                <tr>
                  <th className="py-3 px-4">Country Name</th>
                  <th className="py-3 px-4">ISO Code</th>
                  <th className="py-3 px-4">Districts</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCountries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 font-semibold">
                      No matching countries found.
                    </td>
                  </tr>
                ) : (
                  filteredCountries.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-extrabold text-slate-900">{c.name}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono font-bold text-slate-700 text-[11px]">
                          {c.code}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-600 tabular-nums">
                        {c.active_districts_count ?? 0} / {c.districts_count ?? 0} active
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleToggleCountry(c)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                            c.is_active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-500 border border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {c.is_active ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          <span>{c.is_active ? 'Active' : 'Inactive'}</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCountryId(c.id);
                              onNavigateView('location-management-districts');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-[#008080] font-bold text-[11px] cursor-pointer"
                          >
                            Districts
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditCountry(c)}
                              title="Edit Country"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#008080] hover:border-[#008080] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCountry(c)}
                              title="Delete Country"
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-500 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 2: DISTRICT MANAGEMENT                                        */}
      {/* ===================================================================== */}
      {mode === 'districts' && canDistricts && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 bg-slate-50/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#008080]" />
                <span>
                  District Management ({filteredDistricts.length} Districts
                  {selectedCountry ? ` in ${selectedCountry.name}` : ''})
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select a Country to view or add districts. Duplicate district names within the same Country are blocked.
              </p>
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={openAddDistrict}
                disabled={!selectedCountryId}
                className="px-4 py-2.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer self-start md:self-auto disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Add District</span>
              </button>
            )}
          </div>

          {selectedCountry?.code === 'BD' && (
            <div className="mx-5 mt-4 p-3 rounded-xl bg-teal-50/80 border border-teal-200 text-xs text-teal-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#008080] shrink-0 mt-0.5" />
              <span>
                <strong>Bangladesh Delivery Sync:</strong> Newly added Bangladesh districts automatically appear in <strong>Delivery Settings</strong> and stay hidden from Checkout until their Base Delivery Charge is configured.
              </span>
            </div>
          )}

          <div className="p-4 border-b border-slate-100 grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Country
              </label>
              <select
                aria-label="Select Country for District Management"
                value={selectedCountryId}
                onChange={(e) => setSelectedCountryId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-teal-300 bg-teal-50/30 text-xs font-extrabold text-slate-900 focus:outline-none focus:border-[#008080]"
              >
                {countries.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code}){!c.is_active ? ' [Inactive]' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Search District
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search district name..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#008080]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-white focus:outline-none focus:border-[#008080]"
              >
                <option value="all">All Status</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500 tracking-wider">
                <tr>
                  <th className="py-3 px-4">District Name</th>
                  <th className="py-3 px-4">Region / Division</th>
                  <th className="py-3 px-4">Thanas</th>
                  {selectedCountry?.code === 'BD' && <th className="py-3 px-4">Delivery Charge</th>}
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDistricts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={selectedCountry?.code === 'BD' ? 6 : 5}
                      className="py-8 text-center text-slate-400 font-semibold"
                    >
                      No districts found under this country.
                    </td>
                  </tr>
                ) : (
                  filteredDistricts.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-extrabold text-slate-900">
                        <span>{d.name}</span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-600">
                        {d.division || selectedCountry?.name || '—'}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-600 tabular-nums">
                        {d.active_thanas_count ?? 0} / {d.thanas_count ?? 0}
                      </td>
                      {selectedCountry?.code === 'BD' && (
                        <td className="py-3 px-4">
                          {d.is_charge_configured ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-teal-50 text-[#008080] border border-teal-200 tabular-nums">
                              ৳{d.base_charge}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              Not Configured
                            </span>
                          )}
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleToggleDistrict(d)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                            d.is_active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-500 border border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {d.is_active ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          <span>{d.is_active ? 'Active' : 'Inactive'}</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDistrictId(d.id);
                              onNavigateView('location-management-thanas');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-[#008080] font-bold text-[11px] cursor-pointer"
                          >
                            Thanas
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditDistrict(d)}
                              title="Edit District"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#008080] hover:border-[#008080] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteDistrict(d)}
                              title="Delete District"
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-500 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 3: THANA MANAGEMENT                                           */}
      {/* ===================================================================== */}
      {mode === 'thanas' && canThanas && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 bg-slate-50/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Navigation className="w-4 h-4 text-[#008080]" />
                <span>
                  Thana Management
                  {selectedDistrict ? ` — ${selectedDistrict.name}` : ''}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select a Country and District to view, add, edit, or deactivate Thanas under that District. Duplicate Thana names within the same District are blocked.
              </p>
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={openAddThana}
                disabled={!selectedDistrictId}
                className="px-4 py-2.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer self-start md:self-auto disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Add Thana</span>
              </button>
            )}
          </div>

          <div className="p-4 border-b border-slate-100 grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Country
              </label>
              <select
                aria-label="Select Country for Thana Management"
                value={selectedCountryId}
                onChange={(e) => setSelectedCountryId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-[#008080]"
              >
                {countries.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                District
              </label>
              <select
                aria-label="Select District for Thana Management"
                value={selectedDistrictId}
                onChange={(e) => setSelectedDistrictId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-teal-300 bg-teal-50/30 text-xs font-extrabold text-slate-900 focus:outline-none focus:border-[#008080]"
              >
                {districts.length === 0 ? (
                  <option value="">No districts available</option>
                ) : (
                  districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                      {!d.is_active ? ' [Inactive]' : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Search Thana
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search thana..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#008080]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-white focus:outline-none focus:border-[#008080]"
              >
                <option value="all">All Status</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500 tracking-wider">
                <tr>
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Thana / Upazila Name</th>
                  <th className="py-3 px-4">Parent District</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredThanas.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 font-semibold">
                      {selectedDistrictId
                        ? 'No thanas found for this district. Click "Add Thana" to create one.'
                        : 'Select a District first.'}
                    </td>
                  </tr>
                ) : (
                  filteredThanas.map((t, idx) => (
                    <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-4 font-extrabold text-slate-900">{t.name}</td>
                      <td className="py-3 px-4 font-semibold text-slate-600">
                        {t.district_name || selectedDistrict?.name}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleToggleThana(t)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                            t.is_active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-500 border border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {t.is_active ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          <span>{t.is_active ? 'Active' : 'Inactive'}</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditThana(t)}
                              title="Edit Thana"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#008080] hover:border-[#008080] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteThana(t)}
                              title="Delete Thana"
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-500 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 4: LOCATION DISPLAY SETTINGS                                  */}
      {/* ===================================================================== */}
      {mode === 'display-settings' && canDisplaySettings && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 bg-slate-50/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#008080]" />
                <span>Location Display Settings</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Control which Location fields (Country, District, Thana) appear on each storefront page, Checkout, and Importer forms.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={handleSaveDisplaySettings}
                disabled={submitting}
                className="px-5 py-2.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>Save Display Settings</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500 tracking-wider">
                <tr>
                  <th className="py-3.5 px-5">Page / Form Module</th>
                  <th className="py-3.5 px-5 text-center">Show Country</th>
                  <th className="py-3.5 px-5 text-center">Show District</th>
                  <th className="py-3.5 px-5 text-center">Show Thana</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displaySettings.map((row) => {
                  const isCheckout = row.page_key === 'checkout';
                  return (
                    <tr key={row.page_key} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-4 px-5">
                        <div className="font-extrabold text-slate-900">{row.label}</div>
                        {isCheckout && (
                          <span className="inline-block mt-0.5 text-[10px] font-bold text-[#008080]">
                            Country locked to Bangladesh automatically
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-5 text-center">
                        {isCheckout ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                            <Lock className="w-3 h-3" />
                            <span>Hidden (BD Only)</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canEdit}
                            aria-label={`${row.label} Show Country`}
                            onClick={() => handleToggleDisplayField(row.page_key, 'show_country')}
                            className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                              row.show_country
                                ? 'bg-[#008080] text-white'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                            }`}
                          >
                            {row.show_country ? 'ON' : 'OFF'}
                          </button>
                        )}
                      </td>
                      <td className="py-4 px-5 text-center">
                        <button
                          type="button"
                          disabled={!canEdit}
                          aria-label={`${row.label} Show District`}
                          onClick={() => handleToggleDisplayField(row.page_key, 'show_district')}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                            row.show_district
                              ? 'bg-[#008080] text-white'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {row.show_district ? 'ON' : 'OFF'}
                        </button>
                      </td>
                      <td className="py-4 px-5 text-center">
                        <button
                          type="button"
                          disabled={!canEdit}
                          aria-label={`${row.label} Show Thana`}
                          onClick={() => handleToggleDisplayField(row.page_key, 'show_thana')}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                            row.show_thana
                              ? 'bg-[#008080] text-white'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {row.show_thana ? 'ON' : 'OFF'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODALS: ADD/EDIT COUNTRY, DISTRICT, THANA                             */}
      {/* ===================================================================== */}
      {countryModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCountry}
            className="bg-white rounded-3xl border border-slate-200 w-full max-w-md p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-black text-base text-slate-900">
                {editingCountry ? 'Edit Country' : 'Add New Country'}
              </h3>
              <button
                type="button"
                onClick={() => setCountryModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Country Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={countryNameInput}
                onChange={(e) => setCountryNameInput(e.target.value)}
                placeholder="e.g. Bangladesh, China, Turkey"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:border-[#008080]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Country ISO Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={5}
                value={countryCodeInput}
                onChange={(e) => setCountryCodeInput(e.target.value.toUpperCase())}
                placeholder="e.g. BD, CN, TR"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono font-bold uppercase text-slate-900 focus:outline-none focus:border-[#008080]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={countryActiveInput}
                onChange={(e) => setCountryActiveInput(e.target.checked)}
                className="w-4 h-4 accent-[#008080]"
              />
              <span>Active (visible in storefront & product forms)</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCountryModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Saving...' : editingCountry ? 'Save Changes' : 'Add Country'}
              </button>
            </div>
          </form>
        </div>
      )}

      {districtModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDistrict}
            className="bg-white rounded-3xl border border-slate-200 w-full max-w-md p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-black text-base text-slate-900">
                {editingDistrict
                  ? 'Edit District'
                  : `Add District under ${selectedCountry?.name || ''}`}
              </h3>
              <button
                type="button"
                onClick={() => setDistrictModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                District Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={distNameInput}
                onChange={(e) => setDistNameInput(e.target.value)}
                placeholder="e.g. Dhaka, Shenzhen, Keraniganj"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:border-[#008080]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Alternative Name
                </label>
                <input
                  type="text"
                  value={distBnNameInput}
                  onChange={(e) => setDistBnNameInput(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#008080]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Region / Division
                </label>
                <input
                  type="text"
                  value={distDivisionInput}
                  onChange={(e) => setDistDivisionInput(e.target.value)}
                  placeholder="e.g. Dhaka"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#008080]"
                />
              </div>
            </div>

            {selectedCountry?.code === 'BD' && (
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={distInsideDhakaInput}
                  onChange={(e) => setDistInsideDhakaInput(e.target.checked)}
                  className="w-4 h-4 accent-[#008080]"
                />
                <span>Inside Dhaka delivery zone</span>
              </label>
            )}

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={distActiveInput}
                onChange={(e) => setDistActiveInput(e.target.checked)}
                className="w-4 h-4 accent-[#008080]"
              />
              <span>Active (visible when Country is selected)</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDistrictModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Saving...' : editingDistrict ? 'Save Changes' : 'Add District'}
              </button>
            </div>
          </form>
        </div>
      )}

      {thanaModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveThana}
            className="bg-white rounded-3xl border border-slate-200 w-full max-w-md p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-black text-base text-slate-900">
                {editingThana
                  ? 'Edit Thana'
                  : `Add Thana under ${selectedDistrict?.name || ''}`}
              </h3>
              <button
                type="button"
                onClick={() => setThanaModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Thana / Upazila Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={thanaNameInput}
                onChange={(e) => setThanaNameInput(e.target.value)}
                placeholder="e.g. Uttara East, Mirpur, Savar"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:border-[#008080]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={thanaActiveInput}
                onChange={(e) => setThanaActiveInput(e.target.checked)}
                className="w-4 h-4 accent-[#008080]"
              />
              <span>Active (visible at Checkout & Saved Addresses)</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setThanaModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Saving...' : editingThana ? 'Save Changes' : 'Add Thana'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

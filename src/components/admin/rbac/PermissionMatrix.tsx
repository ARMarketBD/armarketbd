import React, { useState, useMemo } from 'react';
import {
  Search,
  ChevronDown,
  ChevronRight,
  CheckSquare,
  Square,
  LayoutDashboard,
  BarChart3,
  Shield,
  RotateCcw,
} from 'lucide-react';
import {
  RBAC_MODULES,
  RBAC_CATEGORIES,
  RBAC_ACTION_LABELS,
  OVERVIEW_CARD_PERMISSIONS,
  OVERVIEW_VIEW_KEYS,
  OVERVIEW_EXPORT_CSV_KEY,
  ANALYTICS_MODULE_PERMISSIONS,
  ANALYTICS_VIEW_KEYS,
  ANALYTICS_EXPORT_CSV_KEY,
  DEDUCTION_PERMISSIONS,
  DEDUCTION_PERMISSION_KEYS,
  ALL_GRANULAR_PERMISSION_KEYS,
  makeModulePermKey,
  RbacCategoryKey,
} from '../../../utils/rbacCatalog';

interface PermissionMatrixBaseProps {
  readOnly?: boolean;
}

interface RolePermissionMatrixProps extends PermissionMatrixBaseProps {
  mode: 'role';
  selectedPermissions: string[];
  onChange: (nextPermissions: string[]) => void;
}

interface EmployeeOverrideMatrixProps extends PermissionMatrixBaseProps {
  mode: 'employee';
  rolePermissions: string[];
  individualAdd: string[];
  individualRevoke: string[];
  onChangeOverrides: (nextAdd: string[], nextRevoke: string[]) => void;
}

export type PermissionMatrixProps = RolePermissionMatrixProps | EmployeeOverrideMatrixProps;

export const PermissionMatrix: React.FC<PermissionMatrixProps> = (props) => {
  const { readOnly = false } = props;
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Record<RbacCategoryKey, boolean>>({
    'core-analytics': true,
    'marketplace-ecommerce': true,
    'user-admin-management': true,
    'platform-system-settings': true,
  });
  const [overviewCardsExpanded, setOverviewCardsExpanded] = useState(true);
  const [analyticsModulesExpanded, setAnalyticsModulesExpanded] = useState(true);
  const [deductionPermsExpanded, setDeductionPermsExpanded] = useState(true);

  const normalizedRoleSet = useMemo(() => {
    if (props.mode !== 'employee') return new Set<string>();
    const raw = props.rolePermissions.map((p) => String(p).toLowerCase().trim());
    if (raw.includes('all') || raw.includes('super_admin_access')) {
      return new Set(ALL_GRANULAR_PERMISSION_KEYS);
    }
    return new Set(raw);
  }, [props]);

  const normalizedAddSet = useMemo(() => {
    if (props.mode !== 'employee') return new Set<string>();
    return new Set(props.individualAdd.map((p) => String(p).toLowerCase().trim()));
  }, [props]);

  const normalizedRevokeSet = useMemo(() => {
    if (props.mode !== 'employee') return new Set<string>();
    return new Set(props.individualRevoke.map((p) => String(p).toLowerCase().trim()));
  }, [props]);

  const effectiveSelectedSet = useMemo(() => {
    if (props.mode === 'role') {
      const raw = props.selectedPermissions.map((p) => String(p).toLowerCase().trim());
      if (raw.includes('all') || raw.includes('super_admin_access')) {
        return new Set(ALL_GRANULAR_PERMISSION_KEYS);
      }
      return new Set(raw);
    }
    const result = new Set<string>();
    for (const key of ALL_GRANULAR_PERMISSION_KEYS) {
      const fromRole = normalizedRoleSet.has(key);
      const added = normalizedAddSet.has(key);
      const revoked = normalizedRevokeSet.has(key);
      if ((fromRole || added) && !revoked) {
        result.add(key);
      }
    }
    return result;
  }, [props, normalizedRoleSet, normalizedAddSet, normalizedRevokeSet]);

  const isKeyChecked = (permKey: string) => effectiveSelectedSet.has(permKey.toLowerCase());

  const getEmployeeOverrideTag = (permKey: string): 'from-role' | 'extra-grant' | 'revoked' | null => {
    if (props.mode !== 'employee') return null;
    const k = permKey.toLowerCase();
    const fromRole = normalizedRoleSet.has(k);
    const added = normalizedAddSet.has(k);
    const revoked = normalizedRevokeSet.has(k);
    if (fromRole && revoked) return 'revoked';
    if (!fromRole && added) return 'extra-grant';
    if (fromRole && !revoked) return 'from-role';
    return null;
  };

  const applyBatchKeys = (keysToSet: string[], enable: boolean) => {
    if (readOnly) return;
    if (props.mode === 'role') {
      const next = new Set(effectiveSelectedSet);
      for (const k of keysToSet) {
        const lower = k.toLowerCase();
        if (enable) next.add(lower);
        else next.delete(lower);
      }
      props.onChange(Array.from(next));
      return;
    }

    const nextAdd = new Set(normalizedAddSet);
    const nextRevoke = new Set(normalizedRevokeSet);
    for (const k of keysToSet) {
      const lower = k.toLowerCase();
      const inRole = normalizedRoleSet.has(lower);
      if (enable) {
        nextRevoke.delete(lower);
        if (!inRole) {
          nextAdd.add(lower);
        } else {
          nextAdd.delete(lower);
        }
      } else {
        nextAdd.delete(lower);
        if (inRole) {
          nextRevoke.add(lower);
        } else {
          nextRevoke.delete(lower);
        }
      }
    }
    props.onChangeOverrides(Array.from(nextAdd), Array.from(nextRevoke));
  };

  const toggleSingleKey = (permKey: string) => {
    if (readOnly) return;
    const checked = isKeyChecked(permKey);
    applyBatchKeys([permKey], !checked);
  };

  // Master toggle for Overview Cards ONLY (NEVER touches overview:export_csv)
  const allOverviewCardsChecked = OVERVIEW_VIEW_KEYS.every((k) => isKeyChecked(k));
  const someOverviewCardsChecked = !allOverviewCardsChecked && OVERVIEW_VIEW_KEYS.some((k) => isKeyChecked(k));
  const overviewSelectedCount = OVERVIEW_VIEW_KEYS.filter((k) => isKeyChecked(k)).length;

  // Master toggle for Analytics Modules ONLY (NEVER touches analytics:export_csv)
  const allAnalyticsModulesChecked = ANALYTICS_VIEW_KEYS.every((k) => isKeyChecked(k));
  const someAnalyticsModulesChecked =
    !allAnalyticsModulesChecked && ANALYTICS_VIEW_KEYS.some((k) => isKeyChecked(k));
  const analyticsSelectedCount = ANALYTICS_VIEW_KEYS.filter((k) => isKeyChecked(k)).length;

  // Master toggle for Seller Deduction Management (15 Permissions)
  const allDeductionPermsChecked = DEDUCTION_PERMISSION_KEYS.every((k) => isKeyChecked(k));
  const someDeductionPermsChecked =
    !allDeductionPermsChecked && DEDUCTION_PERMISSION_KEYS.some((k) => isKeyChecked(k));
  const deductionSelectedCount = DEDUCTION_PERMISSION_KEYS.filter((k) => isKeyChecked(k)).length;

  const toggleAllCategories = (expand: boolean) => {
    setExpandedCategories({
      'core-analytics': expand,
      'marketplace-ecommerce': expand,
      'user-admin-management': expand,
      'platform-system-settings': expand,
    });
    setOverviewCardsExpanded(expand);
    setAnalyticsModulesExpanded(expand);
    setDeductionPermsExpanded(expand);
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCategories = useMemo(() => {
    return RBAC_CATEGORIES.map((cat) => {
      const mods = RBAC_MODULES.filter((m) => m.category === cat.key).filter((m) => {
        if (!normalizedQuery) return true;
        if (m.label.toLowerCase().includes(normalizedQuery)) return true;
        if (m.key === 'overview') {
          return OVERVIEW_CARD_PERMISSIONS.some((c) => c.label.toLowerCase().includes(normalizedQuery));
        }
        if (m.key === 'analytics-reports') {
          return ANALYTICS_MODULE_PERMISSIONS.some((a) => a.label.toLowerCase().includes(normalizedQuery));
        }
        if (m.key === 'seller-deduction-management') {
          return DEDUCTION_PERMISSIONS.some((d) => d.label.toLowerCase().includes(normalizedQuery));
        }
        return false;
      });
      return { ...cat, modules: mods };
    }).filter((c) => c.modules.length > 0);
  }, [normalizedQuery]);

  const overviewGroups: Array<{
    group: 'primary_metrics' | 'fulfillment_stages' | 'charts_alerts';
    title: string;
  }> = [
    { group: 'primary_metrics', title: '17 Primary Performance Metric Cards' },
    { group: 'fulfillment_stages', title: '9 Order Fulfillment Tracking Cards' },
    { group: 'charts_alerts', title: '4 Charts & Real-Time Alerts' },
  ];

  const renderBadge = (permKey: string) => {
    const tag = getEmployeeOverrideTag(permKey);
    if (!tag) return null;
    if (tag === 'from-role') {
      return (
        <span className="ml-1 px-1 py-0.2 rounded text-[9px] font-bold bg-teal-50 text-[#008080] border border-[#008080]/20">
          Role
        </span>
      );
    }
    if (tag === 'extra-grant') {
      return (
        <span className="ml-1 px-1 py-0.2 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          +Extra
        </span>
      );
    }
    return (
      <span className="ml-1 px-1 py-0.2 rounded text-[9px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
        Revoked
      </span>
    );
  };

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search any of 35 modules, 31 Overview cards, or 10 Analytics modules..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => toggleAllCategories(true)}
            className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            Expand All
          </button>
          <button
            type="button"
            onClick={() => toggleAllCategories(false)}
            className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            Collapse All
          </button>
          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => applyBatchKeys(ALL_GRANULAR_PERMISSION_KEYS, true)}
                className="px-2.5 py-1.5 text-[11px] font-bold text-[#008080] bg-teal-50 border border-[#008080]/30 rounded-lg hover:bg-teal-100 cursor-pointer flex items-center gap-1"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                Select All
              </button>
              <button
                type="button"
                onClick={() => applyBatchKeys(ALL_GRANULAR_PERMISSION_KEYS, false)}
                className="px-2.5 py-1.5 text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer flex items-center gap-1"
              >
                <Square className="w-3.5 h-3.5" />
                Clear All
              </button>
              {props.mode === 'employee' && (
                <button
                  type="button"
                  onClick={() => props.onChangeOverrides([], [])}
                  className="px-2.5 py-1.5 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer flex items-center gap-1"
                  title="Reset individual overrides back to assigned role defaults"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Overrides
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Permission Count Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-600">
        <span className="font-semibold">
          Active Granular Permissions:{' '}
          <span className="text-[#008080] font-black">{effectiveSelectedSet.size}</span> /{' '}
          {ALL_GRANULAR_PERMISSION_KEYS.length}
        </span>
        {props.mode === 'employee' && (
          <div className="flex items-center gap-2 text-[10px]">
            <span className="px-1.5 py-0.5 rounded bg-teal-50 text-[#008080] border border-[#008080]/20 font-bold">
              Role Default
            </span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
              +Extra Grant ({normalizedAddSet.size})
            </span>
            <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold">
              Revoked ({normalizedRevokeSet.size})
            </span>
          </div>
        )}
      </div>

      {/* Category Accordions */}
      <div className="space-y-3">
        {filteredCategories.map((cat) => {
          const isCatExpanded = expandedCategories[cat.key];
          return (
            <div key={cat.key} className="border border-slate-200 rounded-xl bg-white overflow-hidden shadow-2xs">
              <button
                type="button"
                onClick={() =>
                  setExpandedCategories((prev) => ({ ...prev, [cat.key]: !prev[cat.key] }))
                }
                className="w-full px-4 py-2.5 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between text-left hover:bg-slate-100/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  {isCatExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#008080]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  )}
                  <Shield className="w-3.5 h-3.5 text-[#008080]" />
                  <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                    {cat.label}
                  </span>
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-white text-slate-600 border border-slate-200">
                    {cat.modules.length} modules
                  </span>
                </div>
              </button>

              {isCatExpanded && (
                <div className="divide-y divide-slate-100">
                  {cat.modules.map((mod) => {
                    // Special Granular Module 1: Dashboard Overview (31 Cards + separate Export CSV)
                    if (mod.key === 'overview') {
                      return (
                        <div key={mod.key} className="p-4 bg-teal-50/20 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <LayoutDashboard className="w-4 h-4 text-[#008080]" />
                              <div>
                                <h4 className="text-xs font-bold text-slate-900">{mod.label}</h4>
                                <p className="text-[11px] text-slate-500">
                                  Control each of the 31 overview cards independently ({overviewSelectedCount}/31 selected)
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              {/* Master Checkbox: Full Dashboard Overview Access (Cards Only) */}
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#008080]/30 text-xs font-bold text-[#008080] cursor-pointer shadow-2xs">
                                <input
                                  type="checkbox"
                                  disabled={readOnly}
                                  checked={allOverviewCardsChecked}
                                  ref={(el) => {
                                    if (el) el.indeterminate = someOverviewCardsChecked;
                                  }}
                                  onChange={() => applyBatchKeys(OVERVIEW_VIEW_KEYS, !allOverviewCardsChecked)}
                                  className="w-3.5 h-3.5 accent-[#008080] rounded cursor-pointer"
                                />
                                <span>Full Dashboard Overview Access</span>
                              </label>

                              {/* Separate standalone Export CSV Checkbox */}
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={readOnly}
                                  checked={isKeyChecked(OVERVIEW_EXPORT_CSV_KEY)}
                                  onChange={() => toggleSingleKey(OVERVIEW_EXPORT_CSV_KEY)}
                                  className="w-3.5 h-3.5 accent-[#008080] rounded cursor-pointer"
                                />
                                <span>Export CSV</span>
                                {renderBadge(OVERVIEW_EXPORT_CSV_KEY)}
                              </label>

                              <button
                                type="button"
                                onClick={() => setOverviewCardsExpanded((p) => !p)}
                                className="text-[11px] font-bold text-[#008080] hover:underline cursor-pointer"
                              >
                                {overviewCardsExpanded ? 'Hide 31 Cards' : 'Show 31 Cards'}
                              </button>
                            </div>
                          </div>

                          {overviewCardsExpanded && (
                            <div className="space-y-3 pt-1">
                              {overviewGroups.map((grp) => {
                                const items = OVERVIEW_CARD_PERMISSIONS.filter(
                                  (c) =>
                                    c.group === grp.group &&
                                    (!normalizedQuery ||
                                      c.label.toLowerCase().includes(normalizedQuery) ||
                                      mod.label.toLowerCase().includes(normalizedQuery))
                                );
                                if (items.length === 0) return null;
                                return (
                                  <div
                                    key={grp.group}
                                    className="bg-white rounded-xl border border-slate-200 p-3 space-y-2"
                                  >
                                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                      {grp.title}
                                    </p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                      {items.map((card) => (
                                        <label
                                          key={card.key}
                                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-100 hover:border-[#008080]/40 hover:bg-teal-50/30 text-xs text-slate-700 cursor-pointer transition-colors"
                                        >
                                          <input
                                            type="checkbox"
                                            disabled={readOnly}
                                            checked={isKeyChecked(card.key)}
                                            onChange={() => toggleSingleKey(card.key)}
                                            className="w-3.5 h-3.5 accent-[#008080] rounded cursor-pointer shrink-0"
                                          />
                                          <span className="truncate font-medium">{card.label}</span>
                                          {renderBadge(card.key)}
                                        </label>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    }

                    // Special Granular Module 2: Analytics & Reports (10 Modules + separate Export CSV)
                    if (mod.key === 'analytics-reports') {
                      const items = ANALYTICS_MODULE_PERMISSIONS.filter(
                        (a) =>
                          !normalizedQuery ||
                          a.label.toLowerCase().includes(normalizedQuery) ||
                          mod.label.toLowerCase().includes(normalizedQuery)
                      );
                      return (
                        <div key={mod.key} className="p-4 bg-slate-50/40 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <BarChart3 className="w-4 h-4 text-[#008080]" />
                              <div>
                                <h4 className="text-xs font-bold text-slate-900">{mod.label}</h4>
                                <p className="text-[11px] text-slate-500">
                                  Control each of the 10 analytics modules independently ({analyticsSelectedCount}/10 selected)
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              {/* Master Checkbox: Full Analytics & Reports Access (Modules Only) */}
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#008080]/30 text-xs font-bold text-[#008080] cursor-pointer shadow-2xs">
                                <input
                                  type="checkbox"
                                  disabled={readOnly}
                                  checked={allAnalyticsModulesChecked}
                                  ref={(el) => {
                                    if (el) el.indeterminate = someAnalyticsModulesChecked;
                                  }}
                                  onChange={() =>
                                    applyBatchKeys(ANALYTICS_VIEW_KEYS, !allAnalyticsModulesChecked)
                                  }
                                  className="w-3.5 h-3.5 accent-[#008080] rounded cursor-pointer"
                                />
                                <span>Full Analytics & Reports Access</span>
                              </label>

                              {/* Separate standalone Export CSV Checkbox */}
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={readOnly}
                                  checked={isKeyChecked(ANALYTICS_EXPORT_CSV_KEY)}
                                  onChange={() => toggleSingleKey(ANALYTICS_EXPORT_CSV_KEY)}
                                  className="w-3.5 h-3.5 accent-[#008080] rounded cursor-pointer"
                                />
                                <span>Export CSV</span>
                                {renderBadge(ANALYTICS_EXPORT_CSV_KEY)}
                              </label>

                              <button
                                type="button"
                                onClick={() => setAnalyticsModulesExpanded((p) => !p)}
                                className="text-[11px] font-bold text-[#008080] hover:underline cursor-pointer"
                              >
                                {analyticsModulesExpanded ? 'Hide 10 Modules' : 'Show 10 Modules'}
                              </button>
                            </div>
                          </div>

                          {analyticsModulesExpanded && (
                            <div className="bg-white rounded-xl border border-slate-200 p-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {items.map((aMod) => (
                                  <label
                                    key={aMod.key}
                                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-100 hover:border-[#008080]/40 hover:bg-teal-50/30 text-xs text-slate-700 cursor-pointer transition-colors"
                                  >
                                    <input
                                      type="checkbox"
                                      disabled={readOnly}
                                      checked={isKeyChecked(aMod.key)}
                                      onChange={() => toggleSingleKey(aMod.key)}
                                      className="w-3.5 h-3.5 accent-[#008080] rounded cursor-pointer shrink-0"
                                    />
                                    <span className="truncate font-medium">{aMod.label}</span>
                                    {aMod.isFinancial && (
                                      <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                                        Financial
                                      </span>
                                    )}
                                    {renderBadge(aMod.key)}
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }

                    // Special Granular Module 3: Seller Deduction & Penalty Management (15 Permissions)
                    if (mod.key === 'seller-deduction-management') {
                      const items = DEDUCTION_PERMISSIONS.filter(
                        (d) =>
                          !normalizedQuery ||
                          d.label.toLowerCase().includes(normalizedQuery) ||
                          mod.label.toLowerCase().includes(normalizedQuery)
                      );
                      return (
                        <div key={mod.key} className="p-4 bg-teal-50/15 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Shield className="w-4 h-4 text-[#008080]" />
                              <div>
                                <h4 className="text-xs font-bold text-slate-900">{mod.label}</h4>
                                <p className="text-[11px] text-slate-500">
                                  Control all 15 deduction, penalty, invoice, and reversal permissions independently ({deductionSelectedCount}/15 selected)
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#008080]/30 text-xs font-bold text-[#008080] cursor-pointer shadow-2xs">
                                <input
                                  type="checkbox"
                                  disabled={readOnly}
                                  checked={allDeductionPermsChecked}
                                  ref={(el) => {
                                    if (el) el.indeterminate = someDeductionPermsChecked;
                                  }}
                                  onChange={() =>
                                    applyBatchKeys(DEDUCTION_PERMISSION_KEYS, !allDeductionPermsChecked)
                                  }
                                  className="w-3.5 h-3.5 accent-[#008080] rounded cursor-pointer"
                                />
                                <span>Full Deduction Management Access</span>
                              </label>

                              <button
                                type="button"
                                onClick={() => setDeductionPermsExpanded((p) => !p)}
                                className="text-[11px] font-bold text-[#008080] hover:underline cursor-pointer"
                              >
                                {deductionPermsExpanded ? 'Hide 15 Permissions' : 'Show 15 Permissions'}
                              </button>
                            </div>
                          </div>

                          {deductionPermsExpanded && (
                            <div className="bg-white rounded-xl border border-slate-200 p-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {items.map((perm) => (
                                  <label
                                    key={perm.key}
                                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-100 hover:border-[#008080]/40 hover:bg-teal-50/30 text-xs text-slate-700 cursor-pointer transition-colors"
                                  >
                                    <input
                                      type="checkbox"
                                      disabled={readOnly}
                                      checked={isKeyChecked(perm.key)}
                                      onChange={() => toggleSingleKey(perm.key)}
                                      className="w-3.5 h-3.5 accent-[#008080] rounded cursor-pointer shrink-0"
                                    />
                                    <span className="truncate font-medium">{perm.label}</span>
                                    {renderBadge(perm.key)}
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }

                    // Standard Module Row: Standalone individual checkboxes per action
                    return (
                      <div
                        key={mod.key}
                        className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 transition-colors"
                      >
                        <div className="min-w-[200px]">
                          <span className="text-xs font-bold text-slate-800">{mod.label}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                          {mod.actions.map((act) => {
                            const permKey = makeModulePermKey(mod.key, act);
                            return (
                              <label
                                key={permKey}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#008080]/40 text-xs font-medium text-slate-700 cursor-pointer select-none"
                              >
                                <input
                                  type="checkbox"
                                  disabled={readOnly}
                                  checked={isKeyChecked(permKey)}
                                  onChange={() => toggleSingleKey(permKey)}
                                  className="w-3.5 h-3.5 accent-[#008080] rounded cursor-pointer"
                                />
                                <span>{RBAC_ACTION_LABELS[act]}</span>
                                {renderBadge(permKey)}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

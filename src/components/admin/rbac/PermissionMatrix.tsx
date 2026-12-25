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
import { Input } from '../../ui/input';
import { Button } from '../../ui/button';
import { Checkbox } from '../../ui/checkbox';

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
        <span className="ml-1 px-1 py-0.2 rounded text-[9px] font-bold bg-primary/8 text-primary border border-primary/20">
          Role
        </span>
      );
    }
    if (tag === 'extra-grant') {
      return (
        <span className="ml-1 px-1 py-0.2 rounded text-[9px] font-bold bg-success/8 text-success border border-success/30">
          +Extra
        </span>
      );
    }
    return (
      <span className="ml-1 px-1 py-0.2 rounded text-[9px] font-bold bg-destructive/8 text-destructive border border-destructive/30">
        Revoked
      </span>
    );
  };

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-muted p-3 rounded-xl border border-border">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search any of 35 modules, 31 Overview cards, or 10 Analytics modules..."
            className="pl-8"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <Button
            type="button"
            onClick={() => toggleAllCategories(true)}
            variant="outline" size="sm"
          >
            Expand All
          </Button>
          <Button
            type="button"
            onClick={() => toggleAllCategories(false)}
            variant="outline" size="sm"
          >
            Collapse All
          </Button>
          {!readOnly && (
            <>
              <Button
                type="button"
                onClick={() => applyBatchKeys(ALL_GRANULAR_PERMISSION_KEYS, true)}
                variant="outline" size="sm"
              >
                <CheckSquare data-icon="inline-start" />
                Select All
              </Button>
              <Button
                type="button"
                onClick={() => applyBatchKeys(ALL_GRANULAR_PERMISSION_KEYS, false)}
                variant="destructive" size="sm"
              >
                <Square data-icon="inline-start" />
                Clear All
              </Button>
              {props.mode === 'employee' && (
                <Button
                  type="button"
                  onClick={() => props.onChangeOverrides([], [])}
                  variant="outline" size="sm"
                  title="Reset individual overrides back to assigned role defaults"
                >
                  <RotateCcw data-icon="inline-start" />
                  Reset Overrides
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Permission Count Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
        <span className="font-semibold">
          Active Granular Permissions:{' '}
          <span className="text-primary font-black">{effectiveSelectedSet.size}</span> /{' '}
          {ALL_GRANULAR_PERMISSION_KEYS.length}
        </span>
        {props.mode === 'employee' && (
          <div className="flex items-center gap-2 text-[10px]">
            <span className="px-1.5 py-0.5 rounded bg-primary/8 text-primary border border-primary/20 font-bold">
              Role Default
            </span>
            <span className="px-1.5 py-0.5 rounded bg-success/8 text-success border border-success/30 font-bold">
              +Extra Grant ({normalizedAddSet.size})
            </span>
            <span className="px-1.5 py-0.5 rounded bg-destructive/8 text-destructive border border-destructive/30 font-bold">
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
            <div key={cat.key} className="border border-border rounded-xl bg-card overflow-hidden shadow-2xs">
              <button
                type="button"
                onClick={() =>
                  setExpandedCategories((prev) => ({ ...prev, [cat.key]: !prev[cat.key] }))
                }
                className="w-full px-4 py-2.5 bg-muted border-b border-border flex items-center justify-between text-left hover:bg-muted transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  {isCatExpanded ? (
                    <ChevronDown className="w-4 h-4 text-primary" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  )}
                  <Shield className="w-3.5 h-3.5 text-primary" />
                  <span className="text-xs font-black uppercase tracking-wider text-foreground">
                    {cat.label}
                  </span>
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-card text-muted-foreground border border-border">
                    {cat.modules.length} modules
                  </span>
                </div>
              </button>

              {isCatExpanded && (
                <div className="divide-y divide-border">
                  {cat.modules.map((mod) => {
                    // Special Granular Module 1: Dashboard Overview (31 Cards + separate Export CSV)
                    if (mod.key === 'overview') {
                      return (
                        <div key={mod.key} className="p-4 bg-primary/4 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <LayoutDashboard className="w-4 h-4 text-primary" />
                              <div>
                                <h4 className="text-xs font-bold text-foreground">{mod.label}</h4>
                                <p className="text-[11px] text-muted-foreground">
                                  Control each of the 31 overview cards independently ({overviewSelectedCount}/31 selected)
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              {/* Master Checkbox: Full Dashboard Overview Access (Cards Only) */}
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-card border border-primary/30 text-xs font-bold text-primary cursor-pointer shadow-2xs">
                                <Checkbox
                                  disabled={readOnly}
                                  checked={someOverviewCardsChecked ? 'indeterminate' : allOverviewCardsChecked}
                                  onCheckedChange={() => applyBatchKeys(OVERVIEW_VIEW_KEYS, !allOverviewCardsChecked)}
                                />
                                <span>Full Dashboard Overview Access</span>
                              </label>

                              {/* Separate standalone Export CSV Checkbox */}
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-card border border-border text-xs font-semibold text-foreground cursor-pointer">
                                <Checkbox
                                  disabled={readOnly}
                                  checked={isKeyChecked(OVERVIEW_EXPORT_CSV_KEY)}
                                  onCheckedChange={() => toggleSingleKey(OVERVIEW_EXPORT_CSV_KEY)}
                                />
                                <span>Export CSV</span>
                                {renderBadge(OVERVIEW_EXPORT_CSV_KEY)}
                              </label>

                              <Button
                                type="button"
                                onClick={() => setOverviewCardsExpanded((p) => !p)}
                                variant="link" size="sm"
                              >
                                {overviewCardsExpanded ? 'Hide 31 Cards' : 'Show 31 Cards'}
                              </Button>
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
                                    className="bg-card rounded-xl border border-border p-3 space-y-2"
                                  >
                                    <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                                      {grp.title}
                                    </p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                      {items.map((card) => (
                                        <label
                                          key={card.key}
                                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border hover:border-primary/40 hover:bg-primary/4 text-xs text-foreground cursor-pointer transition-colors"
                                        >
                                          <Checkbox
                                            disabled={readOnly}
                                            checked={isKeyChecked(card.key)}
                                            onCheckedChange={() => toggleSingleKey(card.key)}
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
                        <div key={mod.key} className="p-4 bg-muted/50 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <BarChart3 className="w-4 h-4 text-primary" />
                              <div>
                                <h4 className="text-xs font-bold text-foreground">{mod.label}</h4>
                                <p className="text-[11px] text-muted-foreground">
                                  Control each of the 10 analytics modules independently ({analyticsSelectedCount}/10 selected)
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              {/* Master Checkbox: Full Analytics & Reports Access (Modules Only) */}
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-card border border-primary/30 text-xs font-bold text-primary cursor-pointer shadow-2xs">
                                <Checkbox
                                  disabled={readOnly}
                                  checked={someAnalyticsModulesChecked ? 'indeterminate' : allAnalyticsModulesChecked}
                                  onCheckedChange={() =>
                                    applyBatchKeys(ANALYTICS_VIEW_KEYS, !allAnalyticsModulesChecked)
                                  }
                                />
                                <span>Full Analytics & Reports Access</span>
                              </label>

                              {/* Separate standalone Export CSV Checkbox */}
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-card border border-border text-xs font-semibold text-foreground cursor-pointer">
                                <Checkbox
                                  disabled={readOnly}
                                  checked={isKeyChecked(ANALYTICS_EXPORT_CSV_KEY)}
                                  onCheckedChange={() => toggleSingleKey(ANALYTICS_EXPORT_CSV_KEY)}
                                />
                                <span>Export CSV</span>
                                {renderBadge(ANALYTICS_EXPORT_CSV_KEY)}
                              </label>

                              <Button
                                type="button"
                                onClick={() => setAnalyticsModulesExpanded((p) => !p)}
                                variant="link" size="sm"
                              >
                                {analyticsModulesExpanded ? 'Hide 10 Modules' : 'Show 10 Modules'}
                              </Button>
                            </div>
                          </div>

                          {analyticsModulesExpanded && (
                            <div className="bg-card rounded-xl border border-border p-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {items.map((aMod) => (
                                  <label
                                    key={aMod.key}
                                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border hover:border-primary/40 hover:bg-primary/4 text-xs text-foreground cursor-pointer transition-colors"
                                  >
                                    <Checkbox
                                      disabled={readOnly}
                                      checked={isKeyChecked(aMod.key)}
                                      onCheckedChange={() => toggleSingleKey(aMod.key)}
                                    />
                                    <span className="truncate font-medium">{aMod.label}</span>
                                    {aMod.isFinancial && (
                                      <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-warning/8 text-warning border border-warning/30 shrink-0">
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
                        <div key={mod.key} className="p-4 bg-primary/4 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Shield className="w-4 h-4 text-primary" />
                              <div>
                                <h4 className="text-xs font-bold text-foreground">{mod.label}</h4>
                                <p className="text-[11px] text-muted-foreground">
                                  Control all 15 deduction, penalty, invoice, and reversal permissions independently ({deductionSelectedCount}/15 selected)
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-card border border-primary/30 text-xs font-bold text-primary cursor-pointer shadow-2xs">
                                <Checkbox
                                  disabled={readOnly}
                                  checked={someDeductionPermsChecked ? 'indeterminate' : allDeductionPermsChecked}
                                  onCheckedChange={() =>
                                    applyBatchKeys(DEDUCTION_PERMISSION_KEYS, !allDeductionPermsChecked)
                                  }
                                />
                                <span>Full Deduction Management Access</span>
                              </label>

                              <Button
                                type="button"
                                onClick={() => setDeductionPermsExpanded((p) => !p)}
                                variant="link" size="sm"
                              >
                                {deductionPermsExpanded ? 'Hide 15 Permissions' : 'Show 15 Permissions'}
                              </Button>
                            </div>
                          </div>

                          {deductionPermsExpanded && (
                            <div className="bg-card rounded-xl border border-border p-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {items.map((perm) => (
                                  <label
                                    key={perm.key}
                                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border hover:border-primary/40 hover:bg-primary/4 text-xs text-foreground cursor-pointer transition-colors"
                                  >
                                    <Checkbox
                                      disabled={readOnly}
                                      checked={isKeyChecked(perm.key)}
                                      onCheckedChange={() => toggleSingleKey(perm.key)}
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
                        className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-muted transition-colors"
                      >
                        <div className="min-w-[200px]">
                          <span className="text-xs font-bold text-foreground">{mod.label}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                          {mod.actions.map((act) => {
                            const permKey = makeModulePermKey(mod.key, act);
                            return (
                              <label
                                key={permKey}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-card border border-border hover:border-primary/40 text-xs font-medium text-foreground cursor-pointer select-none"
                              >
                                <Checkbox
                                  disabled={readOnly}
                                  checked={isKeyChecked(permKey)}
                                  onCheckedChange={() => toggleSingleKey(permKey)}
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

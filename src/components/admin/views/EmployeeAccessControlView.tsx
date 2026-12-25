import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  UserPlus,
  Save,
  Trash2,
  RefreshCw,
  ShieldAlert,
  CheckSquare,
  Square,
  UserCog,
} from 'lucide-react';
import {
  levelApi,
  EmployeeAdminRecord,
  PermissionCatalogItem,
} from '../../../services/levelApi';
import { useAuth } from '../../../context/AuthContext';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';

interface EmployeeAccessControlViewProps {
  mode: 'role-permission' | 'admin-management';
  onShowToast: (msg: string) => void;
}

export const EmployeeAccessControlView: React.FC<EmployeeAccessControlViewProps> = ({
  mode,
  onShowToast,
}) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<EmployeeAdminRecord[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalogItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [draftPerms, setDraftPerms] = useState<string[]>([]);
  const [draftDesignation, setDraftDesignation] = useState<string>('');
  const [savingPerms, setSavingPerms] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create employee form state
  const [showCreateForm, setShowCreateForm] = useState(mode === 'admin-management');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDesignation, setNewDesignation] = useState('Support Specialist');
  const [newPassword, setNewPassword] = useState('');
  const [newPerms, setNewPerms] = useState<string[]>(['live-chat', 'level:view_dashboard', 'level:view_seller']);
  const [creating, setCreating] = useState(false);

  const isSuperAdmin =
    user?.role === 'admin' &&
    (!user.admin_type || user.admin_type === 'super_admin' || user.admin_type === 'general_admin');

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await levelApi.getEmployees();
      if (!res.success) {
        setErrorMsg(res.error || 'Only Super Admin can manage Employee Access Control.');
      } else {
        const list = res.employees || [];
        setEmployees(list);
        setCatalog(res.permissionCatalog || []);
        if (list.length > 0) {
          const preferred = list.find((e) => e.admin_type === 'employee') || list[0];
          setSelectedId((prev) => (prev && list.some((i) => i.id === prev) ? prev : preferred.id));
        }
      }
    } catch {
      setErrorMsg('Failed to load admin & employee accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedId) || null,
    [employees, selectedId]
  );

  useEffect(() => {
    if (selectedEmployee) {
      setDraftPerms(Array.isArray(selectedEmployee.permissions) ? selectedEmployee.permissions : []);
      setDraftDesignation(
        selectedEmployee.designation ||
          (selectedEmployee.admin_type === 'employee' ? 'Support Specialist' : 'Super Administrator')
      );
    }
  }, [selectedEmployee]);

  const groupedCatalog = useMemo(() => {
    const groups: Record<string, PermissionCatalogItem[]> = {};
    for (const item of catalog) {
      if (!groups[item.group]) groups[item.group] = [];
      groups[item.group].push(item);
    }
    return Object.entries(groups);
  }, [catalog]);

  const togglePerm = (permKey: string, list: string[], setter: (next: string[]) => void) => {
    if (list.includes(permKey)) {
      setter(list.filter((p) => p !== permKey));
    } else {
      setter([...list, permKey]);
    }
  };

  const handleSavePermissions = async () => {
    if (!selectedEmployee) return;
    setSavingPerms(true);
    try {
      const res = await levelApi.updateEmployeePermissions(selectedEmployee.id, {
        permissions: draftPerms,
        designation: draftDesignation.trim() || 'Support Specialist',
      });
      if (res.success) {
        onShowToast(`Permissions & designation updated for ${selectedEmployee.name}.`);
        await loadEmployees();
      } else {
        onShowToast(res.error || 'Failed to save permissions.');
      }
    } catch {
      onShowToast('Failed to update permissions.');
    } finally {
      setSavingPerms(false);
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await levelApi.createEmployee({
        name: newName.trim(),
        email: newEmail.trim(),
        designation: newDesignation.trim() || 'Support Specialist',
        password: newPassword,
        permissions: newPerms,
      });
      if (res.success && res.employee) {
        onShowToast(`Employee admin "${res.employee.name}" created.`);
        setNewName('');
        setNewEmail('');
        setNewDesignation('Support Specialist');
        setNewPassword('');
        setShowCreateForm(false);
        await loadEmployees();
        setSelectedId(res.employee.id);
      } else {
        onShowToast(res.error || 'Failed to create employee account.');
      }
    } catch {
      onShowToast('Error creating employee account.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    try {
      const res = await levelApi.deleteEmployee(id);
      if (res.success) {
        onShowToast('Employee account deleted.');
        setConfirmDeleteId(null);
        await loadEmployees();
      } else {
        onShowToast(res.error || 'Failed to delete employee.');
      }
    } catch {
      onShowToast('Error deleting employee.');
    }
  };

  if (loading) {
    return (
      <div className="bg-card rounded-3xl border border-border p-12 flex flex-col items-center justify-center gap-3 shadow-xs">
        <RefreshCw className="w-7 h-7 text-primary animate-spin" />
        <p className="text-xs font-bold text-muted-foreground">Loading Smart Access Control...</p>
      </div>
    );
  }

  if (!isSuperAdmin || errorMsg) {
    return (
      <div className="bg-card rounded-3xl border border-destructive/30 p-8 text-center max-w-xl mx-auto shadow-xs">
        <ShieldAlert className="w-10 h-10 text-destructive mx-auto mb-3" />
        <h3 className="text-base font-extrabold text-foreground">Super Admin Required</h3>
        <p className="text-xs text-muted-foreground mt-1">
          {errorMsg || 'Only Super Admin accounts can create Employee Admins or modify RBAC permissions.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-card rounded-3xl border border-border p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            {mode === 'admin-management' ? <UserCog className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-foreground font-display">
              {mode === 'admin-management'
                ? 'Admin & Employee Management'
                : 'Smart Access Control & Level Permissions'}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Assign granular RBAC permissions including all 10 Seller & Customer Level Management controls.
            </p>
          </div>
        </div>
        <Button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
        >
          <UserPlus data-icon="inline-start" />
          <span>{showCreateForm ? 'Close Form' : 'Create Employee Admin'}</span>
        </Button>
      </div>

      {/* Create Employee Admin Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateEmployee}
          className="bg-card rounded-3xl border border-primary/30 p-5 sm:p-6 shadow-xs space-y-4"
        >
          <h2 className="text-sm font-extrabold text-foreground">New Employee Admin Account</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <label className="space-y-1">
              <span className="font-bold text-foreground">Full Name</span>
              <Input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Nusrat Jahan"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-foreground">Designation / Role Title</span>
              <Input
                type="text"
                required
                value={newDesignation}
                onChange={(e) => setNewDesignation(e.target.value)}
                placeholder="e.g., Senior Support Executive"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-foreground">Email Address</span>
              <Input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="employee@armarketbd.com"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-foreground">Initial Password (min 8 chars)</span>
              <Input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
              />
            </label>
          </div>
          <div>
            <p className="text-xs font-bold text-foreground mb-2">Initial Permissions:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {catalog.map((perm) => {
                const checked = newPerms.includes(perm.key);
                return (
                  <Button
                    key={perm.key}
                    type="button"
                    onClick={() => togglePerm(perm.key, newPerms, setNewPerms)}
                    variant="outline" className="justify-start"
                  >
                    {checked ? <CheckSquare data-icon="inline-start" /> : <Square data-icon="inline-start" />}
                    <span className="truncate">{perm.label}</span>
                  </Button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="submit"
              disabled={creating}
            >
              {creating ? 'Creating...' : 'Create Employee Account'}
            </Button>
          </div>
        </form>
      )}

      {/* Accounts List + Permission Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Admin Accounts List */}
        <div className="bg-card rounded-3xl border border-border p-4 shadow-xs space-y-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-primary px-2 py-1">
            Admin Accounts ({employees.length})
          </h2>
          <div className="space-y-1.5">
            {employees.map((emp) => {
              const isSelected = emp.id === selectedId;
              return (
                <div
                  key={emp.id}
                  onClick={() => setSelectedId(emp.id)}
                  className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-primary/10 border-primary'
                      : 'bg-muted border-border hover:bg-muted'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{emp.name}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{emp.email}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          emp.admin_type === 'employee'
                            ? 'bg-primary/8 text-primary border border-primary/30'
                            : 'bg-foreground text-background'
                        }`}
                      >
                        {emp.admin_type === 'employee' ? 'Employee Admin' : 'Super Admin'}
                      </span>
                      {emp.designation && (
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted text-foreground truncate max-w-[140px]">
                          {emp.designation}
                        </span>
                      )}
                    </div>
                  </div>
                  {emp.admin_type === 'employee' && emp.id !== user?.id && (
                    <div>
                      {confirmDeleteId === emp.id ? (
                        <Button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteEmployee(emp.id);
                          }}
                          variant="destructive" size="xs"
                        >
                          Confirm
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(emp.id);
                          }}
                          variant="destructive" size="icon-sm" aria-label="Delete employee account"
                          title="Delete employee account"
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Permission Matrix */}
        <div className="lg:col-span-2 bg-card rounded-3xl border border-border p-5 shadow-xs space-y-5">
          {selectedEmployee ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="text-sm font-extrabold text-foreground">
                    Permissions for {selectedEmployee.name}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {selectedEmployee.admin_type === 'employee'
                      ? 'Toggle individual capabilities below and save to enforce on both UI and API.'
                      : 'Super Admins automatically hold unrestricted access across all modules.'}
                  </p>
                </div>
                {selectedEmployee.admin_type === 'employee' && (
                  <Button
                    type="button"
                    disabled={savingPerms}
                    onClick={handleSavePermissions}
                  >
                    <Save data-icon="inline-start" />
                    <span>{savingPerms ? 'Saving...' : 'Save Permissions'}</span>
                  </Button>
                )}
              </div>

              {selectedEmployee.admin_type !== 'employee' ? (
                <div className="p-4 rounded-2xl bg-success/8 border border-success/30 text-xs text-success font-semibold">
                  Full Super Admin privileges enabled (`all` permissions granted).
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="p-3.5 rounded-2xl bg-muted border border-border">
                    <label className="block space-y-1.5 text-xs">
                      <span className="font-bold text-foreground">Employee Designation / Job Title</span>
                      <Input
                        type="text"
                        value={draftDesignation}
                        onChange={(e) => setDraftDesignation(e.target.value)}
                        placeholder="e.g., Senior Support Executive"
                        className="sm:max-w-sm"
                      />
                    </label>
                  </div>
                  {groupedCatalog.map(([groupName, items]) => (
                    <div key={groupName} className="space-y-2.5">
                      <h3 className="text-[11px] font-black uppercase tracking-wider text-primary">
                        {groupName}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {items.map((perm) => {
                          const checked = draftPerms.includes(perm.key);
                          return (
                            <Button
                              key={perm.key}
                              type="button"
                              onClick={() => togglePerm(perm.key, draftPerms, setDraftPerms)}
                              variant="outline" size="lg" className="justify-between"
                            >
                              <span>{perm.label}</span>
                              {checked ? (
                                <CheckSquare data-icon="inline-end" />
                              ) : (
                                <Square data-icon="inline-end" />
                              )}
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-muted-foreground py-8 text-center">Select an admin account to configure permissions.</p>
          )}
        </div>
      </div>
    </div>
  );
};

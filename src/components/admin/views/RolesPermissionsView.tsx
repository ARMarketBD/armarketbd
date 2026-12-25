import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Plus,
  Edit3,
  Copy,
  Trash2,
  Lock,
  Users,
  Search,
  History,
  X,
  CheckCircle2,
  Eye,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { staffRbacApi, RbacRole, EmployeeAuditLog } from '../../../services/staffRbacApi';
import { PermissionMatrix } from '../rbac/PermissionMatrix';
import {
  ALL_GRANULAR_PERMISSION_KEYS,
  hasModuleActionPermission,
} from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

interface RolesPermissionsViewProps {
  onShowToast: (msg: string) => void;
}

export const RolesPermissionsView: React.FC<RolesPermissionsViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const [roles, setRoles] = useState<RbacRole[]>([]);
  const [auditLogs, setAuditLogs] = useState<EmployeeAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'roles' | 'audit'>('roles');
  const [searchQuery, setSearchQuery] = useState('');

  // Role Editor Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RbacRole | null>(null);
  const [editorReadOnly, setEditorReadOnly] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<RbacRole | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = hasModuleActionPermission(user, 'role-permission', 'create');
  const canEdit = hasModuleActionPermission(user, 'role-permission', 'edit');
  const canDelete = hasModuleActionPermission(user, 'role-permission', 'delete');

  const fetchRolesAndLogs = useCallback(async () => {
    setLoading(true);
    try {
      const [rolesRes, logsRes] = await Promise.all([
        staffRbacApi.listRoles(),
        staffRbacApi.listAuditLogs({ limit: 80 }),
      ]);
      if (rolesRes.success) {
        setRoles(rolesRes.roles);
      } else if (rolesRes.error) {
        onShowToast(rolesRes.error);
      }
      if (logsRes.success) {
        setAuditLogs(
          logsRes.logs.filter((l) => l.action_type.startsWith('role_') || l.action_type.includes('permission'))
        );
      }
    } catch {
      onShowToast('Failed to load roles and permissions.');
    } finally {
      setLoading(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    fetchRolesAndLogs();
  }, [fetchRolesAndLogs]);

  const openCreateModal = () => {
    setEditingRole(null);
    setEditorReadOnly(false);
    setRoleName('');
    setRoleDescription('');
    setSelectedPermissions([]);
    setEditorOpen(true);
  };

  const openEditModal = (role: RbacRole, readOnlyView = false) => {
    setEditingRole(role);
    setEditorReadOnly(readOnlyView || role.is_system_protected);
    setRoleName(role.name);
    setRoleDescription(role.description || '');
    setSelectedPermissions(
      role.is_system_protected ? ALL_GRANULAR_PERMISSION_KEYS : role.permissions || []
    );
    setEditorOpen(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editorReadOnly) return;
    if (!roleName.trim()) {
      onShowToast('Role name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = editingRole
        ? await staffRbacApi.updateRole(editingRole.id, {
            name: roleName.trim(),
            description: roleDescription.trim(),
            permissions: selectedPermissions,
          })
        : await staffRbacApi.createRole({
            name: roleName.trim(),
            description: roleDescription.trim(),
            permissions: selectedPermissions,
          });
      if (!res.success) {
        onShowToast(res.error || 'Failed to save role.');
      } else {
        onShowToast(res.message || (editingRole ? 'Role updated.' : 'Role created.'));
        setEditorOpen(false);
        await fetchRolesAndLogs();
      }
    } catch {
      onShowToast('Error saving role.');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateRole = async (role: RbacRole) => {
    try {
      const res = await staffRbacApi.duplicateRole(role.id);
      if (!res.success) {
        onShowToast(res.error || 'Failed to duplicate role.');
      } else {
        onShowToast(res.message || `Duplicated "${role.name}".`);
        await fetchRolesAndLogs();
      }
    } catch {
      onShowToast('Failed to duplicate role.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await staffRbacApi.deleteRole(deleteTarget.id);
      if (!res.success) {
        onShowToast(res.error || 'Failed to delete role.');
      } else {
        onShowToast(res.message || 'Role deleted.');
        setDeleteTarget(null);
        await fetchRolesAndLogs();
      }
    } catch {
      onShowToast('Failed to delete role.');
    } finally {
      setDeleting(false);
    }
  };

  const filteredRoles = roles.filter((r) => {
    if (r.id === 'role_super_admin' || r.name.toLowerCase().includes('super admin')) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q)
    );
  });

  const getPermCount = (role: RbacRole) => {
    if (role.is_system_protected || role.permissions.includes('all')) {
      return ALL_GRANULAR_PERMISSION_KEYS.length;
    }
    return role.permissions.filter((p) => p !== 'all' && p !== 'super_admin_access').length;
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-foreground tracking-tight">
              Roles & Permissions
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Define reusable access roles across all 35 dashboard modules, 31 overview cards, and 10 analytics reports.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-muted p-1 border border-border">
            <Button
              type="button"
              onClick={() => setActiveTab('roles')}
              variant={activeTab === 'roles' ? 'outline' : 'ghost'} size="sm"
            >
              Roles ({roles.length})
            </Button>
            <Button
              type="button"
              onClick={() => setActiveTab('audit')}
              variant={activeTab === 'audit' ? 'outline' : 'ghost'} size="sm"
            >
              <History data-icon="inline-start" />
              Role Audit Log
            </Button>
          </div>

          {canCreate && (
            <Button
              type="button"
              onClick={openCreateModal}
            >
              <Plus data-icon="inline-start" />
              Create Custom Role
            </Button>
          )}
        </div>
      </div>

      {activeTab === 'roles' ? (
        <div className="space-y-4">
          {/* Search Bar */}
          <div className="bg-card rounded-xl border border-border p-3 flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search roles by name or description..."
                className="pl-9"
              />
            </div>
            <div className="text-xs text-muted-foreground font-medium hidden sm:block">
              Showing <span className="font-bold text-foreground">{filteredRoles.length}</span> roles
            </div>
          </div>

          {loading ? (
            <div className="bg-card rounded-2xl border border-border p-12 text-center text-xs text-muted-foreground">
              Loading roles and permissions...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredRoles.map((role) => {
                const permCount = getPermCount(role);
                return (
                  <div
                    key={role.id}
                    className={`bg-card rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-2xs transition-all ${
                      role.is_system_protected
                        ? 'border-primary/40 bg-gradient-to-br from-primary/5 to-card'
                        : 'border-border hover:border-primary/40'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-extrabold text-foreground truncate flex items-center gap-1.5">
                            {role.is_system_protected && (
                              <Lock className="w-3.5 h-3.5 text-primary shrink-0" />
                            )}
                            <span>{role.name}</span>
                          </h3>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {role.is_system_protected ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary text-primary-foreground">
                              System Protected
                            </span>
                          ) : role.is_template ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary/8 text-primary border border-primary/20">
                              Starter Template
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-muted text-foreground border border-border">
                              Custom Role
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-muted-foreground leading-relaxed min-h-[34px]">
                        {role.description || 'No description provided.'}
                      </p>

                      <div className="flex items-center gap-3 pt-1 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1 font-semibold bg-muted px-2 py-1 rounded-lg border border-border">
                          <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                          {permCount} / {ALL_GRANULAR_PERMISSION_KEYS.length} permissions
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold bg-muted px-2 py-1 rounded-lg border border-border">
                          <Users className="w-3.5 h-3.5 text-muted-foreground" />
                          {role.employee_count} staff
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
                      <Button
                        type="button"
                        onClick={() => openEditModal(role, role.is_system_protected || !canEdit)}
                        variant="outline" size="sm"
                      >
                        {role.is_system_protected || !canEdit ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            View Matrix
                          </>
                        ) : (
                          <>
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit Role
                          </>
                        )}
                      </Button>

                      <div className="flex items-center gap-1.5">
                        {canCreate && (
                          <Button
                            type="button"
                            onClick={() => handleDuplicateRole(role)}
                            variant="outline" size="sm"
                            title="Duplicate this role into a new custom template"
                          >
                            <Copy data-icon="inline-start" />
                            Duplicate
                          </Button>
                        )}
                        {!role.is_system_protected && canDelete && (
                          <Button
                            type="button"
                            onClick={() => setDeleteTarget(role)}
                            variant="destructive" size="sm"
                            title="Delete role"
                          >
                            <Trash2 data-icon="inline-start" />
                            Delete
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-foreground">
              Role & Permission Change History
            </h3>
            <span className="text-[11px] text-muted-foreground">{auditLogs.length} entries</span>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-10 text-center text-xs text-muted-foreground">
              No role audit events recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Reason / Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="font-semibold text-foreground whitespace-normal">
                        {log.actor_name || log.actor_email || 'System'}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <span className="px-2 py-0.5 rounded bg-primary/8 text-primary font-bold text-[10px] border border-primary/20">
                          {log.action_type}
                        </span>
                      </TableCell>
                      <TableCell className="text-foreground font-medium whitespace-normal">
                        {log.target_name || log.target_employee_id || '-'}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-normal">
                        {log.reason || '-'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Role Modal */}
      {editorOpen && (
        <Dialog open onOpenChange={(open) => !open && setEditorOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="p-0 sm:max-w-5xl max-h-[92vh] flex flex-col overflow-hidden gap-0"
          >
            <div className="px-5 py-4 bg-brand-accent text-brand-foreground flex items-center justify-between shrink-0">
              <div>
                <DialogTitle className="text-sm font-extrabold">
                  {editorReadOnly
                    ? `View Role: ${editingRole?.name}`
                    : editingRole
                    ? `Edit Role: ${editingRole.name}`
                    : 'Create New Custom Role'}
                </DialogTitle>
                <p className="text-[11px] text-brand-foreground/90">
                  Every sidebar module, action, overview card, and analytics report is independently configurable.
                </p>
              </div>
              <Button
                type="button"
                onClick={() => setEditorOpen(false)}
                variant="ghost" size="icon-sm"
              >
                <X />
              </Button>
            </div>

            <form onSubmit={handleSaveRole} className="flex-1 overflow-y-auto p-5 space-y-4">
              {editorReadOnly && editingRole?.is_system_protected && (
                <div className="p-3 rounded-xl bg-primary/8 border border-primary/30 text-xs text-primary flex items-center gap-2">
                  <Lock className="w-4 h-4 text-primary shrink-0" />
                  <span>
                    The <strong>Super Admin</strong> role is system-protected and cannot be modified or deleted. Use Duplicate if you want to create a customized derivative role.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    Role Name *
                  </label>
                  <Input
                    type="text"
                    required
                    disabled={editorReadOnly}
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder="e.g. Regional Order Coordinator"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    Description
                  </label>
                  <Input
                    type="text"
                    disabled={editorReadOnly}
                    value={roleDescription}
                    onChange={(e) => setRoleDescription(e.target.value)}
                    placeholder="Brief description of responsibilities..."
                  />
                </div>
              </div>

              <PermissionMatrix
                mode="role"
                readOnly={editorReadOnly}
                selectedPermissions={selectedPermissions}
                onChange={setSelectedPermissions}
              />

              <div className="pt-3 border-t border-border flex items-center justify-end gap-2 sticky bottom-0 bg-card py-2">
                <Button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  variant="secondary"
                >
                  {editorReadOnly ? 'Close' : 'Cancel'}
                </Button>
                {!editorReadOnly && (
                  <Button
                    type="submit"
                    disabled={saving}
                  >
                    {saving ? 'Saving...' : editingRole ? 'Save Role Changes' : 'Create Role'}
                  </Button>
                )}
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <Dialog open onOpenChange={(open) => !open && setDeleteTarget(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 space-y-4 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-destructive/8 border border-destructive/30 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5 text-destructive" />
              </div>
              <div>
                <DialogTitle className="text-sm font-extrabold text-foreground">Delete Role?</DialogTitle>
                <p className="text-xs text-muted-foreground mt-1">
                  Are you sure you want to delete <strong>{deleteTarget.name}</strong>?
                  {deleteTarget.employee_count > 0
                    ? ` This role currently has ${deleteTarget.employee_count} assigned staff member(s) and must be unassigned first.`
                    : ' This action cannot be undone.'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                onClick={() => setDeleteTarget(null)}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={deleting || deleteTarget.employee_count > 0}
                onClick={handleConfirmDelete}
                variant="destructive"
              >
                {deleting ? 'Deleting...' : 'Delete Role'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

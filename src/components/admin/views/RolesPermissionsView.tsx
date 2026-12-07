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
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#008080]/10 border border-[#008080]/20 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-[#008080]" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
              Roles & Permissions
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Define reusable access roles across all 35 dashboard modules, 31 overview cards, and 10 analytics reports.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('roles')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'roles'
                  ? 'bg-white text-[#008080] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Roles ({roles.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'audit'
                  ? 'bg-white text-[#008080] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Role Audit Log
            </button>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Custom Role
            </button>
          )}
        </div>
      </div>

      {activeTab === 'roles' ? (
        <div className="space-y-4">
          {/* Search Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search roles by name or description..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#008080]"
              />
            </div>
            <div className="text-xs text-slate-500 font-medium hidden sm:block">
              Showing <span className="font-bold text-slate-800">{filteredRoles.length}</span> roles
            </div>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-500">
              Loading roles and permissions...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredRoles.map((role) => {
                const permCount = getPermCount(role);
                return (
                  <div
                    key={role.id}
                    className={`bg-white rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-2xs transition-all ${
                      role.is_system_protected
                        ? 'border-[#008080]/40 bg-gradient-to-br from-teal-50/40 to-white'
                        : 'border-slate-200 hover:border-[#008080]/40'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-extrabold text-slate-900 truncate flex items-center gap-1.5">
                            {role.is_system_protected && (
                              <Lock className="w-3.5 h-3.5 text-[#008080] shrink-0" />
                            )}
                            <span>{role.name}</span>
                          </h3>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {role.is_system_protected ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#008080] text-white">
                              System Protected
                            </span>
                          ) : role.is_template ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-[#008080] border border-[#008080]/20">
                              Starter Template
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              Custom Role
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed min-h-[34px]">
                        {role.description || 'No description provided.'}
                      </p>

                      <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1 font-semibold bg-slate-50 px-2 py-1 rounded-lg border border-slate-200">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#008080]" />
                          {permCount} / {ALL_GRANULAR_PERMISSION_KEYS.length} permissions
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold bg-slate-50 px-2 py-1 rounded-lg border border-slate-200">
                          <Users className="w-3.5 h-3.5 text-slate-500" />
                          {role.employee_count} staff
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(role, role.is_system_protected || !canEdit)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-[#008080] bg-teal-50 hover:bg-teal-100 border border-[#008080]/20 flex items-center gap-1 cursor-pointer"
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
                      </button>

                      <div className="flex items-center gap-1.5">
                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => handleDuplicateRole(role)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 flex items-center gap-1 cursor-pointer"
                            title="Duplicate this role into a new custom template"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Duplicate
                          </button>
                        )}
                        {!role.is_system_protected && canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(role)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 flex items-center gap-1 cursor-pointer"
                            title="Delete role"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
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
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
              Role & Permission Change History
            </h3>
            <span className="text-[11px] text-slate-500">{auditLogs.length} entries</span>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              No role audit events recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">Reason / Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {log.actor_name || log.actor_email || 'System'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded bg-teal-50 text-[#008080] font-bold text-[10px] border border-[#008080]/20">
                          {log.action_type}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700 font-medium">
                        {log.target_name || log.target_employee_id || '-'}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {log.reason || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Role Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-[#008080] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-extrabold">
                  {editorReadOnly
                    ? `View Role: ${editingRole?.name}`
                    : editingRole
                    ? `Edit Role: ${editingRole.name}`
                    : 'Create New Custom Role'}
                </h3>
                <p className="text-[11px] text-teal-100">
                  Every sidebar module, action, overview card, and analytics report is independently configurable.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRole} className="flex-1 overflow-y-auto p-5 space-y-4">
              {editorReadOnly && editingRole?.is_system_protected && (
                <div className="p-3 rounded-xl bg-teal-50 border border-[#008080]/30 text-xs text-teal-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#008080] shrink-0" />
                  <span>
                    The <strong>Super Admin</strong> role is system-protected and cannot be modified or deleted. Use Duplicate if you want to create a customized derivative role.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Role Name *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={editorReadOnly}
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder="e.g. Regional Order Coordinator"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    disabled={editorReadOnly}
                    value={roleDescription}
                    onChange={(e) => setRoleDescription(e.target.value)}
                    placeholder="Brief description of responsibilities..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] disabled:bg-slate-50"
                  />
                </div>
              </div>

              <PermissionMatrix
                mode="role"
                readOnly={editorReadOnly}
                selectedPermissions={selectedPermissions}
                onChange={setSelectedPermissions}
              />

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2 sticky bottom-0 bg-white py-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  {editorReadOnly ? 'Close' : 'Cancel'}
                </button>
                {!editorReadOnly && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? 'Saving...' : editingRole ? 'Save Role Changes' : 'Create Role'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Delete Role?</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Are you sure you want to delete <strong>{deleteTarget.name}</strong>?
                  {deleteTarget.employee_count > 0
                    ? ` This role currently has ${deleteTarget.employee_count} assigned staff member(s) and must be unassigned first.`
                    : ' This action cannot be undone.'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting || deleteTarget.employee_count > 0}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete Role'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

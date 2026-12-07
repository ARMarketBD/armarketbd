import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  UserCog,
  Plus,
  Search,
  Edit3,
  Eye,
  Clock,
  Ban,
  Trash2,
  ShieldAlert,
  Lock,
  CheckCircle2,
  Upload,
  X,
  UserCheck,
  Unlock,
  FileImage,
  History,
  AlertTriangle,
  MoreVertical,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  staffRbacApi,
  StaffMember,
  RbacRole,
  EmployeeAuditLog,
} from '../../../services/staffRbacApi';
import { PermissionMatrix } from '../rbac/PermissionMatrix';
import {
  ALL_GRANULAR_PERMISSION_KEYS,
  hasModuleActionPermission,
} from '../../../utils/rbacCatalog';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';

interface StaffManagementViewProps {
  onShowToast: (msg: string) => void;
}

const ProtectedStaffImage: React.FC<{
  docUrl?: string | null;
  alt: string;
  className?: string;
  fallback?: React.ReactNode;
}> = ({ docUrl, alt, className = '', fallback = null }) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdBlobUrl: string | null = null;
    setFailed(false);

    if (!docUrl) {
      setObjectUrl(null);
      return;
    }

    staffRbacApi
      .fetchProtectedImageObjectUrl(docUrl)
      .then((url) => {
        if (!active) {
          if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        if (url && url.startsWith('blob:')) {
          createdBlobUrl = url;
        }
        setObjectUrl(url);
        if (!url) setFailed(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl);
    };
  }, [docUrl]);

  if (!docUrl || failed || !objectUrl) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={objectUrl}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
};

function formatRemainingDuration(untilIso?: string | null, nowMs = Date.now()): string {
  if (!untilIso) return '';
  const diff = Math.max(0, new Date(untilIso).getTime() - nowMs);
  if (diff <= 0) return 'Expiring...';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}

const SUSPENSION_PRESETS = [
  { value: '1h', label: '1 Hour' },
  { value: '6h', label: '6 Hours' },
  { value: '12h', label: '12 Hours' },
  { value: '24h', label: '24 Hours' },
  { value: '3d', label: '3 Days' },
  { value: '7d', label: '7 Days' },
  { value: '15d', label: '15 Days' },
  { value: '30d', label: '30 Days' },
  { value: 'custom', label: 'Custom Date & Time' },
];

export const StaffManagementView: React.FC<StaffManagementViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [roles, setRoles] = useState<RbacRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Create / Edit Drawer
  const [formOpen, setFormOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [designation, setDesignation] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [individualAdd, setIndividualAdd] = useState<string[]>([]);
  const [individualRevoke, setIndividualRevoke] = useState<string[]>([]);

  // File uploads & local previews
  const [nidFrontFile, setNidFrontFile] = useState<File | null>(null);
  const [nidBackFile, setNidBackFile] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [nidFrontPreview, setNidFrontPreview] = useState<string | null>(null);
  const [nidBackPreview, setNidBackPreview] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  // Inspection Modal
  const [inspectTarget, setInspectTarget] = useState<StaffMember | null>(null);
  const [inspectLogs, setInspectLogs] = useState<EmployeeAuditLog[]>([]);
  const [loadingInspectLogs, setLoadingInspectLogs] = useState(false);

  // Suspend Modal
  const [suspendTarget, setSuspendTarget] = useState<StaffMember | null>(null);
  const [suspendPreset, setSuspendPreset] = useState('24h');
  const [suspendCustomUntil, setSuspendCustomUntil] = useState('');
  const [suspendReason, setSuspendReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Ban Modal
  const [banTarget, setBanTarget] = useState<StaffMember | null>(null);
  const [banReason, setBanReason] = useState('');

  // Permanent Delete Modal
  const [deleteTarget, setDeleteTarget] = useState<StaffMember | null>(null);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);

  const canCreate = hasModuleActionPermission(user, 'admin-management', 'create');
  const canEdit = hasModuleActionPermission(user, 'admin-management', 'edit');
  const canDelete = hasModuleActionPermission(user, 'admin-management', 'delete');

  const fetchStaff = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffRbacApi.listStaff();
      if (res.success) {
        setStaff(res.staff);
        setRoles(res.roles);
      } else if (res.error) {
        onShowToast(res.error);
      }
    } catch {
      onShowToast('Failed to load staff directory.');
    } finally {
      setLoading(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  useEffect(() => {
    const hasSuspended = staff.some((s) => s.account_status === 'suspended');
    if (!hasSuspended) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [staff]);

  useEffect(() => {
    return () => {
      if (nidFrontPreview) URL.revokeObjectURL(nidFrontPreview);
      if (nidBackPreview) URL.revokeObjectURL(nidBackPreview);
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [nidFrontPreview, nidBackPreview, photoPreview]);

  const assignableRoles = useMemo(
    () => roles.filter((r) => !r.is_system_protected),
    [roles]
  );

  const selectedRolePerms = useMemo(() => {
    if (!selectedRoleId) return [];
    const found = roles.find((r) => r.id === selectedRoleId);
    return found ? found.permissions : [];
  }, [roles, selectedRoleId]);

  const openCreateModal = () => {
    setEditingStaff(null);
    setFullName('');
    setPhone('');
    setEmail('');
    setDesignation('');
    setNidNumber('');
    setPassword('');
    setConfirmPassword('');
    setSelectedRoleId(assignableRoles[0]?.id || '');
    setIndividualAdd([]);
    setIndividualRevoke([]);
    setNidFrontFile(null);
    setNidBackFile(null);
    setPhotoFile(null);
    setNidFrontPreview(null);
    setNidBackPreview(null);
    setPhotoPreview(null);
    setFormOpen(true);
  };

  const openEditModal = (member: StaffMember) => {
    if (member.is_super_admin_protected) return;
    setEditingStaff(member);
    setFullName(member.name);
    setPhone(member.phone || '');
    setEmail(member.email);
    setDesignation(member.designation || '');
    setNidNumber(member.nid_number || '');
    setPassword('');
    setConfirmPassword('');
    setSelectedRoleId(member.role_id || '');
    setIndividualAdd(member.individual_permissions_add || []);
    setIndividualRevoke(member.individual_permissions_revoke || []);
    setNidFrontFile(null);
    setNidBackFile(null);
    setPhotoFile(null);
    setNidFrontPreview(null);
    setNidBackPreview(null);
    setPhotoPreview(null);
    setFormOpen(true);
  };

  const handleFileChange = (
    file: File | undefined,
    setFile: (f: File | null) => void,
    prevUrl: string | null,
    setPreview: (u: string | null) => void
  ) => {
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    if (!file) {
      setFile(null);
      setPreview(null);
      return;
    }
    setFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const handleSubmitStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim() || !email.trim() || !designation.trim() || !nidNumber.trim()) {
      onShowToast('Please fill in all required staff profile fields.');
      return;
    }
    if (!editingStaff && !password) {
      onShowToast('Password is required when creating a new staff account.');
      return;
    }
    if (password && password.length < 8) {
      onShowToast('Password must be at least 8 characters long.');
      return;
    }
    if (password && password !== confirmPassword) {
      onShowToast('Password and Confirm Password do not match.');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', fullName.trim());
      fd.append('phone', phone.trim());
      fd.append('email', email.trim().toLowerCase());
      fd.append('designation', designation.trim());
      fd.append('nid_number', nidNumber.trim());
      fd.append('role_id', selectedRoleId || '');
      fd.append('individual_permissions_add', JSON.stringify(individualAdd));
      fd.append('individual_permissions_revoke', JSON.stringify(individualRevoke));
      if (password) {
        fd.append('password', password);
        fd.append('confirm_password', confirmPassword);
      }
      if (nidFrontFile) fd.append('nid_front', nidFrontFile);
      if (nidBackFile) fd.append('nid_back', nidBackFile);
      if (photoFile) fd.append('photo', photoFile);

      const res = editingStaff
        ? await staffRbacApi.updateStaff(editingStaff.id, fd)
        : await staffRbacApi.createStaff(fd);

      if (!res.success) {
        onShowToast(res.error || 'Failed to save staff account.');
      } else {
        onShowToast(
          res.message ||
            (editingStaff ? 'Staff profile updated.' : 'Staff member created with auto-generated ID.')
        );
        setFormOpen(false);
        await fetchStaff();
      }
    } catch {
      onShowToast('Error submitting staff details.');
    } finally {
      setSaving(false);
    }
  };

  const openInspectModal = async (member: StaffMember) => {
    setInspectTarget(member);
    setLoadingInspectLogs(true);
    try {
      const res = await staffRbacApi.listAuditLogs({ targetUserId: member.id, limit: 40 });
      setInspectLogs(res.success ? res.logs : []);
    } catch {
      setInspectLogs([]);
    } finally {
      setLoadingInspectLogs(false);
    }
  };

  const handleConfirmSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    if (!suspendReason.trim()) {
      onShowToast('Suspension reason is required.');
      return;
    }
    if (suspendPreset === 'custom' && !suspendCustomUntil) {
      onShowToast('Select a custom suspension expiry date and time.');
      return;
    }
    setActionBusy(true);
    try {
      const res = await staffRbacApi.suspendStaff(suspendTarget.id, {
        duration_preset: suspendPreset,
        custom_until: suspendPreset === 'custom' ? new Date(suspendCustomUntil).toISOString() : undefined,
        reason: suspendReason.trim(),
      });
      if (!res.success) {
        onShowToast(res.error || 'Failed to suspend staff member.');
      } else {
        onShowToast(res.message || 'Staff account suspended and active sessions revoked.');
        setSuspendTarget(null);
        setSuspendReason('');
        await fetchStaff();
      }
    } catch {
      onShowToast('Failed to suspend staff member.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUnsuspend = async (member: StaffMember) => {
    setActionBusy(true);
    try {
      const res = await staffRbacApi.unsuspendStaff(member.id);
      if (!res.success) onShowToast(res.error || 'Failed to unsuspend staff.');
      else {
        onShowToast(res.message || 'Staff suspension lifted.');
        await fetchStaff();
      }
    } catch {
      onShowToast('Failed to unsuspend staff.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTarget) return;
    if (!banReason.trim()) {
      onShowToast('Ban reason is required.');
      return;
    }
    setActionBusy(true);
    try {
      const res = await staffRbacApi.banStaff(banTarget.id, banReason.trim());
      if (!res.success) {
        onShowToast(res.error || 'Failed to ban staff member.');
      } else {
        onShowToast(res.message || 'Staff account permanently banned and sessions revoked.');
        setBanTarget(null);
        setBanReason('');
        await fetchStaff();
      }
    } catch {
      onShowToast('Failed to ban staff member.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUnban = async (member: StaffMember) => {
    setActionBusy(true);
    try {
      const res = await staffRbacApi.unbanStaff(member.id);
      if (!res.success) onShowToast(res.error || 'Failed to unban staff.');
      else {
        onShowToast(res.message || 'Staff ban lifted.');
        await fetchStaff();
      }
    } catch {
      onShowToast('Failed to unban staff.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setActionBusy(true);
    try {
      const res = await staffRbacApi.deleteStaff(deleteTarget.id);
      if (!res.success) {
        onShowToast(res.error || 'Failed to permanently delete staff member.');
      } else {
        onShowToast(res.message || 'Staff account and protected documents permanently deleted.');
        setDeleteTarget(null);
        await fetchStaff();
      }
    } catch {
      onShowToast('Failed to delete staff account.');
    } finally {
      setActionBusy(false);
    }
  };

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return staff.filter((m) => {
      if (roleFilter !== 'all' && m.role_id !== roleFilter) return false;
      if (statusFilter !== 'all' && m.account_status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.phone || '').toLowerCase().includes(q) ||
        (m.employee_id || '').toLowerCase().includes(q) ||
        (m.nid_number || '').toLowerCase().includes(q) ||
        (m.designation || '').toLowerCase().includes(q)
      );
    });
  }, [staff, searchQuery, roleFilter, statusFilter]);

  const counts = useMemo(() => {
    return {
      total: staff.length,
      active: staff.filter((s) => s.account_status === 'active').length,
      suspended: staff.filter((s) => s.account_status === 'suspended').length,
      banned: staff.filter((s) => s.account_status === 'banned').length,
    };
  }, [staff]);

  const staffPagination = usePagination({
    totalItems: filteredStaff.length,
    resetKey: [searchQuery, roleFilter, statusFilter],
  });
  const paginatedStaff = staffPagination.paginateItems(filteredStaff);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#008080]/10 border border-[#008080]/20 flex items-center justify-center shrink-0">
            <UserCog className="w-6 h-6 text-[#008080]" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
              Staff Management
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Onboard employees with auto-generated sequential IDs, private WebP NID verification, role assignment, granular overrides, and live session enforcement.
            </p>
          </div>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Staff Member
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Staff</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{counts.total}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Active</p>
          <p className="text-2xl font-black text-emerald-700 mt-1">{counts.active}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">Suspended</p>
          <p className="text-2xl font-black text-amber-700 mt-1">{counts.suspended}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600">Banned</p>
          <p className="text-2xl font-black text-rose-700 mt-1">{counts.banned}</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by AR-EMP ID, name, email, phone, designation, or NID..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#008080]"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#008080]"
        >
          <option value="all">All Roles</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#008080]"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="banned">Banned</option>
        </select>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-500">Loading staff accounts...</div>
        ) : filteredStaff.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">
            No staff members match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto min-h-[380px] pb-24">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Employee ID & Contact</th>
                  <th className="px-4 py-3">Role & Permissions</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginatedStaff.map((member, index) => {
                  const hasOverrides =
                    member.individual_permissions_add.length > 0 ||
                    member.individual_permissions_revoke.length > 0;
                  return (
                    <tr key={member.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[#008080]/10 border border-[#008080]/20 overflow-hidden flex items-center justify-center shrink-0">
                            <ProtectedStaffImage
                              docUrl={member.photo_url}
                              alt={member.name}
                              className="w-full h-full object-cover"
                              fallback={
                                <span className="text-xs font-extrabold text-[#008080]">
                                  {member.name.charAt(0).toUpperCase()}
                                </span>
                              }
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 flex items-center gap-1.5">
                              <span>{member.name}</span>
                              {member.is_super_admin_protected && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-[#008080] text-white inline-flex items-center gap-1">
                                  <Lock className="w-2.5 h-2.5" />
                                  Protected
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-slate-500">{member.designation || member.role_name}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="font-mono text-[11px] font-bold text-[#008080] bg-teal-50 px-2 py-0.5 rounded border border-teal-200 inline-block mb-1">
                          {member.employee_id || (member.is_super_admin_protected ? 'SUPER-ADMIN' : 'Unassigned')}
                        </span>
                        <p className="text-[11px] text-slate-700">{member.email}</p>
                        {member.phone && <p className="text-[11px] text-slate-500">{member.phone}</p>}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-[#008080] border border-[#008080]/20">
                            {member.role_name}
                          </span>
                          {hasOverrides && (
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              +{member.individual_permissions_add.length} / -{member.individual_permissions_revoke.length} Override
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {member.is_super_admin_protected
                            ? `${ALL_GRANULAR_PERMISSION_KEYS.length} / ${ALL_GRANULAR_PERMISSION_KEYS.length} permissions`
                            : `${member.effective_permissions.length} granular permissions`}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        {member.account_status === 'active' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Active
                          </span>
                        )}
                        {member.account_status === 'suspended' && (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <Clock className="w-3 h-3" />
                              Suspended
                            </span>
                            <p className="text-[10px] font-mono text-amber-700">
                              {formatRemainingDuration(member.suspended_until, nowMs)} left
                            </p>
                          </div>
                        )}
                        {member.account_status === 'banned' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <Ban className="w-3 h-3" />
                            Banned
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="relative inline-block text-left">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenActionMenuId(
                                openActionMenuId === member.id ? null : member.id
                              );
                            }}
                            className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer border border-transparent hover:border-slate-200"
                            title="Actions Menu"
                          >
                            <MoreVertical className="w-4 h-4 text-slate-700" />
                          </button>
                          {openActionMenuId === member.id && (
                            <div
                              className={`absolute right-0 w-52 bg-white rounded-2xl shadow-2xl border border-slate-200 py-1.5 z-50 text-left animate-in fade-in zoom-in-95 duration-100 ${
                                index >= paginatedStaff.length - 2 && paginatedStaff.length > 2
                                  ? 'bottom-full mb-1.5'
                                  : 'top-full mt-1.5'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenActionMenuId(null);
                                  openInspectModal(member);
                                }}
                                className="w-full px-4 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer font-medium"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#008080]" />
                                View Profile & Documents
                              </button>

                              {!member.is_super_admin_protected && canEdit && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      openEditModal(member);
                                    }}
                                    className="w-full px-4 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer font-medium"
                                  >
                                    <Edit3 className="w-3.5 h-3.5 text-teal-600" />
                                    Edit Profile & Permissions
                                  </button>

                                  {member.account_status === 'suspended' ? (
                                    <button
                                      type="button"
                                      disabled={actionBusy}
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        handleUnsuspend(member);
                                      }}
                                      className="w-full px-4 py-2 hover:bg-slate-50 flex items-center gap-2 text-emerald-700 cursor-pointer font-medium"
                                    >
                                      <UserCheck className="w-3.5 h-3.5" />
                                      Unsuspend Account
                                    </button>
                                  ) : (
                                    member.account_status !== 'banned' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenActionMenuId(null);
                                          setSuspendTarget(member);
                                          setSuspendPreset('24h');
                                          setSuspendCustomUntil('');
                                          setSuspendReason('');
                                        }}
                                        className="w-full px-4 py-2 hover:bg-slate-50 flex items-center gap-2 text-amber-700 cursor-pointer font-medium"
                                      >
                                        <Clock className="w-3.5 h-3.5" />
                                        Suspend Account
                                      </button>
                                    )
                                  )}

                                  {member.account_status === 'banned' ? (
                                    <button
                                      type="button"
                                      disabled={actionBusy}
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        handleUnban(member);
                                      }}
                                      className="w-full px-4 py-2 hover:bg-slate-50 flex items-center gap-2 text-emerald-700 cursor-pointer font-medium"
                                    >
                                      <Unlock className="w-3.5 h-3.5" />
                                      Unban Account
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        setBanTarget(member);
                                        setBanReason('');
                                      }}
                                      className="w-full px-4 py-2 hover:bg-slate-50 flex items-center gap-2 text-rose-700 cursor-pointer font-medium"
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                      Ban Permanently
                                    </button>
                                  )}
                                </>
                              )}

                              {!member.is_super_admin_protected && canDelete && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    setDeleteTarget(member);
                                  }}
                                  className="w-full px-4 py-2 hover:bg-slate-50 flex items-center gap-2 text-rose-700 cursor-pointer font-medium border-t border-slate-100"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Delete Account
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <PaginationControl
          page={staffPagination.page}
          pageSize={staffPagination.pageSize}
          totalItems={staffPagination.totalItems}
          totalPages={staffPagination.totalPages}
          onPageChange={staffPagination.setPage}
          onPageSizeChange={staffPagination.setPageSize}
          itemLabel="staff members"
          loading={loading}
          hideWhenEmpty
        />
      </div>

      {/* Add / Edit Staff Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-[#008080] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-extrabold">
                  {editingStaff
                    ? `Edit Staff Member: ${editingStaff.name} (${editingStaff.employee_id})`
                    : 'Add New Staff Member'}
                </h3>
                <p className="text-[11px] text-teal-100">
                  Uploaded NID images and personal photo are converted server-side to private WebP files.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitStaff} className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Tariqul Islam"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@armarket.com"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Designation *</label>
                  <input
                    type="text"
                    required
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g. Senior Order Executive"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">NID Number *</label>
                  <input
                    type="text"
                    required
                    value={nidNumber}
                    onChange={(e) => setNidNumber(e.target.value)}
                    placeholder="National ID Number"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Assigned Role</label>
                  <select
                    value={selectedRoleId}
                    onChange={(e) => setSelectedRoleId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] bg-white"
                  >
                    <option value="">Custom Direct Permissions Only</option>
                    {assignableRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {editingStaff ? 'New Password (optional)' : 'Password *'}
                  </label>
                  <input
                    type="password"
                    required={!editingStaff}
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={editingStaff ? 'Leave blank to keep existing' : 'Minimum 8 characters'}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {editingStaff ? 'Confirm New Password' : 'Confirm Password *'}
                  </label>
                  <input
                    type="password"
                    required={!editingStaff || Boolean(password)}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                </div>
              </div>

              {/* Secure Document Uploads */}
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <FileImage className="w-4 h-4 text-[#008080]" />
                  <h4 className="text-xs font-extrabold text-slate-800">
                    Identity & Personal Photo Verification (Auto-Converted to Private WebP)
                  </h4>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* NID Front */}
                  <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                    <label className="block text-[11px] font-bold text-slate-700">NID Front Side</label>
                    <div className="h-28 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center overflow-hidden">
                      {nidFrontPreview ? (
                        <img src={nidFrontPreview} alt="NID Front Preview" className="h-full w-full object-contain" />
                      ) : editingStaff?.nid_front_url ? (
                        <ProtectedStaffImage
                          docUrl={editingStaff.nid_front_url}
                          alt="Existing NID Front"
                          className="h-full w-full object-contain"
                          fallback={<span className="text-[11px] text-slate-400">Stored WebP</span>}
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">No file selected</span>
                      )}
                    </div>
                    <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-[#008080] text-[11px] font-bold cursor-pointer border border-[#008080]/20">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload NID Front</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleFileChange(
                            e.target.files?.[0],
                            setNidFrontFile,
                            nidFrontPreview,
                            setNidFrontPreview
                          )
                        }
                      />
                    </label>
                  </div>

                  {/* NID Back */}
                  <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                    <label className="block text-[11px] font-bold text-slate-700">NID Back Side</label>
                    <div className="h-28 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center overflow-hidden">
                      {nidBackPreview ? (
                        <img src={nidBackPreview} alt="NID Back Preview" className="h-full w-full object-contain" />
                      ) : editingStaff?.nid_back_url ? (
                        <ProtectedStaffImage
                          docUrl={editingStaff.nid_back_url}
                          alt="Existing NID Back"
                          className="h-full w-full object-contain"
                          fallback={<span className="text-[11px] text-slate-400">Stored WebP</span>}
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">No file selected</span>
                      )}
                    </div>
                    <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-[#008080] text-[11px] font-bold cursor-pointer border border-[#008080]/20">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload NID Back</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleFileChange(
                            e.target.files?.[0],
                            setNidBackFile,
                            nidBackPreview,
                            setNidBackPreview
                          )
                        }
                      />
                    </label>
                  </div>

                  {/* Personal Photo */}
                  <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                    <label className="block text-[11px] font-bold text-slate-700">Personal Photo</label>
                    <div className="h-28 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center overflow-hidden">
                      {photoPreview ? (
                        <img src={photoPreview} alt="Personal Photo Preview" className="h-full w-full object-contain" />
                      ) : editingStaff?.photo_url ? (
                        <ProtectedStaffImage
                          docUrl={editingStaff.photo_url}
                          alt="Existing Personal Photo"
                          className="h-full w-full object-contain"
                          fallback={<span className="text-[11px] text-slate-400">Stored WebP</span>}
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">No file selected</span>
                      )}
                    </div>
                    <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-[#008080] text-[11px] font-bold cursor-pointer border border-[#008080]/20">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleFileChange(
                            e.target.files?.[0],
                            setPhotoFile,
                            photoPreview,
                            setPhotoPreview
                          )
                        }
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Granular Individual Permission Overrides */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-slate-800">
                  Granular Permission Matrix & Individual Overrides
                </h4>
                <p className="text-[11px] text-slate-500">
                  Defaults inherit from the selected role. Checking or unchecking any item stores an individual grant or revoke override specifically for this employee.
                </p>
                <PermissionMatrix
                  mode="employee"
                  rolePermissions={selectedRolePerms}
                  individualAdd={individualAdd}
                  individualRevoke={individualRevoke}
                  onChangeOverrides={(nextAdd, nextRevoke) => {
                    setIndividualAdd(nextAdd);
                    setIndividualRevoke(nextRevoke);
                  }}
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2 sticky bottom-0 bg-white py-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving Staff...' : editingStaff ? 'Update Staff Account' : 'Create Staff Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Profile, Protected Documents & Audit Timeline Modal */}
      {inspectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-[#008080] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-extrabold">
                  Staff Profile & Verified Documents — {inspectTarget.name}
                </h3>
                <p className="text-[11px] text-teal-100 font-mono">
                  {inspectTarget.employee_id || 'Protected Super Admin'} · {inspectTarget.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectTarget(null)}
                className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Designation</p>
                  <p className="font-bold text-slate-900 mt-0.5">{inspectTarget.designation || '-'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Phone</p>
                  <p className="font-bold text-slate-900 mt-0.5">{inspectTarget.phone || '-'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-500">NID Number</p>
                  <p className="font-mono font-bold text-slate-900 mt-0.5">{inspectTarget.nid_number || '-'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Assigned Role</p>
                  <p className="font-bold text-[#008080] mt-0.5">{inspectTarget.role_name}</p>
                </div>
              </div>

              {(inspectTarget.account_status === 'suspended' || inspectTarget.account_status === 'banned') && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    Status: {inspectTarget.account_status.toUpperCase()}
                  </p>
                  {inspectTarget.suspended_until && (
                    <p>
                      Expires: <strong>{new Date(inspectTarget.suspended_until).toLocaleString()}</strong>
                    </p>
                  )}
                  <p>
                    Reason: <strong>{inspectTarget.ban_reason || inspectTarget.suspension_reason || 'N/A'}</strong>
                  </p>
                </div>
              )}

              {/* Protected WebP Documents */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#008080]" />
                  Private Authenticated WebP Documents
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-700">Personal Photo (.webp)</p>
                    <div className="h-40 rounded-lg bg-white border border-slate-200 flex items-center justify-center overflow-hidden">
                      <ProtectedStaffImage
                        docUrl={inspectTarget.photo_url}
                        alt="Personal Photo"
                        className="h-full w-full object-contain"
                        fallback={<span className="text-[11px] text-slate-400">Not uploaded</span>}
                      />
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-700">NID Front (.webp)</p>
                    <div className="h-40 rounded-lg bg-white border border-slate-200 flex items-center justify-center overflow-hidden">
                      <ProtectedStaffImage
                        docUrl={inspectTarget.nid_front_url}
                        alt="NID Front"
                        className="h-full w-full object-contain"
                        fallback={<span className="text-[11px] text-slate-400">Not uploaded</span>}
                      />
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-700">NID Back (.webp)</p>
                    <div className="h-40 rounded-lg bg-white border border-slate-200 flex items-center justify-center overflow-hidden">
                      <ProtectedStaffImage
                        docUrl={inspectTarget.nid_back_url}
                        alt="NID Back"
                        className="h-full w-full object-contain"
                        fallback={<span className="text-[11px] text-slate-400">Not uploaded</span>}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Staff Audit Timeline */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#008080]" />
                  Account Audit Timeline
                </h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  {loadingInspectLogs ? (
                    <div className="p-4 text-xs text-slate-400">Loading timeline...</div>
                  ) : inspectLogs.length === 0 ? (
                    <div className="p-4 text-xs text-slate-400">No audit history for this staff member.</div>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                      {inspectLogs.map((log) => (
                        <div key={log.id} className="px-4 py-2.5 text-xs flex items-start justify-between gap-3">
                          <div>
                            <span className="px-1.5 py-0.5 rounded bg-teal-50 text-[#008080] font-bold text-[10px]">
                              {log.action_type}
                            </span>
                            {log.reason && <p className="text-slate-700 mt-1">{log.reason}</p>}
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              By {log.actor_name || log.actor_email || 'System'}
                            </p>
                          </div>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {new Date(log.created_at).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Temporary Suspension Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmSuspend}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Suspend {suspendTarget.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Active sessions will be revoked immediately. The account auto-restores upon expiry.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Suspension Duration
                </label>
                <select
                  value={suspendPreset}
                  onChange={(e) => setSuspendPreset(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] bg-white"
                >
                  {SUSPENSION_PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              {suspendPreset === 'custom' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Custom Expiry Date & Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={suspendCustomUntil}
                    onChange={(e) => setSuspendCustomUntil(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Suspension Reason *
                </label>
                <textarea
                  required
                  rows={3}
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Provide clear reason for temporary suspension..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
              >
                {actionBusy ? 'Suspending...' : 'Confirm Suspension'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Permanent Ban Modal */}
      {banTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmBan}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <Ban className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Ban {banTarget.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Indefinitely locks this staff member out of the platform and terminates all active sessions.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ban Reason *
              </label>
              <textarea
                required
                rows={3}
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Document policy or security reason for banning..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {actionBusy ? 'Banning...' : 'Confirm Ban'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Permanent Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Permanently Delete {deleteTarget.name}?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  This permanently deletes the staff account ({deleteTarget.employee_id}), revokes all active sessions, and purges stored private WebP NID/photo documents. Employee IDs are never reused.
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
                disabled={actionBusy}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {actionBusy ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

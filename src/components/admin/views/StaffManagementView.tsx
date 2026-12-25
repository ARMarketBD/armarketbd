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
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Textarea } from '../../ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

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
      <div className="bg-card rounded-2xl border border-border p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <UserCog className="w-6 h-6 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-foreground tracking-tight">
              Staff Management
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Onboard employees with auto-generated sequential IDs, private WebP NID verification, role assignment, granular overrides, and live session enforcement.
            </p>
          </div>
        </div>

        {canCreate && (
          <Button
            type="button"
            onClick={openCreateModal}
            size="lg"
          >
            <Plus data-icon="inline-start" />
            Add Staff Member
          </Button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-card rounded-xl border border-border p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Total Staff</p>
          <p className="text-2xl font-black text-foreground mt-1">{counts.total}</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-success">Active</p>
          <p className="text-2xl font-black text-success mt-1">{counts.active}</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-warning">Suspended</p>
          <p className="text-2xl font-black text-warning mt-1">{counts.suspended}</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-destructive">Banned</p>
          <p className="text-2xl font-black text-destructive mt-1">{counts.banned}</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-card rounded-xl border border-border p-3.5 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by AR-EMP ID, name, email, phone, designation, or NID..."
            className="pl-9"
          />
        </div>
        <NativeSelect
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <NativeSelectOption value="all">All Roles</NativeSelectOption>
          {roles.map((r) => (
            <NativeSelectOption key={r.id} value={r.id}>
              {r.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <NativeSelectOption value="all">All Statuses</NativeSelectOption>
          <NativeSelectOption value="active">Active</NativeSelectOption>
          <NativeSelectOption value="suspended">Suspended</NativeSelectOption>
          <NativeSelectOption value="banned">Banned</NativeSelectOption>
        </NativeSelect>
      </div>

      {/* Directory Table */}
      <div className="bg-card rounded-3xl border border-border shadow-2xs">
        {loading ? (
          <div className="p-12 text-center text-xs text-muted-foreground">Loading staff accounts...</div>
        ) : filteredStaff.length === 0 ? (
          <div className="p-12 text-center text-xs text-muted-foreground">
            No staff members match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto min-h-[380px] pb-24">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Employee ID & Contact</TableHead>
                  <TableHead>Role & Permissions</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedStaff.map((member, index) => {
                  const hasOverrides =
                    member.individual_permissions_add.length > 0 ||
                    member.individual_permissions_revoke.length > 0;
                  return (
                    <TableRow key={member.id}>
                      <TableCell className="whitespace-normal">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 overflow-hidden flex items-center justify-center shrink-0">
                            <ProtectedStaffImage
                              docUrl={member.photo_url}
                              alt={member.name}
                              className="w-full h-full object-cover"
                              fallback={
                                <span className="text-xs font-extrabold text-primary">
                                  {member.name.charAt(0).toUpperCase()}
                                </span>
                              }
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-foreground flex items-center gap-1.5">
                              <span>{member.name}</span>
                              {member.is_super_admin_protected && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-primary text-primary-foreground inline-flex items-center gap-1">
                                  <Lock className="w-2.5 h-2.5" />
                                  Protected
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-muted-foreground">{member.designation || member.role_name}</p>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="whitespace-normal">
                        <span className="font-mono text-[11px] font-bold text-primary bg-primary/8 px-2 py-0.5 rounded border border-primary/30 inline-block mb-1">
                          {member.employee_id || (member.is_super_admin_protected ? 'SUPER-ADMIN' : 'Unassigned')}
                        </span>
                        <p className="text-[11px] text-foreground">{member.email}</p>
                        {member.phone && <p className="text-[11px] text-muted-foreground">{member.phone}</p>}
                      </TableCell>

                      <TableCell className="whitespace-normal">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary/8 text-primary border border-primary/20">
                            {member.role_name}
                          </span>
                          {hasOverrides && (
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-warning/8 text-warning border border-warning/30">
                              +{member.individual_permissions_add.length} / -{member.individual_permissions_revoke.length} Override
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1">
                          {member.is_super_admin_protected
                            ? `${ALL_GRANULAR_PERMISSION_KEYS.length} / ${ALL_GRANULAR_PERMISSION_KEYS.length} permissions`
                            : `${member.effective_permissions.length} granular permissions`}
                        </p>
                      </TableCell>

                      <TableCell className="whitespace-normal">
                        {member.account_status === 'active' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-success/8 text-success border border-success/30">
                            <CheckCircle2 className="w-3 h-3" />
                            Active
                          </span>
                        )}
                        {member.account_status === 'suspended' && (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-warning/8 text-warning border border-warning/30">
                              <Clock className="w-3 h-3" />
                              Suspended
                            </span>
                            <p className="text-[10px] font-mono text-warning">
                              {formatRemainingDuration(member.suspended_until, nowMs)} left
                            </p>
                          </div>
                        )}
                        {member.account_status === 'banned' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-destructive/8 text-destructive border border-destructive/30">
                            <Ban className="w-3 h-3" />
                            Banned
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="text-right whitespace-normal">
                        <div className="relative inline-block text-left">
                          <Button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenActionMenuId(
                                openActionMenuId === member.id ? null : member.id
                              );
                            }}
                            variant="ghost" size="icon" aria-label="Actions Menu"
                            title="Actions Menu"
                          >
                            <MoreVertical />
                          </Button>
                          {openActionMenuId === member.id && (
                            <div
                              className={`absolute right-0 w-52 bg-card rounded-2xl shadow-2xl border border-border py-1.5 z-50 text-left animate-in fade-in zoom-in-95 duration-100 ${
                                index >= paginatedStaff.length - 2 && paginatedStaff.length > 2
                                  ? 'bottom-full mb-1.5'
                                  : 'top-full mt-1.5'
                              }`}
                            >
                              <Button
                                type="button"
                                onClick={() => {
                                  setOpenActionMenuId(null);
                                  openInspectModal(member);
                                }}
                                variant="ghost" className="w-full"
                              >
                                <Eye data-icon="inline-start" />
                                View Profile & Documents
                              </Button>

                              {!member.is_super_admin_protected && canEdit && (
                                <>
                                  <Button
                                    type="button"
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      openEditModal(member);
                                    }}
                                    variant="ghost" className="w-full"
                                  >
                                    <Edit3 data-icon="inline-start" />
                                    Edit Profile & Permissions
                                  </Button>

                                  {member.account_status === 'suspended' ? (
                                    <Button
                                      type="button"
                                      disabled={actionBusy}
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        handleUnsuspend(member);
                                      }}
                                      variant="ghost" className="w-full"
                                    >
                                      <UserCheck data-icon="inline-start" />
                                      Unsuspend Account
                                    </Button>
                                  ) : (
                                    member.account_status !== 'banned' && (
                                      <Button
                                        type="button"
                                        onClick={() => {
                                          setOpenActionMenuId(null);
                                          setSuspendTarget(member);
                                          setSuspendPreset('24h');
                                          setSuspendCustomUntil('');
                                          setSuspendReason('');
                                        }}
                                        variant="ghost" className="w-full"
                                      >
                                        <Clock data-icon="inline-start" />
                                        Suspend Account
                                      </Button>
                                    )
                                  )}

                                  {member.account_status === 'banned' ? (
                                    <Button
                                      type="button"
                                      disabled={actionBusy}
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        handleUnban(member);
                                      }}
                                      variant="ghost" className="w-full"
                                    >
                                      <Unlock data-icon="inline-start" />
                                      Unban Account
                                    </Button>
                                  ) : (
                                    <Button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        setBanTarget(member);
                                        setBanReason('');
                                      }}
                                      variant="destructive" className="w-full"
                                    >
                                      <Ban data-icon="inline-start" />
                                      Ban Permanently
                                    </Button>
                                  )}
                                </>
                              )}

                              {!member.is_super_admin_protected && canDelete && (
                                <Button
                                  type="button"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    setDeleteTarget(member);
                                  }}
                                  variant="destructive" className="w-full"
                                >
                                  <Trash2 data-icon="inline-start" />
                                  Delete Account
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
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
        <Dialog open onOpenChange={(open) => !open && setFormOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="p-0 sm:max-w-5xl max-h-[94vh] flex flex-col overflow-hidden gap-0"
          >
            <div className="px-5 py-4 bg-brand-accent text-brand-foreground flex items-center justify-between shrink-0">
              <div>
                <DialogTitle className="text-sm font-extrabold">
                  {editingStaff
                    ? `Edit Staff Member: ${editingStaff.name} (${editingStaff.employee_id})`
                    : 'Add New Staff Member'}
                </DialogTitle>
                <p className="text-[11px] text-brand-foreground/90">
                  Uploaded NID images and personal photo are converted server-side to private WebP files.
                </p>
              </div>
              <Button
                type="button"
                onClick={() => setFormOpen(false)}
                variant="ghost" size="icon-sm"
              >
                <X />
              </Button>
            </div>

            <form onSubmit={handleSubmitStaff} className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">Full Name *</label>
                  <Input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Tariqul Islam"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">Phone Number *</label>
                  <Input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">Email *</label>
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@armarket.com"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">Designation *</label>
                  <Input
                    type="text"
                    required
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g. Senior Order Executive"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">NID Number *</label>
                  <Input
                    type="text"
                    required
                    value={nidNumber}
                    onChange={(e) => setNidNumber(e.target.value)}
                    placeholder="National ID Number"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">Assigned Role</label>
                  <NativeSelect
                    value={selectedRoleId}
                    onChange={(e) => setSelectedRoleId(e.target.value)}
                    className="w-full"
                  >
                    <NativeSelectOption value="">Custom Direct Permissions Only</NativeSelectOption>
                    {assignableRoles.map((r) => (
                      <NativeSelectOption key={r.id} value={r.id}>
                        {r.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    {editingStaff ? 'New Password (optional)' : 'Password *'}
                  </label>
                  <Input
                    type="password"
                    required={!editingStaff}
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={editingStaff ? 'Leave blank to keep existing' : 'Minimum 8 characters'}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    {editingStaff ? 'Confirm New Password' : 'Confirm Password *'}
                  </label>
                  <Input
                    type="password"
                    required={!editingStaff || Boolean(password)}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                  />
                </div>
              </div>

              {/* Secure Document Uploads */}
              <div className="bg-muted rounded-xl border border-border p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <FileImage className="w-4 h-4 text-primary" />
                  <h4 className="text-xs font-extrabold text-foreground">
                    Identity & Personal Photo Verification (Auto-Converted to Private WebP)
                  </h4>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* NID Front */}
                  <div className="bg-card rounded-xl border border-border p-3 space-y-2">
                    <label className="block text-[11px] font-bold text-foreground">NID Front Side</label>
                    <div className="h-28 rounded-lg bg-muted border border-dashed border-border flex items-center justify-center overflow-hidden">
                      {nidFrontPreview ? (
                        <img src={nidFrontPreview} alt="NID Front Preview" className="h-full w-full object-contain" />
                      ) : editingStaff?.nid_front_url ? (
                        <ProtectedStaffImage
                          docUrl={editingStaff.nid_front_url}
                          alt="Existing NID Front"
                          className="h-full w-full object-contain"
                          fallback={<span className="text-[11px] text-muted-foreground">Stored WebP</span>}
                        />
                      ) : (
                        <span className="text-[11px] text-muted-foreground">No file selected</span>
                      )}
                    </div>
                    <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/8 hover:bg-primary/14 text-primary text-[11px] font-bold cursor-pointer border border-primary/20">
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
                  <div className="bg-card rounded-xl border border-border p-3 space-y-2">
                    <label className="block text-[11px] font-bold text-foreground">NID Back Side</label>
                    <div className="h-28 rounded-lg bg-muted border border-dashed border-border flex items-center justify-center overflow-hidden">
                      {nidBackPreview ? (
                        <img src={nidBackPreview} alt="NID Back Preview" className="h-full w-full object-contain" />
                      ) : editingStaff?.nid_back_url ? (
                        <ProtectedStaffImage
                          docUrl={editingStaff.nid_back_url}
                          alt="Existing NID Back"
                          className="h-full w-full object-contain"
                          fallback={<span className="text-[11px] text-muted-foreground">Stored WebP</span>}
                        />
                      ) : (
                        <span className="text-[11px] text-muted-foreground">No file selected</span>
                      )}
                    </div>
                    <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/8 hover:bg-primary/14 text-primary text-[11px] font-bold cursor-pointer border border-primary/20">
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
                  <div className="bg-card rounded-xl border border-border p-3 space-y-2">
                    <label className="block text-[11px] font-bold text-foreground">Personal Photo</label>
                    <div className="h-28 rounded-lg bg-muted border border-dashed border-border flex items-center justify-center overflow-hidden">
                      {photoPreview ? (
                        <img src={photoPreview} alt="Personal Photo Preview" className="h-full w-full object-contain" />
                      ) : editingStaff?.photo_url ? (
                        <ProtectedStaffImage
                          docUrl={editingStaff.photo_url}
                          alt="Existing Personal Photo"
                          className="h-full w-full object-contain"
                          fallback={<span className="text-[11px] text-muted-foreground">Stored WebP</span>}
                        />
                      ) : (
                        <span className="text-[11px] text-muted-foreground">No file selected</span>
                      )}
                    </div>
                    <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/8 hover:bg-primary/14 text-primary text-[11px] font-bold cursor-pointer border border-primary/20">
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
                <h4 className="text-xs font-extrabold text-foreground">
                  Granular Permission Matrix & Individual Overrides
                </h4>
                <p className="text-[11px] text-muted-foreground">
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

              <div className="pt-3 border-t border-border flex items-center justify-end gap-2 sticky bottom-0 bg-card py-2">
                <Button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  variant="secondary"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                >
                  {saving ? 'Saving Staff...' : editingStaff ? 'Update Staff Account' : 'Create Staff Account'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Inspect Profile, Protected Documents & Audit Timeline Modal */}
      {inspectTarget && (
        <Dialog open onOpenChange={(open) => !open && setInspectTarget(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="p-0 sm:max-w-4xl max-h-[92vh] flex flex-col overflow-hidden gap-0"
          >
            <div className="px-5 py-4 bg-brand-accent text-brand-foreground flex items-center justify-between shrink-0">
              <div>
                <DialogTitle className="text-sm font-extrabold">
                  Staff Profile & Verified Documents — {inspectTarget.name}
                </DialogTitle>
                <p className="text-[11px] text-brand-foreground/90 font-mono">
                  {inspectTarget.employee_id || 'Protected Super Admin'} · {inspectTarget.email}
                </p>
              </div>
              <Button
                type="button"
                onClick={() => setInspectTarget(null)}
                variant="ghost" size="icon-sm"
              >
                <X />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-muted border border-border">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">Designation</p>
                  <p className="font-bold text-foreground mt-0.5">{inspectTarget.designation || '-'}</p>
                </div>
                <div className="p-3 rounded-xl bg-muted border border-border">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">Phone</p>
                  <p className="font-bold text-foreground mt-0.5">{inspectTarget.phone || '-'}</p>
                </div>
                <div className="p-3 rounded-xl bg-muted border border-border">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">NID Number</p>
                  <p className="font-mono font-bold text-foreground mt-0.5">{inspectTarget.nid_number || '-'}</p>
                </div>
                <div className="p-3 rounded-xl bg-muted border border-border">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">Assigned Role</p>
                  <p className="font-bold text-primary mt-0.5">{inspectTarget.role_name}</p>
                </div>
              </div>

              {(inspectTarget.account_status === 'suspended' || inspectTarget.account_status === 'banned') && (
                <div className="p-3.5 rounded-xl bg-destructive/8 border border-destructive/30 text-xs text-destructive space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-destructive" />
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
                <h4 className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-primary" />
                  Private Authenticated WebP Documents
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="border border-border rounded-xl p-3 bg-muted space-y-1.5">
                    <p className="text-[11px] font-bold text-foreground">Personal Photo (.webp)</p>
                    <div className="h-40 rounded-lg bg-card border border-border flex items-center justify-center overflow-hidden">
                      <ProtectedStaffImage
                        docUrl={inspectTarget.photo_url}
                        alt="Personal Photo"
                        className="h-full w-full object-contain"
                        fallback={<span className="text-[11px] text-muted-foreground">Not uploaded</span>}
                      />
                    </div>
                  </div>
                  <div className="border border-border rounded-xl p-3 bg-muted space-y-1.5">
                    <p className="text-[11px] font-bold text-foreground">NID Front (.webp)</p>
                    <div className="h-40 rounded-lg bg-card border border-border flex items-center justify-center overflow-hidden">
                      <ProtectedStaffImage
                        docUrl={inspectTarget.nid_front_url}
                        alt="NID Front"
                        className="h-full w-full object-contain"
                        fallback={<span className="text-[11px] text-muted-foreground">Not uploaded</span>}
                      />
                    </div>
                  </div>
                  <div className="border border-border rounded-xl p-3 bg-muted space-y-1.5">
                    <p className="text-[11px] font-bold text-foreground">NID Back (.webp)</p>
                    <div className="h-40 rounded-lg bg-card border border-border flex items-center justify-center overflow-hidden">
                      <ProtectedStaffImage
                        docUrl={inspectTarget.nid_back_url}
                        alt="NID Back"
                        className="h-full w-full object-contain"
                        fallback={<span className="text-[11px] text-muted-foreground">Not uploaded</span>}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Staff Audit Timeline */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-primary" />
                  Account Audit Timeline
                </h4>
                <div className="border border-border rounded-xl overflow-hidden">
                  {loadingInspectLogs ? (
                    <div className="p-4 text-xs text-muted-foreground">Loading timeline...</div>
                  ) : inspectLogs.length === 0 ? (
                    <div className="p-4 text-xs text-muted-foreground">No audit history for this staff member.</div>
                  ) : (
                    <div className="divide-y divide-border max-h-56 overflow-y-auto">
                      {inspectLogs.map((log) => (
                        <div key={log.id} className="px-4 py-2.5 text-xs flex items-start justify-between gap-3">
                          <div>
                            <span className="px-1.5 py-0.5 rounded bg-primary/8 text-primary font-bold text-[10px]">
                              {log.action_type}
                            </span>
                            {log.reason && <p className="text-foreground mt-1">{log.reason}</p>}
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                              By {log.actor_name || log.actor_email || 'System'}
                            </p>
                          </div>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            {new Date(log.created_at).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Temporary Suspension Modal */}
      {suspendTarget && (
        <Dialog open onOpenChange={(open) => !open && setSuspendTarget(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <form onSubmit={handleConfirmSuspend} className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-warning/8 border border-warning/30 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5 text-warning" />
              </div>
              <div>
                <DialogTitle className="text-sm font-extrabold text-foreground">
                  Suspend {suspendTarget.name}
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Active sessions will be revoked immediately. The account auto-restores upon expiry.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  Suspension Duration
                </label>
                <NativeSelect
                  value={suspendPreset}
                  onChange={(e) => setSuspendPreset(e.target.value)}
                  className="w-full"
                >
                  {SUSPENSION_PRESETS.map((p) => (
                    <NativeSelectOption key={p.value} value={p.value}>
                      {p.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>

              {suspendPreset === 'custom' && (
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    Custom Expiry Date & Time *
                  </label>
                  <Input
                    type="datetime-local"
                    required
                    value={suspendCustomUntil}
                    onChange={(e) => setSuspendCustomUntil(e.target.value)}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  Suspension Reason *
                </label>
                <Textarea
                  required
                  rows={3}
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Provide clear reason for temporary suspension..."
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                onClick={() => setSuspendTarget(null)}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionBusy}
              >
                {actionBusy ? 'Suspending...' : 'Confirm Suspension'}
              </Button>
            </div>
          </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Permanent Ban Modal */}
      {banTarget && (
        <Dialog open onOpenChange={(open) => !open && setBanTarget(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <form onSubmit={handleConfirmBan} className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-destructive/8 border border-destructive/30 flex items-center justify-center shrink-0">
                <Ban className="w-5 h-5 text-destructive" />
              </div>
              <div>
                <DialogTitle className="text-sm font-extrabold text-foreground">
                  Ban {banTarget.name}
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Indefinitely locks this staff member out of the platform and terminates all active sessions.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">
                Ban Reason *
              </label>
              <Textarea
                required
                rows={3}
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Document policy or security reason for banning..."
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                onClick={() => setBanTarget(null)}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionBusy}
                variant="destructive"
              >
                {actionBusy ? 'Banning...' : 'Confirm Ban'}
              </Button>
            </div>
          </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Permanent Delete Modal */}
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
                <AlertTriangle className="w-5 h-5 text-destructive" />
              </div>
              <div>
                <DialogTitle className="text-sm font-extrabold text-foreground">
                  Permanently Delete {deleteTarget.name}?
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-1">
                  This permanently deletes the staff account ({deleteTarget.employee_id}), revokes all active sessions, and purges stored private WebP NID/photo documents. Employee IDs are never reused.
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
                disabled={actionBusy}
                onClick={handleConfirmDelete}
                variant="destructive"
              >
                {actionBusy ? 'Deleting...' : 'Delete Permanently'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import {
  X,
  Shield,
  Key,
  Mail,
  User as UserIcon,
  Phone,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Save,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { adminApi } from '../../services/adminApi';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';
import { Label } from '../ui/label';

interface AdminProfileSecurityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShowToast: (msg: string) => void;
}

export const AdminProfileSecurityModal: React.FC<AdminProfileSecurityModalProps> = ({
  isOpen,
  onClose,
  onShowToast,
}) => {
  const { user, refreshUser } = useAuth();

  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile');

  // Profile Form State
  const [name, setName] = useState(user?.name || 'AR Super Admin');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '+880 1711-000001');
  const [avatar, setAvatar] = useState(
    user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
  );
  const [bio, setBio] = useState(user?.bio || 'Super Administrator & Chief Marketplace Security Officer for AR Market BD.');

  // Security Form State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Status & Feedback
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  // Handle Profile Update
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const res = await adminApi.updateProfile({
        name,
        email,
        phone,
        avatar,
        bio,
      });

      if (res.success) {
        await refreshUser();
        setSuccessMsg('Profile details successfully updated.');
        onShowToast('Admin profile updated!');
      } else {
        setErrorMsg(res.error || 'Failed to update profile.');
      }
    } catch {
      setErrorMsg('An unexpected network error occurred.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Password & Security Update
  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (newPassword && newPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters long.');
      return;
    }

    if (newPassword && newPassword !== confirmPassword) {
      setErrorMsg('New passwords do not match. Please re-enter.');
      return;
    }

    setLoading(true);

    try {
      const res = await adminApi.updateSecurity({
        email: email !== user?.email ? email : undefined,
        current_password: currentPassword || undefined,
        new_password: newPassword || undefined,
      });

      if (res.success) {
        await refreshUser();
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setSuccessMsg('Security credentials updated successfully.');
        onShowToast('Security credentials updated!');
      } else {
        setErrorMsg(res.error || 'Failed to update security credentials.');
      }
    } catch {
      setErrorMsg('An unexpected network error occurred.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        onInteractOutside={(e) => e.preventDefault()}
        className="block p-0 sm:max-w-xl max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-brand to-brand-accent text-brand-foreground">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-foreground/10 flex items-center justify-center text-brand-foreground/80 border border-brand-foreground/20">
              <Shield className="w-5 h-5 text-brand-foreground/80" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-brand-foreground leading-tight">Admin Profile & Security Settings</DialogTitle>
              <p className="text-xs text-brand-foreground/90">Manage super administrator identity and access credentials</p>
            </div>
          </div>
          <Button aria-label="Close"
            type="button"
            onClick={onClose}
            variant="ghost" size="icon-sm"
          >
            <X />
          </Button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-border bg-muted px-6 pt-2">
          <Button
            type="button"
            onClick={() => {
              setActiveTab('profile');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            variant={activeTab === 'profile' ? 'outline' : 'ghost'} size="lg"
          >
            <UserIcon data-icon="inline-start" />
            Edit Profile
          </Button>
          <Button
            type="button"
            onClick={() => {
              setActiveTab('security');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            variant={activeTab === 'security' ? 'outline' : 'ghost'} size="lg"
          >
            <Key data-icon="inline-start" />
            Password & Security
          </Button>
        </div>

        {/* Feedback Alert */}
        {errorMsg && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-destructive/8 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-destructive" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-success/8 border border-success/30 text-success text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-success" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Tab 1: Profile Form */}
        {activeTab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="admin-profile-security-full-name" className="block text-xs font-semibold text-foreground mb-1">
                  Full Name
                </Label>
                <Input id="admin-profile-security-full-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Super Administrator"
                />
              </div>

              <div>
                <Label htmlFor="admin-profile-security-admin-email-address" className="block text-xs font-semibold text-foreground mb-1">
                  Admin Email Address
                </Label>
                <div className="relative">
                  <Input id="admin-profile-security-admin-email-address"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-8"
                    placeholder="admin@armarket.com"
                  />
                  <Mail className="w-4 h-4 text-muted-foreground absolute left-2.5 top-2.5" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="admin-profile-security-phone-number" className="block text-xs font-semibold text-foreground mb-1">
                  Phone Number
                </Label>
                <div className="relative">
                  <Input id="admin-profile-security-phone-number"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="pl-8"
                    placeholder="+880 1711-000001"
                  />
                  <Phone className="w-4 h-4 text-muted-foreground absolute left-2.5 top-2.5" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Avatar Image URL
                </label>
                <Input
                  type="url"
                  value={avatar}
                  onChange={(e) => setAvatar(e.target.value)}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div>
              <Label htmlFor="admin-profile-security-bio-operations-role" className="block text-xs font-semibold text-foreground mb-1">
                Bio / Operations Role
              </Label>
              <Textarea id="admin-profile-security-bio-operations-role"
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Marketplace Operations & Security Administrator"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <Button
                type="button"
                onClick={onClose}
                variant="ghost"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={loading}
              >
                <Save data-icon="inline-start" />
                {loading ? 'Saving...' : 'Save Profile'}
              </Button>
            </div>
          </form>
        )}

        {/* Tab 2: Security & Password Form */}
        {activeTab === 'security' && (
          <form onSubmit={handleSaveSecurity} className="p-6 space-y-4">
            <div>
              <Label htmlFor="admin-profile-security-admin-email-address-can" className="block text-xs font-semibold text-foreground mb-1">
                Admin Email Address (Can be changed anytime)
              </Label>
              <Input id="admin-profile-security-admin-email-address-can"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter email address"
              />
            </div>

            <div>
              <Label htmlFor="admin-profile-security-current-password" className="block text-xs font-semibold text-foreground mb-1">
                Current Password
              </Label>
              <div className="relative">
                <Input id="admin-profile-security-current-password"
                  type={showCurrentPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="pr-10"
                  placeholder="Enter current password"
                />
                <Button aria-label="Show or hide password"
                  type="button"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  variant="ghost" size="icon" className="absolute right-3 top-2.5"
                >
                  {showCurrentPassword ? <EyeOff /> : <Eye />}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="admin-profile-security-new-password" className="block text-xs font-semibold text-foreground mb-1">
                  New Password
                </Label>
                <div className="relative">
                  <Input id="admin-profile-security-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="pr-10"
                    placeholder="Min. 8 characters"
                  />
                  <Button aria-label="Show or hide password"
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    variant="ghost" size="icon" className="absolute right-3 top-2.5"
                  >
                    {showNewPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>

              <div>
                <Label htmlFor="admin-profile-security-confirm-new-password" className="block text-xs font-semibold text-foreground mb-1">
                  Confirm New Password
                </Label>
                <Input id="admin-profile-security-confirm-new-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <Button
                type="button"
                onClick={onClose}
                variant="ghost"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={loading}
              >
                <Save data-icon="inline-start" />
                {loading ? 'Updating...' : 'Update Password & Email'}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};

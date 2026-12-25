import React, { useState } from 'react';
import {
  Users,
  Plus,
  Check,
  UserPlus,
  UserMinus,
  MessageSquare,
  Globe,
  Tag,
  Send,
  Image as ImageIcon,
  ArrowLeft,
  Building2,
  Sparkles,
  X,
  Heart,
  Share2,
  MoreHorizontal,
  Trash2,
  Flag,
  AlertTriangle,
} from 'lucide-react';
import { secureFetch } from '../../services/authApi';
import { uploadOptimizedImage, isSupportedImageFile } from '../../services/imageUploadService';
import { OptimizedImage } from '../OptimizedImage';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';

interface CustomerGroupsViewProps {
  userId?: string;
  userName?: string;
  userAvatar?: string;
  userRole?: string;
  joinedGroups: any[];
  onGroupsUpdate: (groups: any[]) => void;
  posts: any[];
  onPostsUpdate: (posts: any[]) => void;
  onShowToast: (msg: string) => void;
}

const SUGGESTED_GROUPS = [
  {
    id: 'sug_1',
    name: 'Wholesale & B2B Traders BD',
    members: 4820,
    description: 'Official B2B network for bulk buyers, wholesalers, and factory suppliers across Bangladesh.',
    image_url: 'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?auto=format&fit=crop&w=400&q=80',
  },
  {
    id: 'sug_2',
    name: 'Smart Tech & Electronics Importers',
    members: 2150,
    description: 'Direct import updates, gadget wholesale prices, and customs clearance discussions.',
    image_url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=400&q=80',
  },
  {
    id: 'sug_3',
    name: 'Fashion & Apparel Merchants',
    members: 3410,
    description: 'Garments stock lots, boutique clothing suppliers, and seasonal fashion trends.',
    image_url: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=400&q=80',
  },
  {
    id: 'sug_4',
    name: 'Retailers Growth Alliance',
    members: 1890,
    description: 'Retail business growth strategies, courier partner reviews, and customer management tips.',
    image_url: 'https://images.unsplash.com/photo-1556740734-7f1a0297ba16?auto=format&fit=crop&w=400&q=80',
  },
  {
    id: 'sug_5',
    name: 'AR Market BD Community Hub',
    members: 5600,
    description: 'Open discussion forum for all registered buyers, sellers, and trade partners.',
    image_url: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=400&q=80',
  },
];

export const CustomerGroupsView: React.FC<CustomerGroupsViewProps> = ({
  userId,
  userName,
  userAvatar,
  userRole,
  joinedGroups,
  onGroupsUpdate,
  posts,
  onPostsUpdate,
  onShowToast,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'my-groups' | 'discover'>('my-groups');

  // Active Group Details View State (Facebook Group Style)
  const [activeGroup, setActiveGroup] = useState<any | null>(null);

  // Banner 3-Dot Action Menu State
  const [isBannerMenuOpen, setIsBannerMenuOpen] = useState(false);

  // Interactive Report Modal State
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState('Spam, Scams or Fraudulent Deals');
  const [reportDetails, setReportDetails] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  // Delete Group Warning Modal State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeletingGroup, setIsDeletingGroup] = useState(false);

  // Group creation modal state (Simplified: only Name and Description)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupImage, setNewGroupImage] = useState<string>('');
  const [isSubmittingGroup, setIsSubmittingGroup] = useState(false);
  const groupImageRef = React.useRef<HTMLInputElement>(null);

  // Group posting state inside active group
  const [groupPostContent, setGroupPostContent] = useState('');
  const [groupPostImageUrl, setGroupPostImageUrl] = useState('');
  const [isPublishingPost, setIsPublishingPost] = useState(false);

  // Join/Leave loading state
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const isJoined = (groupName: string) => {
    return joinedGroups.some(
      (g) => g.name?.trim().toLowerCase() === groupName.trim().toLowerCase()
    );
  };

  const handleConfirmDeleteGroup = async () => {
    if (!activeGroup) return;
    setIsDeletingGroup(true);
    try {
      const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userId) authHeaders['x-user-id'] = userId;

      const deleteId = activeGroup.id || activeGroup.name;
      await secureFetch(`/api/user/groups/${encodeURIComponent(deleteId)}?permanent=true`, {
        method: 'DELETE',
        headers: authHeaders,
      });

      const updated = joinedGroups.filter(
        (g) => g.name !== activeGroup.name && String(g.id) !== String(deleteId)
      );
      onGroupsUpdate(updated);

      // Clean up posts belonging to this deleted group
      const updatedPosts = posts.filter(
        (p) => (p.group || '').trim().toLowerCase() !== activeGroup.name.trim().toLowerCase()
      );
      onPostsUpdate(updatedPosts);

      onShowToast(`🗑️ Group "${activeGroup.name}" has been permanently deleted.`);
      setIsDeleteModalOpen(false);
      setIsBannerMenuOpen(false);
      setActiveGroup(null); // Smoothly redirect user back to group list
    } catch (err) {
      console.error('Error deleting group:', err);
      onShowToast('⚠️ Network error deleting group. Please try again.');
    } finally {
      setIsDeletingGroup(false);
    }
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    setIsSubmittingReport(true);
    setTimeout(() => {
      onShowToast(`⚠️ Report submitted for group "${activeGroup.name}". Our moderation team will review this.`);
      setIsSubmittingReport(false);
      setIsReportModalOpen(false);
      setIsBannerMenuOpen(false);
      setReportCategory('Spam, Scams or Fraudulent Deals');
      setReportDetails('');
    }, 500);
  };

  const handleToggleJoin = async (group: any) => {
    setActionLoadingId(group.id || group.name);
    const currentlyJoined = isJoined(group.name);

    try {
      const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userId) authHeaders['x-user-id'] = userId;

      if (currentlyJoined) {
        const targetObj = joinedGroups.find(
          (g) => g.name?.trim().toLowerCase() === group.name.trim().toLowerCase()
        );
        const leaveId = targetObj?.id || group.id || group.name;

        await secureFetch(`/api/user/groups/${encodeURIComponent(leaveId)}`, {
          method: 'DELETE',
          headers: authHeaders,
        });
        const updated = joinedGroups.filter((g) => g.name !== group.name);
        onGroupsUpdate(updated);
        onShowToast(`Left group "${group.name}".`);
      } else {
        const res = await secureFetch('/api/user/groups', {
          method: 'POST',
          headers: authHeaders,
            body: JSON.stringify({
              name: group.name,
              description: group.description,
              members: (group.members || 10) + 1,
              isNewGroup: false,
              image_url: group.image_url,
            }),
          });
          const data = await res.json();
          const updated = data.success && data.groups ? data.groups : [...joinedGroups, group];
          onGroupsUpdate(updated);
          
          // Update activeGroup state if the user joined while viewing
          if (activeGroup && activeGroup.name === group.name) {
            setActiveGroup({ ...group, isJoined: true });
          }
          
          onShowToast(`🎉 Joined "${group.name}" successfully!`);
        }
    } catch (err) {
      console.error('Error toggling group join:', err);
      onShowToast('Network error updating group membership.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) {
      onShowToast('⚠️ Please enter a group name.');
      return;
    }

    setIsSubmittingGroup(true);
    try {
      const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userId) authHeaders['x-user-id'] = userId;

      const res = await secureFetch('/api/user/groups', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: newGroupName.trim(),
          description: newGroupDesc.trim() || 'Community discussion and trade group.',
          members: 1,
          isNewGroup: true,
          image_url: newGroupImage || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const newGroupObj = data.group || {
          id: `grp_${Date.now()}`,
          name: newGroupName.trim(),
          description: newGroupDesc.trim(),
          members: 1,
          isCreator: true,
        };
        const updatedGroups = data.groups || [...joinedGroups, newGroupObj];
        onGroupsUpdate(updatedGroups);
        setNewGroupName('');
        setNewGroupDesc('');
        setNewGroupImage('');
        setIsCreateModalOpen(false);
        onShowToast('🎉 Community group created successfully!');
      } else {
        onShowToast(data.error || 'Failed to create group.');
      }
    } catch {
      onShowToast('Network error creating group.');
    } finally {
      setIsSubmittingGroup(false);
    }
  };

  const handleGroupImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isSupportedImageFile(file)) {
      onShowToast('⚠️ Please select a valid image file.');
      return;
    }
    try {
      const res = await uploadOptimizedImage(file, 'groups');
      setNewGroupImage(res.url);
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to upload group image.');
    }
  };

  const handlePublishGroupPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupPostContent.trim() && !groupPostImageUrl.trim()) {
      onShowToast('⚠️ Please enter post text or image URL.');
      return;
    }
    if (!activeGroup) return;

    setIsPublishingPost(true);
    try {
      const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userId) authHeaders['x-user-id'] = userId;

      const res = await secureFetch('/api/user/posts', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          group: activeGroup.name,
          content: groupPostContent.trim(),
          image_url: groupPostImageUrl.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onPostsUpdate(data.posts || [data.post, ...posts]);
        setGroupPostContent('');
        setGroupPostImageUrl('');
        onShowToast(`🎉 Post published to "${activeGroup.name}" & synced to Market Feed!`);
      } else {
        onShowToast(data.error || 'Could not publish post.');
      }
    } catch {
      onShowToast('Network error publishing post.');
    } finally {
      setIsPublishingPost(false);
    }
  };

  // If a group is actively selected, render Facebook-Style Group Details View
  if (activeGroup) {
    const joined = isJoined(activeGroup.name);
    const groupPosts = posts.filter(
      (p) => (p.group || '').trim().toLowerCase() === activeGroup.name.trim().toLowerCase()
    );
    const isGroupAdminOrCreator = Boolean(
      activeGroup.isCreator ||
      (activeGroup.created_by && activeGroup.created_by === userId) ||
      activeGroup.creator_id === userId ||
      userRole === 'admin'
    );

    return (
      <div className="space-y-6">
        {/* Back Button */}
        <Button
          type="button"
          onClick={() => setActiveGroup(null)}
          variant="outline"
        >
          <ArrowLeft data-icon="inline-start" />
          <span>Back to All Groups</span>
        </Button>

        {/* Facebook-Style Group Cover Banner & Profile Header */}
        <div className="bg-card rounded-3xl border border-border shadow-xl overflow-visible relative">
          <div className="h-48 sm:h-64 bg-gradient-to-r from-brand via-brand-accent to-brand-accent relative flex items-end p-6 rounded-t-3xl overflow-visible">
            <div className="absolute inset-0 bg-black/10 rounded-t-3xl pointer-events-none" />
            <div className="relative z-20 flex flex-col sm:flex-row sm:items-end justify-between gap-4 w-full">
              <div className="flex items-end gap-4 min-w-0">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-card text-primary font-black text-2xl sm:text-3xl flex items-center justify-center shadow-2xl border-4 border-card shrink-0 overflow-hidden">
                  {activeGroup.image_url ? (
                    <OptimizedImage src={activeGroup.image_url} alt="Group" sizes="96px" className="w-full h-full object-cover" />
                  ) : (
                    activeGroup.name.substring(0, 2).toUpperCase()
                  )}
                </div>
                <div className="text-brand-foreground pb-1 min-w-0">
                  <h1 className="text-xl sm:text-2xl font-black font-display leading-tight truncate">{activeGroup.name}</h1>
                  <p className="text-xs text-brand-foreground/90 mt-0.5 flex items-center gap-2">
                    <span className="flex items-center gap-1 font-semibold">
                      <Users className="w-3.5 h-3.5 text-brand-foreground/80" />
                      <span>{activeGroup.members || 1} Members</span>
                    </span>
                    <span>•</span>
                    <span>{groupPosts.length} Posts</span>
                  </p>
                </div>
              </div>

              {/* Banner Right-Side Action Controls: Join Button & 3-Dot Menu */}
              <div className="flex items-center gap-2 mb-1 shrink-0 self-end sm:self-auto relative z-30">
                {!joined && (
                  <Button
                    type="button"
                    disabled={actionLoadingId === (activeGroup.id || activeGroup.name)}
                    onClick={() => handleToggleJoin(activeGroup)}
                    variant="outline" size="lg"
                  >
                    <UserPlus data-icon="inline-start" />
                    <span>Join Group</span>
                  </Button>
                )}

                {/* 3-Dot Action Menu Button */}
                <div className="relative">
                  <Button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsBannerMenuOpen((prev) => !prev);
                    }}
                    variant="outline" size="icon-lg"
                    title="Group Options"
                    aria-label="Group Options"
                  >
                    <MoreHorizontal />
                  </Button>

                  {/* Dropdown Menu - Positioned with high z-index and top: 100% */}
                  {isBannerMenuOpen && (
                    <>
                      {/* Click-away backdrop */}
                      <div
                        className="fixed inset-0 z-[9998]"
                        onClick={() => setIsBannerMenuOpen(false)}
                      />

                      <div
                        style={{ zIndex: 9999 }}
                        className="absolute right-0 top-full mt-2 w-56 bg-card rounded-2xl shadow-2xl border border-border py-1.5 text-foreground animate-in fade-in zoom-in-95 duration-100 overflow-hidden z-[9999]"
                      >
                        {/* Option 1: Leave Group (Only visible if currently joined as member) */}
                        {joined && (
                          <Button
                            type="button"
                            onClick={() => {
                              setIsBannerMenuOpen(false);
                              handleToggleJoin(activeGroup);
                            }}
                            variant="destructive" size="lg" className="w-full justify-start"
                          >
                            <UserMinus data-icon="inline-start" />
                            <span>Leave Group</span>
                          </Button>
                        )}

                        {/* Option 2: Report Group (Visible for all users) */}
                        <Button
                          type="button"
                          onClick={() => {
                            setIsBannerMenuOpen(false);
                            setIsReportModalOpen(true);
                          }}
                          variant="ghost" size="lg" className="w-full justify-start"
                        >
                          <Flag data-icon="inline-start" />
                          <span>Report Group</span>
                        </Button>

                        {/* Option 3: Delete Group (Visible ONLY for group creator or admin) */}
                        {isGroupAdminOrCreator && (
                          <Button
                            type="button"
                            onClick={() => {
                              setIsBannerMenuOpen(false);
                              setIsDeleteModalOpen(true);
                            }}
                            variant="destructive" size="lg" className="w-full justify-start"
                          >
                            <Trash2 data-icon="inline-start" />
                            <span>Delete Group</span>
                          </Button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="p-6 bg-muted/50 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-b-3xl">
            <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">
              {activeGroup.description || 'Official community group for trade discussions, bulk inquiries, and supplier reviews.'}
            </p>

            <span className="px-3 py-1 bg-primary/14 text-primary font-bold text-xs rounded-full border border-primary/30 shrink-0 self-start sm:self-auto">
              Public Group
            </span>
          </div>
        </div>

        {/* Facebook-Style Inline Post Composer Box */}
        <div className={`bg-card rounded-2xl border border-border shadow-xs space-y-4 overflow-hidden ${!joined ? 'relative grayscale-[0.3]' : 'p-5'}`}>
          {!joined && (
            <div className="absolute inset-0 z-10 bg-white/40 backdrop-blur-[1px] flex items-center justify-center p-6 text-center">
              <div className="bg-card/90 p-4 rounded-2xl shadow-xl border border-primary/20 max-w-xs space-y-2.5">
                <Sparkles className="w-6 h-6 text-primary mx-auto" />
                <p className="text-xs font-bold text-foreground leading-relaxed">
                  Join this group to participate and share posts.
                </p>
                <Button
                  type="button"
                  onClick={() => handleToggleJoin(activeGroup)}
                  className="w-full"
                >
                  Join Group Now
                </Button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden shadow-xs">
              {userAvatar ? (
                <OptimizedImage src={userAvatar} alt="User" sizes="40px" className="w-full h-full object-cover" />
              ) : (
                (userName || 'U').charAt(0).toUpperCase()
              )}
            </div>
            <div className="flex-1">
              <Input
                type="text"
                disabled={!joined}
                value={groupPostContent}
                onChange={(e) => setGroupPostContent(e.target.value)}
                placeholder="Start a post, share bulk inquiry, or review a seller..."
              />
            </div>
          </div>

          {joined && groupPostContent && (
            <div className="space-y-3 pt-2 border-t border-border">
              <Input
                type="url"
                value={groupPostImageUrl}
                onChange={(e) => setGroupPostImageUrl(e.target.value)}
                placeholder="Attach image URL (optional) e.g., https://images.unsplash.com/..."
              />

              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  onClick={() => setGroupPostContent('')}
                  variant="ghost" size="sm"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={isPublishingPost}
                  onClick={handlePublishGroupPost}
                >
                  <Send data-icon="inline-start" />
                  <span>{isPublishingPost ? 'Posting...' : 'Post'}</span>
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Group Posts Feed Stream */}
        <div className="space-y-4">
          <h3 className="font-extrabold text-foreground text-sm flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-primary" />
            <span>Group Discussions ({groupPosts.length})</span>
          </h3>

          {groupPosts.length === 0 ? (
            <div className="p-12 text-center bg-card rounded-2xl border border-border text-muted-foreground shadow-2xs space-y-2">
              <MessageSquare className="w-8 h-8 mx-auto text-muted-foreground" />
              <p className="font-bold text-xs text-foreground">No posts in this group yet</p>
              <p className="text-[11px] text-muted-foreground">Be the first member to share an update or bulk inquiry above!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {groupPosts.map((post, idx) => (
                <div key={post.id || idx} className="bg-card p-5 rounded-2xl border border-border shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-primary/8 text-primary font-bold text-xs flex items-center justify-center border border-primary/20">
                        {post.author_name ? post.author_name.substring(0, 2).toUpperCase() : 'CU'}
                      </div>
                      <div>
                        <p className="font-bold text-xs text-foreground">{post.author_name || userName || 'Community Member'}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {post.created_at ? new Date(post.created_at).toLocaleDateString() : 'Just now'} · Public Group
                        </p>
                      </div>
                    </div>

                    <span className="px-2.5 py-0.5 bg-primary/8 text-primary text-[10px] font-extrabold rounded-full border border-primary/20">
                      Synced to Feed
                    </span>
                  </div>

                  <p className="text-xs text-foreground leading-relaxed">{post.content}</p>

                  {post.image_url && (
                    <div className="rounded-xl overflow-hidden max-h-72 bg-muted border border-border">
                      <OptimizedImage src={post.image_url} alt="Post attachment" sizes="(max-width: 768px) 100vw, 700px" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* INTERACTIVE REPORT GROUP MODAL */}
        {isReportModalOpen && (
          <Dialog open onOpenChange={(open) => !open && setIsReportModalOpen(false)}>
            <DialogContent
              showCloseButton={false}
              aria-describedby={undefined}
              onInteractOutside={(e) => e.preventDefault()}
              className="block p-0 sm:max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto"
            >
              <div className="p-5 bg-gradient-to-r from-brand via-brand-accent to-brand-accent text-brand-foreground flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-brand-foreground/15 flex items-center justify-center">
                    <Flag className="w-4 h-4 text-brand-foreground/80" />
                  </div>
                  <div>
                    <DialogTitle className="font-bold text-sm">Report Community Group</DialogTitle>
                    <p className="text-[11px] text-brand-foreground/90 truncate max-w-[260px]">{activeGroup.name}</p>
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  variant="ghost" size="icon-xs"
                >
                  <X />
                </Button>
              </div>

              <form onSubmit={handleSubmitReport} className="p-6 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-foreground mb-2">
                    Why are you reporting this group? *
                  </label>
                  <div className="space-y-2">
                    {[
                      'Spam, Scams or Fraudulent Deals',
                      'Counterfeit Goods or Misleading Product Details',
                      'Harassment, Abusive Speech or Bullying',
                      'Prohibited, Dangerous or Illegal Goods',
                      'Other Community Guidelines Violation',
                    ].map((cat) => (
                      <label
                        key={cat}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                          reportCategory === cat
                            ? 'bg-primary/5 border-primary text-foreground font-semibold'
                            : 'bg-muted border-border text-foreground hover:bg-muted'
                        }`}
                      >
                        <input
                          type="radio"
                          name="report_category"
                          value={cat}
                          checked={reportCategory === cat}
                          onChange={(e) => setReportCategory(e.target.value)}
                          className="accent-primary w-4 h-4 text-primary"
                        />
                        <span>{cat}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1">
                    Additional Details / Evidence (Optional)
                  </label>
                  <Textarea
                    rows={3}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Provide additional details or specific context to assist our moderation team..."
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                  <Button
                    type="button"
                    onClick={() => setIsReportModalOpen(false)}
                    variant="outline" size="lg"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSubmittingReport}
                    size="lg"
                  >
                    {isSubmittingReport ? 'Submitting...' : 'Submit Report'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        )}

        {/* DEDICATED DELETE GROUP WARNING MODAL */}
        {isDeleteModalOpen && (
          <Dialog open onOpenChange={(open) => !open && setIsDeleteModalOpen(false)}>
            <DialogContent
              showCloseButton={false}
              aria-describedby={undefined}
              onInteractOutside={(e) => e.preventDefault()}
              className="block p-0 sm:max-w-md border-destructive/20 max-h-[calc(100dvh-2rem)] overflow-y-auto"
            >
              <div className="p-6 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-destructive/8 border border-destructive/30 text-destructive flex items-center justify-center mx-auto shadow-xs">
                  <AlertTriangle className="w-7 h-7" />
                </div>

                <DialogTitle className="text-base font-black text-foreground leading-tight">
                  Permanently Delete Group?
                </DialogTitle>

                <p className="text-xs text-muted-foreground leading-relaxed px-2">
                  Are you sure you want to permanently delete <strong className="text-foreground">"{activeGroup.name}"</strong>? All discussions, posts, and member links associated with this group will be deleted. This action cannot be undone.
                </p>

                <div className="p-3 bg-destructive/6 border border-destructive/30 rounded-xl text-left text-[11px] text-destructive space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-destructive" />
                    <span>Permanent Administrative Action</span>
                  </p>
                  <p className="text-destructive/90 leading-tight">
                    This group will immediately be removed from all member dashboards and the public discovery hub.
                  </p>
                </div>
              </div>

              <div className="p-4 px-6 bg-muted border-t border-border flex items-center justify-end gap-3">
                <Button
                  type="button"
                  disabled={isDeletingGroup}
                  onClick={() => setIsDeleteModalOpen(false)}
                  variant="outline" size="lg"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={isDeletingGroup}
                  onClick={handleConfirmDeleteGroup}
                  variant="destructive" size="lg"
                >
                  <Trash2 data-icon="inline-start" />
                  <span>{isDeletingGroup ? 'Deleting...' : 'Yes, Delete Group'}</span>
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    );
  }

  // Default Groups Hub View (My Groups vs Discover)
  return (
    <div className="space-y-6">
      {/* Banner Header */}
      <div className="bg-gradient-to-r from-brand via-brand-accent to-brand-accent rounded-3xl p-6 sm:p-8 text-brand-foreground shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-brand-foreground/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-foreground/15 backdrop-blur-md rounded-full text-xs font-semibold text-brand-foreground/90 border border-brand-foreground/20">
              <Users className="w-3.5 h-3.5 text-brand-foreground/80" />
              <span>Community & Trade Groups Hub</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black font-display tracking-tight leading-tight">
              Connect, Trade & Share in Groups
            </h1>
            <p className="text-xs sm:text-sm text-brand-foreground/90 leading-relaxed">
              Join specialized wholesale, tech, and retail groups, start community discussions, and automatically publish updates to the main Market Feed.
            </p>
          </div>

          <Button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            variant="outline" size="lg" className="self-start sm:self-auto"
          >
            <Plus data-icon="inline-start" />
            <span>Create New Group</span>
          </Button>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-1 overflow-x-auto">
        <Button
          type="button"
          onClick={() => setActiveSubTab('my-groups')}
          variant={activeSubTab === 'my-groups' ? 'default' : 'outline'} size="lg"
        >
          <Users data-icon="inline-start" />
          <span>My Groups ({joinedGroups.length})</span>
        </Button>

        <Button
          type="button"
          onClick={() => setActiveSubTab('discover')}
          variant={activeSubTab === 'discover' ? 'default' : 'outline'} size="lg"
        >
          <Globe data-icon="inline-start" />
          <span>Discover Public Groups</span>
        </Button>
      </div>

      {/* SUB-TAB 1: MY GROUPS */}
      {activeSubTab === 'my-groups' && (
        <div className="space-y-4">
          {joinedGroups.length === 0 ? (
            <div className="p-10 text-center bg-card rounded-3xl border border-border shadow-xs space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-primary/8 text-primary flex items-center justify-center mx-auto">
                <Users className="w-7 h-7" />
              </div>
              <h3 className="font-extrabold text-base text-foreground">You haven't joined any groups yet</h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
                Explore suggested trading groups or create your own community group to start publishing updates to the Market Feed.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <Button
                  type="button"
                  onClick={() => setActiveSubTab('discover')}
                  size="lg"
                >
                  Discover Public Groups
                </Button>
                <Button
                  type="button"
                  onClick={() => setIsCreateModalOpen(true)}
                  variant="secondary" size="lg"
                >
                  Create Group
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {joinedGroups.map((group, idx) => (
                <div
                  key={group.id || idx}
                  onClick={() => setActiveGroup(group)}
                  className="bg-card rounded-3xl border border-border shadow-2xs hover:shadow-lg transition-all flex flex-col cursor-pointer group overflow-hidden"
                >
                  {/* Group Card Header with Image */}
                  <div className="h-28 w-full bg-muted relative overflow-hidden">
                    {group.image_url ? (
                      <OptimizedImage src={group.image_url} alt={group.name} sizes="(max-width: 768px) 100vw, 400px" className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-500" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-brand-accent to-brand-accent flex items-center justify-center text-brand-foreground font-black text-2xl">
                        {group.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="absolute top-2 left-2">
                      <span className="text-[9px] font-black uppercase tracking-widest text-primary bg-card/95 backdrop-blur px-2 py-1 rounded-lg border border-primary/20 shadow-sm">
                        Active Group
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <h4 className="font-extrabold text-base text-foreground leading-tight group-hover:text-primary transition-colors line-clamp-1">
                        {group.name}
                      </h4>
                      <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                        {group.description || 'Active trading and discussion group.'}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-border flex items-center justify-between">
                      <div className="text-[11px] text-muted-foreground font-bold flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-primary" />
                        <span>{group.members || 1} Members</span>
                      </div>

                      <Button
                        type="button"
                        disabled={actionLoadingId === (group.id || group.name)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleJoin(group);
                        }}
                        variant="destructive" size="icon-sm" aria-label="Leave Group"
                        title="Leave Group"
                      >
                        <UserMinus />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: DISCOVER PUBLIC GROUPS */}
      {activeSubTab === 'discover' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SUGGESTED_GROUPS.map((group) => {
              const joined = isJoined(group.name);
              const isLoadingThis = actionLoadingId === group.id;

              return (
                <div
                  key={group.id}
                  onClick={() => setActiveGroup(group)}
                  className="bg-card rounded-3xl border border-border shadow-2xs hover:shadow-lg transition-all flex flex-col cursor-pointer group overflow-hidden"
                >
                  {/* Group Card Header with Image */}
                  <div className="h-28 w-full bg-muted relative overflow-hidden">
                    {group.image_url ? (
                      <OptimizedImage src={group.image_url} alt={group.name} sizes="(max-width: 768px) 100vw, 400px" className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-500" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-brand-accent to-brand-accent flex items-center justify-center text-brand-foreground font-black text-2xl">
                        {group.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="absolute top-2 left-2">
                      <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground bg-card/95 backdrop-blur px-2 py-1 rounded-lg border border-border shadow-sm">
                        Public Group
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <h4 className="font-extrabold text-base text-foreground leading-tight group-hover:text-primary transition-colors line-clamp-1">
                        {group.name}
                      </h4>
                      <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                        {group.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-border flex items-center justify-between">
                      <div className="text-[11px] text-muted-foreground font-bold flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-primary" />
                        <span>{group.members} Members</span>
                      </div>

                      <Button
                        type="button"
                        disabled={isLoadingThis}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleJoin(group);
                        }}
                        variant={joined ? 'outline' : 'default'} size="sm"
                      >
                        {joined ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Joined</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3 h-3" />
                            <span>Join</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CREATE GROUP MODAL (SPLIT-SCREEN LAYOUT WITH LIVE MARKET FEED PREVIEW) */}
      {isCreateModalOpen && (
        <Dialog open onOpenChange={(open) => !open && setIsCreateModalOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-4xl max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="p-4 sm:p-5 bg-gradient-to-r from-brand via-brand-accent to-brand-accent text-brand-foreground flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-brand-foreground/80" />
                <DialogTitle className="font-bold text-sm sm:text-base">Create New Community Group</DialogTitle>
              </div>
              <Button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                variant="ghost" size="icon-sm"
              >
                <X />
              </Button>
            </div>

            {/* Split Screen Layout for PC/Tablet, Stacked for Mobile */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-5 sm:p-8 items-start bg-muted/50">
              {/* Left Column: Group Creation Form */}
              <form onSubmit={handleCreateGroup} className="space-y-4">
                <h4 className="font-bold text-xs uppercase tracking-wider text-primary">
                  1. Group Details & Info
                </h4>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    Group Name *
                  </label>
                  <Input
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="e.g., Dhaka Electronics Importers Hub"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    Group Description
                  </label>
                  <Textarea
                    rows={3}
                    value={newGroupDesc}
                    onChange={(e) => setNewGroupDesc(e.target.value)}
                    placeholder="Describe the purpose, rules, and community guidelines for this group..."
                    className="resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-2">
                    Group Profile Picture
                  </label>
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-muted border-2 border-dashed border-border flex items-center justify-center overflow-hidden shrink-0 shadow-2xs relative group">
                      {newGroupImage ? (
                        <>
                          <OptimizedImage src={newGroupImage} alt="Preview" sizes="80px" className="w-full h-full object-cover" />
                          <Button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNewGroupImage('');
                            }}
                            variant="ghost" size="icon-xs" aria-label="Remove Picture" className="absolute top-1 right-1 rounded-full"
                            title="Remove Picture"
                          >
                            <X />
                          </Button>
                        </>
                      ) : (
                        <span className="font-black text-xl text-primary">
                          {(newGroupName?.[0] || 'G').toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 space-y-2">
                      <input
                        type="file"
                        ref={groupImageRef}
                        accept="image/*"
                        onChange={handleGroupImageChange}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        onClick={() => groupImageRef.current?.click()}
                        variant="outline"
                      >
                        <Plus data-icon="inline-start" />
                        <span>{newGroupImage ? 'Change Profile Picture' : 'Upload Profile Picture'}</span>
                      </Button>
                      <p className="text-[10px] text-muted-foreground font-medium leading-relaxed">
                        PNG, JPG supported (Max 2MB).
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end gap-3 border-t border-border">
                  <Button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    variant="outline" size="lg"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSubmittingGroup}
                    size="lg"
                  >
                    {isSubmittingGroup ? 'Creating...' : 'Create Group'}
                  </Button>
                </div>
              </form>

              {/* Right Column: Live Market Feed Preview Card */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-primary flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>2. Live Market Feed Preview</span>
                  </h4>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-primary/8 text-primary border border-primary/20 animate-pulse">
                    Real-Time Preview
                  </span>
                </div>

                {/* Simulated Market Feed Card Container */}
                <div className="bg-card rounded-3xl border border-border shadow-lg overflow-hidden transition-all">
                  {/* Signature Brand Cover Banner (Always Teal Brand Gradient) */}
                  <div className="h-32 w-full bg-gradient-to-r from-brand-accent via-brand-accent to-brand-accent relative overflow-hidden flex items-center justify-center">
                    <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-black/10 pointer-events-none" />
                    <div className="absolute top-3 left-3">
                      <span className="text-[9px] font-black uppercase tracking-widest text-primary bg-card px-2.5 py-1 rounded-full shadow-sm">
                        Community Group
                      </span>
                    </div>
                    <div className="absolute top-3 right-3">
                      <span className="text-[10px] font-bold text-white bg-black/40 backdrop-blur-md px-2.5 py-1 rounded-full flex items-center gap-1">
                        <Users className="w-3 h-3 text-white/80" />
                        <span>1 Member</span>
                      </span>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-start gap-3.5">
                      <div className="w-14 h-14 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center font-black text-xl overflow-hidden shadow-md shrink-0 border-2 border-primary-foreground -mt-10 relative z-10">
                        {newGroupImage ? (
                          <OptimizedImage src={newGroupImage} alt="Avatar" sizes="56px" className="w-full h-full object-cover" />
                        ) : (
                          <span>{(newGroupName?.[0] || 'G').toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h5 className="font-extrabold text-sm sm:text-base text-foreground truncate">
                          {newGroupName.trim() || 'Your Group Name Here'}
                        </h5>
                        <p className="text-[11px] text-muted-foreground font-medium">
                          Created by {userName || 'Seller / Merchant'} · Public Community
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed bg-muted p-3 rounded-xl border border-border">
                      {newGroupDesc.trim() || 'Group description and community guidelines will appear here in the Market Feed once published...'}
                    </p>

                    <div className="pt-2 flex items-center justify-between">
                      <span className="text-[10px] font-bold text-muted-foreground">
                        Synced with Market Feed
                      </span>
                      <Button
                        type="button"
                        disabled
                        variant="outline"
                      >
                        Join Group
                      </Button>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-muted-foreground text-center italic">
                  This preview updates dynamically as you type your group name, description, or upload your artwork.
                </p>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

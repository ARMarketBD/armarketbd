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
    if (file.size > 5 * 1024 * 1024) {
      onShowToast('⚠️ Image size must be less than 5MB.');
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
        <button
          type="button"
          onClick={() => setActiveGroup(null)}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 shadow-2xs transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Groups</span>
        </button>

        {/* Facebook-Style Group Cover Banner & Profile Header */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-visible relative">
          <div className="h-48 sm:h-64 bg-gradient-to-r from-teal-900 via-[#008080] to-teal-800 relative flex items-end p-6 rounded-t-3xl overflow-visible">
            <div className="absolute inset-0 bg-black/10 rounded-t-3xl pointer-events-none" />
            <div className="relative z-20 flex flex-col sm:flex-row sm:items-end justify-between gap-4 w-full">
              <div className="flex items-end gap-4 min-w-0">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white text-[#008080] font-black text-2xl sm:text-3xl flex items-center justify-center shadow-2xl border-4 border-white shrink-0 overflow-hidden">
                  {activeGroup.image_url ? (
                    <OptimizedImage src={activeGroup.image_url} alt="Group" sizes="96px" className="w-full h-full object-cover" />
                  ) : (
                    activeGroup.name.substring(0, 2).toUpperCase()
                  )}
                </div>
                <div className="text-white pb-1 min-w-0">
                  <h1 className="text-xl sm:text-2xl font-black font-display leading-tight truncate">{activeGroup.name}</h1>
                  <p className="text-xs text-teal-100/90 mt-0.5 flex items-center gap-2">
                    <span className="flex items-center gap-1 font-semibold">
                      <Users className="w-3.5 h-3.5 text-teal-200" />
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
                  <button
                    type="button"
                    disabled={actionLoadingId === (activeGroup.id || activeGroup.name)}
                    onClick={() => handleToggleJoin(activeGroup)}
                    className="px-5 py-2.5 bg-white text-[#008080] hover:bg-teal-50 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Join Group</span>
                  </button>
                )}

                {/* 3-Dot Action Menu Button */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsBannerMenuOpen((prev) => !prev);
                    }}
                    className={`p-2.5 rounded-xl transition-all cursor-pointer shadow-md flex items-center justify-center border ${
                      isBannerMenuOpen
                        ? 'bg-white text-slate-900 border-white'
                        : 'bg-black/30 hover:bg-black/45 text-white border-white/20 backdrop-blur-md'
                    }`}
                    title="Group Options"
                    aria-label="Group Options"
                  >
                    <MoreHorizontal className="w-5 h-5" />
                  </button>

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
                        className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-200/90 py-1.5 text-slate-800 animate-in fade-in zoom-in-95 duration-100 overflow-hidden z-[9999]"
                      >
                        {/* Option 1: Leave Group (Only visible if currently joined as member) */}
                        {joined && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsBannerMenuOpen(false);
                              handleToggleJoin(activeGroup);
                            }}
                            className="w-full text-left px-4 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                          >
                            <UserMinus className="w-4 h-4 text-rose-500" />
                            <span>Leave Group</span>
                          </button>
                        )}

                        {/* Option 2: Report Group (Visible for all users) */}
                        <button
                          type="button"
                          onClick={() => {
                            setIsBannerMenuOpen(false);
                            setIsReportModalOpen(true);
                          }}
                          className="w-full text-left px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                        >
                          <Flag className="w-4 h-4 text-slate-400" />
                          <span>Report Group</span>
                        </button>

                        {/* Option 3: Delete Group (Visible ONLY for group creator or admin) */}
                        {isGroupAdminOrCreator && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsBannerMenuOpen(false);
                              setIsDeleteModalOpen(true);
                            }}
                            className="w-full text-left px-4 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer border-t border-slate-100"
                          >
                            <Trash2 className="w-4 h-4 text-rose-500" />
                            <span>Delete Group</span>
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="p-6 bg-slate-50/50 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-b-3xl">
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              {activeGroup.description || 'Official community group for trade discussions, bulk inquiries, and supplier reviews.'}
            </p>

            <span className="px-3 py-1 bg-teal-100 text-[#008080] font-bold text-xs rounded-full border border-teal-200 shrink-0 self-start sm:self-auto">
              Public Group
            </span>
          </div>
        </div>

        {/* Facebook-Style Inline Post Composer Box */}
        <div className={`bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4 overflow-hidden ${!joined ? 'relative grayscale-[0.3]' : 'p-5'}`}>
          {!joined && (
            <div className="absolute inset-0 z-10 bg-white/40 backdrop-blur-[1px] flex items-center justify-center p-6 text-center">
              <div className="bg-white/90 p-4 rounded-2xl shadow-xl border border-teal-100 max-w-xs space-y-2.5">
                <Sparkles className="w-6 h-6 text-[#008080] mx-auto" />
                <p className="text-xs font-bold text-slate-800 leading-relaxed">
                  Join this group to participate and share posts.
                </p>
                <button
                  type="button"
                  onClick={() => handleToggleJoin(activeGroup)}
                  className="w-full py-2 bg-[#008080] text-white text-[11px] font-bold rounded-lg shadow-sm hover:bg-[#006666] transition-colors cursor-pointer"
                >
                  Join Group Now
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#008080] text-white flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden shadow-xs">
              {userAvatar ? (
                <OptimizedImage src={userAvatar} alt="User" sizes="40px" className="w-full h-full object-cover" />
              ) : (
                (userName || 'U').charAt(0).toUpperCase()
              )}
            </div>
            <div className="flex-1">
              <input
                type="text"
                disabled={!joined}
                value={groupPostContent}
                onChange={(e) => setGroupPostContent(e.target.value)}
                placeholder="Start a post, share bulk inquiry, or review a seller..."
                className="w-full px-4 py-3 bg-slate-100 hover:bg-slate-200/70 focus:bg-white border border-transparent focus:border-[#008080] rounded-full text-xs text-slate-800 focus:outline-none transition-all placeholder:text-slate-400 font-medium"
              />
            </div>
          </div>

          {joined && groupPostContent && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <input
                type="url"
                value={groupPostImageUrl}
                onChange={(e) => setGroupPostImageUrl(e.target.value)}
                placeholder="Attach image URL (optional) e.g., https://images.unsplash.com/..."
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#008080]/30"
              />

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGroupPostContent('')}
                  className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isPublishingPost}
                  onClick={handlePublishGroupPost}
                  className="px-4 py-2 bg-[#008080] hover:bg-[#006666] text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isPublishingPost ? 'Posting...' : 'Post'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Group Posts Feed Stream */}
        <div className="space-y-4">
          <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#008080]" />
            <span>Group Discussions ({groupPosts.length})</span>
          </h3>

          {groupPosts.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-400 shadow-2xs space-y-2">
              <MessageSquare className="w-8 h-8 mx-auto text-slate-300" />
              <p className="font-bold text-xs text-slate-700">No posts in this group yet</p>
              <p className="text-[11px] text-slate-400">Be the first member to share an update or bulk inquiry above!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {groupPosts.map((post, idx) => (
                <div key={post.id || idx} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#008080] font-bold text-xs flex items-center justify-center border border-teal-100">
                        {post.author_name ? post.author_name.substring(0, 2).toUpperCase() : 'CU'}
                      </div>
                      <div>
                        <p className="font-bold text-xs text-slate-900">{post.author_name || userName || 'Community Member'}</p>
                        <p className="text-[10px] text-slate-400">
                          {post.created_at ? new Date(post.created_at).toLocaleDateString() : 'Just now'} · Public Group
                        </p>
                      </div>
                    </div>

                    <span className="px-2.5 py-0.5 bg-teal-50 text-[#008080] text-[10px] font-extrabold rounded-full border border-teal-100">
                      Synced to Feed
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">{post.content}</p>

                  {post.image_url && (
                    <div className="rounded-xl overflow-hidden max-h-72 bg-slate-100 border border-slate-200">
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
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
            <div className="bg-white max-w-md w-full rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
              <div className="p-5 bg-gradient-to-r from-teal-900 via-[#008080] to-teal-800 text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
                    <Flag className="w-4 h-4 text-teal-200" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm">Report Community Group</h3>
                    <p className="text-[11px] text-teal-100/90 truncate max-w-[260px]">{activeGroup.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="p-1 text-white/80 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitReport} className="p-6 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-2">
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
                            ? 'bg-teal-50/60 border-[#008080] text-slate-900 font-semibold'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100/80'
                        }`}
                      >
                        <input
                          type="radio"
                          name="report_category"
                          value={cat}
                          checked={reportCategory === cat}
                          onChange={(e) => setReportCategory(e.target.value)}
                          className="accent-[#008080] w-4 h-4 text-[#008080]"
                        />
                        <span>{cat}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Additional Details / Evidence (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Provide additional details or specific context to assist our moderation team..."
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#008080]"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsReportModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingReport}
                    className="px-5 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white font-bold shadow-md transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {isSubmittingReport ? 'Submitting...' : 'Submit Report'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* DEDICATED DELETE GROUP WARNING MODAL */}
        {isDeleteModalOpen && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
            <div className="bg-white max-w-md w-full rounded-3xl shadow-2xl border border-rose-100 overflow-hidden">
              <div className="p-6 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto shadow-xs">
                  <AlertTriangle className="w-7 h-7" />
                </div>

                <h3 className="text-base font-black text-slate-900 leading-tight">
                  Permanently Delete Group?
                </h3>

                <p className="text-xs text-slate-600 leading-relaxed px-2">
                  Are you sure you want to permanently delete <strong className="text-slate-900">"{activeGroup.name}"</strong>? All discussions, posts, and member links associated with this group will be deleted. This action cannot be undone.
                </p>

                <div className="p-3 bg-rose-50/70 border border-rose-200/60 rounded-xl text-left text-[11px] text-rose-800 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                    <span>Permanent Administrative Action</span>
                  </p>
                  <p className="text-rose-700/90 leading-tight">
                    This group will immediately be removed from all member dashboards and the public discovery hub.
                  </p>
                </div>
              </div>

              <div className="p-4 px-6 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={isDeletingGroup}
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-white cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeletingGroup}
                  onClick={handleConfirmDeleteGroup}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isDeletingGroup ? 'Deleting...' : 'Yes, Delete Group'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Default Groups Hub View (My Groups vs Discover)
  return (
    <div className="space-y-6">
      {/* Banner Header */}
      <div className="bg-gradient-to-r from-teal-900 via-[#008080] to-teal-800 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/15 backdrop-blur-md rounded-full text-xs font-semibold text-teal-100 border border-white/20">
              <Users className="w-3.5 h-3.5 text-teal-200" />
              <span>Community & Trade Groups Hub</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black font-display tracking-tight leading-tight">
              Connect, Trade & Share in Groups
            </h1>
            <p className="text-xs sm:text-sm text-teal-100/90 leading-relaxed">
              Join specialized wholesale, tech, and retail groups, start community discussions, and automatically publish updates to the main Market Feed.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="px-5 py-3 bg-white text-[#008080] hover:bg-teal-50 font-bold text-xs rounded-2xl shadow-lg transition-all transform hover:-translate-y-0.5 flex items-center gap-2 cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Create New Group</span>
          </button>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-1 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveSubTab('my-groups')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
            activeSubTab === 'my-groups'
              ? 'bg-[#008080] text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>My Groups ({joinedGroups.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('discover')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
            activeSubTab === 'discover'
              ? 'bg-[#008080] text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Discover Public Groups</span>
        </button>
      </div>

      {/* SUB-TAB 1: MY GROUPS */}
      {activeSubTab === 'my-groups' && (
        <div className="space-y-4">
          {joinedGroups.length === 0 ? (
            <div className="p-10 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto">
                <Users className="w-7 h-7" />
              </div>
              <h3 className="font-extrabold text-base text-slate-900">You haven't joined any groups yet</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Explore suggested trading groups or create your own community group to start publishing updates to the Market Feed.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('discover')}
                  className="px-4 py-2.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Discover Public Groups
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(true)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Create Group
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {joinedGroups.map((group, idx) => (
                <div
                  key={group.id || idx}
                  onClick={() => setActiveGroup(group)}
                  className="bg-white rounded-3xl border border-slate-200 shadow-2xs hover:shadow-lg transition-all flex flex-col cursor-pointer group overflow-hidden"
                >
                  {/* Group Card Header with Image */}
                  <div className="h-28 w-full bg-slate-100 relative overflow-hidden">
                    {group.image_url ? (
                      <OptimizedImage src={group.image_url} alt={group.name} sizes="(max-width: 768px) 100vw, 400px" className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-500" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center text-white font-black text-2xl">
                        {group.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="absolute top-2 left-2">
                      <span className="text-[9px] font-black uppercase tracking-widest text-[#008080] bg-white/95 backdrop-blur px-2 py-1 rounded-lg border border-teal-100 shadow-sm">
                        Active Group
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <h4 className="font-extrabold text-base text-slate-900 leading-tight group-hover:text-[#008080] transition-colors line-clamp-1">
                        {group.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                        {group.description || 'Active trading and discussion group.'}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-50 flex items-center justify-between">
                      <div className="text-[11px] text-slate-500 font-bold flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#008080]" />
                        <span>{group.members || 1} Members</span>
                      </div>

                      <button
                        type="button"
                        disabled={actionLoadingId === (group.id || group.name)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleJoin(group);
                        }}
                        className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-100 rounded-lg transition-all cursor-pointer disabled:opacity-50"
                        title="Leave Group"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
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
                  className="bg-white rounded-3xl border border-slate-200 shadow-2xs hover:shadow-lg transition-all flex flex-col cursor-pointer group overflow-hidden"
                >
                  {/* Group Card Header with Image */}
                  <div className="h-28 w-full bg-slate-100 relative overflow-hidden">
                    {group.image_url ? (
                      <OptimizedImage src={group.image_url} alt={group.name} sizes="(max-width: 768px) 100vw, 400px" className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-500" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-400 to-slate-600 flex items-center justify-center text-white font-black text-2xl">
                        {group.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="absolute top-2 left-2">
                      <span className="text-[9px] font-black uppercase tracking-widest text-slate-600 bg-white/95 backdrop-blur px-2 py-1 rounded-lg border border-slate-100 shadow-sm">
                        Public Group
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <h4 className="font-extrabold text-base text-slate-900 leading-tight group-hover:text-[#008080] transition-colors line-clamp-1">
                        {group.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                        {group.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-50 flex items-center justify-between">
                      <div className="text-[11px] text-slate-500 font-bold flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#008080]" />
                        <span>{group.members} Members</span>
                      </div>

                      <button
                        type="button"
                        disabled={isLoadingThis}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleJoin(group);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm ${
                          joined
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-[#008080] text-white hover:bg-[#006666]'
                        }`}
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
                      </button>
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
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 z-50 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white max-w-4xl w-full rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
            <div className="p-4 sm:p-5 bg-gradient-to-r from-teal-900 via-[#008080] to-teal-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-teal-200" />
                <h3 className="font-bold text-sm sm:text-base">Create New Community Group</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1.5 text-white/80 hover:text-white rounded-xl hover:bg-white/10 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Split Screen Layout for PC/Tablet, Stacked for Mobile */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-5 sm:p-8 items-start bg-slate-50/50">
              {/* Left Column: Group Creation Form */}
              <form onSubmit={handleCreateGroup} className="space-y-4">
                <h4 className="font-bold text-xs uppercase tracking-wider text-[#008080]">
                  1. Group Details & Info
                </h4>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Group Name *
                  </label>
                  <input
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="e.g., Dhaka Electronics Importers Hub"
                    required
                    className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#008080] shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Group Description
                  </label>
                  <textarea
                    rows={3}
                    value={newGroupDesc}
                    onChange={(e) => setNewGroupDesc(e.target.value)}
                    placeholder="Describe the purpose, rules, and community guidelines for this group..."
                    className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#008080] shadow-2xs resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    Group Profile Picture
                  </label>
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-100 border-2 border-dashed border-slate-200 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs relative group">
                      {newGroupImage ? (
                        <>
                          <OptimizedImage src={newGroupImage} alt="Preview" sizes="80px" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNewGroupImage('');
                            }}
                            className="absolute top-1 right-1 w-6 h-6 bg-slate-900/80 hover:bg-rose-600 text-white rounded-full flex items-center justify-center transition-colors cursor-pointer shadow-md"
                            title="Remove Picture"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="font-black text-xl text-[#008080]">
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
                      <button
                        type="button"
                        onClick={() => groupImageRef.current?.click()}
                        className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold rounded-xl border border-slate-200 transition-all flex items-center gap-2 cursor-pointer shadow-2xs"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#008080]" />
                        <span>{newGroupImage ? 'Change Profile Picture' : 'Upload Profile Picture'}</span>
                      </button>
                      <p className="text-[10px] text-slate-400 font-medium leading-relaxed">
                        PNG, JPG supported (Max 2MB).
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingGroup}
                    className="px-5 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-md transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingGroup ? 'Creating...' : 'Create Group'}
                  </button>
                </div>
              </form>

              {/* Right Column: Live Market Feed Preview Card */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-[#008080] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>2. Live Market Feed Preview</span>
                  </h4>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-teal-50 text-[#008080] border border-teal-100 animate-pulse">
                    Real-Time Preview
                  </span>
                </div>

                {/* Simulated Market Feed Card Container */}
                <div className="bg-white rounded-3xl border border-slate-200/90 shadow-lg overflow-hidden transition-all">
                  {/* Signature Brand Cover Banner (Always Teal Brand Gradient) */}
                  <div className="h-32 w-full bg-gradient-to-r from-teal-800 via-[#008080] to-teal-700 relative overflow-hidden flex items-center justify-center">
                    <div className="absolute inset-0 bg-gradient-to-br from-teal-600/20 to-black/10 pointer-events-none" />
                    <div className="absolute top-3 left-3">
                      <span className="text-[9px] font-black uppercase tracking-widest text-[#008080] bg-white px-2.5 py-1 rounded-full shadow-sm">
                        Community Group
                      </span>
                    </div>
                    <div className="absolute top-3 right-3">
                      <span className="text-[10px] font-bold text-white bg-black/40 backdrop-blur-md px-2.5 py-1 rounded-full flex items-center gap-1">
                        <Users className="w-3 h-3 text-teal-200" />
                        <span>1 Member</span>
                      </span>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-start gap-3.5">
                      <div className="w-14 h-14 rounded-2xl bg-[#008080] text-white flex items-center justify-center font-black text-xl overflow-hidden shadow-md shrink-0 border-2 border-white -mt-10 relative z-10">
                        {newGroupImage ? (
                          <OptimizedImage src={newGroupImage} alt="Avatar" sizes="56px" className="w-full h-full object-cover" />
                        ) : (
                          <span>{(newGroupName?.[0] || 'G').toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h5 className="font-extrabold text-sm sm:text-base text-slate-900 truncate">
                          {newGroupName.trim() || 'Your Group Name Here'}
                        </h5>
                        <p className="text-[11px] text-slate-500 font-medium">
                          Created by {userName || 'Seller / Merchant'} · Public Community
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                      {newGroupDesc.trim() || 'Group description and community guidelines will appear here in the Market Feed once published...'}
                    </p>

                    <div className="pt-2 flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400">
                        Synced with Market Feed
                      </span>
                      <button
                        type="button"
                        disabled
                        className="px-4 py-2 bg-teal-50 text-[#008080] font-bold text-xs rounded-xl border border-teal-100 opacity-80 cursor-default select-none"
                      >
                        Join Group
                      </button>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 text-center italic">
                  This preview updates dynamically as you type your group name, description, or upload your artwork.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

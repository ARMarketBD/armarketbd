import React, { useEffect, useState, useCallback } from 'react';
import { X, Users, UserPlus, UserCheck, Loader2, MapPin } from 'lucide-react';
import type { ProfileConnectionItem } from '../types/marketplace';
import { marketFeedApi } from '../services/marketFeedApi';
import { OptimizedImage } from './OptimizedImage';
import { SellerLevelBadge } from './SellerLevelBadge';

interface FollowConnectionsModalProps {
  isOpen: boolean;
  targetUserId: string | null;
  initialTab?: 'followers' | 'following';
  currentUserId?: string | null;
  followedIdSet: Set<string>;
  onClose: () => void;
  onToggleFollow: (targetId: string, targetName: string) => Promise<void> | void;
}

export const FollowConnectionsModal: React.FC<FollowConnectionsModalProps> = ({
  isOpen,
  targetUserId,
  initialTab = 'followers',
  currentUserId,
  followedIdSet,
  onClose,
  onToggleFollow,
}) => {
  const [activeTab, setActiveTab] = useState<'followers' | 'following'>(initialTab);
  const [isLoading, setIsLoading] = useState(false);
  const [profileUser, setProfileUser] = useState<{
    id: string;
    name: string;
    store_name?: string;
    avatar?: string;
    role: string;
    business_type?: string;
    location?: string;
  } | null>(null);
  const [followers, setFollowers] = useState<ProfileConnectionItem[]>([]);
  const [following, setFollowing] = useState<ProfileConnectionItem[]>([]);
  const [postsCount, setPostsCount] = useState(0);

  const loadProfile = useCallback(async (uid: string) => {
    setIsLoading(true);
    try {
      const res = await marketFeedApi.fetchProfileConnections(uid);
      if (res.success && res.user) {
        setProfileUser(res.user);
        setFollowers(res.followers);
        setFollowing(res.following);
        setPostsCount(res.stats?.postsCount || 0);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, targetUserId]);

  useEffect(() => {
    if (isOpen && targetUserId) {
      loadProfile(targetUserId);
    }
  }, [isOpen, targetUserId, loadProfile]);

  if (!isOpen || !targetUserId) return null;

  const list = activeTab === 'followers' ? followers : following;
  const displayName =
    profileUser?.role === 'seller'
      ? profileUser.store_name || profileUser.name
      : profileUser?.name || 'Marketplace Member';
  const isSelf = Boolean(currentUserId && targetUserId === currentUserId);
  const isFollowingTarget = followedIdSet.has(targetUserId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-label="Followers and Following"
        className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 z-10 overflow-hidden flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-start justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-full bg-teal-100 text-[#008080] font-bold flex items-center justify-center overflow-hidden border border-slate-200 shrink-0">
              {profileUser?.avatar ? (
                <OptimizedImage
                  src={profileUser.avatar}
                  alt={displayName}
                  sizes="48px"
                  className="w-full h-full object-cover"
                />
              ) : (
                displayName.substring(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-900 truncate">
                {displayName}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {profileUser?.business_type ||
                  (profileUser?.role === 'seller' ? 'Verified Seller' : 'Community Member')}
              </p>
              {profileUser?.location && (
                <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                  <MapPin className="w-3 h-3 text-[#008080] shrink-0" />
                  <span className="truncate">{profileUser.location}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isSelf && (
              <button
                type="button"
                onClick={async () => {
                  await onToggleFollow(targetUserId, displayName);
                  loadProfile(targetUserId);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  isFollowingTarget
                    ? 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-600 border border-slate-200'
                    : 'bg-[#008080] text-white hover:bg-[#006666]'
                }`}
              >
                {isFollowingTarget ? (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Follow</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close connections modal"
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary Metrics & Tabs */}
        <div className="grid grid-cols-3 border-b border-slate-100 text-center bg-white">
          <button
            type="button"
            onClick={() => setActiveTab('followers')}
            className={`py-2.5 text-xs transition-colors cursor-pointer border-b-2 ${
              activeTab === 'followers'
                ? 'border-[#008080] text-[#008080] font-bold bg-teal-50/30'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span className="block text-sm font-extrabold tabular-nums text-slate-900">
              {followers.length}
            </span>
            <span>Followers</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('following')}
            className={`py-2.5 text-xs transition-colors cursor-pointer border-b-2 ${
              activeTab === 'following'
                ? 'border-[#008080] text-[#008080] font-bold bg-teal-50/30'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span className="block text-sm font-extrabold tabular-nums text-slate-900">
              {following.length}
            </span>
            <span>Following</span>
          </button>

          <div className="py-2.5 text-xs text-slate-500 border-b-2 border-transparent">
            <span className="block text-sm font-extrabold tabular-nums text-slate-900">
              {postsCount}
            </span>
            <span>Posts</span>
          </div>
        </div>

        {/* Connection List */}
        <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-slate-100 p-2">
          {isLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#008080]" />
              <span>Loading connections...</span>
            </div>
          ) : list.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 space-y-1.5">
              <Users className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="font-semibold text-slate-700">
                {activeTab === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
              </p>
            </div>
          ) : (
            list.map((person) => {
              const labelName =
                person.role === 'seller'
                  ? person.store_name || person.name
                  : person.name;
              const isMe = Boolean(currentUserId && person.id === currentUserId);
              const isFollowed = followedIdSet.has(person.id);

              return (
                <div
                  key={person.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => loadProfile(person.id)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer flex-1"
                  >
                    <div className="w-9 h-9 rounded-full bg-teal-100 text-[#008080] font-bold text-xs flex items-center justify-center overflow-hidden border border-slate-200 shrink-0">
                      {person.avatar ? (
                        <OptimizedImage
                          src={person.avatar}
                          alt={labelName}
                          sizes="36px"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        labelName.substring(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {labelName}
                        </span>
                        {person.role === 'seller' && (
                          <SellerLevelBadge
                            sellerId={person.id}
                            level={person.seller_level}
                            label={person.seller_level_label}
                            badgeUrl={person.seller_badge_url}
                            size="xs"
                          />
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 capitalize">
                        {person.business_type || person.role}
                      </span>
                    </div>
                  </button>

                  {!isMe && (
                    <button
                      type="button"
                      onClick={() => onToggleFollow(person.id, labelName)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
                        isFollowed
                          ? 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-600'
                          : 'bg-teal-50 text-[#008080] hover:bg-[#008080] hover:text-white border border-teal-200/70'
                      }`}
                    >
                      {isFollowed ? 'Following' : 'Follow'}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

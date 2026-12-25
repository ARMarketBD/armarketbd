import React, { useEffect, useState, useCallback } from 'react';
import { X, Users, UserPlus, UserCheck, Loader2, MapPin } from 'lucide-react';
import type { ProfileConnectionItem } from '../types/marketplace';
import { marketFeedApi } from '../services/marketFeedApi';
import { OptimizedImage } from './OptimizedImage';
import { SellerLevelBadge } from './SellerLevelBadge';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from './ui/empty';
import { Spinner } from './ui/spinner';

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
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-label="Followers and Following"
        showCloseButton={false}
        aria-describedby={undefined}
        className="p-0 sm:max-w-md overflow-hidden flex flex-col max-h-[85vh] gap-0"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-border flex items-start justify-between gap-3 bg-muted">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-full bg-primary/14 text-primary font-bold flex items-center justify-center overflow-hidden border border-border shrink-0">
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
              <DialogTitle className="text-sm font-bold text-foreground truncate">
                {displayName}
              </DialogTitle>
              <p className="text-2xs text-muted-foreground truncate">
                {profileUser?.business_type ||
                  (profileUser?.role === 'seller' ? 'Verified Seller' : 'Community Member')}
              </p>
              {profileUser?.location && (
                <p className="text-2xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                  <MapPin className="w-3 h-3 text-primary shrink-0" />
                  <span className="truncate">{profileUser.location}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isSelf && (
              <Button
                type="button"
                onClick={async () => {
                  await onToggleFollow(targetUserId, displayName);
                  loadProfile(targetUserId);
                }}
                variant={isFollowingTarget ? 'outline' : 'default'} size="sm"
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
              </Button>
            )}
            <Button
              type="button"
              onClick={onClose}
              aria-label="Close connections modal"
              variant="ghost" size="icon-sm"
            >
              <X />
            </Button>
          </div>
        </div>

        {/* Summary Metrics & Tabs */}
        <div className="grid grid-cols-3 border-b border-border text-center bg-card">
          <Button
            type="button"
            onClick={() => setActiveTab('followers')}
            variant={activeTab === 'followers' ? 'outline' : 'ghost'} size="lg"
          >
            <span className="block text-sm font-bold tabular-nums text-foreground">
              {followers.length}
            </span>
            <span>Followers</span>
          </Button>

          <Button
            type="button"
            onClick={() => setActiveTab('following')}
            variant={activeTab === 'following' ? 'outline' : 'ghost'} size="lg"
          >
            <span className="block text-sm font-bold tabular-nums text-foreground">
              {following.length}
            </span>
            <span>Following</span>
          </Button>

          <div className="py-2.5 text-xs text-muted-foreground border-b-2 border-transparent">
            <span className="block text-sm font-bold tabular-nums text-foreground">
              {postsCount}
            </span>
            <span>Posts</span>
          </div>
        </div>

        {/* Connection List */}
        <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-border p-2">
          {isLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
              <Spinner className="w-5 h-5 text-primary" />
              <span>Loading connections...</span>
            </div>
          ) : list.length === 0 ? (
            <Empty className="">
<EmptyHeader>
<EmptyMedia variant="icon">
<Users />
</EmptyMedia>
<EmptyTitle>
                {activeTab === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
              </EmptyTitle>
</EmptyHeader>
</Empty>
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
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-muted transition-colors"
                >
                  <Button variant="plain" size="plain"
                    type="button"
                    onClick={() => loadProfile(person.id)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer flex-1"
                  >
                    <div className="w-9 h-9 rounded-full bg-primary/14 text-primary font-bold text-xs flex items-center justify-center overflow-hidden border border-border shrink-0">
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
                        <span className="text-xs font-bold text-foreground truncate">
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
                      <span className="text-2xs text-muted-foreground capitalize">
                        {person.business_type || person.role}
                      </span>
                    </div>
                  </Button>

                  {!isMe && (
                    <Button
                      type="button"
                      onClick={() => onToggleFollow(person.id, labelName)}
                      variant={isFollowed ? 'secondary' : 'outline'} size="xs"
                    >
                      {isFollowed ? 'Following' : 'Follow'}
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

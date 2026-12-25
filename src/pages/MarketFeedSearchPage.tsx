import React, { useState, useEffect } from 'react';
import { Search, Users, FileText, Store, ArrowLeft, ShieldCheck, MapPin } from 'lucide-react';
import { OptimizedImage } from '../components/OptimizedImage';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';

export interface MarketFeedSearchPageProps {
  initialQuery?: string;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
  onSelectProfile: (userId: string) => void;
  onShowToast: (msg: string) => void;
}

export const MarketFeedSearchPage: React.FC<MarketFeedSearchPageProps> = ({
  initialQuery,
  onNavigatePage,
  onSelectProfile,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>(() => {
    if (initialQuery !== undefined && initialQuery !== null) return initialQuery;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('q') || '';
    }
    return '';
  });

  const [activeTab, setActiveTab] = useState<'all' | 'posts' | 'profiles' | 'groups'>('all');
  const [loading, setLoading] = useState<boolean>(false);
  const [results, setResults] = useState<{
    posts: any[];
    profiles: any[];
    groups: any[];
  }>({ posts: [], profiles: [], groups: [] });

  const executeSearch = async (query: string) => {
    const q = query.trim();
    if (!q) {
      setResults({ posts: [], profiles: [], groups: [] });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/market-feed/search-all?q=${encodeURIComponent(q)}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setResults({
          posts: Array.isArray(data.posts) ? data.posts : [],
          profiles: Array.isArray(data.profiles) ? data.profiles : [],
          groups: Array.isArray(data.groups) ? data.groups : [],
        });
      }
    } catch {
      setResults({ posts: [], profiles: [], groups: [] });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    executeSearch(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const handleUrlChange = () => {
      const params = new URLSearchParams(window.location.search);
      const q = params.get('q') || '';
      setSearchQuery(q);
    };
    window.addEventListener('popstate', handleUrlChange);
    return () => window.removeEventListener('popstate', handleUrlChange);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) {
      window.history.pushState({}, '', `/market-feed/search?q=${encodeURIComponent(q)}`);
      executeSearch(q);
    }
  };

  const totalCount = results.posts.length + results.profiles.length + results.groups.length;

  return (
    <div className="min-h-[calc(100vh-160px)] bg-muted/40 py-6 sm:py-8">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Breadcrumb & Navigation */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Button
              type="button"
              onClick={() => onNavigatePage('home', '/')}
              variant="ghost" size="sm"
            >
              Home
            </Button>
            <span>/</span>
            <Button
              type="button"
              onClick={() => onNavigatePage('market-feed', '/market-feed')}
              variant="ghost" size="sm"
            >
              Market Feed
            </Button>
            <span>/</span>
            <span className="text-primary font-bold">Search Results</span>
          </div>

          <Button
            type="button"
            onClick={() => onNavigatePage('market-feed', '/market-feed')}
            variant="outline" size="sm"
          >
            <ArrowLeft data-icon="inline-start" />
            <span>Back to Market Feed</span>
          </Button>
        </div>

        {/* Search Header Bar */}
        <div className="bg-card rounded-2xl border border-border p-4 sm:p-6 shadow-xs space-y-4">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search posts, topics, vendors, or groups..."
                className="pl-10"
              />
            </div>
            <Button
              type="submit"
              size="lg"
            >
              Search
            </Button>
          </form>

          {/* Filter Tabs */}
          <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto pt-2 border-t border-border">
            <Button
              type="button"
              onClick={() => setActiveTab('all')}
              variant={activeTab === 'all' ? 'outline' : 'secondary'} size="sm"
            >
              All Results ({totalCount})
            </Button>
            <Button
              type="button"
              onClick={() => setActiveTab('posts')}
              variant={activeTab === 'posts' ? 'outline' : 'secondary'} size="sm"
            >
              <FileText data-icon="inline-start" />
              <span>Posts ({results.posts.length})</span>
            </Button>
            <Button
              type="button"
              onClick={() => setActiveTab('profiles')}
              variant={activeTab === 'profiles' ? 'outline' : 'secondary'} size="sm"
            >
              <Users data-icon="inline-start" />
              <span>Profiles & Sellers ({results.profiles.length})</span>
            </Button>
            <Button
              type="button"
              onClick={() => setActiveTab('groups')}
              variant={activeTab === 'groups' ? 'outline' : 'secondary'} size="sm"
            >
              <Store data-icon="inline-start" />
              <span>Groups ({results.groups.length})</span>
            </Button>
          </div>
        </div>

        {/* Results Container */}
        {loading ? (
          <div className="bg-card rounded-2xl border border-border p-12 text-center text-muted-foreground text-xs animate-pulse">
            Searching Market Feed...
          </div>
        ) : totalCount === 0 ? (
          <div className="bg-card rounded-2xl border border-border p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/8 text-primary flex items-center justify-center mx-auto">
              <Search className="w-6 h-6" />
            </div>
            <h2 className="text-sm font-bold text-foreground font-display">No Results Found</h2>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              No posts, profiles, or groups matched "{searchQuery}". Try searching with different keywords.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Profiles Section */}
            {(activeTab === 'all' || activeTab === 'profiles') && results.profiles.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Profiles & Verified Merchants ({results.profiles.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {results.profiles.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => onSelectProfile(p.id)}
                      className="bg-card rounded-2xl border border-border p-4 hover:border-primary transition-colors cursor-pointer flex items-center gap-3.5 shadow-2xs group"
                    >
                      <div className="w-12 h-12 rounded-xl bg-primary/8 text-primary font-black flex items-center justify-center overflow-hidden shrink-0 border border-border">
                        {p.avatar ? (
                          <OptimizedImage src={p.avatar} alt={p.name} className="w-full h-full object-cover" />
                        ) : (
                          <span>{p.name.charAt(0).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h4 className="text-xs font-bold text-foreground group-hover:text-primary transition-colors truncate">
                            {p.name}
                          </h4>
                          {p.role === 'seller' && <ShieldCheck className="w-3.5 h-3.5 text-primary shrink-0" />}
                        </div>
                        <p className="text-[11px] text-muted-foreground capitalize">{p.business_type || p.role}</p>
                        {p.shop_id && <span className="font-mono text-[10px] text-muted-foreground">{p.shop_id}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Groups Section */}
            {(activeTab === 'all' || activeTab === 'groups') && results.groups.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Community Groups ({results.groups.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {results.groups.map((g) => (
                    <div
                      key={g.id}
                      onClick={() => onNavigatePage('market-feed', `/market-feed?group=${encodeURIComponent(g.name)}`)}
                      className="bg-card rounded-2xl border border-border p-4 hover:border-primary transition-colors cursor-pointer flex items-center gap-3.5 shadow-2xs group"
                    >
                      <div className="w-12 h-12 rounded-xl bg-primary/8 text-primary font-black flex items-center justify-center overflow-hidden shrink-0 border border-border">
                        {g.image_url ? (
                          <OptimizedImage src={g.image_url} alt={g.name} className="w-full h-full object-cover" />
                        ) : (
                          <Store className="w-5 h-5 text-primary" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-foreground group-hover:text-primary transition-colors truncate">
                          {g.name}
                        </h4>
                        <p className="text-[11px] text-muted-foreground truncate">{g.description}</p>
                        <span className="text-[10px] font-semibold text-primary">
                          {g.members?.toLocaleString()} Members · {g.category}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Posts Section */}
            {(activeTab === 'all' || activeTab === 'posts') && results.posts.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Market Feed Posts ({results.posts.length})
                </h3>
                <div className="space-y-3">
                  {results.posts.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => onNavigatePage('market-feed', `/market-feed#${p.id}`)}
                      className="bg-card rounded-2xl border border-border p-4 hover:border-primary transition-colors cursor-pointer shadow-2xs space-y-2 group"
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-primary/8 text-primary font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                          {p.author_avatar ? (
                            <OptimizedImage src={p.author_avatar} alt={p.author_name} className="w-full h-full object-cover" />
                          ) : (
                            <span>{(p.author_name || 'U').charAt(0).toUpperCase()}</span>
                          )}
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">
                            {p.author_name}
                          </h4>
                          <span className="text-[10px] text-muted-foreground">{new Date(p.created_at).toLocaleDateString()}</span>
                        </div>
                        {p.tag && (
                          <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/8 text-primary">
                            {p.tag}
                          </span>
                        )}
                      </div>
                      {(p.article_title || p.title) && <h5 className="text-xs font-bold text-foreground">{p.article_title || p.title}</h5>}
                      <p className="text-xs text-muted-foreground line-clamp-2">{p.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

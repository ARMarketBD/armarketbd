import React, { useState, useEffect } from 'react';
import { Search, Users, FileText, Store, ArrowLeft, ShieldCheck, MapPin } from 'lucide-react';
import { OptimizedImage } from '../components/OptimizedImage';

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
    <div className="min-h-[calc(100vh-160px)] bg-[#F8FAFA] py-6 sm:py-8">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Breadcrumb & Navigation */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => onNavigatePage('home', '/')}
              className="hover:text-[#008080] transition-colors cursor-pointer font-medium"
            >
              Home
            </button>
            <span>/</span>
            <button
              type="button"
              onClick={() => onNavigatePage('market-feed', '/market-feed')}
              className="hover:text-[#008080] transition-colors cursor-pointer font-medium"
            >
              Market Feed
            </button>
            <span>/</span>
            <span className="text-[#008080] font-bold">Search Results</span>
          </div>

          <button
            type="button"
            onClick={() => onNavigatePage('market-feed', '/market-feed')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#008080] bg-white hover:bg-teal-50 border border-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Market Feed</span>
          </button>
        </div>

        {/* Search Header Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search posts, topics, vendors, or groups..."
                className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]/30 shadow-2xs"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#008080] hover:bg-[#006666] text-white text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
            >
              Search
            </button>
          </form>

          {/* Filter Tabs */}
          <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'all'
                  ? 'bg-teal-50 text-[#008080] border border-[#008080]/30'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Results ({totalCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('posts')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                activeTab === 'posts'
                  ? 'bg-teal-50 text-[#008080] border border-[#008080]/30'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Posts ({results.posts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profiles')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                activeTab === 'profiles'
                  ? 'bg-teal-50 text-[#008080] border border-[#008080]/30'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Profiles & Sellers ({results.profiles.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('groups')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                activeTab === 'groups'
                  ? 'bg-teal-50 text-[#008080] border border-[#008080]/30'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              <span>Groups ({results.groups.length})</span>
            </button>
          </div>
        </div>

        {/* Results Container */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 text-xs animate-pulse">
            Searching Market Feed...
          </div>
        ) : totalCount === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto">
              <Search className="w-6 h-6" />
            </div>
            <h2 className="text-sm font-bold text-slate-900 font-display">No Results Found</h2>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No posts, profiles, or groups matched "{searchQuery}". Try searching with different keywords.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Profiles Section */}
            {(activeTab === 'all' || activeTab === 'profiles') && results.profiles.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  Profiles & Verified Merchants ({results.profiles.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {results.profiles.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => onSelectProfile(p.id)}
                      className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-[#008080] transition-colors cursor-pointer flex items-center gap-3.5 shadow-2xs group"
                    >
                      <div className="w-12 h-12 rounded-xl bg-teal-50 text-[#008080] font-black flex items-center justify-center overflow-hidden shrink-0 border border-slate-200">
                        {p.avatar ? (
                          <OptimizedImage src={p.avatar} alt={p.name} className="w-full h-full object-cover" />
                        ) : (
                          <span>{p.name.charAt(0).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h4 className="text-xs font-bold text-slate-900 group-hover:text-[#008080] transition-colors truncate">
                            {p.name}
                          </h4>
                          {p.role === 'seller' && <ShieldCheck className="w-3.5 h-3.5 text-[#008080] shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-500 capitalize">{p.business_type || p.role}</p>
                        {p.shop_id && <span className="font-mono text-[10px] text-slate-400">{p.shop_id}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Groups Section */}
            {(activeTab === 'all' || activeTab === 'groups') && results.groups.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  Community Groups ({results.groups.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {results.groups.map((g) => (
                    <div
                      key={g.id}
                      onClick={() => onNavigatePage('market-feed', `/market-feed?group=${encodeURIComponent(g.name)}`)}
                      className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-[#008080] transition-colors cursor-pointer flex items-center gap-3.5 shadow-2xs group"
                    >
                      <div className="w-12 h-12 rounded-xl bg-teal-50 text-[#008080] font-black flex items-center justify-center overflow-hidden shrink-0 border border-slate-200">
                        {g.image_url ? (
                          <OptimizedImage src={g.image_url} alt={g.name} className="w-full h-full object-cover" />
                        ) : (
                          <Store className="w-5 h-5 text-[#008080]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-slate-900 group-hover:text-[#008080] transition-colors truncate">
                          {g.name}
                        </h4>
                        <p className="text-[11px] text-slate-500 truncate">{g.description}</p>
                        <span className="text-[10px] font-semibold text-[#008080]">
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
                <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  Market Feed Posts ({results.posts.length})
                </h3>
                <div className="space-y-3">
                  {results.posts.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => onNavigatePage('market-feed', `/market-feed#${p.id}`)}
                      className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-[#008080] transition-colors cursor-pointer shadow-2xs space-y-2 group"
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-teal-50 text-[#008080] font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                          {p.author_avatar ? (
                            <OptimizedImage src={p.author_avatar} alt={p.author_name} className="w-full h-full object-cover" />
                          ) : (
                            <span>{(p.author_name || 'U').charAt(0).toUpperCase()}</span>
                          )}
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 group-hover:text-[#008080] transition-colors">
                            {p.author_name}
                          </h4>
                          <span className="text-[10px] text-slate-400">{new Date(p.created_at).toLocaleDateString()}</span>
                        </div>
                        {p.tag && (
                          <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-[#008080]">
                            {p.tag}
                          </span>
                        )}
                      </div>
                      {(p.article_title || p.title) && <h5 className="text-xs font-bold text-slate-800">{p.article_title || p.title}</h5>}
                      <p className="text-xs text-slate-600 line-clamp-2">{p.content}</p>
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

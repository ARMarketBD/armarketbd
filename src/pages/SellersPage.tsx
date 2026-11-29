import React, { useState, useEffect } from 'react';
import { Store } from 'lucide-react';
import { Seller } from '../types/marketplace';
import { SellerProfileCard, mapPublicSellerRecord } from '../components/SellerProfileCard';
import { usePagination } from '../hooks/usePagination';
import PaginationControl from '../components/PaginationControl';

interface SellersPageProps {
  onVisitSeller?: (seller: Seller) => void;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
}

export const SellersPage: React.FC<SellersPageProps> = ({
  onVisitSeller,
  onNavigatePage,
}) => {
  const [sellersList, setSellersList] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);
  const sellersPagination = usePagination({ totalItems: sellersList.length });
  const paginatedSellers = sellersPagination.paginateItems(sellersList);

  useEffect(() => {
    const fetchSellers = async () => {
      try {
        const res = await fetch('/api/sellers/public');
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.sellers)) {
            setSellersList(data.sellers.map(mapPublicSellerRecord));
          }
        }
      } catch (err) {
        console.error('Failed to fetch public sellers:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchSellers();
  }, []);

  const handleViewProfile = (seller: Seller) => {
    if (onNavigatePage) {
      onNavigatePage('user-profile', `/profile/${encodeURIComponent(seller.id)}`);
    } else if (onVisitSeller) {
      onVisitSeller(seller);
    }
  };

  return (
    <div className="py-8 bg-[#f5f9f9] min-h-[calc(100vh-200px)]">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-400 mb-3">
          <button
            type="button"
            onClick={() => onNavigatePage('home', '/')}
            className="hover:text-[#008080] transition-colors cursor-pointer"
          >
            Home
          </button>
          <span>/</span>
          <span className="text-[#008080] font-semibold">Verified Sellers Directory</span>
        </div>

        {/* Hero banner */}
        <div className="bg-gradient-to-r from-teal-950 via-slate-900 to-[#008080] rounded-3xl p-6 sm:p-10 text-white shadow-lg mb-9">
          <div className="max-w-2xl">
            <span className="px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-bold uppercase tracking-wider mb-3 inline-block border border-teal-400/30">
              Verified Merchant Network
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold font-display tracking-tight text-white leading-tight">
              Top Marketplace Vendors & Importers
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-slate-200 leading-relaxed">
              Every merchant on AR Market BD undergoes background vetting, verified business licensing, trade registration, and strict quality compliance before dispatching goods.
            </p>
          </div>
        </div>

        {/* Grid of Sellers or Empty State */}
        {loading ? (
          <div className="py-20 text-center text-xs text-slate-400">Loading directory...</div>
        ) : sellersList.length === 0 ? (
          <div className="py-24 text-center bg-white rounded-3xl border border-slate-200/80 shadow-xs">
            <Store className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">No Approved Sellers Found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              There are currently no active approved merchants in the directory.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {paginatedSellers.map((seller) => (
                <SellerProfileCard
                  key={seller.id}
                  seller={seller}
                  onViewProfile={handleViewProfile}
                />
              ))}
            </div>
            <div className="mt-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <PaginationControl
                page={sellersPagination.page}
                totalPages={sellersPagination.totalPages}
                totalItems={sellersPagination.totalItems}
                pageSize={sellersPagination.pageSize}
                onPageChange={sellersPagination.setPage}
                onPageSizeChange={sellersPagination.setPageSize}
                itemLabel="sellers"
                hideWhenEmpty
                className="border-t-0"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};

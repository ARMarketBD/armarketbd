import React, { useState, useEffect } from 'react';
import { ArrowRight, Store } from 'lucide-react';
import { Seller } from '../types/marketplace';
import { SellerProfileCard, mapPublicSellerRecord } from './SellerProfileCard';

interface FeaturedSellersProps {
  onVisitSeller: (seller: Seller) => void;
  onViewProfile?: (seller: Seller) => void;
  onBrowseAllSellers: () => void;
}

export const FeaturedSellers: React.FC<FeaturedSellersProps> = ({
  onVisitSeller,
  onViewProfile,
  onBrowseAllSellers,
}) => {
  const [sellersList, setSellersList] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);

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

  const handleOpenProfile = (seller: Seller) => {
    if (onViewProfile) {
      onViewProfile(seller);
    } else {
      onVisitSeller(seller);
    }
  };

  return (
    <section id="sellers" className="py-10 sm:py-12 bg-[#f5f9f9] border-b border-slate-100">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#008080]">
              Verified Merchant Network
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1 font-display">
              Featured Sellers
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Top merchant profiles maintaining verified credentials and direct marketplace inventory
            </p>
          </div>

          <button
            type="button"
            onClick={onBrowseAllSellers}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#008080] hover:text-white bg-white hover:bg-[#008080] rounded-lg transition-colors border border-teal-200/80 cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <span>View All Sellers</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Sellers Cards Grid or Empty State */}
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading verified sellers...</div>
        ) : sellersList.length === 0 ? (
          <div className="py-16 text-center bg-white rounded-2xl border border-slate-200/80">
            <Store className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-slate-700">No Approved Sellers Yet</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Newly registered merchant accounts will appear here once approved by the administrator.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {sellersList.map((seller: Seller) => (
              <SellerProfileCard
                key={seller.id}
                seller={seller}
                onViewProfile={handleOpenProfile}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

import React, { useState, useEffect } from 'react';
import {
  Package,
  Plus,
  Search,
  Filter,
  Sparkles,
  RefreshCw,
  Truck,
  Globe,
  Tag,
  Flame,
  Shield,
  CheckCircle2,
  Lock,
  LockOpen,
  Edit,
  Trash2,
  Store,
  Upload,
  Video,
  X,
  AlertCircle,
  BarChart2,
  DollarSign,
  Scale,
  ChevronDown,
  Star,
} from 'lucide-react';
import { adminApi } from '../../../services/adminApi';
import { categoryService } from '../../../services/categoryService';
import { uploadOptimizedImage, isSupportedImageFile } from '../../../services/imageUploadService';
import {
  MAX_PRODUCT_IMAGES,
  extractProductImageList,
  isValidProductImageUrl,
} from '../../../utils/productMedia';
import { CategorySelectDropdown } from '../CategorySelectDropdown';
import { BrandSelectDropdown } from '../BrandSelectDropdown';
import {
  specialOfferService,
  SpecialOfferItem,
} from '../../../services/specialOfferService';
import { PaginationControl } from '../../PaginationControl';
import { usePagination } from '../../../hooks/usePagination';
import {
  ImportShippingFieldsSection,
  ImportShippingFormState,
  createDefaultImportShippingState,
  buildImportShippingPayload,
} from '../../ImportShippingFieldsSection';
import { validateImporterProductConfig, PackagingType, CalculationMethod, CbmInputMode } from '../../../utils/importShipping';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';

interface ManageProductsViewProps {
  onShowToast: (msg: string) => void;
}

export interface ProductItem {
  id: string;
  seller_id: string;
  seller_name?: string;
  title: string;
  description: string;
  price: number;
  old_price?: number;
  category: string;
  stock: number;
  status: 'active' | 'out_of_stock' | 'draft' | 'archived';
  image_url?: string;
  image_urls?: string[];
  video_url?: string;
  vendor_type?: 'Retailer' | 'Wholesaler' | 'Importer';
  sku?: string;
  brand?: string;
  badge?: string;
  is_featured?: boolean;
  special_offer_id?: string;
  weight_kg?: number;
  moq?: number;
  country_source?: string;
  import_cost_bdt?: number;
  supplier_location?: string;
  meta_title?: string;
  meta_keywords?: string;
  meta_description?: string;
  courier_status?: 'locked' | 'ready_for_delivery' | 'shipped';
  origin_country?: string;
  packaging_type?: PackagingType;
  unit_weight?: number;
  carton_weight?: number;
  pieces_per_carton?: number;
  unit_cbm?: number;
  carton_cbm?: number;
  cbm_input_mode?: CbmInputMode;
  dim_length_cm?: number;
  dim_width_cm?: number;
  dim_height_cm?: number;
  minimum_order_quantity?: number;
  minimum_order_unit?: 'pieces' | 'cartons';
  air_shipping_enabled?: boolean;
  air_calculation_method?: CalculationMethod | null;
  air_rate_per_kg?: number;
  air_rate_per_cbm?: number;
  air_fixed_cost?: number;
  sea_shipping_enabled?: boolean;
  sea_calculation_method?: CalculationMethod | null;
  sea_rate_per_kg?: number;
  sea_rate_per_cbm?: number;
  sea_fixed_cost?: number;
  created_at?: string;
}

export const ManageProductsView: React.FC<ManageProductsViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canCreate = hasModuleActionPermission(user, 'manage-product', 'create');
  const canEdit = hasModuleActionPermission(user, 'manage-product', 'edit');
  const canDelete = hasModuleActionPermission(user, 'manage-product', 'delete');
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [sellers, setSellers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [vendorFilter, setVendorFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  // Form Fields
  const [vendorType, setVendorType] = useState<'Retailer' | 'Wholesaler' | 'Importer'>('Retailer');
  const [sellerId, setSellerId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [brand, setBrand] = useState('AR Craft');
  const [price, setPrice] = useState<string>('');
  const [oldPrice, setOldPrice] = useState<string>('');
  const [stock, setStock] = useState<string>('50');
  const [badge, setBadge] = useState<string>('');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [supplierLocation, setSupplierLocation] = useState('Dhaka Metro');

  // Vendor Specific Fields
  const [weightKg, setWeightKg] = useState<string>('0.5');
  const [moq, setMoq] = useState<string>('1');
  const [countrySource, setCountrySource] = useState('Bangladesh');
  const [importCostBdt, setImportCostBdt] = useState<string>('0');
  const [importConfig, setImportConfig] = useState<ImportShippingFormState>(() =>
    createDefaultImportShippingState()
  );

  // Marketing & Logistics
  const [isFeatured, setIsFeatured] = useState<boolean>(false);
  const [togglingFeaturedId, setTogglingFeaturedId] = useState<string | null>(null);
  const [specialOfferId, setSpecialOfferId] = useState<string>('');
  const [availableOffers, setAvailableOffers] = useState<SpecialOfferItem[]>([]);
  const [isOfferDropdownOpen, setIsOfferDropdownOpen] = useState(false);
  const [courierStatus, setCourierStatus] = useState<'locked' | 'ready_for_delivery' | 'shipped'>('ready_for_delivery');

  useEffect(() => {
    const offers = specialOfferService.getOffers();
    setAvailableOffers(offers.filter((o) => o.status !== 'expired'));
  }, []);

  // AI Generator States
  const [description, setDescription] = useState('');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaKeywords, setMetaKeywords] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiMemoryToken, setAiMemoryToken] = useState<string>('');

  const [isSaving, setIsSaving] = useState(false);

  // Load initial data
  const loadData = async () => {
    setIsLoading(true);
    try {
      const [prodRes, sellerRes] = await Promise.all([
        adminApi.getProducts(),
        adminApi.getSellers(),
      ]);

      if (prodRes.success && prodRes.products) {
        setProducts(prodRes.products);
      }
      if (sellerRes.success && sellerRes.sellers) {
        setSellers(sellerRes.sellers);
      }
      const cats = categoryService.getCategories().map((c) => c.name);
      setAvailableCategories(cats);
    } catch {
      onShowToast('Error loading products list');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filtered sellers based on selected vendorType
  const filteredSellers = sellers.filter((s) => {
    if (!s.business_type) return true;
    return s.business_type.toLowerCase().includes(vendorType.toLowerCase());
  });

  // Open modal for new product
  const handleOpenAddModal = () => {
    setEditingProductId(null);
    setVendorType('Retailer');
    setSellerId(filteredSellers[0]?.id || '');
    setTitle('');
    setSku(`ARM-RTL-${Math.floor(1000 + Math.random() * 9000)}`);
    setCategory('Electronics');
    setBrand('AR Craft');
    setPrice('1500');
    setOldPrice('1800');
    setStock('50');
    setBadge('NEW');
    setImageUrls([]);
    setImageUrlInput('');
    setVideoUrl('');
    setWeightKg('0.5');
    setMoq('1');
    setCountrySource('Bangladesh');
    setImportCostBdt('0');
    setSupplierLocation('Dhaka Metro');
    setImportConfig(createDefaultImportShippingState());
    setIsFeatured(false);
    setSpecialOfferId('');
    setCourierStatus('ready_for_delivery');
    setDescription('');
    setMetaTitle('');
    setMetaKeywords('');
    setMetaDescription('');
    setAiMemoryToken('');
    setIsModalOpen(true);
  };

  // Open modal for editing existing product
  const handleOpenEditModal = (p: ProductItem) => {
    setEditingProductId(p.id);
    setVendorType(p.vendor_type || 'Retailer');
    setSellerId(p.seller_id || '');
    setTitle(p.title || '');
    setSku(p.sku || '');
    setCategory(p.category || 'Electronics');
    setBrand(p.brand || 'AR Craft');
    setPrice(String(p.price || '0'));
    setOldPrice(p.old_price ? String(p.old_price) : '');
    setStock(String(p.stock || '0'));
    setBadge(p.badge || '');
    setImageUrls(extractProductImageList(p));
    setImageUrlInput('');
    setVideoUrl(p.video_url || '');
    setWeightKg(String(p.weight_kg || '0.5'));
    setMoq(String(p.moq || '1'));
    setCountrySource(p.country_source || 'Bangladesh');
    setImportCostBdt(String(p.import_cost_bdt || '0'));
    setImportConfig(createDefaultImportShippingState(p));
    setSupplierLocation(p.supplier_location || 'Dhaka Metro');
    setIsFeatured(Boolean(p.is_featured));
    setSpecialOfferId(p.special_offer_id || '');
    setCourierStatus(p.courier_status || (p.vendor_type === 'Importer' ? 'locked' : 'ready_for_delivery'));
    setDescription(p.description || '');
    setMetaTitle(p.meta_title || '');
    setMetaKeywords(p.meta_keywords || '');
    setMetaDescription(p.meta_description || '');
    setAiMemoryToken('');
    setIsModalOpen(true);
  };

  // Vendor Type Change Cascading Logic
  const handleVendorTypeChange = (type: 'Retailer' | 'Wholesaler' | 'Importer') => {
    setVendorType(type);
    const matchingSellers = sellers.filter((s) => s.business_type?.toLowerCase().includes(type.toLowerCase()));
    if (matchingSellers.length > 0) {
      setSellerId(matchingSellers[0].id);
    }

    // Set default fields per vendor type
    if (type === 'Retailer') {
      setSku(`ARM-RTL-${Math.floor(1000 + Math.random() * 9000)}`);
      setMoq('1');
      setCountrySource('Bangladesh');
      setImportCostBdt('0');
      setCourierStatus('ready_for_delivery');
    } else if (type === 'Wholesaler') {
      setSku(`ARM-WHS-${Math.floor(1000 + Math.random() * 9000)}`);
      setMoq('10');
      setCountrySource('Bangladesh');
      setImportCostBdt('0');
      setCourierStatus('ready_for_delivery');
    } else if (type === 'Importer') {
      setSku(`ARM-IMP-${Math.floor(1000 + Math.random() * 9000)}`);
      setMoq('5');
      setCountrySource('China');
      setImportCostBdt('0');
      setImportConfig((prev) => ({
        ...prev,
        origin_country: prev.origin_country || 'China',
      }));
      setCourierStatus('locked');
    }
  };

  // Native AI Meta Generator Handler
  const handleGenerateAiMeta = async () => {
    if (!title.trim()) {
      onShowToast('Please enter a Product Name first to generate AI Meta.');
      return;
    }

    setIsGeneratingAi(true);
    try {
      const res = await adminApi.generateProductMeta({
        title,
        category,
        vendor_type: vendorType,
        brand,
        image_url: imageUrls[0] || imageUrlInput.trim() || '',
        extra_context: `Price: ৳${price}, Location: ${supplierLocation}`,
      });

      if (res.success && res.data) {
        setDescription(res.data.description);
        setMetaTitle(res.data.meta_title);
        setMetaKeywords(res.data.meta_keywords);
        setMetaDescription(res.data.meta_description);
        if (res.memoryToken) setAiMemoryToken(res.memoryToken);
        onShowToast('AI SEO Meta and 4-Step Description generated successfully!');
      } else {
        onShowToast(res.error || 'Failed to generate AI Meta content.');
      }
    } catch {
      onShowToast('Error connecting to AI Meta Generator service.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // Multi-Image Upload Preview Handler (Server Sharp Queue, Up to 5 images)
  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = MAX_PRODUCT_IMAGES - imageUrls.length;
    if (remainingSlots <= 0) {
      onShowToast(`Maximum ${MAX_PRODUCT_IMAGES} product images allowed.`);
      return;
    }
    if (files.length > remainingSlots) {
      onShowToast(
        `Maximum ${MAX_PRODUCT_IMAGES} product images allowed. Only ${remainingSlots} more can be added.`
      );
    }

    const toUpload = files.slice(0, remainingSlots);
    const validFiles: File[] = [];
    for (const file of toUpload) {
      if (!isSupportedImageFile(file)) {
        onShowToast(`"${file.name}" is not a valid image format (JPG, PNG, WebP, AVIF, or SVG).`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        onShowToast(`"${file.name}" exceeds 10MB limit.`);
        continue;
      }
      validFiles.push(file);
    }
    if (validFiles.length === 0) return;

    try {
      const uploadedUrls: string[] = [];
      for (const file of validFiles) {
        const res = await uploadOptimizedImage(file, 'products');
        if (res.url) uploadedUrls.push(res.url);
      }
      if (uploadedUrls.length > 0) {
        setImageUrls((prev) => {
          const next = [...prev];
          for (const url of uploadedUrls) {
            if (!next.includes(url) && next.length < MAX_PRODUCT_IMAGES) {
              next.push(url);
            }
          }
          return next;
        });
      }
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to upload image.');
    }
  };

  const handleAddAdminImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) {
      onShowToast('Please enter an image URL first.');
      return;
    }
    if (imageUrls.length >= MAX_PRODUCT_IMAGES) {
      onShowToast(`Maximum ${MAX_PRODUCT_IMAGES} product images allowed.`);
      return;
    }
    if (!isValidProductImageUrl(trimmed)) {
      onShowToast('Please enter a valid http(s) or uploaded image URL.');
      return;
    }
    if (imageUrls.includes(trimmed)) {
      onShowToast('This image is already added.');
      return;
    }
    setImageUrls((prev) => [...prev, trimmed]);
    setImageUrlInput('');
  };

  const handleRemoveAdminImage = (idx: number) => {
    setImageUrls((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSetAdminPrimaryImage = (idx: number) => {
    if (idx <= 0) return;
    setImageUrls((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      return [target, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const handleToggleFeaturedProduct = async (p: ProductItem) => {
    if (!canEdit || togglingFeaturedId) return;
    const nextFeatured = !Boolean(p.is_featured);
    setTogglingFeaturedId(p.id);
    try {
      const res = await adminApi.updateProduct(p.id, { is_featured: nextFeatured });
      if (res.success) {
        setProducts((prev) =>
          prev.map((item) =>
            item.id === p.id ? { ...item, is_featured: nextFeatured } : item
          )
        );
        window.dispatchEvent(new CustomEvent('products-updated'));
        onShowToast(
          nextFeatured
            ? `"${p.title}" enabled in Featured Product Listing.`
            : `"${p.title}" removed from Featured Product Listing.`
        );
      } else {
        onShowToast(res.error || 'Failed to update featured status.');
      }
    } catch {
      onShowToast('Error updating featured product listing status.');
    } finally {
      setTogglingFeaturedId(null);
    }
  };

  // Save Product Submit Handler
  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim() || !price || !category) {
      onShowToast('Product Name, Price, and Category are required.');
      return;
    }

    // Validation per Vendor Type
    if (vendorType === 'Wholesaler' && Number(moq) < 1) {
      onShowToast('Min Order (MOQ) must be at least 1 for Wholesalers.');
      return;
    }

    let importerPayload: Record<string, any> = {};
    if (vendorType === 'Importer') {
      const rawImportPayload = buildImportShippingPayload(importConfig);
      const impValidation = validateImporterProductConfig(rawImportPayload, {
        requireAtLeastOneShippingMode: true,
      });
      if (!impValidation.valid) {
        onShowToast(impValidation.errors[0] || 'Please fix the importer shipping configuration.');
        return;
      }
      importerPayload = {
        ...rawImportPayload,
        ...impValidation.normalized,
      };
    }

    setIsSaving(true);
    try {
      const pendingUrl = imageUrlInput.trim();
      const combinedUrls = [...imageUrls];
      if (
        pendingUrl &&
        combinedUrls.length < MAX_PRODUCT_IMAGES &&
        isValidProductImageUrl(pendingUrl) &&
        !combinedUrls.includes(pendingUrl)
      ) {
        combinedUrls.push(pendingUrl);
      }
      const normalizedImages = combinedUrls.slice(0, MAX_PRODUCT_IMAGES);
      const primaryImage = normalizedImages[0] || '';

      const payload = {
        seller_id: sellerId,
        title: title.trim(),
        description: description || title,
        price: Number(price) || 0,
        old_price: oldPrice ? Number(oldPrice) : undefined,
        category,
        stock: Number(stock) || 0,
        image_url: primaryImage,
        image_urls: normalizedImages,
        video_url: videoUrl,
        vendor_type: vendorType,
        sku,
        brand,
        badge,
        is_featured: isFeatured,
        special_offer_id: specialOfferId,
        weight_kg: vendorType === 'Importer' ? importerPayload.weight_kg : (Number(weightKg) || 0.5),
        moq: vendorType === 'Importer' ? importerPayload.minimum_order_quantity : (Number(moq) || 1),
        country_source: vendorType === 'Importer' ? importerPayload.origin_country : countrySource,
        import_cost_bdt: Number(importCostBdt) || 0,
        supplier_location: supplierLocation,
        meta_title: metaTitle,
        meta_keywords: metaKeywords,
        meta_description: metaDescription,
        courier_status: courierStatus,
        ...(vendorType === 'Importer' ? importerPayload : {}),
      };

      if (editingProductId) {
        const res = await adminApi.updateProduct(editingProductId, payload);
        if (res.success) {
          onShowToast('Product updated successfully!');
          window.dispatchEvent(new CustomEvent('products-updated'));
          setIsModalOpen(false);
          loadData();
        } else {
          onShowToast(res.error || 'Failed to update product.');
        }
      } else {
        const res = await adminApi.createProduct(payload);
        if (res.success) {
          onShowToast('New Product created and published successfully!');
          window.dispatchEvent(new CustomEvent('products-updated'));
          setIsModalOpen(false);
          loadData();
        } else {
          onShowToast(res.error || 'Failed to create product.');
        }
      }
    } catch {
      onShowToast('Network error saving product.');
    } finally {
      setIsSaving(false);
    }
  };

  // Toggle Courier Status for Import Products
  const handleToggleCourierStatus = async (p: ProductItem) => {
    const newStatus = p.courier_status === 'locked' ? 'ready_for_delivery' : 'locked';
    try {
      const res = await adminApi.updateCourierStatus(p.id, newStatus);
      if (res.success) {
        onShowToast(res.message || `Courier API Status changed to ${newStatus}`);
        loadData();
      } else {
        onShowToast(res.error || 'Failed to update courier status');
      }
    } catch {
      onShowToast('Error changing courier status');
    }
  };

  // Delete Product Handler
  const handleDeleteProduct = async (id: string, title: string) => {
    if (!window.confirm(`Are you sure you want to delete "${title}"?`)) return;
    try {
      const res = await adminApi.deleteProduct(id);
      if (res.success) {
        onShowToast('Product deleted successfully');
        loadData();
      } else {
        onShowToast(res.error || 'Failed to delete product');
      }
    } catch {
      onShowToast('Error deleting product');
    }
  };

  // Filter products for table view
  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.sku && p.sku.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.brand && p.brand.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesVendor =
      vendorFilter === 'all' ||
      (p.vendor_type && p.vendor_type.toLowerCase() === vendorFilter.toLowerCase());

    const matchesCategory =
      categoryFilter === 'all' || p.category.toLowerCase() === categoryFilter.toLowerCase();

    return matchesSearch && matchesVendor && matchesCategory;
  });

  const productsPagination = usePagination({
    totalItems: filteredProducts.length,
    resetKey: [searchQuery, vendorFilter, categoryFilter],
  });
  const paginatedProducts = productsPagination.paginateItems(filteredProducts);

  // Calculate dynamic delivery fee estimate
  const numWeight = Number(weightKg) || 0.5;
  const numImportCost = Number(importCostBdt) || 0;
  const estimatedShippingFee = 60 + Math.ceil(numWeight * 20) + numImportCost;

  return (
    <div className="space-y-6">
      {/* Top Title & Header Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-black text-slate-900 font-display flex items-center gap-2">
            <Package className="w-6 h-6 text-[#008080]" />
            <span>Manage Products</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Create, edit, and configure vendor-based cascading products with Native AI SEO Generator & Courier API tracking.
          </p>
        </div>

        {/* Primary Action Button */}
        {canCreate && (
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="px-5 py-2.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-extrabold rounded-xl shadow-md shadow-[#008080]/20 transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Product</span>
          </button>
        )}
      </div>

      {/* Search & Category / Vendor Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Bar */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Product Name, SKU, or Brand..."
            className="w-full pl-10 pr-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-slate-50 text-slate-800"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium shrink-0">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-500">Vendor:</span>
            <select
              value={vendorFilter}
              onChange={(e) => setVendorFilter(e.target.value)}
              className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value="all">All Vendors</option>
              <option value="retailer">Retailer</option>
              <option value="wholesaler">Wholesaler</option>
              <option value="importer">Importer</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium shrink-0">
            <span className="text-slate-500">Category:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value="all">All Categories</option>
              {availableCategories.map((cName) => (
                <option key={cName} value={cName.toLowerCase()}>
                  {cName}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[850px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Product Details</th>
                <th className="py-3 px-4">Vendor Type</th>
                <th className="py-3 px-4">Price & Old Price</th>
                <th className="py-3 px-4">Stock / MOQ</th>
                <th className="py-3 px-4">Marketing</th>
                <th className="py-3 px-4">Courier API</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700 font-medium">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    Loading products...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    No products found matching your filter criteria.
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                          {(p.image_url?.trim() || p.image_urls?.[0]?.trim()) ? (
                            <img src={(p.image_url || p.image_urls?.[0] || '').trim()} alt={p.title} className="w-full h-full object-cover" />
                          ) : (
                            <Package className="w-6 h-6 text-slate-400" />
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 leading-snug line-clamp-1">{p.title}</p>
                          <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400 font-mono">
                            <span>SKU: {p.sku || 'N/A'}</span>
                            <span>•</span>
                            <span className="text-[#008080] font-semibold">{p.category}</span>
                            {p.brand && (
                              <>
                                <span>•</span>
                                <span>{p.brand}</span>
                              </>
                            )}
                            {(p.image_urls?.length || 0) > 1 && (
                              <>
                                <span>•</span>
                                <span className="text-slate-600 font-bold">{p.image_urls!.length} photos</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                          p.vendor_type === 'Wholesaler'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : p.vendor_type === 'Importer'
                            ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                            : 'bg-teal-100 text-teal-800 border border-teal-200'
                        }`}
                      >
                        {p.vendor_type || 'Retailer'}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">৳{p.price.toLocaleString()}</div>
                      {p.old_price && (
                        <div className="text-[10px] text-slate-400 line-through">
                          ৳{p.old_price.toLocaleString()}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <div>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-bold tabular-nums border ${
                            Number(p.stock || 0) <= 0 || p.status === 'out_of_stock'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : Number(p.stock || 0) <= 10
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {Number(p.stock || 0) <= 0 || p.status === 'out_of_stock'
                            ? '0 units · Out of Stock'
                            : Number(p.stock || 0) <= 10
                            ? `${p.stock} units · Low Stock`
                            : `${p.stock} units`}
                        </span>
                        {p.moq && p.moq > 1 && (
                          <span className="block text-[10px] text-amber-700 font-bold mt-0.5">
                            MOQ: {p.moq} pcs
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => handleToggleFeaturedProduct(p)}
                            disabled={togglingFeaturedId === p.id}
                            aria-pressed={Boolean(p.is_featured)}
                            aria-label={`Toggle Featured Product Listing for ${p.title}`}
                            title="Toggle Featured Product Listing (Homepage Featured Products)"
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition-all cursor-pointer disabled:opacity-50 ${
                              p.is_featured
                                ? 'bg-amber-500 text-white border-amber-600 shadow-2xs hover:bg-amber-600'
                                : 'bg-slate-100 text-slate-600 border-slate-200 hover:border-[#008080] hover:text-[#008080] hover:bg-teal-50/70'
                            }`}
                          >
                            <Star className={`w-3 h-3 ${p.is_featured ? 'fill-white text-white' : ''}`} />
                            <span>{p.is_featured ? 'Featured ON' : 'Set Featured'}</span>
                          </button>
                        ) : p.is_featured ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-amber-500 text-white shadow-2xs">
                            <Star className="w-2.5 h-2.5 fill-white" />
                            <span>Featured</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">Standard</span>
                        )}
                        {p.badge && (
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-rose-500 text-white">
                            {p.badge}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      {p.vendor_type === 'Importer' ? (
                        <button
                          type="button"
                          onClick={() => canEdit && handleToggleCourierStatus(p)}
                          disabled={!canEdit}
                          className={`px-2.5 py-1 rounded-xl text-[10px] font-bold border transition-colors flex items-center gap-1 ${
                            canEdit ? 'cursor-pointer' : 'cursor-default opacity-80'
                          } ${
                            p.courier_status === 'locked'
                              ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          }`}
                          title={canEdit ? 'Click to toggle courier tracking lock' : 'Courier tracking status'}
                        >
                          {p.courier_status === 'locked' ? (
                            <>
                              <Lock className="w-3 h-3 text-rose-600" />
                              <span>API Locked</span>
                            </>
                          ) : (
                            <>
                              <LockOpen className="w-3 h-3 text-emerald-600" />
                              <span>Ready for BD</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                          Local Courier
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(p)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                            title="Edit Product"
                          >
                            <Edit className="w-3.5 h-3.5 text-[#008080]" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id, p.title)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                            title="Delete Product"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!canEdit && !canDelete && (
                          <span className="text-[11px] text-slate-400 font-medium">View Only</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControl
          page={productsPagination.page}
          pageSize={productsPagination.pageSize}
          totalItems={filteredProducts.length}
          totalPages={productsPagination.totalPages}
          itemLabel="products"
          onPageChange={productsPagination.setPage}
          onPageSizeChange={productsPagination.setPageSize}
        />
      </div>

      {/* ================= ADD / EDIT PRODUCT MODAL ================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[#008080]/10 text-[#008080]">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 font-display">
                    {editingProductId ? 'Edit Product' : 'Add New Product'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Cascading vendor logic, AI SEO generator & logistics parameters
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body Scrollable */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
              <form id="productForm" onSubmit={handleSubmitProduct} className="space-y-6">
                {/* 1. Vendor Type Segment Selector */}
                <div>
                  <label className="block font-extrabold text-slate-800 mb-2">
                    Vendor Type (Selects Cascading Product Logic) <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2 p-1.5 bg-slate-100 rounded-2xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => handleVendorTypeChange('Retailer')}
                      className={`py-2.5 px-3 rounded-xl font-black transition-all text-xs flex items-center justify-center gap-2 cursor-pointer ${
                        vendorType === 'Retailer'
                          ? 'bg-white text-[#008080] shadow-xs border border-teal-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Store className="w-4 h-4" />
                      <span>Retailer</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleVendorTypeChange('Wholesaler')}
                      className={`py-2.5 px-3 rounded-xl font-black transition-all text-xs flex items-center justify-center gap-2 cursor-pointer ${
                        vendorType === 'Wholesaler'
                          ? 'bg-white text-amber-700 shadow-xs border border-amber-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <BarChart2 className="w-4 h-4" />
                      <span>Wholesaler</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleVendorTypeChange('Importer')}
                      className={`py-2.5 px-3 rounded-xl font-black transition-all text-xs flex items-center justify-center gap-2 cursor-pointer ${
                        vendorType === 'Importer'
                          ? 'bg-white text-indigo-700 shadow-xs border border-indigo-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Globe className="w-4 h-4" />
                      <span>Importer</span>
                    </button>
                  </div>
                </div>

                {/* 2. Cascading Seller Selection Dropdown */}
                <div>
                  <label className="block font-extrabold text-slate-800 mb-1.5">
                    Select Merchant / Seller Account <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={sellerId}
                    onChange={(e) => setSellerId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] bg-white font-bold text-slate-800"
                  >
                    {filteredSellers.length === 0 ? (
                      <option value="">No {vendorType} merchants registered yet (Uses Admin Direct Account)</option>
                    ) : (
                      filteredSellers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.store_name || s.name} ({s.shop_id || 'ID N/A'}) - {s.email}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {/* 3. Global Core Product Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Product Name */}
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-800 mb-1">
                      Product Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Genuine Handcrafted Leather Wallet"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] bg-white text-slate-900 font-bold"
                    />
                  </div>

                  {/* SKU */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Product SKU</label>
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="ARM-RTL-8821"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-mono text-slate-800"
                    />
                  </div>

                  {/* Category */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Category <span className="text-rose-500">*</span>
                    </label>
                    <CategorySelectDropdown
                      value={category}
                      onChange={(catName) => setCategory(catName)}
                      required
                    />
                  </div>

                  {/* Brand */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Brand Name</label>
                    <BrandSelectDropdown
                      value={brand}
                      onChange={(bName) => setBrand(bName)}
                      placeholder="Select brand with logo or enter custom..."
                    />
                  </div>

                  {/* Price */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {vendorType === 'Importer'
                        ? importConfig.packaging_type === 'per_carton'
                          ? 'Price per Carton (৳)'
                          : 'Price per Piece (৳)'
                        : 'Selling Price (৳)'}{' '}
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="1500"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-bold text-slate-900"
                    />
                  </div>

                  {/* Old Price */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Old Original Price (৳)</label>
                    <input
                      type="number"
                      value={oldPrice}
                      onChange={(e) => setOldPrice(e.target.value)}
                      placeholder="1800"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-medium text-slate-700"
                    />
                  </div>

                  {/* Stock Quantity */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {vendorType === 'Importer' && importConfig.packaging_type === 'per_carton'
                        ? 'Stock Quantity (Cartons)'
                        : 'Stock Quantity'}{' '}
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      value={stock}
                      onChange={(e) => setStock(e.target.value)}
                      placeholder="50"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-bold text-slate-800"
                    />
                  </div>

                  {/* Badge */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Product Badge Tag</label>
                    <select
                      value={badge}
                      onChange={(e) => setBadge(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-800"
                    >
                      <option value="">No Badge</option>
                      <option value="10% OFF">10% OFF</option>
                      <option value="20% OFF">20% OFF</option>
                      <option value="50% OFF">50% OFF</option>
                      <option value="NEW">NEW</option>
                      <option value="HOT">HOT</option>
                      <option value="BESTSELLER">BESTSELLER</option>
                    </select>
                  </div>
                </div>

                {/* 4. Vendor Specific Mandatory Parameters Section */}
                {vendorType === 'Importer' ? (
                  <div className="space-y-4">
                    <ImportShippingFieldsSection
                      value={importConfig}
                      onChange={setImportConfig}
                      legacyImportCost={Number(importCostBdt || 0)}
                      isEditMode={Boolean(editingProductId)}
                    />
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <label className="block font-bold text-slate-800 mb-1">Supplier Warehouse / District</label>
                      <input
                        type="text"
                        value={supplierLocation}
                        onChange={(e) => setSupplierLocation(e.target.value)}
                        placeholder="e.g. Dhaka Metro / Chittagong / Guangzhou"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-medium text-slate-800 bg-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                    <h4 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-2">
                      <Scale className="w-4 h-4 text-[#008080]" />
                      <span>{vendorType} Mandatory Fields & Logistics Parameters</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Weight (Mandatory for all) */}
                      <div>
                        <label className="block font-bold text-slate-800 mb-1">
                          Product Weight (kg) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          required
                          value={weightKg}
                          onChange={(e) => setWeightKg(e.target.value)}
                          placeholder="0.5"
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-bold text-slate-800 bg-white"
                        />
                      </div>

                      {/* Minimum Order Quantity (MOQ) - Mandatory for Wholesalers */}
                      {vendorType === 'Wholesaler' && (
                        <div>
                          <label className="block font-bold text-slate-800 mb-1">
                            Minimum Order Quantity (MOQ) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="number"
                            required
                            value={moq}
                            onChange={(e) => setMoq(e.target.value)}
                            placeholder="10"
                            className="w-full px-3.5 py-2 rounded-xl border border-amber-300 font-bold text-amber-900 bg-amber-50"
                          />
                        </div>
                      )}

                      {/* Supplier Location */}
                      <div>
                        <label className="block font-bold text-slate-800 mb-1">Supplier Warehouse / District</label>
                        <input
                          type="text"
                          value={supplierLocation}
                          onChange={(e) => setSupplierLocation(e.target.value)}
                          placeholder="e.g. Dhaka Metro / Chittagong / Guangzhou"
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-medium text-slate-800 bg-white"
                        />
                      </div>
                    </div>

                    {/* Dynamic Shipping Charge Formula Preview */}
                    <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-slate-800 text-[11px] leading-relaxed flex items-center gap-2">
                      <Truck className="w-4 h-4 text-[#008080] shrink-0" />
                      <div>
                        <span className="font-extrabold text-[#008080]">Dynamic Logistics Charge Formula:</span>
                        <span className="block text-slate-700">
                          Base Shipping (৳60) + ({weightKg}kg Weight × ৳20/kg) ={' '}
                          <strong className="text-slate-900 font-mono font-bold">Estimated Delivery Charge ৳{estimatedShippingFee}</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 5. Marketing Triggers */}
                <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200/80 space-y-3">
                  <h4 className="font-extrabold text-amber-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-amber-600" />
                    <span>Marketing Triggers & Special Offer Linking</span>
                  </h4>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    {/* Featured Product Checkbox */}
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isFeatured}
                        onChange={(e) => setIsFeatured(e.target.checked)}
                        className="w-4 h-4 rounded text-[#008080] focus:ring-[#008080]"
                      />
                      <span className="font-bold text-slate-900 text-xs">
                        Featured Product Listing (Display in Homepage Featured Products section)
                      </span>
                    </label>

                    {/* Special Offer Select with Thumbnail & Name */}
                    <div className="relative w-full sm:w-80">
                      <span className="font-bold text-slate-700 text-xs block mb-1">Special Offer Campaign:</span>
                      
                      {/* Dropdown Trigger Box */}
                      <button
                        type="button"
                        onClick={() => setIsOfferDropdownOpen(!isOfferDropdownOpen)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs font-bold text-slate-800 hover:border-amber-400 transition-all cursor-pointer shadow-2xs"
                      >
                        {specialOfferId ? (() => {
                          const matched = availableOffers.find((o) => o.id === specialOfferId);
                          return matched ? (
                            <div className="flex items-center gap-2 truncate">
                              {matched.bannerImage?.trim() && (
                                <img src={matched.bannerImage.trim()} alt={matched.campaignName} className="w-8 h-5 object-cover rounded shadow-2xs shrink-0" />
                              )}
                              <span className="truncate text-slate-900 font-extrabold">{matched.campaignName}</span>
                              <span className="text-[9px] px-1.5 py-0.2 rounded-full text-white shrink-0" style={{ backgroundColor: matched.badgeColor || '#0f766e' }}>{matched.badgeText}</span>
                            </div>
                          ) : (
                            <span className="text-slate-500">Selected Offer (ID: {specialOfferId})</span>
                          );
                        })() : (
                          <span className="text-slate-500 font-medium">-- No Special Offer (Standard) --</span>
                        )}
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
                      </button>

                      {/* Dropdown Options List */}
                      {isOfferDropdownOpen && (
                        <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-50 max-h-60 overflow-y-auto divide-y divide-slate-100 animate-in fade-in duration-150">
                          <button
                            type="button"
                            onClick={() => {
                              setSpecialOfferId('');
                              setIsOfferDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-slate-50 flex items-center gap-2 text-xs font-medium text-slate-600 transition-colors cursor-pointer"
                          >
                            <span className="w-8 h-5 rounded bg-slate-100 flex items-center justify-center text-[10px] text-slate-400 font-bold shrink-0">None</span>
                            <span>-- No Special Offer (Standard Product) --</span>
                          </button>

                          {availableOffers.map((offer) => (
                            <button
                              key={offer.id}
                              type="button"
                              onClick={() => {
                                setSpecialOfferId(offer.id);
                                setIsOfferDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 hover:bg-amber-50/70 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                                specialOfferId === offer.id ? 'bg-amber-50 font-bold text-amber-900' : 'text-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 truncate">
                                {offer.bannerImage?.trim() && (
                                  <img
                                    src={offer.bannerImage.trim()}
                                    alt={offer.campaignName}
                                    className="w-9 h-6 object-cover rounded shadow-2xs border border-slate-200 shrink-0"
                                  />
                                )}
                                <div className="truncate">
                                  <div className="font-extrabold text-slate-900 truncate">{offer.campaignName}</div>
                                  <div className="text-[10px] text-slate-500 truncate">{offer.description}</div>
                                </div>
                              </div>
                              <span
                                className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider text-white shadow-2xs shrink-0"
                                style={{ backgroundColor: offer.badgeColor || '#0f766e' }}
                              >
                                {offer.badgeText}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 6. Media & Image Upload (Up to 5 images) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-bold text-slate-800">
                        Product Images (Up to {MAX_PRODUCT_IMAGES})
                      </label>
                      <span className="text-[10px] font-extrabold text-[#008080]">
                        {imageUrls.length} / {MAX_PRODUCT_IMAGES}
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <label
                          className={`px-3.5 py-2 rounded-xl font-bold transition-colors inline-flex items-center gap-1.5 shrink-0 ${
                            imageUrls.length >= MAX_PRODUCT_IMAGES
                              ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                              : 'bg-[#008080]/10 hover:bg-[#008080]/20 text-[#008080] border border-[#008080]/30 cursor-pointer'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Browse Images</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={imageUrls.length >= MAX_PRODUCT_IMAGES}
                            onChange={handleImageFileChange}
                            className="hidden"
                          />
                        </label>
                        <input
                          type="text"
                          value={imageUrlInput}
                          disabled={imageUrls.length >= MAX_PRODUCT_IMAGES}
                          onChange={(e) => setImageUrlInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddAdminImageUrl();
                            }
                          }}
                          placeholder="or paste Image URL..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-800 disabled:bg-slate-100"
                        />
                        <button
                          type="button"
                          onClick={handleAddAdminImageUrl}
                          disabled={imageUrls.length >= MAX_PRODUCT_IMAGES}
                          className="px-3 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] disabled:bg-slate-300 text-white font-bold shrink-0 cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                      {imageUrls.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {imageUrls.map((url, idx) => (
                            <div
                              key={`${url}-${idx}`}
                              className={`relative group w-16 h-16 rounded-xl border overflow-hidden bg-slate-50 ${
                                idx === 0 ? 'border-[#008080] ring-2 ring-[#008080]/20' : 'border-slate-200'
                              }`}
                            >
                              <img src={url} alt={`Preview ${idx + 1}`} className="w-full h-full object-cover" />
                              {idx === 0 ? (
                                <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-[#008080] text-white text-[8px] font-black uppercase">
                                  Cover
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSetAdminPrimaryImage(idx)}
                                  className="absolute bottom-0.5 left-0.5 px-1 rounded bg-slate-900/75 text-white text-[8px] font-bold opacity-0 group-hover:opacity-100 cursor-pointer"
                                >
                                  Cover
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoveAdminImage(idx)}
                                className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 hover:bg-rose-600 text-white flex items-center justify-center text-[10px] cursor-pointer"
                                title="Remove image"
                              >
                                &times;
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1">Product Video URL (Optional)</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Video className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        value={videoUrl}
                        onChange={(e) => setVideoUrl(e.target.value)}
                        placeholder="https://youtube.com/watch?v=..."
                        className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-300 text-slate-800"
                      />
                    </div>
                  </div>
                </div>

                {/* 7. NATIVE AI META GENERATOR ENGINE (SEO & Content) */}
                <div className="p-5 rounded-2xl bg-teal-50/80 border-2 border-teal-200 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-teal-200 pb-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-[#008080] text-white">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-black text-slate-900 text-sm font-display">
                          Native AI Meta & 4-Step Description Generator
                        </h4>
                        <p className="text-[10px] text-slate-500">
                          Auto-generates structured 4-step English product description & 10+ SEO Meta keywords
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isGeneratingAi}
                      onClick={handleGenerateAiMeta}
                      className="px-4 py-2 bg-[#008080] hover:bg-[#006666] text-white font-extrabold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className={`w-4 h-4 ${isGeneratingAi ? 'animate-spin' : ''}`} />
                      <span>{isGeneratingAi ? 'Generating Meta...' : 'Generate Meta with AI'}</span>
                    </button>
                  </div>

                  {aiMemoryToken && (
                    <div className="text-[10px] font-mono text-teal-800 bg-teal-100/80 px-2.5 py-1 rounded-md inline-block">
                      Memory Seed Token: {aiMemoryToken}
                    </div>
                  )}

                  {/* Structured Description (4 Steps) */}
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      4-Step Structured Product Description
                    </label>
                    <textarea
                      rows={6}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="1. Introduction & Product Overview&#10;2. Key Features & Specifications&#10;3. Why Choose This Product&#10;4. Why Buy From AR Market BD"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-teal-300 focus:outline-none focus:border-[#008080] bg-white font-medium text-slate-800 leading-relaxed resize-y"
                    />
                  </div>

                  {/* Meta Title */}
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">SEO Meta Title</label>
                    <input
                      type="text"
                      value={metaTitle}
                      onChange={(e) => setMetaTitle(e.target.value)}
                      placeholder="Catchy SEO title under 60 characters..."
                      className="w-full px-3.5 py-2 rounded-xl border border-teal-300 bg-white font-semibold text-slate-900"
                    />
                  </div>

                  {/* Meta Keywords */}
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      SEO Meta Keywords (At least 10 comma-separated tags)
                    </label>
                    <input
                      type="text"
                      value={metaKeywords}
                      onChange={(e) => setMetaKeywords(e.target.value)}
                      placeholder="leather wallet, mens wallet, BD price, AR Market, wholesale wallet..."
                      className="w-full px-3.5 py-2 rounded-xl border border-teal-300 bg-white font-mono text-slate-800"
                    />
                  </div>

                  {/* Meta Description */}
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">SEO Meta Description</label>
                    <textarea
                      rows={2}
                      value={metaDescription}
                      onChange={(e) => setMetaDescription(e.target.value)}
                      placeholder="Engaging meta description snippet for Google Search..."
                      className="w-full px-3.5 py-2 rounded-xl border border-teal-300 bg-white font-medium text-slate-800"
                    />
                  </div>
                </div>
              </form>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-5 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="productForm"
                disabled={isSaving}
                className="px-6 py-2.5 bg-[#008080] hover:bg-[#006666] text-white font-extrabold rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSaving ? 'Saving Product...' : editingProductId ? 'Update Product' : 'Publish Product'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

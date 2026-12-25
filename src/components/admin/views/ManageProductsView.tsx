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
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { cn } from '../../../lib/utils';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Checkbox } from '../../ui/checkbox';
import { Textarea } from '../../ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';
import { confirmAction } from '../../ConfirmDialog';
import { Card } from '../../ui/card';
import { Badge } from '../../ui/badge';
import { readableTextOn } from '../../../utils/readableText';
import { Label } from '../../ui/label';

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
    if (!(await confirmAction({ title: `Delete "${title}"?`, action: 'Delete', destructive: true }))) return;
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 className="text-xl font-bold text-foreground font-display flex items-center gap-2">
            <Package className="w-6 h-6 text-primary" />
            <span>Manage Products</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Create, edit, and configure vendor-based cascading products with Native AI SEO Generator & Courier API tracking.
          </p>
        </div>

        {/* Primary Action Button */}
        {canCreate && (
          <Button
            type="button"
            onClick={handleOpenAddModal}
            size="lg"
          >
            <Plus data-icon="inline-start" />
            <span>Add New Product</span>
          </Button>
        )}
      </div>

      {/* Search & Category / Vendor Filters Bar */}
      <Card className="p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 overflow-visible">
        {/* Search Bar */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Product Name, SKU, or Brand..."
            className="pl-10"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-muted text-xs font-medium shrink-0">
            <Filter className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">Vendor:</span>
            <NativeSelect aria-label="All Vendors"
              value={vendorFilter}
              onChange={(e) => setVendorFilter(e.target.value)}
              size="sm"
            >
              <NativeSelectOption value="all">All Vendors</NativeSelectOption>
              <NativeSelectOption value="retailer">Retailer</NativeSelectOption>
              <NativeSelectOption value="wholesaler">Wholesaler</NativeSelectOption>
              <NativeSelectOption value="importer">Importer</NativeSelectOption>
            </NativeSelect>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-muted text-xs font-medium shrink-0">
            <span className="text-muted-foreground">Category:</span>
            <NativeSelect aria-label="All Categories"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              size="sm"
            >
              <NativeSelectOption value="all">All Categories</NativeSelectOption>
              {availableCategories.map((cName) => (
                <NativeSelectOption key={cName} value={cName.toLowerCase()}>
                  {cName}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        </div>
      </Card>

      {/* Products Table */}
      <Card className="block overflow-hidden gap-0 py-0">
        <div className="overflow-x-auto">
          <Table className="min-w-[850px]">
            <TableHeader>
              <TableRow>
                <TableHead>Product Details</TableHead>
                <TableHead>Vendor Type</TableHead>
                <TableHead>Price & Old Price</TableHead>
                <TableHead>Stock / MOQ</TableHead>
                <TableHead>Marketing</TableHead>
                <TableHead>Courier API</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                    Loading products...
                  </TableCell>
                </TableRow>
              ) : filteredProducts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                    No products found matching your filter criteria.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedProducts.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl border border-border bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                          {(p.image_url?.trim() || p.image_urls?.[0]?.trim()) ? (
                            <img src={(p.image_url || p.image_urls?.[0] || '').trim()} alt={p.title} className="w-full h-full object-cover" />
                          ) : (
                            <Package className="w-6 h-6 text-muted-foreground" />
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-foreground leading-snug line-clamp-1">{p.title}</p>
                          <div className="flex items-center gap-2 mt-0.5 text-2xs text-muted-foreground font-mono">
                            <span>SKU: {p.sku || 'N/A'}</span>
                            <span>•</span>
                            <span className="text-primary font-semibold">{p.category}</span>
                            {p.brand && (
                              <>
                                <span>•</span>
                                <span>{p.brand}</span>
                              </>
                            )}
                            {(p.image_urls?.length || 0) > 1 && (
                              <>
                                <span>•</span>
                                <span className="text-muted-foreground font-bold">{p.image_urls!.length} photos</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-normal">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-2xs font-bold uppercase tracking-wider ${
                          p.vendor_type === 'Wholesaler'
                            ? 'bg-warning/14 text-warning border border-warning/30'
                            : p.vendor_type === 'Importer'
                            ? 'bg-info/14 text-info border border-info/30'
                            : 'bg-primary/14 text-primary border border-primary/30'
                        }`}
                      >
                        {p.vendor_type || 'Retailer'}
                      </span>
                    </TableCell>

                    <TableCell className="whitespace-normal">
                      <div className="font-bold text-foreground">৳{p.price.toLocaleString()}</div>
                      {p.old_price && (
                        <div className="text-2xs text-muted-foreground line-through">
                          ৳{p.old_price.toLocaleString()}
                        </div>
                      )}
                    </TableCell>

                    <TableCell className="whitespace-normal">
                      <div>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-lg text-2xs font-bold tabular-nums border ${
                            Number(p.stock || 0) <= 0 || p.status === 'out_of_stock'
                              ? 'bg-destructive/8 text-destructive border-destructive/30'
                              : Number(p.stock || 0) <= 10
                              ? 'bg-warning/8 text-warning border-warning/30'
                              : 'bg-success/8 text-success border-success/30'
                          }`}
                        >
                          {Number(p.stock || 0) <= 0 || p.status === 'out_of_stock'
                            ? '0 units · Out of Stock'
                            : Number(p.stock || 0) <= 10
                            ? `${p.stock} units · Low Stock`
                            : `${p.stock} units`}
                        </span>
                        {p.moq && p.moq > 1 && (
                          <span className="block text-2xs text-warning font-bold mt-0.5">
                            MOQ: {p.moq} pcs
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {canEdit ? (
                          <Button
                            type="button"
                            onClick={() => handleToggleFeaturedProduct(p)}
                            disabled={togglingFeaturedId === p.id}
                            aria-pressed={Boolean(p.is_featured)}
                            aria-label={`Toggle Featured Product Listing for ${p.title}`}
                            title="Toggle Featured Product Listing (Homepage Featured Products)"
                            variant={p.is_featured ? 'default' : 'outline'} size="xs"
                          >
                            <Star data-icon="inline-start" className={cn(p.is_featured ? 'fill-white' : '')} />
                            <span>{p.is_featured ? 'Featured ON' : 'Set Featured'}</span>
                          </Button>
                        ) : p.is_featured ? (
                          <Badge variant="warning" >
                            <Star className="w-2.5 h-2.5 fill-warning-foreground" />
                            <span>Featured</span>
                          </Badge>
                        ) : (
                          <span className="text-2xs text-muted-foreground">Standard</span>
                        )}
                        {p.badge && (
                          <Badge variant="destructive" >
                            {p.badge}
                          </Badge>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-normal">
                      {p.vendor_type === 'Importer' ? (
                        <Button variant="plain" size="plain"
                          type="button"
                          onClick={() => canEdit && handleToggleCourierStatus(p)}
                          disabled={!canEdit}
                          className={`px-2.5 py-1 rounded-xl text-2xs font-bold border transition-colors flex items-center gap-1 ${
                            canEdit ? 'cursor-pointer' : 'cursor-default opacity-80'
                          } ${
                            p.courier_status === 'locked'
                              ? 'bg-destructive/8 text-destructive border-destructive/30 hover:bg-destructive/14'
                              : 'bg-success/8 text-success border-success/30 hover:bg-success/14'
                          }`}
                          title={canEdit ? 'Click to toggle courier tracking lock' : 'Courier tracking status'}
                        >
                          {p.courier_status === 'locked' ? (
                            <>
                              <Lock className="w-3 h-3 text-destructive" />
                              <span>API Locked</span>
                            </>
                          ) : (
                            <>
                              <LockOpen className="w-3 h-3 text-success" />
                              <span>Ready for BD</span>
                            </>
                          )}
                        </Button>
                      ) : (
                        <Badge variant="secondary" >
                          Local Courier
                        </Badge>
                      )}
                    </TableCell>

                    <TableCell className="text-right whitespace-normal">
                      <div className="flex items-center justify-end gap-1.5">
                        {canEdit && (
                          <Button
                            type="button"
                            onClick={() => handleOpenEditModal(p)}
                            variant="secondary" size="icon-sm" aria-label="Edit Product"
                            title="Edit Product"
                          >
                            <Edit />
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id, p.title)}
                            variant="destructive" size="icon-sm" aria-label="Delete Product"
                            title="Delete Product"
                          >
                            <Trash2 />
                          </Button>
                        )}
                        {!canEdit && !canDelete && (
                          <span className="text-2xs text-muted-foreground font-medium">View Only</span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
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
      </Card>

      {/* ================= ADD / EDIT PRODUCT MODAL ================= */}
      {isModalOpen && (
        <Dialog open onOpenChange={(open) => !open && setIsModalOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="p-0 sm:max-w-4xl max-h-[90vh] flex flex-col overflow-hidden gap-0"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-muted shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-primary/10 text-primary">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-foreground font-display">
                    {editingProductId ? 'Edit Product' : 'Add New Product'}
                  </DialogTitle>
                  <p className="text-2xs text-muted-foreground">
                    Cascading vendor logic, AI SEO generator & logistics parameters
                  </p>
                </div>
              </div>
              <Button aria-label="Close"
                type="button"
                onClick={() => setIsModalOpen(false)}
                variant="ghost" size="icon"
              >
                <X />
              </Button>
            </div>

            {/* Modal Body Scrollable */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
              <form id="productForm" onSubmit={handleSubmitProduct} className="space-y-6">
                {/* 1. Vendor Type Segment Selector */}
                <div>
                  <label className="block font-bold text-foreground mb-2">
                    Vendor Type (Selects Cascading Product Logic) <span className="text-destructive">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2 p-1.5 bg-muted rounded-2xl border border-border">
                    <Button
                      type="button"
                      onClick={() => handleVendorTypeChange('Retailer')}
                      variant={vendorType === 'Retailer' ? 'outline' : 'ghost'} size="lg"
                    >
                      <Store data-icon="inline-start" />
                      <span>Retailer</span>
                    </Button>

                    <Button
                      type="button"
                      onClick={() => handleVendorTypeChange('Wholesaler')}
                      variant={vendorType === 'Wholesaler' ? 'outline' : 'ghost'} size="lg"
                    >
                      <BarChart2 data-icon="inline-start" />
                      <span>Wholesaler</span>
                    </Button>

                    <Button
                      type="button"
                      onClick={() => handleVendorTypeChange('Importer')}
                      variant={vendorType === 'Importer' ? 'outline' : 'ghost'} size="lg"
                    >
                      <Globe data-icon="inline-start" />
                      <span>Importer</span>
                    </Button>
                  </div>
                </div>

                {/* 2. Cascading Seller Selection Dropdown */}
                <div>
                  <Label htmlFor="manage-products-select-merchant-seller-account" className="block font-bold text-foreground mb-1.5">
                    Select Merchant / Seller Account <span className="text-destructive">*</span>
                  </Label>
                  <NativeSelect id="manage-products-select-merchant-seller-account"
                    value={sellerId}
                    onChange={(e) => setSellerId(e.target.value)}
                    className="w-full"
                  >
                    {filteredSellers.length === 0 ? (
                      <NativeSelectOption value="">No {vendorType} merchants registered yet (Uses Admin Direct Account)</NativeSelectOption>
                    ) : (
                      filteredSellers.map((s) => (
                        <NativeSelectOption key={s.id} value={s.id}>
                          {s.store_name || s.name} ({s.shop_id || 'ID N/A'}) - {s.email}
                        </NativeSelectOption>
                      ))
                    )}
                  </NativeSelect>
                </div>

                {/* 3. Global Core Product Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Product Name */}
                  <div className="sm:col-span-2">
                    <Label htmlFor="manage-products-product-name" className="block font-bold text-foreground mb-1">
                      Product Name <span className="text-destructive">*</span>
                    </Label>
                    <Input id="manage-products-product-name"
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Genuine Handcrafted Leather Wallet"
                    />
                  </div>

                  {/* SKU */}
                  <div>
                    <Label htmlFor="manage-products-product-sku" className="block font-bold text-foreground mb-1">Product SKU</Label>
                    <Input id="manage-products-product-sku"
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="ARM-RTL-8821"
                      className="font-mono"
                    />
                  </div>

                  {/* Category */}
                  <div>
                    <label className="block font-bold text-foreground mb-1">
                      Category <span className="text-destructive">*</span>
                    </label>
                    <CategorySelectDropdown
                      value={category}
                      onChange={(catName) => setCategory(catName)}
                      required
                    />
                  </div>

                  {/* Brand */}
                  <div>
                    <label className="block font-bold text-foreground mb-1">Brand Name</label>
                    <BrandSelectDropdown
                      value={brand}
                      onChange={(bName) => setBrand(bName)}
                      placeholder="Select brand with logo or enter custom..."
                    />
                  </div>

                  {/* Price */}
                  <div>
                    <Label htmlFor="manage-products-field" className="block font-bold text-foreground mb-1">
                      {vendorType === 'Importer'
                        ? importConfig.packaging_type === 'per_carton'
                          ? 'Price per Carton (৳)'
                          : 'Price per Piece (৳)'
                        : 'Selling Price (৳)'}{' '}
                      <span className="text-destructive">*</span>
                    </Label>
                    <Input id="manage-products-field"
                      type="number"
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="1500"
                    />
                  </div>

                  {/* Old Price */}
                  <div>
                    <Label htmlFor="manage-products-old-original-price" className="block font-bold text-foreground mb-1">Old Original Price (৳)</Label>
                    <Input id="manage-products-old-original-price"
                      type="number"
                      value={oldPrice}
                      onChange={(e) => setOldPrice(e.target.value)}
                      placeholder="1800"
                    />
                  </div>

                  {/* Stock Quantity */}
                  <div>
                    <Label htmlFor="manage-products-field-2" className="block font-bold text-foreground mb-1">
                      {vendorType === 'Importer' && importConfig.packaging_type === 'per_carton'
                        ? 'Stock Quantity (Cartons)'
                        : 'Stock Quantity'}{' '}
                      <span className="text-destructive">*</span>
                    </Label>
                    <Input id="manage-products-field-2"
                      type="number"
                      required
                      value={stock}
                      onChange={(e) => setStock(e.target.value)}
                      placeholder="50"
                    />
                  </div>

                  {/* Badge */}
                  <div>
                    <Label htmlFor="manage-products-product-badge-tag" className="block font-bold text-foreground mb-1">Product Badge Tag</Label>
                    <NativeSelect id="manage-products-product-badge-tag"
                      value={badge}
                      onChange={(e) => setBadge(e.target.value)}
                      className="w-full"
                    >
                      <NativeSelectOption value="">No Badge</NativeSelectOption>
                      <NativeSelectOption value="10% OFF">10% OFF</NativeSelectOption>
                      <NativeSelectOption value="20% OFF">20% OFF</NativeSelectOption>
                      <NativeSelectOption value="50% OFF">50% OFF</NativeSelectOption>
                      <NativeSelectOption value="NEW">NEW</NativeSelectOption>
                      <NativeSelectOption value="HOT">HOT</NativeSelectOption>
                      <NativeSelectOption value="BESTSELLER">BESTSELLER</NativeSelectOption>
                    </NativeSelect>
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
                    <div className="p-4 rounded-2xl bg-muted border border-border">
                      <Label htmlFor="manage-products-supplier-warehouse-district" className="block font-bold text-foreground mb-1">Supplier Warehouse / District</Label>
                      <Input id="manage-products-supplier-warehouse-district"
                        type="text"
                        value={supplierLocation}
                        onChange={(e) => setSupplierLocation(e.target.value)}
                        placeholder="e.g. Dhaka Metro / Chittagong / Guangzhou"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-muted border border-border space-y-4">
                    <h4 className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                      <Scale className="w-4 h-4 text-primary" />
                      <span>{vendorType} Mandatory Fields & Logistics Parameters</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Weight (Mandatory for all) */}
                      <div>
                        <Label htmlFor="manage-products-product-weight-kg" className="block font-bold text-foreground mb-1">
                          Product Weight (kg) <span className="text-destructive">*</span>
                        </Label>
                        <Input id="manage-products-product-weight-kg"
                          type="number"
                          step="0.1"
                          required
                          value={weightKg}
                          onChange={(e) => setWeightKg(e.target.value)}
                          placeholder="0.5"
                        />
                      </div>

                      {/* Minimum Order Quantity (MOQ) - Mandatory for Wholesalers */}
                      {vendorType === 'Wholesaler' && (
                        <div>
                          <Label htmlFor="manage-products-minimum-order-quantity-moq" className="block font-bold text-foreground mb-1">
                            Minimum Order Quantity (MOQ) <span className="text-destructive">*</span>
                          </Label>
                          <Input id="manage-products-minimum-order-quantity-moq"
                            type="number"
                            required
                            value={moq}
                            onChange={(e) => setMoq(e.target.value)}
                            placeholder="10"
                          />
                        </div>
                      )}

                      {/* Supplier Location */}
                      <div>
                        <Label htmlFor="manage-products-supplier-warehouse-district-2" className="block font-bold text-foreground mb-1">Supplier Warehouse / District</Label>
                        <Input id="manage-products-supplier-warehouse-district-2"
                          type="text"
                          value={supplierLocation}
                          onChange={(e) => setSupplierLocation(e.target.value)}
                          placeholder="e.g. Dhaka Metro / Chittagong / Guangzhou"
                        />
                      </div>
                    </div>

                    {/* Dynamic Shipping Charge Formula Preview */}
                    <div className="p-3 rounded-xl bg-primary/8 border border-primary/30 text-foreground text-2xs leading-relaxed flex items-center gap-2">
                      <Truck className="w-4 h-4 text-primary shrink-0" />
                      <div>
                        <span className="font-bold text-primary">Dynamic Logistics Charge Formula:</span>
                        <span className="block text-foreground">
                          Base Shipping (৳60) + ({weightKg}kg Weight × ৳20/kg) ={' '}
                          <strong className="text-foreground font-mono font-bold">Estimated Delivery Charge ৳{estimatedShippingFee}</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 5. Marketing Triggers */}
                <div className="p-4 rounded-2xl bg-warning/6 border border-warning/30 space-y-3">
                  <h4 className="font-bold text-warning text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-warning" />
                    <span>Marketing Triggers & Special Offer Linking</span>
                  </h4>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    {/* Featured Product Checkbox */}
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <Checkbox
                        checked={isFeatured}
                        onCheckedChange={(checked) => setIsFeatured(checked === true)}
                      />
                      <span className="font-bold text-foreground text-xs">
                        Featured Product Listing (Display in Homepage Featured Products section)
                      </span>
                    </label>

                    {/* Special Offer Select with Thumbnail & Name */}
                    <div className="relative w-full sm:w-80">
                      <span className="font-bold text-foreground text-xs block mb-1">Special Offer Campaign:</span>
                      
                      {/* Dropdown Trigger Box */}
                      <Button variant="plain" size="plain"
                        type="button"
                        onClick={() => setIsOfferDropdownOpen(!isOfferDropdownOpen)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-warning/30 bg-card text-xs font-bold text-foreground hover:border-warning/30 transition-all cursor-pointer shadow-2xs"
                      >
                        {specialOfferId ? (() => {
                          const matched = availableOffers.find((o) => o.id === specialOfferId);
                          return matched ? (
                            <div className="flex items-center gap-2 truncate">
                              {matched.bannerImage?.trim() && (
                                <img src={matched.bannerImage.trim()} alt={matched.campaignName} className="w-8 h-5 object-cover rounded shadow-2xs shrink-0" />
                              )}
                              <span className="truncate text-foreground font-bold">{matched.campaignName}</span>
                              <span className="text-2xs px-1.5 py-0.2 rounded-full text-white shrink-0" style={{ backgroundColor: matched.badgeColor || '#0f766e', color: readableTextOn(matched.badgeColor || '#0f766e') }}>{matched.badgeText}</span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Selected Offer (ID: {specialOfferId})</span>
                          );
                        })() : (
                          <span className="text-muted-foreground font-medium">-- No Special Offer (Standard) --</span>
                        )}
                        <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 ml-2" />
                      </Button>

                      {/* Dropdown Options List */}
                      {isOfferDropdownOpen && (
                        <div className="absolute left-0 right-0 top-full mt-1 bg-card border border-border rounded-xl shadow-xl z-50 max-h-60 overflow-y-auto divide-y divide-border animate-in fade-in duration-150">
                          <Button
                            type="button"
                            onClick={() => {
                              setSpecialOfferId('');
                              setIsOfferDropdownOpen(false);
                            }}
                            variant="ghost" size="lg" className="w-full justify-start"
                          >
                            <span className="w-8 h-5 rounded bg-muted flex items-center justify-center text-2xs text-muted-foreground font-bold shrink-0">None</span>
                            <span>-- No Special Offer (Standard Product) --</span>
                          </Button>

                          {availableOffers.map((offer) => (
                            <Button variant="plain" size="plain"
                              key={offer.id}
                              type="button"
                              onClick={() => {
                                setSpecialOfferId(offer.id);
                                setIsOfferDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 hover:bg-warning/6 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                                specialOfferId === offer.id ? 'bg-warning/8 font-bold text-warning' : 'text-foreground'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 truncate">
                                {offer.bannerImage?.trim() && (
                                  <img
                                    src={offer.bannerImage.trim()}
                                    alt={offer.campaignName}
                                    className="w-9 h-6 object-cover rounded shadow-2xs border border-border shrink-0"
                                  />
                                )}
                                <div className="truncate">
                                  <div className="font-bold text-foreground truncate">{offer.campaignName}</div>
                                  <div className="text-2xs text-muted-foreground truncate">{offer.description}</div>
                                </div>
                              </div>
                              <span
                                className="px-2 py-0.5 rounded-full text-2xs font-bold uppercase tracking-wider text-white shadow-2xs shrink-0"
                                style={{ backgroundColor: offer.badgeColor || '#0f766e', color: readableTextOn(offer.badgeColor || '#0f766e') }}
                              >
                                {offer.badgeText}
                              </span>
                            </Button>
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
                      <label className="block font-bold text-foreground">
                        Product Images (Up to {MAX_PRODUCT_IMAGES})
                      </label>
                      <span className="text-2xs font-bold text-primary">
                        {imageUrls.length} / {MAX_PRODUCT_IMAGES}
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <label
                          className={`px-3.5 py-2 rounded-xl font-bold transition-colors inline-flex items-center gap-1.5 shrink-0 ${
                            imageUrls.length >= MAX_PRODUCT_IMAGES
                              ? 'bg-muted text-muted-foreground border border-border cursor-not-allowed'
                              : 'bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 cursor-pointer'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Browse Images</span>
                          <Input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={imageUrls.length >= MAX_PRODUCT_IMAGES}
                            onChange={handleImageFileChange}
                            className="hidden"
                          />
                        </label>
                        <Input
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
                        />
                        <Button
                          type="button"
                          onClick={handleAddAdminImageUrl}
                          disabled={imageUrls.length >= MAX_PRODUCT_IMAGES}
                        >
                          Add
                        </Button>
                      </div>
                      {imageUrls.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {imageUrls.map((url, idx) => (
                            <div
                              key={`${url}-${idx}`}
                              className={`relative group w-16 h-16 rounded-xl border overflow-hidden bg-muted ${
                                idx === 0 ? 'border-primary ring-2 ring-ring/20' : 'border-border'
                              }`}
                            >
                              <img src={url} alt={`Preview ${idx + 1}`} className="w-full h-full object-cover" />
                              {idx === 0 ? (
                                <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-primary text-primary-foreground text-2xs font-bold uppercase">
                                  Cover
                                </span>
                              ) : (
                                <Button
                                  type="button"
                                  onClick={() => handleSetAdminPrimaryImage(idx)}
                                  variant="ghost" size="sm" className="absolute bottom-0.5 left-0.5 opacity-0 group-hover:opacity-100"
                                >
                                  Cover
                                </Button>
                              )}
                              <Button
                                type="button"
                                onClick={() => handleRemoveAdminImage(idx)}
                                variant="ghost" size="xs" className="absolute top-0.5 right-0.5 w-4"
                                title="Remove image"
                              >
                                &times;
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-foreground mb-1">Product Video URL (Optional)</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-muted-foreground">
                        <Video className="w-4 h-4" />
                      </div>
                      <Input
                        type="text"
                        value={videoUrl}
                        onChange={(e) => setVideoUrl(e.target.value)}
                        placeholder="https://youtube.com/watch?v=..."
                        className="pl-9"
                      />
                    </div>
                  </div>
                </div>

                {/* 7. NATIVE AI META GENERATOR ENGINE (SEO & Content) */}
                <div className="p-5 rounded-2xl bg-primary/6 border-2 border-primary/30 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-primary/30 pb-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-primary text-primary-foreground">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-foreground text-sm font-display">
                          Native AI Meta & 4-Step Description Generator
                        </h4>
                        <p className="text-2xs text-muted-foreground">
                          Auto-generates structured 4-step English product description & 10+ SEO Meta keywords
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      disabled={isGeneratingAi}
                      onClick={handleGenerateAiMeta}
                    >
                      <Sparkles data-icon="inline-start" className={cn(isGeneratingAi ? 'animate-spin' : '')} />
                      <span>{isGeneratingAi ? 'Generating Meta...' : 'Generate Meta with AI'}</span>
                    </Button>
                  </div>

                  {aiMemoryToken && (
                    <div className="text-2xs font-mono text-primary bg-primary/11 px-2.5 py-1 rounded-md inline-block">
                      Memory Seed Token: {aiMemoryToken}
                    </div>
                  )}

                  {/* Structured Description (4 Steps) */}
                  <div>
                    <Label htmlFor="manage-products-4-step-structured-product" className="block font-bold text-foreground mb-1">
                      4-Step Structured Product Description
                    </Label>
                    <Textarea id="manage-products-4-step-structured-product"
                      rows={6}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="1. Introduction & Product Overview&#10;2. Key Features & Specifications&#10;3. Why Choose This Product&#10;4. Why Buy From AR Market BD"
                    />
                  </div>

                  {/* Meta Title */}
                  <div>
                    <label className="block font-bold text-foreground mb-1">SEO Meta Title</label>
                    <Input
                      type="text"
                      value={metaTitle}
                      onChange={(e) => setMetaTitle(e.target.value)}
                      placeholder="Catchy SEO title under 60 characters..."
                    />
                  </div>

                  {/* Meta Keywords */}
                  <div>
                    <label className="block font-bold text-foreground mb-1">
                      SEO Meta Keywords (At least 10 comma-separated tags)
                    </label>
                    <Input
                      type="text"
                      value={metaKeywords}
                      onChange={(e) => setMetaKeywords(e.target.value)}
                      placeholder="leather wallet, mens wallet, BD price, AR Market, wholesale wallet..."
                      className="font-mono"
                    />
                  </div>

                  {/* Meta Description */}
                  <div>
                    <label className="block font-bold text-foreground mb-1">SEO Meta Description</label>
                    <Textarea
                      rows={2}
                      value={metaDescription}
                      onChange={(e) => setMetaDescription(e.target.value)}
                      placeholder="Engaging meta description snippet for Google Search..."
                    />
                  </div>
                </div>
              </form>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-border bg-muted flex items-center justify-end gap-3 shrink-0">
              <Button
                type="button"
                onClick={() => setIsModalOpen(false)}
                variant="secondary" size="lg"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="productForm"
                disabled={isSaving}
                size="lg"
              >
                {isSaving ? 'Saving Product...' : editingProductId ? 'Update Product' : 'Publish Product'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

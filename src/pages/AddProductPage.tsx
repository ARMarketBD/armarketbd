import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Sparkles,
  Upload,
  Video,
  MapPin,
  Tag,
  Boxes,
  CheckCircle2,
  Image as ImageIcon,
  TrendingUp,
  Info,
  ChevronDown,
  X,
  SlidersHorizontal,
  Plus,
  Palette,
  Ruler,
} from 'lucide-react';
import { categoryService } from '../services/categoryService';
import { brandService } from '../services/brandService';
import { specialOfferService } from '../services/specialOfferService';
import { uploadOptimizedImage, isSupportedImageFile } from '../services/imageUploadService';
import { useAuth } from '../context/AuthContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { ProductColorOption } from '../types/marketplace';
import {
  PRESET_PRODUCT_COLORS,
  PRESET_PRODUCT_SIZES,
  normalizeHexColor,
  resolveProductAttributes,
} from '../utils/productAttributes';
import {
  ImportShippingFieldsSection,
  ImportShippingFormState,
  createDefaultImportShippingState,
  buildImportShippingPayload,
} from '../components/ImportShippingFieldsSection';
import { validateImporterProductConfig } from '../utils/importShipping';
import { LOW_STOCK_THRESHOLD } from '../utils/inventory';
import {
  MAX_PRODUCT_IMAGES,
  extractProductImageList,
  isValidProductImageUrl,
} from '../utils/productMedia';

export interface AddProductPageProps {
  onBackToDashboard: () => void;
  onShowToast: (msg: string) => void;
  editProduct?: any | null;
  onProductUpdated?: (updatedProduct: any) => void;
  isModal?: boolean;
  focusStock?: boolean;
}

export const AddProductPage: React.FC<AddProductPageProps> = ({
  onBackToDashboard,
  onShowToast,
  editProduct,
  onProductUpdated,
  isModal = false,
  focusStock = false,
}) => {
  const { user } = useAuth();
  const isEditMode = Boolean(editProduct);
  const isWholesaler = String(user?.business_type || '').toLowerCase().includes('wholesal');
  const isImporter =
    String(user?.business_type || '').toLowerCase().includes('import') ||
    String(editProduct?.vendor_type || '').toLowerCase() === 'importer';

  // Importer Specific States
  const [importConfig, setImportConfig] = useState<ImportShippingFormState>(() =>
    createDefaultImportShippingState(editProduct)
  );

  // 1. Core Data Lists
  const categories = categoryService.getCategories().filter(c => c.is_active);
  const brands = brandService.getBrands().filter(b => b.is_active !== false);
  const specialOffers = specialOfferService.getOffers().filter(o => o.status === 'active');

  // 2. Custom Dropdown State Controls
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [isBrandOpen, setIsBrandOpen] = useState(false);
  const [isCampaignOpen, setIsCampaignOpen] = useState(false);

  // 3. Form States
  const [productName, setProductName] = useState(editProduct?.title || '');
  const [sku, setSku] = useState(editProduct?.sku || '');
  
  // Custom objects or values for custom dropdown selectors
  const [selectedCategory, setSelectedCategory] = useState(
    editProduct?.category || categories[0]?.name || 'General'
  );
  const [selectedBrand, setSelectedBrand] = useState(editProduct?.brand || brands[0]?.name || '');
  const [selectedOfferId, setSelectedOfferId] = useState(editProduct?.special_offer_id || '');

  const [price, setPrice] = useState(
    editProduct?.price !== undefined ? String(editProduct.price) : ''
  );
  const [oldPrice, setOldPrice] = useState(
    editProduct?.old_price !== undefined ? String(editProduct.old_price) : ''
  );
  const [stock, setStock] = useState(
    editProduct?.stock !== undefined ? String(editProduct.stock) : '50'
  );
  
  // Hybrid Product Badge State
  const [badge, setBadge] = useState(editProduct?.badge || (isWholesaler ? 'BULK' : ''));
  
  const [weight, setWeight] = useState(
    editProduct?.weight_kg !== undefined ? String(editProduct.weight_kg) : '0.5'
  );
  const [moq, setMoq] = useState(
    editProduct?.moq !== undefined ? String(editProduct.moq) : (isWholesaler ? '10' : '1')
  );
  const [supplierLocation, setSupplierLocation] = useState(
    editProduct?.supplier_location || 'Dhaka, Bangladesh'
  );
  const [videoUrl, setVideoUrl] = useState(editProduct?.video_url || '');
  const [imageUrls, setImageUrls] = useState<string[]>(() => extractProductImageList(editProduct));
  const [imageUrlInput, setImageUrlInput] = useState('');

  // 4. AI Meta Generator States
  const [aiDescription, setAiDescription] = useState(editProduct?.description || '');
  const [metaTitle, setMetaTitle] = useState(editProduct?.meta_title || '');
  const [metaKeywords, setMetaKeywords] = useState(editProduct?.meta_keywords || '');
  const [metaDescription, setMetaDescription] = useState(editProduct?.meta_description || '');
  const [isAiGenerating, setIsAiGenerating] = useState(false);

  // Attribute (Color & Size) States
  const initialAttrs = resolveProductAttributes(editProduct);
  const [attributesEnabled, setAttributesEnabled] = useState<boolean>(initialAttrs.attributesEnabled);
  const [selectedColors, setSelectedColors] = useState<ProductColorOption[]>(initialAttrs.colors);
  const [selectedSizes, setSelectedSizes] = useState<string[]>(initialAttrs.sizes);
  const [customColorName, setCustomColorName] = useState('');
  const [customColorHex, setCustomColorHex] = useState('#008080');
  const [customSizeInput, setCustomSizeInput] = useState('');
  
  // Sync if editProduct changes
  useEffect(() => {
    if (editProduct) {
      setProductName(editProduct.title || '');
      setSku(editProduct.sku || '');
      setSelectedCategory(editProduct.category || categories[0]?.name || 'General');
      setSelectedBrand(editProduct.brand || brands[0]?.name || '');
      setSelectedOfferId(editProduct.special_offer_id || '');
      setPrice(editProduct.price !== undefined ? String(editProduct.price) : '');
      setOldPrice(editProduct.old_price !== undefined ? String(editProduct.old_price) : '');
      setStock(editProduct.stock !== undefined ? String(editProduct.stock) : '50');
      setBadge(editProduct.badge || '');
      setWeight(editProduct.weight_kg !== undefined ? String(editProduct.weight_kg) : '0.5');
      setMoq(editProduct.moq !== undefined ? String(editProduct.moq) : '1');
      setSupplierLocation(editProduct.supplier_location || 'Dhaka, Bangladesh');
      setVideoUrl(editProduct.video_url || '');
      setImageUrls(extractProductImageList(editProduct));
      setImageUrlInput('');
      setAiDescription(editProduct.description || '');
      setMetaTitle(editProduct.meta_title || '');
      setMetaKeywords(editProduct.meta_keywords || '');
      setMetaDescription(editProduct.meta_description || '');
      setImportConfig(createDefaultImportShippingState(editProduct));
      const attrs = resolveProductAttributes(editProduct);
      setAttributesEnabled(attrs.attributesEnabled);
      setSelectedColors(attrs.colors);
      setSelectedSizes(attrs.sizes);
    }
  }, [editProduct]);
  
  // Track previously generated names to avoid repetitive triggering
  const lastGeneratedNameRef = useRef(editProduct?.title || '');
  const stockInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focusStock) return;
    const timer = setTimeout(() => {
      if (stockInputRef.current) {
        stockInputRef.current.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        stockInputRef.current.focus();
        stockInputRef.current.select();
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [focusStock, editProduct?.id]);

  // Fetch Category details for the currently selected category
  const activeCategoryObj = categories.find(c => c.name === selectedCategory);
  // Fetch Brand details for the currently selected brand
  const activeBrandObj = brands.find(b => b.name === selectedBrand);
  // Fetch Campaign details for the currently selected campaign
  const activeCampaignObj = specialOffers.find(o => o.id === selectedOfferId);

  // 5. Automatic Server Image Upload & Sharp Optimization Queue (Up to 5 images)
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = MAX_PRODUCT_IMAGES - imageUrls.length;
    if (remainingSlots <= 0) {
      onShowToast(`Maximum ${MAX_PRODUCT_IMAGES} product images allowed. Remove an image to add another.`);
      return;
    }

    if (files.length > remainingSlots) {
      onShowToast(
        `Maximum ${MAX_PRODUCT_IMAGES} product images allowed. Only ${remainingSlots} more ${
          remainingSlots === 1 ? 'image' : 'images'
        } can be added.`
      );
    }

    const filesToUpload = files.slice(0, remainingSlots);
    const validFiles: File[] = [];
    for (const file of filesToUpload) {
      if (!isSupportedImageFile(file)) {
        onShowToast(`"${file.name}" is not a supported image format (JPG, PNG, WebP, AVIF, GIF, or SVG).`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        onShowToast(`"${file.name}" exceeds the 10MB file size limit.`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    setIsUploadingImage(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of validFiles) {
        const res = await uploadOptimizedImage(file, 'products');
        if (res.url) {
          uploadedUrls.push(res.url);
        }
      }
      if (uploadedUrls.length > 0) {
        let nextPrimary = '';
        setImageUrls((prev) => {
          const merged = [...prev];
          for (const url of uploadedUrls) {
            if (!merged.includes(url) && merged.length < MAX_PRODUCT_IMAGES) {
              merged.push(url);
            }
          }
          nextPrimary = merged[0] || uploadedUrls[0];
          return merged;
        });
        onShowToast(
          uploadedUrls.length === 1
            ? 'Product image uploaded successfully!'
            : `${uploadedUrls.length} product images uploaded successfully!`
        );
        triggerAiGenerator(productName, selectedCategory, nextPrimary || uploadedUrls[0]);
      }
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to load image file.');
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleAddImageUrl = () => {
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
    const nextList = [...imageUrls, trimmed];
    setImageUrls(nextList);
    setImageUrlInput('');
    if (nextList.length === 1) {
      triggerAiGenerator(productName, selectedCategory, trimmed);
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setImageUrls((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSetPrimaryImage = (indexToPromote: number) => {
    if (indexToPromote <= 0) return;
    setImageUrls((prev) => {
      const target = prev[indexToPromote];
      if (!target) return prev;
      return [target, ...prev.filter((_, idx) => idx !== indexToPromote)];
    });
  };

  // 6. AI Generator Trigger Function (Integrates with /api/seller/generate-metadata)
  // Implements 100% manual edit retention and custom blending on regeneration
  const triggerAiGenerator = async (pName: string, catName: string, forceTrigger?: string) => {
    if (!pName || pName.trim().length < 4) return;
    
    // Avoid double automatic triggers unless forced
    if (lastGeneratedNameRef.current === pName.trim() && !forceTrigger) return;
    lastGeneratedNameRef.current = pName.trim();

    setIsAiGenerating(true);
    try {
      const saltToken = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const res = await fetch('/api/seller/generate-metadata', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          productName: pName.trim(),
          category: catName,
          currentDescription: aiDescription, // Sends edited text to preserve and blend in memory
          currentKeywords: metaKeywords,     // Sends edited keywords to deduplicate and blend
          saltToken,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setAiDescription(data.description || '');
          setMetaTitle(data.meta_title || '');
          setMetaKeywords(data.meta_keywords || '');
          setMetaDescription(data.meta_description || '');
          onShowToast('In-House AI Engine optimized your customized copy!');
        }
      }
    } catch (err) {
      console.error('Error generating metadata in-house:', err);
    } finally {
      setIsAiGenerating(false);
    }
  };

  // Trigger AI automatically when name loses focus
  const handleNameBlur = () => {
    triggerAiGenerator(productName, selectedCategory);
  };

  // Manual regenerate button
  const handleRegenerateAi = () => {
    if (!productName || productName.trim().length < 3) {
      onShowToast('Please enter a product name first.');
      return;
    }
    triggerAiGenerator(productName, selectedCategory, 'force');
  };

  // 7. Form Submission Handler
  const [isSubmitting, setIsUploading] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!productName.trim()) {
      onShowToast('Product Name is required.');
      return;
    }
    if (!sku.trim()) {
      onShowToast('SKU is required.');
      return;
    }
    if (!price || parseFloat(price) <= 0) {
      onShowToast('A valid positive price is required.');
      return;
    }
    const parsedStockVal = Number(stock);
    if (stock === '' || !Number.isFinite(parsedStockVal) || parsedStockVal < 0) {
      onShowToast('Stock count must be 0 or greater.');
      return;
    }
    if (!isImporter && (!weight || parseFloat(weight) <= 0)) {
      onShowToast('Product Weight is required for courier base charge calculation.');
      return;
    }

    let importerPayload: Record<string, any> = {};
    if (isImporter) {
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

    if (attributesEnabled && selectedColors.length === 0 && selectedSizes.length === 0) {
      onShowToast('Please add at least one Color or Size, or turn off the Attribute toggle.');
      return;
    }

    setIsUploading(true);
    try {
      const hasEffectiveAttributes = attributesEnabled && (selectedColors.length > 0 || selectedSizes.length > 0);
      const fallbackImage = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80';
      const pendingTypedUrl = imageUrlInput.trim();
      const combinedImages = [...imageUrls];
      if (
        pendingTypedUrl &&
        combinedImages.length < MAX_PRODUCT_IMAGES &&
        isValidProductImageUrl(pendingTypedUrl) &&
        !combinedImages.includes(pendingTypedUrl)
      ) {
        combinedImages.push(pendingTypedUrl);
      }
      const normalizedImages = combinedImages.slice(0, MAX_PRODUCT_IMAGES);
      const primaryImageUrl = normalizedImages[0] || fallbackImage;

      const payload = {
        title: productName.trim(),
        description: aiDescription.trim(),
        price: parseFloat(price),
        old_price: oldPrice ? parseFloat(oldPrice) : undefined,
        category: selectedCategory,
        stock: Math.max(0, Math.floor(Number(stock) || 0)),
        status: 'active',
        image_url: primaryImageUrl,
        image_urls: normalizedImages.length > 0 ? normalizedImages : [primaryImageUrl],
        sku: sku.trim(),
        brand: selectedBrand,
        badge: badge.trim() || undefined,
        weight_kg: isImporter ? importerPayload.weight_kg : parseFloat(weight),
        moq: isImporter ? importerPayload.minimum_order_quantity : (parseInt(moq, 10) || 1),
        video_url: videoUrl.trim() || undefined,
        supplier_location: supplierLocation.trim(),
        special_offer_id: selectedOfferId || undefined,
        meta_title: metaTitle.trim(),
        meta_keywords: metaKeywords.trim(),
        meta_description: metaDescription.trim(),
        attributes_enabled: hasEffectiveAttributes,
        colors: hasEffectiveAttributes ? selectedColors : [],
        sizes: hasEffectiveAttributes ? selectedSizes : [],
        ...(isImporter ? importerPayload : {}),
      };

      const endpoint = isEditMode
        ? `/api/seller/products/${editProduct.id}`
        : '/api/seller/products';
      const method = isEditMode ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        if (isEditMode) {
          onShowToast('Product updated successfully!');
          if (onProductUpdated) {
            onProductUpdated(data.product || { ...editProduct, ...payload });
          }
        } else {
          const successMsg = isWholesaler
            ? 'Product published and active in wholesale collection!'
            : isImporter
            ? 'Product published and active in global imports collection!'
            : 'Product published and active in retail collection!';
          onShowToast(successMsg);
        }
        onBackToDashboard();
      } else {
        onShowToast(data.error || `Failed to ${isEditMode ? 'update' : 'submit'} product.`);
      }
    } catch (err) {
      onShowToast(`Network error occurred while ${isEditMode ? 'updating' : 'submitting'} product.`);
    } finally {
      setIsUploading(false);
    }
  };

  // Generate automated SKU based on name (only for new product)
  useEffect(() => {
    if (!isEditMode && productName && !sku) {
      const prefix = productName.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'PRD');
      const randomStr = Math.random().toString(36).substring(2, 6).toUpperCase();
      setSku(`${prefix}-${randomStr}`);
    }
  }, [productName, isEditMode]);

  // Calculate delivery charge info context based on weight
  const computedWeight = parseFloat(weight) || 0.5;
  const computedDeliveryBase = 60; // Standard Dhaka base
  const computedDeliveryExtra = Math.max(0, Math.ceil(computedWeight - 1.0)) * 20; // 20 BDT per kg over 1kg
  const totalEstimatedDelivery = computedDeliveryBase + computedDeliveryExtra;

  return (
    <div className={isModal ? "bg-[#F8FAFA] rounded-3xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200" : "min-h-screen bg-[#F8FAFA] py-6 px-3 sm:px-6 lg:px-8"}>
      <div className={isModal ? "w-full space-y-6" : "max-w-[1720px] mx-auto space-y-6"}>
        {/* Top Header Card with Back Button */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToDashboard}
              className="w-10 h-10 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl flex items-center justify-center border border-slate-200/60 transition-all cursor-pointer"
              title="Back to Dashboard"
            >
              <ArrowLeft className="w-4 h-4 text-slate-700" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display">
                {isEditMode
                  ? `Edit Product: ${productName || editProduct?.title || 'Details'}`
                  : isImporter
                  ? 'Create New Import Product'
                  : isWholesaler
                  ? 'Create New Wholesale Product'
                  : 'Create New Retail Product'}
              </h1>
              <p className="text-xs text-slate-500">
                {isEditMode
                  ? 'Update product details, catalog specs, pricing, and AI metadata.'
                  : `Publish a standalone ${isImporter ? 'global import' : isWholesaler ? 'wholesale bulk' : 'retail'} product. Complete the form or let our 100% In-House AI build your optimized catalog.`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-teal-50 border border-teal-100 rounded-full text-[11px] font-bold text-[#008080]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#008080] animate-pulse"></span>
              {isImporter ? 'Importer Merchant Account IMP' : isWholesaler ? 'Wholesale Merchant Account WHS' : 'Retail Merchant Account RTL'}
            </span>
            {isModal && (
              <button
                type="button"
                onClick={onBackToDashboard}
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer ml-1"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Input Fields (8 Cols) */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Card 1: Basic Product Information */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5">
              <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-teal-50 text-[#008080] flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4" />
                </div>
                <h3 className="font-extrabold text-slate-900 text-sm font-display">Basic Information</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* Product Name */}
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                    Product Title / Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter attractive product name (e.g. Walton Smart Electric Kettle)"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    onBlur={handleNameBlur}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                  />
                  <p className="text-[10px] text-slate-400 font-medium">
                    Our 100% in-house SEO generator triggers automatically once you finish typing or upload an image.
                  </p>
                </div>

                {/* SKU */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                    SKU (Stock Keeping Unit) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Auto-generated or custom SKU"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-mono focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                  />
                </div>

                {/* 1. CUSTOM CATEGORY DROPDOWN SELECTOR WITH IMAGES */}
                <div className="space-y-1.5 relative">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                    Category Selection <span className="text-rose-500">*</span>
                  </label>
                  
                  {isCategoryOpen && (
                    <div className="fixed inset-0 z-30" onClick={() => setIsCategoryOpen(false)} />
                  )}

                  <button
                    type="button"
                    onClick={() => setIsCategoryOpen(!isCategoryOpen)}
                    className="w-full px-4 py-2 bg-white rounded-xl border border-slate-200 text-xs flex items-center justify-between text-slate-700 hover:border-teal-400 transition-all cursor-pointer relative z-30 min-h-[42px]"
                  >
                    <div className="flex items-center gap-2">
                      <OptimizedImage
                        src={activeCategoryObj?.logo_url || activeCategoryObj?.banner_url || 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&q=80&w=200'}
                        alt={selectedCategory}
                        sizes="24px"
                        className="w-6 h-6 object-cover rounded-md border border-slate-100 shrink-0"
                      />
                      <span className="font-bold text-slate-900">{selectedCategory}</span>
                    </div>
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>

                  {isCategoryOpen && (
                    <div className="absolute z-40 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto py-1 animate-in fade-in slide-in-from-top-2 duration-100">
                      {categories.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat.name);
                            setIsCategoryOpen(false);
                            // Auto trigger AI on category shift
                            triggerAiGenerator(productName, cat.name);
                          }}
                          className="w-full flex items-center gap-3 px-4 py-2 hover:bg-slate-50 transition-all text-left"
                        >
                          {cat.logo_url || cat.banner_url ? (
                            <OptimizedImage
                              src={cat.logo_url || cat.banner_url}
                              alt={cat.name}
                              sizes="28px"
                              className="w-7 h-7 object-cover rounded-lg bg-slate-100 border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 text-[#008080] text-[10px] font-bold">
                              {cat.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 text-xs truncate">{cat.name}</p>
                            <p className="text-[10px] text-slate-400 truncate">{cat.itemCount} active products</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. CUSTOM BRAND PARTNER DROPDOWN SELECTOR WITH LOGOS */}
                <div className="space-y-1.5 relative">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                    Brand Partner <span className="text-rose-500">*</span>
                  </label>

                  {isBrandOpen && (
                    <div className="fixed inset-0 z-30" onClick={() => setIsBrandOpen(false)} />
                  )}

                  <button
                    type="button"
                    onClick={() => setIsBrandOpen(!isBrandOpen)}
                    className="w-full px-4 py-2 bg-white rounded-xl border border-slate-200 text-xs flex items-center justify-between text-slate-700 hover:border-teal-400 transition-all cursor-pointer relative z-30 min-h-[42px]"
                  >
                    <div className="flex items-center gap-2">
                      <OptimizedImage
                        src={activeBrandObj?.logo_url || 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&q=80&w=200'}
                        alt={selectedBrand || 'Generic'}
                        sizes="24px"
                        className="w-6 h-6 object-cover rounded-md border border-slate-100 shrink-0"
                      />
                      <span className="font-bold text-slate-900">{selectedBrand || 'No Brand (Generic)'}</span>
                    </div>
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>

                  {isBrandOpen && (
                    <div className="absolute z-40 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto py-1 animate-in fade-in slide-in-from-top-2 duration-100">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBrand('');
                          setIsBrandOpen(false);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2 hover:bg-slate-50 transition-all text-left border-b border-slate-100"
                      >
                        <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-400 text-[10px] font-bold">
                          GEN
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 text-xs">No Brand (Generic)</p>
                          <p className="text-[10px] text-slate-400">Regular non-branded store listing</p>
                        </div>
                      </button>
                      
                      {brands.map((brand) => (
                        <button
                          key={brand.id}
                          type="button"
                          onClick={() => {
                            setSelectedBrand(brand.name);
                            setIsBrandOpen(false);
                          }}
                          className="w-full flex items-center gap-3 px-4 py-2 hover:bg-slate-50 transition-all text-left"
                        >
                          {brand.logo_url ? (
                            <OptimizedImage
                              src={brand.logo_url}
                              alt={brand.name}
                              sizes="28px"
                              className="w-7 h-7 object-cover rounded-lg bg-slate-100 border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-600 text-[10px] font-bold">
                              {brand.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 text-xs truncate">{brand.name}</p>
                            <p className="text-[10px] text-slate-400 truncate">{brand.origin} · {brand.category}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. PRODUCT BADGE (HYBRID CONTROL - PRESETS & MANUAL TYPE IN) */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                    Product Badge (Optional Hybrid Field)
                  </label>
                  <div className="space-y-2">
                    <input
                      type="text"
                      placeholder="Type custom badge text or click presets below"
                      value={badge}
                      onChange={(e) => setBadge(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none font-bold text-[#008080]"
                    />
                    {/* Preset badges clickable buttons */}
                    <div className="flex flex-wrap gap-1.5">
                      {(isWholesaler 
                        ? ['BULK', 'WHOLESALE', 'FACTORY DIRECT', 'SALE', 'HOT'] 
                        : ['NEW', 'HOT', 'SALE', 'LIMITED RUN', 'BESTSELLER']
                      ).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setBadge(preset)}
                          className={`px-2.5 py-1 text-[9px] font-black rounded-lg border transition-all cursor-pointer ${
                            badge === preset
                              ? 'bg-[#008080] border-[#008080] text-white shadow-2xs'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-[#008080] hover:text-[#008080]'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                      {badge && (
                        <button
                          type="button"
                          onClick={() => setBadge('')}
                          className="px-2 py-1 text-[9px] font-black rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                        >
                          Clear &times;
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Inventory, Weight & Shipping */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5">
              <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-teal-50 text-[#008080] flex items-center justify-center shrink-0">
                  <Boxes className="w-4 h-4" />
                </div>
                <h3 className="font-extrabold text-slate-900 text-sm font-display">Inventory & Pricing</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Price */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                    {isImporter
                      ? importConfig.packaging_type === 'per_carton'
                        ? 'Price per Carton (BDT)'
                        : 'Price per Piece (BDT)'
                      : 'Regular Price (BDT)'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">৳</span>
                    <input
                      type="number"
                      required
                      placeholder="e.g. 1200"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="w-full pl-7 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs font-mono tabular-nums focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                    />
                  </div>
                </div>

                {/* Old Price */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                    Old / Strike Price (BDT)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">৳</span>
                    <input
                      type="number"
                      placeholder="e.g. 1500"
                      value={oldPrice}
                      onChange={(e) => setOldPrice(e.target.value)}
                      className="w-full pl-7 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs font-mono tabular-nums focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                    />
                  </div>
                </div>

                {/* Stock */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                    {isImporter && importConfig.packaging_type === 'per_carton'
                      ? 'Stock Count (Cartons)'
                      : 'Stock Count'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    ref={stockInputRef}
                    type="number"
                    min={0}
                    required
                    placeholder="e.g. 50"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className={`w-full px-4 py-2.5 rounded-xl border text-xs font-mono tabular-nums focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080] outline-none ${
                      focusStock || (Number(stock) <= LOW_STOCK_THRESHOLD && Number(stock) >= 0)
                        ? 'border-amber-400 bg-amber-50/40 ring-2 ring-amber-200/60'
                        : 'border-slate-200'
                    }`}
                  />
                  {Number.isFinite(Number(stock)) && stock !== '' && Number(stock) <= 0 && (
                    <p className="text-[10px] font-semibold text-rose-600">
                      0 units marks this product Out of Stock and hides it from the marketplace until restocked.
                    </p>
                  )}
                  {Number.isFinite(Number(stock)) && Number(stock) > 0 && Number(stock) <= LOW_STOCK_THRESHOLD && (
                    <p className="text-[10px] font-semibold text-amber-700">
                      Low Stock Alert active (&le; {LOW_STOCK_THRESHOLD} units). Increase above {LOW_STOCK_THRESHOLD} to clear the alert.
                    </p>
                  )}
                </div>

                {/* Weight (Non-Importers; Importers use dedicated Packaging/Weight/CBM section) */}
                {!isImporter && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                      Product Weight (KG) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="e.g. 0.5"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-mono tabular-nums focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                    />
                  </div>
                )}

                {/* MOQ (Non-Importers; Importers use dedicated MOQ section) */}
                {!isImporter && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                      Min Order Qty (MOQ) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      placeholder="e.g. 1"
                      value={moq}
                      onChange={(e) => setMoq(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-mono tabular-nums focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                    />
                  </div>
                )}

                {/* Supplier Location */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                    Supplier Location <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                      <MapPin className="w-3.5 h-3.5" />
                    </span>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Dhaka, Bangladesh"
                      value={supplierLocation}
                      onChange={(e) => setSupplierLocation(e.target.value)}
                      className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Delivery charge calculator output based on weight (for Retailer/Wholesaler) */}
              {!isImporter && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
                  <div className="w-5 h-5 rounded-full bg-teal-50 text-[#008080] flex items-center justify-center shrink-0 mt-0.5">
                    <Info className="w-3 h-3" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-slate-900">Courier Shipping API Connection</h4>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Weight-based calculations automatically link with District Delivery Rates. Based on current weight of <strong className="text-slate-800 font-mono">{computedWeight} KG</strong>, the calculated delivery parameters are:
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 text-[11px] font-bold text-[#008080]">
                      <span>• Base Dhaka Rate: ৳{computedDeliveryBase}</span>
                      <span>• Extra Weight Charge: ৳{computedDeliveryExtra}</span>
                      <span>• Total Courier Bill: ৳{totalEstimatedDelivery}</span>
                    </div>
                    <p className="text-[10px] text-slate-400 font-semibold pt-1">
                      When order status changes to "Ready For Shipment", a real-time booking payload is sent automatically.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {isImporter && (
              <ImportShippingFieldsSection
                value={importConfig}
                onChange={setImportConfig}
                legacyImportCost={editProduct?.import_cost_bdt}
                isEditMode={isEditMode}
              />
            )}

            {/* Card 2.5: Product Attribute (Color & Size Variants Toggle) */}
            <div
              data-testid="seller-attribute-section"
              className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5"
            >
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-teal-50 text-[#008080] flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-900 text-sm font-display">Attribute</h3>
                    <p className="text-[11px] text-slate-500">
                      Enable Color, Size, or both variants for buyers on the Product Details page.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={attributesEnabled}
                  aria-label="Toggle product attributes"
                  onClick={() => setAttributesEnabled((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008080] ${
                    attributesEnabled ? 'bg-[#008080]' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                      attributesEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {!attributesEnabled ? (
                <div className="p-3.5 rounded-xl bg-[#F8FCFB] border border-[#D4EFEA] text-xs text-slate-600 flex items-center justify-between gap-3">
                  <span>
                    Attributes are currently <strong className="text-slate-800">OFF</strong>. Buyers will not see Color or Size options on this product.
                  </span>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Color Sub-section (Optional / Independent) */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] uppercase tracking-wider font-bold text-slate-600 flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-[#008080]" />
                        <span>Color Options (Optional)</span>
                      </label>
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {selectedColors.length} selected
                      </span>
                    </div>

                    {/* Preset Swatch Chips */}
                    <div className="flex flex-wrap gap-2">
                      {PRESET_PRODUCT_COLORS.map((preset) => {
                        const isActive = selectedColors.some(
                          (c) => c.name.toLowerCase() === preset.name.toLowerCase()
                        );
                        return (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() => {
                              setSelectedColors((prev) =>
                                prev.some((c) => c.name.toLowerCase() === preset.name.toLowerCase())
                                  ? prev.filter((c) => c.name.toLowerCase() !== preset.name.toLowerCase())
                                  : [...prev, preset]
                              );
                            }}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                              isActive
                                ? 'border-[#008080] bg-[#EBF9F7] text-[#006666] ring-1 ring-[#008080]/20'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-[#008080]/50'
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                              style={{ backgroundColor: preset.hex }}
                            />
                            <span>{preset.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Custom Color Picker & Name Adder */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 shrink-0">
                        <input
                          type="color"
                          aria-label="Custom color picker"
                          value={customColorHex}
                          onChange={(e) => setCustomColorHex(e.target.value)}
                          className="w-6 h-6 rounded border-0 bg-transparent p-0 cursor-pointer"
                        />
                        <span className="text-[11px] font-mono text-slate-600 uppercase">
                          {customColorHex}
                        </span>
                      </div>
                      <input
                        type="text"
                        placeholder="Custom color name (e.g. Navy Blue)"
                        value={customColorName}
                        onChange={(e) => setCustomColorName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const trimmed = customColorName.trim();
                            if (!trimmed) return;
                            const hex = normalizeHexColor(customColorHex);
                            setSelectedColors((prev) =>
                              prev.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())
                                ? prev
                                : [...prev, { name: trimmed.slice(0, 40), hex }]
                            );
                            setCustomColorName('');
                          }
                        }}
                        className="flex-1 min-w-[160px] px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = customColorName.trim();
                          if (!trimmed) {
                            onShowToast('Please enter a custom color name.');
                            return;
                          }
                          const hex = normalizeHexColor(customColorHex);
                          setSelectedColors((prev) =>
                            prev.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())
                              ? prev
                              : [...prev, { name: trimmed.slice(0, 40), hex }]
                          );
                          setCustomColorName('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Color</span>
                      </button>
                    </div>

                    {/* Selected Colors List */}
                    {selectedColors.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {selectedColors.map((color) => (
                          <span
                            key={color.name}
                            className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-lg bg-[#F0FDFA] border border-[#BDE9E2] text-xs font-bold text-[#006666]"
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                              style={{ backgroundColor: color.hex }}
                            />
                            <span>{color.name}</span>
                            <button
                              type="button"
                              aria-label={`Remove color ${color.name}`}
                              onClick={() =>
                                setSelectedColors((prev) =>
                                  prev.filter((c) => c.name.toLowerCase() !== color.name.toLowerCase())
                                )
                              }
                              className="p-0.5 rounded hover:bg-[#008080]/15 text-[#008080] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Size Sub-section (Optional / Independent) */}
                  <div className="space-y-3 pt-4 border-t border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] uppercase tracking-wider font-bold text-slate-600 flex items-center gap-1.5">
                        <Ruler className="w-3.5 h-3.5 text-[#008080]" />
                        <span>Size Options (Optional)</span>
                      </label>
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {selectedSizes.length} selected
                      </span>
                    </div>

                    {/* Preset Size Chips */}
                    <div className="flex flex-wrap gap-2">
                      {PRESET_PRODUCT_SIZES.map((presetSize) => {
                        const isActive = selectedSizes.some(
                          (s) => s.toLowerCase() === presetSize.toLowerCase()
                        );
                        return (
                          <button
                            key={presetSize}
                            type="button"
                            onClick={() => {
                              setSelectedSizes((prev) =>
                                prev.some((s) => s.toLowerCase() === presetSize.toLowerCase())
                                  ? prev.filter((s) => s.toLowerCase() !== presetSize.toLowerCase())
                                  : [...prev, presetSize]
                              );
                            }}
                            className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                              isActive
                                ? 'border-[#008080] bg-[#008080] text-white shadow-2xs'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-[#008080]/50'
                            }`}
                          >
                            {presetSize}
                          </button>
                        );
                      })}
                    </div>

                    {/* Custom Size Input */}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Custom size (e.g. 42, 500ml, 1kg, 128GB)"
                        value={customSizeInput}
                        onChange={(e) => setCustomSizeInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const trimmed = customSizeInput.trim().slice(0, 30);
                            if (!trimmed) return;
                            setSelectedSizes((prev) =>
                              prev.some((s) => s.toLowerCase() === trimmed.toLowerCase())
                                ? prev
                                : [...prev, trimmed]
                            );
                            setCustomSizeInput('');
                          }
                        }}
                        className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = customSizeInput.trim().slice(0, 30);
                          if (!trimmed) {
                            onShowToast('Please enter a custom size.');
                            return;
                          }
                          setSelectedSizes((prev) =>
                            prev.some((s) => s.toLowerCase() === trimmed.toLowerCase())
                              ? prev
                              : [...prev, trimmed]
                          );
                          setCustomSizeInput('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Size</span>
                      </button>
                    </div>

                    {/* Selected Sizes List */}
                    {selectedSizes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {selectedSizes.map((sz) => (
                          <span
                            key={sz}
                            className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-[#F0FDFA] border border-[#BDE9E2] text-xs font-bold text-[#006666]"
                          >
                            <span>{sz}</span>
                            <button
                              type="button"
                              aria-label={`Remove size ${sz}`}
                              onClick={() =>
                                setSelectedSizes((prev) =>
                                  prev.filter((s) => s.toLowerCase() !== sz.toLowerCase())
                                )
                              }
                              className="p-0.5 rounded hover:bg-[#008080]/15 text-[#008080] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Card 3: Memory-Retention Native AI Meta Generator */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-teal-50 text-[#008080] flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h3 className="font-extrabold text-slate-900 text-sm font-display">100% In-House Custom SEO AI Engine</h3>
                </div>
                <button
                  type="button"
                  onClick={handleRegenerateAi}
                  disabled={isAiGenerating}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#008080]/10 hover:bg-[#008080]/20 text-[#008080] text-[10px] font-extrabold rounded-lg transition-all cursor-pointer"
                >
                  {isAiGenerating ? (
                    <>
                      <span className="w-3 h-3 border-2 border-[#008080] border-t-transparent rounded-full animate-spin"></span>
                      <span>Optimizing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3" />
                      <span>Regenerate SEO Copy</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-4">
                {/* Description */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                      Product Description (AI Blended & Fully Editable)
                    </label>
                    <span className="text-[9px] font-bold text-[#008080] uppercase bg-teal-50 px-2 py-0.5 rounded animate-pulse">
                      Live Memory Active
                    </span>
                  </div>
                  <textarea
                    rows={8}
                    placeholder="AI optimized retail copy will populate here automatically... Your manual modifications are stored in memory and blended when clicking Regenerate!"
                    value={aiDescription}
                    onChange={(e) => setAiDescription(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs leading-relaxed focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                  />
                  <p className="text-[10px] text-slate-400 font-semibold leading-normal">
                    💡 <strong>Merchant Tip:</strong> Feel free to customize this description! When you click "Regenerate SEO Copy", our custom engine preserves your edited text and combines it with advanced Google Rank-focused keywords.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Meta Title */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                      SEO Meta Title (Click-optimized)
                    </label>
                    <input
                      type="text"
                      placeholder="Click-worthy meta title"
                      value={metaTitle}
                      onChange={(e) => setMetaTitle(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                    />
                  </div>

                  {/* Meta Description */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                      SEO Meta Description (Under 160 Chars)
                    </label>
                    <input
                      type="text"
                      placeholder="Search engine click summary"
                      value={metaDescription}
                      onChange={(e) => setMetaDescription(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                    />
                  </div>

                  {/* Meta Keywords */}
                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                      SEO Keywords (Minimum 10 high-intent terms, comma-separated)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. buy gadgets online, authentic kettle bd, walton electric kettle"
                      value={metaKeywords}
                      onChange={(e) => setMetaKeywords(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Media & Visual Marketing Toggles (4 Cols) */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Card 4: Product Image & Video */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-teal-50 text-[#008080] flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4" />
                  </div>
                  <h3 className="font-extrabold text-slate-900 text-sm font-display">Product Media</h3>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    imageUrls.length >= MAX_PRODUCT_IMAGES
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-teal-50 text-[#008080] border-teal-200'
                  }`}
                >
                  {imageUrls.length} / {MAX_PRODUCT_IMAGES} Images
                </span>
              </div>

              {/* Product Image Input & Multi-Image Gallery Display */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 block">
                    Product Images (Up to {MAX_PRODUCT_IMAGES}) <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[10px] font-semibold text-slate-400">
                    First image is Primary / Cover
                  </span>
                </div>

                {/* Thumbnail Gallery Preview */}
                {imageUrls.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="relative group rounded-xl overflow-hidden border border-slate-200 aspect-[4/3] bg-slate-50">
                      <OptimizedImage
                        src={imageUrls[0]}
                        alt="Primary Cover Product Preview"
                        sizes="(max-width: 1024px) 100vw, 400px"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-2 left-2 px-2.5 py-1 rounded-full bg-[#008080] text-white text-[10px] font-extrabold uppercase tracking-wider shadow-xs">
                        Primary / Cover
                      </span>
                      <button
                        type="button"
                        aria-label="Remove product image 1"
                        onClick={() => handleRemoveImage(0)}
                        className="absolute top-2 right-2 w-7 h-7 bg-black/65 hover:bg-black text-white rounded-full transition-all cursor-pointer flex items-center justify-center font-bold"
                        title="Remove image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      {imageUrls.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className={`relative group rounded-lg overflow-hidden border aspect-square bg-slate-50 ${
                            idx === 0 ? 'border-[#008080] ring-2 ring-[#008080]/20' : 'border-slate-200'
                          }`}
                        >
                          <OptimizedImage
                            src={url}
                            alt={`Product thumbnail ${idx + 1}`}
                            sizes="96px"
                            className="w-full h-full object-cover"
                          />
                          {idx === 0 ? (
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#008080] text-white text-[8px] font-black uppercase">
                              Cover
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryImage(idx)}
                              aria-label={`Set image ${idx + 1} as cover`}
                              className="absolute bottom-1 left-1 right-1 py-0.5 rounded bg-slate-900/75 hover:bg-[#008080] text-white text-[8px] font-bold opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            >
                              Set Cover
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Remove thumbnail ${idx + 1}`}
                            onClick={() => handleRemoveImage(idx)}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer transition-colors"
                            title="Remove image"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Multi-file upload dropzone */}
                {imageUrls.length < MAX_PRODUCT_IMAGES ? (
                  <div className="border-2 border-dashed border-slate-200 hover:border-[#008080] transition-colors rounded-xl p-5 text-center cursor-pointer relative bg-slate-50 group">
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={isUploadingImage}
                      onChange={handleImageUpload}
                      aria-label="Upload Product Images"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                    />
                    <div className="space-y-1.5">
                      <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto group-hover:scale-110 transition-transform">
                        <Upload className="w-4 h-4" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-slate-900">
                          {isUploadingImage ? 'Uploading Images...' : 'Upload Product Images (Up to 5)'}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          JPEG, PNG, WEBP up to 10MB · {MAX_PRODUCT_IMAGES - imageUrls.length}{' '}
                          {MAX_PRODUCT_IMAGES - imageUrls.length === 1 ? 'slot' : 'slots'} remaining
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-center">
                    <p className="text-[11px] font-bold text-amber-800">
                      Maximum {MAX_PRODUCT_IMAGES} images reached (5/5). Remove an image to upload another.
                    </p>
                  </div>
                )}

                {/* Direct Image URL input */}
                <div className="space-y-1.5">
                  <p className="text-[10px] text-slate-400 font-bold text-center uppercase">
                    Or Add Direct Image URL (Max {MAX_PRODUCT_IMAGES})
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="https://example.com/image.jpg"
                      value={imageUrlInput}
                      disabled={imageUrls.length >= MAX_PRODUCT_IMAGES}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddImageUrl();
                        }
                      }}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none disabled:bg-slate-100 disabled:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={handleAddImageUrl}
                      disabled={imageUrls.length >= MAX_PRODUCT_IMAGES}
                      className="px-3 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] disabled:bg-slate-300 text-white text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                    >
                      Add URL
                    </button>
                  </div>
                </div>
              </div>

              {/* Product Video Optional Url */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 flex items-center gap-1">
                  <Video className="w-3.5 h-3.5 text-slate-400" />
                  <span>Product Video URL (Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="https://youtube.com/watch?v=..."
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-[#008080] focus:border-[#008080] outline-none"
                />
              </div>
            </div>

            {/* Card 5: Visual Marketing Triggers & Campaigns */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
              <div className="border-b border-slate-100 pb-3 flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-teal-50 text-[#008080] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <h3 className="font-extrabold text-slate-900 text-sm font-display">Marketing Triggers</h3>
              </div>

              {/* 3. CUSTOM CAMPAIGN DROPDOWN SELECTOR WITH BANNERS */}
              <div className="space-y-1.5 relative">
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 block">
                  Assign to Special Offer Campaign
                </label>

                {isCampaignOpen && (
                  <div className="fixed inset-0 z-30" onClick={() => setIsCampaignOpen(false)} />
                )}

                <button
                  type="button"
                  onClick={() => setIsCampaignOpen(!isCampaignOpen)}
                  className="w-full px-4 py-2 bg-white rounded-xl border border-slate-200 text-xs flex items-center justify-between text-slate-700 hover:border-teal-400 transition-all cursor-pointer relative z-30 min-h-[46px]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <OptimizedImage
                      src={activeCampaignObj?.bannerImage || 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&q=80&w=200'}
                      alt={activeCampaignObj?.campaignName || 'No Campaign'}
                      sizes="40px"
                      className="w-10 h-6 object-cover rounded-md border border-slate-100 shrink-0"
                    />
                    <div className="text-left min-w-0">
                      <p className="font-bold text-slate-950 truncate">{activeCampaignObj?.campaignName || 'None (Independent)'}</p>
                      {activeCampaignObj && (
                        <p className="text-[9px] text-slate-400 truncate">{activeCampaignObj.badgeText}</p>
                      )}
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                {isCampaignOpen && (
                  <div className="absolute z-40 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto py-1 animate-in fade-in slide-in-from-top-2 duration-100">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOfferId('');
                        setIsCampaignOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 hover:bg-slate-50 transition-all text-left border-b border-slate-100"
                    >
                      <div className="w-10 h-6 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-400 text-[9px] font-bold">
                        IND
                      </div>
                      <div>
                        <p className="font-bold text-slate-800 text-xs">None (Independent Product)</p>
                        <p className="text-[10px] text-slate-400">Regular self-contained catalog product</p>
                      </div>
                    </button>
                    
                    {specialOffers.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => {
                          setSelectedOfferId(o.id);
                          setIsCampaignOpen(false);
                        }}
                        className="w-full flex items-center gap-3.5 px-4 py-2.5 hover:bg-slate-50 transition-all text-left"
                      >
                        {o.bannerImage ? (
                          <OptimizedImage
                            src={o.bannerImage}
                            alt={o.campaignName}
                            sizes="48px"
                            className="w-12 h-7 object-cover rounded-md bg-slate-100 border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-7 rounded-md bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 text-[#008080] text-[9px] font-bold">
                            OFFER
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 text-xs truncate">{o.campaignName}</p>
                          <p className="text-[10px] text-slate-400 truncate">{o.badgeText} · {o.description}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Save Card Buttons */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-2xs space-y-3">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 bg-[#008080] hover:bg-[#006666] disabled:bg-[#008080]/50 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer select-none"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>{isEditMode ? 'Updating Product...' : 'Publishing Product...'}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isEditMode ? 'Update & Save Changes' : 'Publish & Go Live'}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onBackToDashboard}
                className="w-full py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs rounded-xl transition-all cursor-pointer"
              >
                Cancel & Return
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

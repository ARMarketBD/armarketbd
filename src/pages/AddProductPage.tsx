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
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';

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
    <div className={isModal ? "bg-muted rounded-3xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-border" : "min-h-screen bg-muted py-6 px-3 sm:px-6 lg:px-8"}>
      <div className={isModal ? "w-full space-y-6" : "max-w-[1720px] mx-auto space-y-6"}>
        {/* Top Header Card with Back Button */}
        <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              onClick={onBackToDashboard}
              variant="outline" size="icon-lg" aria-label="Back to Dashboard"
              title="Back to Dashboard"
            >
              <ArrowLeft />
            </Button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-foreground font-display">
                {isEditMode
                  ? `Edit Product: ${productName || editProduct?.title || 'Details'}`
                  : isImporter
                  ? 'Create New Import Product'
                  : isWholesaler
                  ? 'Create New Wholesale Product'
                  : 'Create New Retail Product'}
              </h1>
              <p className="text-xs text-muted-foreground">
                {isEditMode
                  ? 'Update product details, catalog specs, pricing, and AI metadata.'
                  : `Publish a standalone ${isImporter ? 'global import' : isWholesaler ? 'wholesale bulk' : 'retail'} product. Complete the form or let our 100% In-House AI build your optimized catalog.`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-primary/8 border border-primary/20 rounded-full text-[11px] font-bold text-primary">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></span>
              {isImporter ? 'Importer Merchant Account IMP' : isWholesaler ? 'Wholesale Merchant Account WHS' : 'Retail Merchant Account RTL'}
            </span>
            {isModal && (
              <Button
                type="button"
                onClick={onBackToDashboard}
                variant="secondary" size="icon" aria-label="Close" className="ml-1"
                title="Close"
              >
                <X />
              </Button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Input Fields (8 Cols) */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Card 1: Basic Product Information */}
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5">
              <div className="border-b border-border pb-3 flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-primary/8 text-primary flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4" />
                </div>
                <h3 className="font-extrabold text-foreground text-sm font-display">Basic Information</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* Product Name */}
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    Product Title / Name <span className="text-destructive">*</span>
                  </label>
                  <Input
                    type="text"
                    required
                    placeholder="Enter attractive product name (e.g. Walton Smart Electric Kettle)"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    onBlur={handleNameBlur}
                  />
                  <p className="text-[10px] text-muted-foreground font-medium">
                    Our 100% in-house SEO generator triggers automatically once you finish typing or upload an image.
                  </p>
                </div>

                {/* SKU */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    SKU (Stock Keeping Unit) <span className="text-destructive">*</span>
                  </label>
                  <Input
                    type="text"
                    required
                    placeholder="Auto-generated or custom SKU"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="font-mono"
                  />
                </div>

                {/* 1. CUSTOM CATEGORY DROPDOWN SELECTOR WITH IMAGES */}
                <div className="space-y-1.5 relative">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    Category Selection <span className="text-destructive">*</span>
                  </label>
                  
                  {isCategoryOpen && (
                    <div className="fixed inset-0 z-30" onClick={() => setIsCategoryOpen(false)} />
                  )}

                  <button
                    type="button"
                    onClick={() => setIsCategoryOpen(!isCategoryOpen)}
                    className="w-full px-4 py-2 bg-card rounded-xl border border-border text-xs flex items-center justify-between text-foreground hover:border-primary/30 transition-all cursor-pointer relative z-30 min-h-[42px]"
                  >
                    <div className="flex items-center gap-2">
                      <OptimizedImage
                        src={activeCategoryObj?.logo_url || activeCategoryObj?.banner_url || 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&q=80&w=200'}
                        alt={selectedCategory}
                        sizes="24px"
                        className="w-6 h-6 object-cover rounded-md border border-border shrink-0"
                      />
                      <span className="font-bold text-foreground">{selectedCategory}</span>
                    </div>
                    <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                  </button>

                  {isCategoryOpen && (
                    <div className="absolute z-40 left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-lg max-h-60 overflow-y-auto py-1 animate-in fade-in slide-in-from-top-2 duration-100">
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
                          className="w-full flex items-center gap-3 px-4 py-2 hover:bg-muted transition-all text-left"
                        >
                          {cat.logo_url || cat.banner_url ? (
                            <OptimizedImage
                              src={cat.logo_url || cat.banner_url}
                              alt={cat.name}
                              sizes="28px"
                              className="w-7 h-7 object-cover rounded-lg bg-muted border border-border shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-lg bg-primary/8 border border-primary/30 flex items-center justify-center shrink-0 text-primary text-[10px] font-bold">
                              {cat.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-foreground text-xs truncate">{cat.name}</p>
                            <p className="text-[10px] text-muted-foreground truncate">{cat.itemCount} active products</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. CUSTOM BRAND PARTNER DROPDOWN SELECTOR WITH LOGOS */}
                <div className="space-y-1.5 relative">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    Brand Partner <span className="text-destructive">*</span>
                  </label>

                  {isBrandOpen && (
                    <div className="fixed inset-0 z-30" onClick={() => setIsBrandOpen(false)} />
                  )}

                  <button
                    type="button"
                    onClick={() => setIsBrandOpen(!isBrandOpen)}
                    className="w-full px-4 py-2 bg-card rounded-xl border border-border text-xs flex items-center justify-between text-foreground hover:border-primary/30 transition-all cursor-pointer relative z-30 min-h-[42px]"
                  >
                    <div className="flex items-center gap-2">
                      <OptimizedImage
                        src={activeBrandObj?.logo_url || 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&q=80&w=200'}
                        alt={selectedBrand || 'Generic'}
                        sizes="24px"
                        className="w-6 h-6 object-cover rounded-md border border-border shrink-0"
                      />
                      <span className="font-bold text-foreground">{selectedBrand || 'No Brand (Generic)'}</span>
                    </div>
                    <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                  </button>

                  {isBrandOpen && (
                    <div className="absolute z-40 left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-lg max-h-60 overflow-y-auto py-1 animate-in fade-in slide-in-from-top-2 duration-100">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBrand('');
                          setIsBrandOpen(false);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2 hover:bg-muted transition-all text-left border-b border-border"
                      >
                        <div className="w-7 h-7 rounded-lg bg-muted border border-border flex items-center justify-center shrink-0 text-muted-foreground text-[10px] font-bold">
                          GEN
                        </div>
                        <div>
                          <p className="font-bold text-foreground text-xs">No Brand (Generic)</p>
                          <p className="text-[10px] text-muted-foreground">Regular non-branded store listing</p>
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
                          className="w-full flex items-center gap-3 px-4 py-2 hover:bg-muted transition-all text-left"
                        >
                          {brand.logo_url ? (
                            <OptimizedImage
                              src={brand.logo_url}
                              alt={brand.name}
                              sizes="28px"
                              className="w-7 h-7 object-cover rounded-lg bg-muted border border-border shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-lg bg-muted border border-border flex items-center justify-center shrink-0 text-muted-foreground text-[10px] font-bold">
                              {brand.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-foreground text-xs truncate">{brand.name}</p>
                            <p className="text-[10px] text-muted-foreground truncate">{brand.origin} · {brand.category}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. PRODUCT BADGE (HYBRID CONTROL - PRESETS & MANUAL TYPE IN) */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    Product Badge (Optional Hybrid Field)
                  </label>
                  <div className="space-y-2">
                    <Input
                      type="text"
                      placeholder="Type custom badge text or click presets below"
                      value={badge}
                      onChange={(e) => setBadge(e.target.value)}
                    />
                    {/* Preset badges clickable buttons */}
                    <div className="flex flex-wrap gap-1.5">
                      {(isWholesaler 
                        ? ['BULK', 'WHOLESALE', 'FACTORY DIRECT', 'SALE', 'HOT'] 
                        : ['NEW', 'HOT', 'SALE', 'LIMITED RUN', 'BESTSELLER']
                      ).map((preset) => (
                        <Button
                          key={preset}
                          type="button"
                          onClick={() => setBadge(preset)}
                          variant={badge === preset ? 'default' : 'outline'} size="xs"
                        >
                          {preset}
                        </Button>
                      ))}
                      {badge && (
                        <Button
                          type="button"
                          onClick={() => setBadge('')}
                          variant="destructive" size="xs"
                        >
                          Clear &times;
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Inventory, Weight & Shipping */}
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5">
              <div className="border-b border-border pb-3 flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-primary/8 text-primary flex items-center justify-center shrink-0">
                  <Boxes className="w-4 h-4" />
                </div>
                <h3 className="font-extrabold text-foreground text-sm font-display">Inventory & Pricing</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Price */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    {isImporter
                      ? importConfig.packaging_type === 'per_carton'
                        ? 'Price per Carton (BDT)'
                        : 'Price per Piece (BDT)'
                      : 'Regular Price (BDT)'}{' '}
                    <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground font-bold text-xs">৳</span>
                    <Input
                      type="number"
                      required
                      placeholder="e.g. 1200"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="pl-7 font-mono tabular-nums"
                    />
                  </div>
                </div>

                {/* Old Price */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    Old / Strike Price (BDT)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground font-bold text-xs">৳</span>
                    <Input
                      type="number"
                      placeholder="e.g. 1500"
                      value={oldPrice}
                      onChange={(e) => setOldPrice(e.target.value)}
                      className="pl-7 font-mono tabular-nums"
                    />
                  </div>
                </div>

                {/* Stock */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    {isImporter && importConfig.packaging_type === 'per_carton'
                      ? 'Stock Count (Cartons)'
                      : 'Stock Count'}{' '}
                    <span className="text-destructive">*</span>
                  </label>
                  <Input
                    ref={stockInputRef}
                    type="number"
                    min={0}
                    required
                    placeholder="e.g. 50"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="font-mono tabular-nums"
                  />
                  {Number.isFinite(Number(stock)) && stock !== '' && Number(stock) <= 0 && (
                    <p className="text-[10px] font-semibold text-destructive">
                      0 units marks this product Out of Stock and hides it from the marketplace until restocked.
                    </p>
                  )}
                  {Number.isFinite(Number(stock)) && Number(stock) > 0 && Number(stock) <= LOW_STOCK_THRESHOLD && (
                    <p className="text-[10px] font-semibold text-warning">
                      Low Stock Alert active (&le; {LOW_STOCK_THRESHOLD} units). Increase above {LOW_STOCK_THRESHOLD} to clear the alert.
                    </p>
                  )}
                </div>

                {/* Weight (Non-Importers; Importers use dedicated Packaging/Weight/CBM section) */}
                {!isImporter && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                      Product Weight (KG) <span className="text-destructive">*</span>
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      required
                      placeholder="e.g. 0.5"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      className="font-mono tabular-nums"
                    />
                  </div>
                )}

                {/* MOQ (Non-Importers; Importers use dedicated MOQ section) */}
                {!isImporter && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                      Min Order Qty (MOQ) <span className="text-destructive">*</span>
                    </label>
                    <Input
                      type="number"
                      required
                      placeholder="e.g. 1"
                      value={moq}
                      onChange={(e) => setMoq(e.target.value)}
                      className="font-mono tabular-nums"
                    />
                  </div>
                )}

                {/* Supplier Location */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    Supplier Location <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
                      <MapPin className="w-3.5 h-3.5" />
                    </span>
                    <Input
                      type="text"
                      required
                      placeholder="e.g. Dhaka, Bangladesh"
                      value={supplierLocation}
                      onChange={(e) => setSupplierLocation(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
              </div>

              {/* Delivery charge calculator output based on weight (for Retailer/Wholesaler) */}
              {!isImporter && (
                <div className="p-4 rounded-xl bg-muted border border-border flex items-start gap-3">
                  <div className="w-5 h-5 rounded-full bg-primary/8 text-primary flex items-center justify-center shrink-0 mt-0.5">
                    <Info className="w-3 h-3" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-foreground">Courier Shipping API Connection</h4>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Weight-based calculations automatically link with District Delivery Rates. Based on current weight of <strong className="text-foreground font-mono">{computedWeight} KG</strong>, the calculated delivery parameters are:
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 text-[11px] font-bold text-primary">
                      <span>• Base Dhaka Rate: ৳{computedDeliveryBase}</span>
                      <span>• Extra Weight Charge: ৳{computedDeliveryExtra}</span>
                      <span>• Total Courier Bill: ৳{totalEstimatedDelivery}</span>
                    </div>
                    <p className="text-[10px] text-muted-foreground font-semibold pt-1">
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
              className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5"
            >
              <div className="border-b border-border pb-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-primary/8 text-primary flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-foreground text-sm font-display">Attribute</h3>
                    <p className="text-[11px] text-muted-foreground">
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
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    attributesEnabled ? 'bg-primary' : 'bg-accent'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-card shadow-sm ring-0 transition duration-200 ease-in-out ${
                      attributesEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {!attributesEnabled ? (
                <div className="p-3.5 rounded-xl bg-muted border border-primary/30 text-xs text-muted-foreground flex items-center justify-between gap-3">
                  <span>
                    Attributes are currently <strong className="text-foreground">OFF</strong>. Buyers will not see Color or Size options on this product.
                  </span>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Color Sub-section (Optional / Independent) */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-primary" />
                        <span>Color Options (Optional)</span>
                      </label>
                      <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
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
                          <Button
                            key={preset.name}
                            type="button"
                            onClick={() => {
                              setSelectedColors((prev) =>
                                prev.some((c) => c.name.toLowerCase() === preset.name.toLowerCase())
                                  ? prev.filter((c) => c.name.toLowerCase() !== preset.name.toLowerCase())
                                  : [...prev, preset]
                              );
                            }}
                            variant="outline" size="sm"
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-border shrink-0"
                              style={{ backgroundColor: preset.hex }}
                            />
                            <span>{preset.name}</span>
                          </Button>
                        );
                      })}
                    </div>

                    {/* Custom Color Picker & Name Adder */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-border bg-muted shrink-0">
                        <input
                          type="color"
                          aria-label="Custom color picker"
                          value={customColorHex}
                          onChange={(e) => setCustomColorHex(e.target.value)}
                          className="w-6 h-6 rounded border-0 bg-transparent p-0 cursor-pointer"
                        />
                        <span className="text-[11px] font-mono text-muted-foreground uppercase">
                          {customColorHex}
                        </span>
                      </div>
                      <Input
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
                        className="flex-1 min-w-[160px]"
                      />
                      <Button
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
                      >
                        <Plus data-icon="inline-start" />
                        <span>Add Color</span>
                      </Button>
                    </div>

                    {/* Selected Colors List */}
                    {selectedColors.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {selectedColors.map((color) => (
                          <span
                            key={color.name}
                            className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-lg bg-muted border border-primary/30 text-xs font-bold text-primary"
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-border shrink-0"
                              style={{ backgroundColor: color.hex }}
                            />
                            <span>{color.name}</span>
                            <Button
                              type="button"
                              aria-label={`Remove color ${color.name}`}
                              onClick={() =>
                                setSelectedColors((prev) =>
                                  prev.filter((c) => c.name.toLowerCase() !== color.name.toLowerCase())
                                )
                              }
                              variant="ghost" size="icon-xs"
                            >
                              <X />
                            </Button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Size Sub-section (Optional / Independent) */}
                  <div className="space-y-3 pt-4 border-t border-border">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1.5">
                        <Ruler className="w-3.5 h-3.5 text-primary" />
                        <span>Size Options (Optional)</span>
                      </label>
                      <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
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
                          <Button
                            key={presetSize}
                            type="button"
                            onClick={() => {
                              setSelectedSizes((prev) =>
                                prev.some((s) => s.toLowerCase() === presetSize.toLowerCase())
                                  ? prev.filter((s) => s.toLowerCase() !== presetSize.toLowerCase())
                                  : [...prev, presetSize]
                              );
                            }}
                            variant={isActive ? 'default' : 'outline'} size="sm"
                          >
                            {presetSize}
                          </Button>
                        );
                      })}
                    </div>

                    {/* Custom Size Input */}
                    <div className="flex items-center gap-2">
                      <Input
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
                        className="flex-1"
                      />
                      <Button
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
                      >
                        <Plus data-icon="inline-start" />
                        <span>Add Size</span>
                      </Button>
                    </div>

                    {/* Selected Sizes List */}
                    {selectedSizes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {selectedSizes.map((sz) => (
                          <span
                            key={sz}
                            className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-muted border border-primary/30 text-xs font-bold text-primary"
                          >
                            <span>{sz}</span>
                            <Button
                              type="button"
                              aria-label={`Remove size ${sz}`}
                              onClick={() =>
                                setSelectedSizes((prev) =>
                                  prev.filter((s) => s.toLowerCase() !== sz.toLowerCase())
                                )
                              }
                              variant="ghost" size="icon-xs"
                            >
                              <X />
                            </Button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Card 3: Memory-Retention Native AI Meta Generator */}
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5">
              <div className="border-b border-border pb-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-primary/8 text-primary flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h3 className="font-extrabold text-foreground text-sm font-display">100% In-House Custom SEO AI Engine</h3>
                </div>
                <Button
                  type="button"
                  onClick={handleRegenerateAi}
                  disabled={isAiGenerating}
                  variant="secondary" size="sm"
                >
                  {isAiGenerating ? (
                    <>
                      <span className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin"></span>
                      <span>Optimizing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3" />
                      <span>Regenerate SEO Copy</span>
                    </>
                  )}
                </Button>
              </div>

              <div className="space-y-4">
                {/* Description */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                      Product Description (AI Blended & Fully Editable)
                    </label>
                    <span className="text-[9px] font-bold text-primary uppercase bg-primary/8 px-2 py-0.5 rounded animate-pulse">
                      Live Memory Active
                    </span>
                  </div>
                  <Textarea
                    rows={8}
                    placeholder="AI optimized retail copy will populate here automatically... Your manual modifications are stored in memory and blended when clicking Regenerate!"
                    value={aiDescription}
                    onChange={(e) => setAiDescription(e.target.value)}
                  />
                  <p className="text-[10px] text-muted-foreground font-semibold leading-normal">
                    💡 <strong>Merchant Tip:</strong> Feel free to customize this description! When you click "Regenerate SEO Copy", our custom engine preserves your edited text and combines it with advanced Google Rank-focused keywords.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Meta Title */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                      SEO Meta Title (Click-optimized)
                    </label>
                    <Input
                      type="text"
                      placeholder="Click-worthy meta title"
                      value={metaTitle}
                      onChange={(e) => setMetaTitle(e.target.value)}
                    />
                  </div>

                  {/* Meta Description */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                      SEO Meta Description (Under 160 Chars)
                    </label>
                    <Input
                      type="text"
                      placeholder="Search engine click summary"
                      value={metaDescription}
                      onChange={(e) => setMetaDescription(e.target.value)}
                    />
                  </div>

                  {/* Meta Keywords */}
                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                      SEO Keywords (Minimum 10 high-intent terms, comma-separated)
                    </label>
                    <Input
                      type="text"
                      placeholder="e.g. buy gadgets online, authentic kettle bd, walton electric kettle"
                      value={metaKeywords}
                      onChange={(e) => setMetaKeywords(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Media & Visual Marketing Toggles (4 Cols) */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Card 4: Product Image & Video */}
            <div className="bg-card border border-border rounded-2xl p-5 shadow-2xs space-y-4">
              <div className="border-b border-border pb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-primary/8 text-primary flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4" />
                  </div>
                  <h3 className="font-extrabold text-foreground text-sm font-display">Product Media</h3>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    imageUrls.length >= MAX_PRODUCT_IMAGES
                      ? 'bg-warning/8 text-warning border-warning/30'
                      : 'bg-primary/8 text-primary border-primary/30'
                  }`}
                >
                  {imageUrls.length} / {MAX_PRODUCT_IMAGES} Images
                </span>
              </div>

              {/* Product Image Input & Multi-Image Gallery Display */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground block">
                    Product Images (Up to {MAX_PRODUCT_IMAGES}) <span className="text-destructive">*</span>
                  </label>
                  <span className="text-[10px] font-semibold text-muted-foreground">
                    First image is Primary / Cover
                  </span>
                </div>

                {/* Thumbnail Gallery Preview */}
                {imageUrls.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="relative group rounded-xl overflow-hidden border border-border aspect-[4/3] bg-muted">
                      <OptimizedImage
                        src={imageUrls[0]}
                        alt="Primary Cover Product Preview"
                        sizes="(max-width: 1024px) 100vw, 400px"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-2 left-2 px-2.5 py-1 rounded-full bg-primary text-primary-foreground text-[10px] font-extrabold uppercase tracking-wider shadow-xs">
                        Primary / Cover
                      </span>
                      <Button
                        type="button"
                        aria-label="Remove product image 1"
                        onClick={() => handleRemoveImage(0)}
                        variant="ghost" size="icon-sm" className="absolute top-2 right-2 rounded-full"
                        title="Remove image"
                      >
                        <X />
                      </Button>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      {imageUrls.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className={`relative group rounded-lg overflow-hidden border aspect-square bg-muted ${
                            idx === 0 ? 'border-primary ring-2 ring-ring/20' : 'border-border'
                          }`}
                        >
                          <OptimizedImage
                            src={url}
                            alt={`Product thumbnail ${idx + 1}`}
                            sizes="96px"
                            className="w-full h-full object-cover"
                          />
                          {idx === 0 ? (
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-primary text-primary-foreground text-[8px] font-black uppercase">
                              Cover
                            </span>
                          ) : (
                            <Button
                              type="button"
                              onClick={() => handleSetPrimaryImage(idx)}
                              aria-label={`Set image ${idx + 1} as cover`}
                              variant="ghost" size="sm" className="absolute bottom-1 left-1 right-1 opacity-0 group-hover:opacity-100"
                            >
                              Set Cover
                            </Button>
                          )}
                          <Button
                            type="button"
                            aria-label={`Remove thumbnail ${idx + 1}`}
                            onClick={() => handleRemoveImage(idx)}
                            variant="ghost" size="icon-xs" className="absolute top-1 right-1 rounded-full"
                            title="Remove image"
                          >
                            <X />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Multi-file upload dropzone */}
                {imageUrls.length < MAX_PRODUCT_IMAGES ? (
                  <div className="border-2 border-dashed border-border hover:border-primary transition-colors rounded-xl p-5 text-center cursor-pointer relative bg-muted group">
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
                      <div className="w-9 h-9 rounded-xl bg-primary/8 text-primary flex items-center justify-center mx-auto group-hover:scale-110 transition-transform">
                        <Upload className="w-4 h-4" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-foreground">
                          {isUploadingImage ? 'Uploading Images...' : 'Upload Product Images (Up to 5)'}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          JPEG, PNG, WEBP up to 10MB · {MAX_PRODUCT_IMAGES - imageUrls.length}{' '}
                          {MAX_PRODUCT_IMAGES - imageUrls.length === 1 ? 'slot' : 'slots'} remaining
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-warning/30 bg-warning/6 px-3.5 py-2.5 text-center">
                    <p className="text-[11px] font-bold text-warning">
                      Maximum {MAX_PRODUCT_IMAGES} images reached (5/5). Remove an image to upload another.
                    </p>
                  </div>
                )}

                {/* Direct Image URL input */}
                <div className="space-y-1.5">
                  <p className="text-[10px] text-muted-foreground font-bold text-center uppercase">
                    Or Add Direct Image URL (Max {MAX_PRODUCT_IMAGES})
                  </p>
                  <div className="flex items-center gap-2">
                    <Input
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
                      className="flex-1 min-w-0"
                    />
                    <Button
                      type="button"
                      onClick={handleAddImageUrl}
                      disabled={imageUrls.length >= MAX_PRODUCT_IMAGES}
                    >
                      Add URL
                    </Button>
                  </div>
                </div>
              </div>

              {/* Product Video Optional Url */}
              <div className="space-y-2 pt-2 border-t border-border">
                <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
                  <Video className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>Product Video URL (Optional)</span>
                </label>
                <Input
                  type="text"
                  placeholder="https://youtube.com/watch?v=..."
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                />
              </div>
            </div>

            {/* Card 5: Visual Marketing Triggers & Campaigns */}
            <div className="bg-card border border-border rounded-2xl p-5 shadow-2xs space-y-4">
              <div className="border-b border-border pb-3 flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-primary/8 text-primary flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <h3 className="font-extrabold text-foreground text-sm font-display">Marketing Triggers</h3>
              </div>

              {/* 3. CUSTOM CAMPAIGN DROPDOWN SELECTOR WITH BANNERS */}
              <div className="space-y-1.5 relative">
                <label className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground block">
                  Assign to Special Offer Campaign
                </label>

                {isCampaignOpen && (
                  <div className="fixed inset-0 z-30" onClick={() => setIsCampaignOpen(false)} />
                )}

                <button
                  type="button"
                  onClick={() => setIsCampaignOpen(!isCampaignOpen)}
                  className="w-full px-4 py-2 bg-card rounded-xl border border-border text-xs flex items-center justify-between text-foreground hover:border-primary/30 transition-all cursor-pointer relative z-30 min-h-[46px]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <OptimizedImage
                      src={activeCampaignObj?.bannerImage || 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&q=80&w=200'}
                      alt={activeCampaignObj?.campaignName || 'No Campaign'}
                      sizes="40px"
                      className="w-10 h-6 object-cover rounded-md border border-border shrink-0"
                    />
                    <div className="text-left min-w-0">
                      <p className="font-bold text-foreground truncate">{activeCampaignObj?.campaignName || 'None (Independent)'}</p>
                      {activeCampaignObj && (
                        <p className="text-[9px] text-muted-foreground truncate">{activeCampaignObj.badgeText}</p>
                      )}
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                </button>

                {isCampaignOpen && (
                  <div className="absolute z-40 left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-lg max-h-60 overflow-y-auto py-1 animate-in fade-in slide-in-from-top-2 duration-100">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOfferId('');
                        setIsCampaignOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 hover:bg-muted transition-all text-left border-b border-border"
                    >
                      <div className="w-10 h-6 rounded-md bg-muted border border-border flex items-center justify-center shrink-0 text-muted-foreground text-[9px] font-bold">
                        IND
                      </div>
                      <div>
                        <p className="font-bold text-foreground text-xs">None (Independent Product)</p>
                        <p className="text-[10px] text-muted-foreground">Regular self-contained catalog product</p>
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
                        className="w-full flex items-center gap-3.5 px-4 py-2.5 hover:bg-muted transition-all text-left"
                      >
                        {o.bannerImage ? (
                          <OptimizedImage
                            src={o.bannerImage}
                            alt={o.campaignName}
                            sizes="48px"
                            className="w-12 h-7 object-cover rounded-md bg-muted border border-border shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-7 rounded-md bg-primary/8 border border-primary/30 flex items-center justify-center shrink-0 text-primary text-[9px] font-bold">
                            OFFER
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-foreground text-xs truncate">{o.campaignName}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{o.badgeText} · {o.description}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Save Card Buttons */}
            <div className="bg-card border border-border rounded-2xl p-4 shadow-2xs space-y-3">
              <Button
                type="submit"
                disabled={isSubmitting}
                size="lg" className="w-full"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin"></span>
                    <span>{isEditMode ? 'Updating Product...' : 'Publishing Product...'}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isEditMode ? 'Update & Save Changes' : 'Publish & Go Live'}</span>
                  </>
                )}
              </Button>
              <Button
                type="button"
                onClick={onBackToDashboard}
                variant="outline" size="lg" className="w-full"
              >
                Cancel & Return
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

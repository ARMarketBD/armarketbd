import React, { useState, useEffect } from 'react';
import {
  Save,
  CheckCircle2,
  AlertCircle,
  Sliders,
  ToggleLeft,
  ToggleRight,
  Sparkles,
  Shield,
  Layers,
  FileText,
  DollarSign,
  Truck,
  PhoneCall,
  Flame,
  Tag,
  CreditCard,
  Plus,
  Edit2,
  Trash2,
  Image as ImageIcon,
  Upload,
  Share2,
  ExternalLink,
  Eye,
  Info,
  X,
  RotateCcw,
  Globe,
  LayoutDashboard,
  Store,
  Receipt,
  Loader2,
  Link2,
  EyeOff,
  ArrowUp,
  ArrowDown,
  MapPin,
  Phone,
  Mail,
  Clock,
} from 'lucide-react';
import { AdminViewKey } from '../AdminSidebar';
import {
  sliderService,
  MainSliderItem,
  SideBannerItem,
  CategoryBannerItem,
} from '../../../services/sliderService';
import { uploadOptimizedImage, isSupportedImageFile } from '../../../services/imageUploadService';
import {
  BrandingSlot,
  DEFAULT_FOOTER_BRAND_DESCRIPTION,
  DEFAULT_FOOTER_COMPANY_ADDRESS,
  DEFAULT_FOOTER_CONTACT_EMAIL,
  DEFAULT_FOOTER_CONTACT_PHONE,
  DEFAULT_FOOTER_CONTACT_HOURS,
  DEFAULT_FOOTER_COPYRIGHT_TEXT,
  DEFAULT_FOOTER_LEGAL_LINKS,
  FooterLegalLinkItem,
  FooterSocialLinkItem,
  SOCIAL_PLATFORM_PRESETS,
  SiteBranding,
  SocialPlatform,
  fetchAdminMarketplaceSettings,
  fetchSiteBranding,
  getCachedSiteBranding,
  resetBrandingLogo,
  saveAdminMarketplaceSettings,
  uploadBrandingLogo,
  validateBrandingClientFile,
  validateFooterLinkClientUrl,
  validateSocialLinkClientUrl,
} from '../../../services/brandingService';
import { FooterLinkEditorModal } from '../FooterLinkEditorModal';
import { SocialLinkEditorModal } from '../SocialLinkEditorModal';
import { SocialPlatformIcon } from '../../SocialPlatformIcon';
import { stripHtmlToPlainText } from '../../../utils/safeRichText';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission, mapViewKeyToModule } from '../../../utils/rbacCatalog';

interface GeneralModuleViewProps {
  viewKey: AdminViewKey;
  onShowToast: (msg: string) => void;
  onNavigateView: (key: AdminViewKey) => void;
}

export const GeneralModuleView: React.FC<GeneralModuleViewProps> = ({
  viewKey,
  onShowToast,
  onNavigateView,
}) => {
  const { user } = useAuth();
  const rbacModuleKey = mapViewKeyToModule(viewKey) || 'marketplace-settings';
  const canEdit = hasModuleActionPermission(user, rbacModuleKey, 'edit');
  // Module Metadata Dictionary
  const moduleMeta: Record<
    string,
    { title: string; category: string; description: string; defaultField: string; icon: any }
  > = {
    'advance-payment': {
      title: 'Advance Payment & Escrow Rules',
      category: 'Marketplace & E-commerce',
      description: 'Configure mandatory advance payments for wholesale bulk orders and factory direct imports to prevent order cancellations.',
      defaultField: '20% Required Advance for Bulk Orders over ৳10,000',
      icon: CreditCard,
    },
    'manage-feed-post': {
      title: 'Manage Feed Posts',
      category: 'Marketplace & E-commerce',
      description: 'Approve, moderate, pin, or remove posts submitted by sellers and buyers on the public AR Market community feed.',
      defaultField: 'Auto-approve posts from verified sellers',
      icon: Layers,
    },
    'manage-market-feed': {
      title: 'Manage Market Feed Algorithm',
      category: 'Marketplace & E-commerce',
      description: 'Configure algorithmic post distribution, trending post weights, and sponsored product placement intervals in the public feed.',
      defaultField: 'Feed Algorithm: Engagement & Freshness Weighted',
      icon: Sliders,
    },
    'special-offers': {
      title: 'Special Offers & Flash Sales',
      category: 'Marketplace & E-commerce',
      description: 'Manage homepage flash deals, wholesale bulk tier discounts, and seasonal clearance events.',
      defaultField: 'Flash Sale: Active 20% off Summer Clearance',
      icon: Flame,
    },
    'commission-settings': {
      title: 'Merchant Commission Settings',
      category: 'Marketplace & E-commerce',
      description: 'Define platform commission percentages for retail sales (5%), wholesale transactions (3%), and direct imports (4%).',
      defaultField: 'Retail Commission: 5.0% · Wholesale: 3.0%',
      icon: DollarSign,
    },
    'delivery-settings': {
      title: 'Courier & Delivery Settings',
      category: 'Marketplace & E-commerce',
      description: 'Configure shipping zones (Dhaka Metro ৳60, Suburb ৳100, Outside Dhaka ৳120), courier APIs (Pathao, Steadfast, RedX), and free shipping thresholds.',
      defaultField: 'Dhaka Metro: ৳60 · Outside Dhaka: ৳120',
      icon: Truck,
    },
    'confirmation-calls': {
      title: 'Order Confirmation Calls Workflow',
      category: 'Marketplace & E-commerce',
      description: 'Configure automated IVR calls and manual agent verification prompts for Cash on Delivery (COD) orders before warehouse dispatch.',
      defaultField: 'Call Verification: Enabled for all COD orders > ৳1,500',
      icon: PhoneCall,
    },
    category: {
      title: 'Category Taxonomy Management',
      category: 'Marketplace & E-commerce',
      description: 'Manage category taxonomy across Retail, Wholesale, and Import segments (Electronics, Apparel, Ceramics, Kitchenware, Industrial).',
      defaultField: '16 Active Taxonomy Categories',
      icon: Layers,
    },
    brand: {
      title: 'Brand Directory Management',
      category: 'Marketplace & E-commerce',
      description: 'Manage certified brand partners, manufacturer authorization letters, and featured brand badge listings.',
      defaultField: '12 Official Brand Partners Indexed',
      icon: Tag,
    },
    coupon: {
      title: 'Discount Coupons & Vouchers',
      category: 'Marketplace & E-commerce',
      description: 'Create promotional voucher codes, percentage discounts, maximum rebate limits, and usage limits per buyer account.',
      defaultField: 'Promo Vouchers & Custom Discounts',
      icon: Tag,
    },
    'manage-product': {
      title: 'Global Product Catalog Manager',
      category: 'Marketplace & E-commerce',
      description: 'Oversee all multi-vendor products, override prices, inspect inventory reserves, and flag unapproved items.',
      defaultField: 'Global Catalog: 48 Verified Products Active',
      icon: Layers,
    },
    'marketplace-settings': {
      title: 'Marketplace Governance Settings',
      category: 'Marketplace & E-commerce',
      description: 'Platform policies, minimum vendor payout thresholds, buyer dispute windows, and automated return authorizations.',
      defaultField: 'Minimum Payout Threshold: ৳1,000 via bKash/Bank',
      icon: Sliders,
    },
    'role-permission': {
      title: 'Role & Permission Matrix (RBAC)',
      category: 'User & Admin Management',
      description: 'Manage permissions for Super Admin, Operations Manager, Finance Auditor, Customer Support, Verified Seller, and Buyer.',
      defaultField: 'RBAC Enforcement: Strict Server-Authoritative Middleware',
      icon: Shield,
    },
    'admin-management': {
      title: 'Administrator Accounts & Access',
      category: 'User & Admin Management',
      description: 'Manage authorized super administrators, delegate sub-permissions, and audit credentials security.',
      defaultField: 'Active Super Admin Profile',
      icon: Shield,
    },
    'chat-settings': {
      title: 'Real-time Buyer-Seller Chat Settings',
      category: 'Platform & System Settings',
      description: 'Configure WebSocket direct messaging, maximum image attachment size, and automated merchant business hours auto-reply.',
      defaultField: 'Chat Protocol: Enabled with real-time websocket relay',
      icon: Layers,
    },
    'social-footer': {
      title: 'Social Media & Footer Links',
      category: 'Platform & System Settings',
      description: 'Configure official Facebook page, WhatsApp support group, YouTube channel, and footer column link hierarchy.',
      defaultField: 'WhatsApp: +880 1711-000000 · Facebook: @armarketbd',
      icon: Share2,
    },
    'social-footer-links': {
      title: 'Social Media & Footer Links',
      category: 'Platform & System Settings',
      description: 'Configure official Facebook page, WhatsApp support group, YouTube channel, and footer column link hierarchy.',
      defaultField: 'WhatsApp: +880 1711-000000 · Facebook: @armarketbd',
      icon: Share2,
    },
    'slider-settings': {
      title: 'SLIDER SETTINGS',
      category: 'Platform & System Settings',
      description: 'Upload, manage, and configure homepage main hero carousel sliders and right-side promo cards.',
      defaultField: 'Live Sliders Synchronized',
      icon: Sliders,
    },
    'review-rating': {
      title: 'Review & Rating Governance',
      category: 'Platform & System Settings',
      description: 'Require verified purchase to review, configure automated profanity filtering, and manage review dispute appeals.',
      defaultField: 'Verified Purchase Required: Yes (Anti-fake review shield)',
      icon: Sparkles,
    },
  };

  const meta = moduleMeta[viewKey] || {
    title: viewKey.replace(/-/g, ' ').toUpperCase(),
    category: 'System Settings',
    description: 'Manage settings and preferences for this administrative module.',
    defaultField: 'Operational',
    icon: Sliders,
  };

  const Icon = meta.icon;

  // Local state for generic module settings
  const [toggleActive, setToggleActive] = useState(true);
  const [fieldVal, setFieldVal] = useState(meta.defaultField);
  const [notes, setNotes] = useState('Configuration aligned with AR Market BD production standards.');
  const [saving, setSaving] = useState(false);

  // Marketplace Branding & Governance state
  const [branding, setBranding] = useState<SiteBranding>(() => getCachedSiteBranding());
  const [loadingMarketplaceState, setLoadingMarketplaceState] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<BrandingSlot | null>(null);
  const [resettingSlot, setResettingSlot] = useState<BrandingSlot | null>(null);
  const [slotErrors, setSlotErrors] = useState<Partial<Record<BrandingSlot, string>>>({});
  const [marketplaceLoadError, setMarketplaceLoadError] = useState<string | null>(null);
  const [footerLinks, setFooterLinks] = useState<FooterLegalLinkItem[]>(() =>
    (getCachedSiteBranding().footerLegalLinks || DEFAULT_FOOTER_LEGAL_LINKS).map((item) => ({
      ...item,
    }))
  );
  const [footerCopyrightText, setFooterCopyrightText] = useState<string>(
    () => getCachedSiteBranding().footerCopyrightText || DEFAULT_FOOTER_COPYRIGHT_TEXT
  );
  const [footerBrandDescription, setFooterBrandDescription] = useState<string>(
    () => getCachedSiteBranding().footerBrandDescription || DEFAULT_FOOTER_BRAND_DESCRIPTION
  );
  const [footerCompanyAddress, setFooterCompanyAddress] = useState<string>(
    () => getCachedSiteBranding().footerCompanyAddress || DEFAULT_FOOTER_COMPANY_ADDRESS
  );
  const [footerContactPhone, setFooterContactPhone] = useState<string>(
    () => getCachedSiteBranding().footerContactPhone ?? DEFAULT_FOOTER_CONTACT_PHONE
  );
  const [footerContactEmail, setFooterContactEmail] = useState<string>(
    () => getCachedSiteBranding().footerContactEmail ?? DEFAULT_FOOTER_CONTACT_EMAIL
  );
  const [footerContactHours, setFooterContactHours] = useState<string>(
    () => getCachedSiteBranding().footerContactHours ?? DEFAULT_FOOTER_CONTACT_HOURS
  );
  const [footerSocialLinks, setFooterSocialLinks] = useState<FooterSocialLinkItem[]>(() =>
    (getCachedSiteBranding().footerSocialLinks || []).map((item) => ({ ...item }))
  );
  const [footerValidationError, setFooterValidationError] = useState<string | null>(null);
  const [isFooterLinkModalOpen, setIsFooterLinkModalOpen] = useState(false);
  const [footerLinkModalMode, setFooterLinkModalMode] = useState<'add' | 'edit'>('add');
  const [editingFooterLink, setEditingFooterLink] = useState<FooterLegalLinkItem | null>(null);
  const [savingFooterModal, setSavingFooterModal] = useState(false);

  const [isSocialLinkModalOpen, setIsSocialLinkModalOpen] = useState(false);
  const [socialLinkModalMode, setSocialLinkModalMode] = useState<'add' | 'edit'>('add');
  const [editingSocialLink, setEditingSocialLink] = useState<FooterSocialLinkItem | null>(null);
  const [presetSocialPlatform, setPresetSocialPlatform] = useState<SocialPlatform>('facebook');
  const [savingSocialModal, setSavingSocialModal] = useState(false);
  const [registerImageUploading, setRegisterImageUploading] = useState<'woman' | 'memorial' | null>(null);

  // Sub-tab for Social & Footer vs Slider Settings
  const [socialSubTab, setSocialSubTab] = useState<'social-footer' | 'slider-settings'>(() => {
    if (viewKey === 'social-footer-links') return 'social-footer';
    return 'slider-settings';
  });

  useEffect(() => {
    if (viewKey === 'social-footer-links') {
      setSocialSubTab('social-footer');
    } else if (viewKey === 'slider-settings') {
      setSocialSubTab('slider-settings');
    }

    if (viewKey === 'marketplace-settings') {
      let active = true;
      setLoadingMarketplaceState(true);
      setMarketplaceLoadError(null);
      setFooterValidationError(null);
      fetchAdminMarketplaceSettings()
        .then((state) => {
          if (!active) return;
          setBranding(state.branding);
          setFooterLinks(
            (state.branding.footerLegalLinks || DEFAULT_FOOTER_LEGAL_LINKS).map((item) => ({
              ...item,
            }))
          );
          setFooterCopyrightText(
            state.branding.footerCopyrightText || DEFAULT_FOOTER_COPYRIGHT_TEXT
          );
          setFooterBrandDescription(
            state.branding.footerBrandDescription || DEFAULT_FOOTER_BRAND_DESCRIPTION
          );
          setFooterCompanyAddress(
            state.branding.footerCompanyAddress || DEFAULT_FOOTER_COMPANY_ADDRESS
          );
          setFooterContactPhone(
            state.branding.footerContactPhone ?? DEFAULT_FOOTER_CONTACT_PHONE
          );
          setFooterContactEmail(
            state.branding.footerContactEmail ?? DEFAULT_FOOTER_CONTACT_EMAIL
          );
          setFooterContactHours(
            state.branding.footerContactHours ?? DEFAULT_FOOTER_CONTACT_HOURS
          );
          setFooterSocialLinks(
            (state.branding.footerSocialLinks || []).map((item) => ({ ...item }))
          );
        })
        .catch((err: any) => {
          if (!active) return;
          setMarketplaceLoadError(err?.message || 'Unable to load marketplace settings.');
        })
        .finally(() => {
          if (active) setLoadingMarketplaceState(false);
        });
      return () => {
        active = false;
      };
    } else {
      setFieldVal(meta.defaultField);
    }
  }, [viewKey]);

  // Slider Manager States
  const [mainSliders, setMainSliders] = useState<MainSliderItem[]>([]);
  const [sideBanners, setSideBanners] = useState<SideBannerItem[]>([]);
  const [categoryBanners, setCategoryBanners] = useState<CategoryBannerItem[]>([]);

  // Modal / Form States for Main Slider
  const [isMainModalOpen, setIsMainModalOpen] = useState(false);
  const [editingMainId, setEditingMainId] = useState<string | null>(null);
  const [mainBadge, setMainBadge] = useState('AR Market BD');
  const [mainTitle, setMainTitle] = useState('');
  const [mainDesktopTitle, setMainDesktopTitle] = useState('');
  const [mainSubheading, setMainSubheading] = useState('');
  const [mainDescription, setMainDescription] = useState('');
  const [mainImageUrl, setMainImageUrl] = useState('');
  const [mainCtaText, setMainCtaText] = useState('Shop Now');
  const [mainCtaLink, setMainCtaLink] = useState('/shop');

  // Modal / Form States for Side Banner
  const [isSideModalOpen, setIsSideModalOpen] = useState(false);
  const [editingSideId, setEditingSideId] = useState<string | null>(null);
  const [sideBadge, setSideBadge] = useState('AI ASSISTANT');
  const [sideTitle, setSideTitle] = useState('');
  const [sideSubtitle, setSideSubtitle] = useState('Meet Sobai AI');
  const [sideDescription, setSideDescription] = useState('');
  const [sideImageUrl, setSideImageUrl] = useState('');
  const [sideCtaText, setSideCtaText] = useState('Chat Now');
  const [sideCtaLink, setSideCtaLink] = useState('chat-ai');
  const [sideBadgeColor, setSideBadgeColor] = useState('#0f766e');

  // Modal / Form States for Category Banner
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryImageUrl, setCategoryImageUrl] = useState('');

  // Load Sliders on mount
  useEffect(() => {
    loadSliders();
  }, []);

  const loadSliders = () => {
    setMainSliders(sliderService.getMainSliders());
    setSideBanners(sliderService.getSideBanners());
    setCategoryBanners(sliderService.getCategoryBanners());
  };

  const handleOpenAddCategory = () => {
    setEditingCategoryId(null);
    setCategoryImageUrl('');
    setIsCategoryModalOpen(true);
  };

  const handleOpenEditCategory = (item: CategoryBannerItem) => {
    setEditingCategoryId(item.id);
    setCategoryImageUrl(item.imageUrl);
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategoryBannerModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryImageUrl.trim()) {
      onShowToast('Please select or paste an image URL for the Category Banner.');
      return;
    }

    if (editingCategoryId) {
      sliderService.updateCategoryBanner(editingCategoryId, {
        imageUrl: categoryImageUrl,
      });
      onShowToast('Category Banner updated successfully!');
    } else {
      sliderService.addCategoryBanner({
        imageUrl: categoryImageUrl,
        isActive: true,
      });
      onShowToast('New Category Banner published!');
    }

    setIsCategoryModalOpen(false);
    loadSliders();
  };

  const handleToggleCategoryStatus = (item: CategoryBannerItem) => {
    if (!canEdit) return;
    sliderService.updateCategoryBanner(item.id, { isActive: !item.isActive });
    onShowToast(`Category banner status changed to ${!item.isActive ? 'Active' : 'Disabled'}.`);
    loadSliders();
  };

  const handleDeleteCategoryBanner = (item: CategoryBannerItem) => {
    if (!canEdit) return;
    if (window.confirm('Are you sure you want to delete this Category Banner?')) {
      sliderService.deleteCategoryBanner(item.id);
      onShowToast('Category Banner deleted successfully.');
      loadSliders();
    }
  };

  const syncBrandStateFromResponse = (updatedBranding: SiteBranding) => {
    setBranding(updatedBranding);
    if (updatedBranding.footerLegalLinks) {
      setFooterLinks(updatedBranding.footerLegalLinks.map((item) => ({ ...item })));
    }
    if (updatedBranding.footerCopyrightText) {
      setFooterCopyrightText(updatedBranding.footerCopyrightText);
    }
    if (updatedBranding.footerBrandDescription) {
      setFooterBrandDescription(updatedBranding.footerBrandDescription);
    }
    if (updatedBranding.footerCompanyAddress) {
      setFooterCompanyAddress(updatedBranding.footerCompanyAddress);
    }
    if (updatedBranding.footerContactPhone !== undefined) {
      setFooterContactPhone(updatedBranding.footerContactPhone);
    }
    if (updatedBranding.footerContactEmail !== undefined) {
      setFooterContactEmail(updatedBranding.footerContactEmail);
    }
    if (updatedBranding.footerContactHours !== undefined) {
      setFooterContactHours(updatedBranding.footerContactHours);
    }
    if (updatedBranding.footerSocialLinks) {
      setFooterSocialLinks(updatedBranding.footerSocialLinks.map((item) => ({ ...item })));
    }
  };

  const persistFooterLinksMutation = async (
    nextLinks: FooterLegalLinkItem[],
    successToast?: string
  ) => {
    const updated = await saveAdminMarketplaceSettings({
      footerLegalLinks: nextLinks,
    });
    setBranding(updated.branding);
    setFooterLinks(
      (updated.branding.footerLegalLinks || nextLinks).map((item) => ({ ...item }))
    );
    if (successToast) {
      onShowToast(successToast);
    }
  };

  const persistSocialLinksMutation = async (
    nextSocials: FooterSocialLinkItem[],
    successToast?: string
  ) => {
    const updated = await saveAdminMarketplaceSettings({
      footerSocialLinks: nextSocials,
    });
    setBranding(updated.branding);
    setFooterSocialLinks(
      (updated.branding.footerSocialLinks || nextSocials).map((item) => ({ ...item }))
    );
    if (successToast) {
      onShowToast(successToast);
    }
  };

  const handleOpenAddFooterLinkModal = () => {
    if (footerLinks.length >= 20) {
      const msg = 'Maximum of 20 footer links allowed.';
      setFooterValidationError(msg);
      onShowToast(msg);
      return;
    }
    setFooterValidationError(null);
    setFooterLinkModalMode('add');
    setEditingFooterLink(null);
    setIsFooterLinkModalOpen(true);
  };

  const handleOpenEditFooterLinkModal = (item: FooterLegalLinkItem) => {
    setFooterValidationError(null);
    setFooterLinkModalMode('edit');
    setEditingFooterLink({ ...item });
    setIsFooterLinkModalOpen(true);
  };

  const handleSaveFooterLinkFromModal = async (savedItem: FooterLegalLinkItem) => {
    const nextLinks =
      footerLinkModalMode === 'edit' && editingFooterLink
        ? footerLinks.map((item) => (item.id === editingFooterLink.id ? savedItem : item))
        : [...footerLinks, savedItem];

    setSavingFooterModal(true);
    try {
      await persistFooterLinksMutation(
        nextLinks,
        footerLinkModalMode === 'edit'
          ? 'Footer link and page content updated!'
          : 'New footer link and page content added!'
      );
      setIsFooterLinkModalOpen(false);
      setEditingFooterLink(null);
    } catch (err: any) {
      const msg = err?.message || 'Failed to save footer link.';
      setFooterValidationError(msg);
      onShowToast(msg);
      throw err;
    } finally {
      setSavingFooterModal(false);
    }
  };

  const handleToggleFooterLinkVisibility = async (item: FooterLegalLinkItem) => {
    setFooterValidationError(null);
    const nextLinks = footerLinks.map((entry) =>
      entry.id === item.id ? { ...entry, visible: !entry.visible } : entry
    );
    setFooterLinks(nextLinks);
    try {
      await persistFooterLinksMutation(
        nextLinks,
        `${item.label} is now ${!item.visible ? 'visible' : 'hidden'} in the footer.`
      );
    } catch (err: any) {
      setFooterLinks(footerLinks);
      const msg = err?.message || 'Failed to update footer link visibility.';
      setFooterValidationError(msg);
      onShowToast(msg);
    }
  };

  const handleMoveFooterLink = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= footerLinks.length) return;
    setFooterValidationError(null);
    const nextLinks = [...footerLinks];
    const [moved] = nextLinks.splice(index, 1);
    nextLinks.splice(targetIndex, 0, moved);
    setFooterLinks(nextLinks);
    try {
      await persistFooterLinksMutation(nextLinks);
    } catch (err: any) {
      setFooterLinks(footerLinks);
      const msg = err?.message || 'Failed to reorder footer links.';
      setFooterValidationError(msg);
      onShowToast(msg);
    }
  };

  const handleRemoveFooterLink = async (id: string) => {
    if (footerLinks.length <= 1) {
      const msg = 'At least one footer link must remain configured.';
      setFooterValidationError(msg);
      onShowToast(msg);
      return;
    }
    setFooterValidationError(null);
    const nextLinks = footerLinks.filter((item) => item.id !== id);
    setFooterLinks(nextLinks);
    try {
      await persistFooterLinksMutation(nextLinks, 'Footer link removed.');
    } catch (err: any) {
      setFooterLinks(footerLinks);
      const msg = err?.message || 'Failed to remove footer link.';
      setFooterValidationError(msg);
      onShowToast(msg);
    }
  };

  const handleRestoreDefaultFooterLinks = async () => {
    setFooterValidationError(null);
    const defaults = DEFAULT_FOOTER_LEGAL_LINKS.map((item) => ({ ...item }));
    setFooterLinks(defaults);
    try {
      await persistFooterLinksMutation(defaults, 'Default footer links restored.');
    } catch (err: any) {
      setFooterLinks(footerLinks);
      const msg = err?.message || 'Failed to restore default footer links.';
      setFooterValidationError(msg);
      onShowToast(msg);
    }
  };

  const handleOpenAddSocialLinkModal = (platform: SocialPlatform = 'facebook') => {
    if (footerSocialLinks.length >= 20) {
      const msg = 'Maximum of 20 social media links allowed.';
      setFooterValidationError(msg);
      onShowToast(msg);
      return;
    }
    setFooterValidationError(null);
    setSocialLinkModalMode('add');
    setPresetSocialPlatform(platform);
    setEditingSocialLink(null);
    setIsSocialLinkModalOpen(true);
  };

  const handleOpenEditSocialLinkModal = (item: FooterSocialLinkItem) => {
    setFooterValidationError(null);
    setSocialLinkModalMode('edit');
    setEditingSocialLink({ ...item });
    setIsSocialLinkModalOpen(true);
  };

  const handleSaveSocialLinkFromModal = async (savedItem: FooterSocialLinkItem) => {
    const nextSocials =
      socialLinkModalMode === 'edit' && editingSocialLink
        ? footerSocialLinks.map((item) => (item.id === editingSocialLink.id ? savedItem : item))
        : [...footerSocialLinks, savedItem];

    setSavingSocialModal(true);
    try {
      await persistSocialLinksMutation(
        nextSocials,
        socialLinkModalMode === 'edit'
          ? `${savedItem.label} social link updated!`
          : `${savedItem.label} social link added!`
      );
      setIsSocialLinkModalOpen(false);
      setEditingSocialLink(null);
    } catch (err: any) {
      const msg = err?.message || 'Failed to save social media link.';
      setFooterValidationError(msg);
      onShowToast(msg);
      throw err;
    } finally {
      setSavingSocialModal(false);
    }
  };

  const handleToggleSocialLinkVisibility = async (item: FooterSocialLinkItem) => {
    setFooterValidationError(null);
    const nextSocials = footerSocialLinks.map((entry) =>
      entry.id === item.id ? { ...entry, visible: !entry.visible } : entry
    );
    setFooterSocialLinks(nextSocials);
    try {
      await persistSocialLinksMutation(
        nextSocials,
        `${item.label} social link is now ${!item.visible ? 'visible' : 'hidden'} in the footer.`
      );
    } catch (err: any) {
      setFooterSocialLinks(footerSocialLinks);
      const msg = err?.message || 'Failed to update social link visibility.';
      setFooterValidationError(msg);
      onShowToast(msg);
    }
  };

  const handleMoveSocialLink = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= footerSocialLinks.length) return;
    setFooterValidationError(null);
    const nextSocials = [...footerSocialLinks];
    const [moved] = nextSocials.splice(index, 1);
    nextSocials.splice(targetIndex, 0, moved);
    setFooterSocialLinks(nextSocials);
    try {
      await persistSocialLinksMutation(nextSocials);
    } catch (err: any) {
      setFooterSocialLinks(footerSocialLinks);
      const msg = err?.message || 'Failed to reorder social links.';
      setFooterValidationError(msg);
      onShowToast(msg);
    }
  };

  const handleRemoveSocialLink = async (id: string) => {
    setFooterValidationError(null);
    const nextSocials = footerSocialLinks.filter((item) => item.id !== id);
    setFooterSocialLinks(nextSocials);
    try {
      await persistSocialLinksMutation(nextSocials, 'Social media link removed.');
    } catch (err: any) {
      setFooterSocialLinks(footerSocialLinks);
      const msg = err?.message || 'Failed to remove social media link.';
      setFooterValidationError(msg);
      onShowToast(msg);
    }
  };

  const handleRestoreDefaultBrandContact = () => {
    setFooterValidationError(null);
    setFooterBrandDescription(DEFAULT_FOOTER_BRAND_DESCRIPTION);
    setFooterCompanyAddress(DEFAULT_FOOTER_COMPANY_ADDRESS);
    setFooterContactPhone(DEFAULT_FOOTER_CONTACT_PHONE);
    setFooterContactEmail(DEFAULT_FOOTER_CONTACT_EMAIL);
    setFooterContactHours(DEFAULT_FOOTER_CONTACT_HOURS);
  };

  const handleRestoreDefaultCopyright = () => {
    setFooterValidationError(null);
    setFooterCopyrightText(DEFAULT_FOOTER_COPYRIGHT_TEXT);
  };

  const handleSave = async () => {
    if (!canEdit) {
      onShowToast('You have read-only access to this module.');
      return;
    }
    if (viewKey === 'marketplace-settings') {
      if (footerLinks.length === 0) {
        const msg = 'At least one footer link is required.';
        setFooterValidationError(msg);
        onShowToast(msg);
        return;
      }

      const normalizedLinks: FooterLegalLinkItem[] = [];
      for (let i = 0; i < footerLinks.length; i += 1) {
        const item = footerLinks[i];
        const cleanLabel = item.label.replace(/[<>]/g, '').trim();
        if (!cleanLabel) {
          const msg = `Footer link #${i + 1} requires a display label.`;
          setFooterValidationError(msg);
          onShowToast(msg);
          return;
        }
        if (cleanLabel.length > 60) {
          const msg = `Footer link "${cleanLabel.slice(0, 20)}..." must be 60 characters or fewer.`;
          setFooterValidationError(msg);
          onShowToast(msg);
          return;
        }
        const urlCheck = validateFooterLinkClientUrl(item.url);
        if (!urlCheck.valid || !urlCheck.normalized) {
          const msg = `${cleanLabel}: ${urlCheck.error || 'Invalid URL'}`;
          setFooterValidationError(msg);
          onShowToast(msg);
          return;
        }
        normalizedLinks.push({
          ...item,
          label: cleanLabel,
          url: urlCheck.normalized,
        });
      }

      const cleanBrandDescription = footerBrandDescription.replace(/[<>]/g, '').trim();
      if (!cleanBrandDescription) {
        const msg = 'Footer brand description / tagline cannot be empty.';
        setFooterValidationError(msg);
        onShowToast(msg);
        return;
      }
      if (cleanBrandDescription.length > 500) {
        const msg = 'Footer brand description must be 500 characters or fewer.';
        setFooterValidationError(msg);
        onShowToast(msg);
        return;
      }

      const cleanCompanyAddress = footerCompanyAddress.replace(/[<>]/g, '').trim();
      if (!cleanCompanyAddress) {
        const msg = 'Company address cannot be empty.';
        setFooterValidationError(msg);
        onShowToast(msg);
        return;
      }
      if (cleanCompanyAddress.length > 300) {
        const msg = 'Company address must be 300 characters or fewer.';
        setFooterValidationError(msg);
        onShowToast(msg);
        return;
      }

      const cleanContactPhone = footerContactPhone.replace(/[<>]/g, '').trim();
      if (cleanContactPhone.length > 160) {
        const msg = 'Support phone line must be 160 characters or fewer.';
        setFooterValidationError(msg);
        onShowToast(msg);
        return;
      }

      const cleanContactEmail = footerContactEmail.replace(/[<>]/g, '').trim();
      if (cleanContactEmail.length > 160) {
        const msg = 'Contact email line must be 160 characters or fewer.';
        setFooterValidationError(msg);
        onShowToast(msg);
        return;
      }

      const cleanContactHours = footerContactHours.replace(/[<>]/g, '').trim();
      if (cleanContactHours.length > 160) {
        const msg = 'Working hours must be 160 characters or fewer.';
        setFooterValidationError(msg);
        onShowToast(msg);
        return;
      }

      const normalizedSocials: FooterSocialLinkItem[] = [];
      for (let i = 0; i < footerSocialLinks.length; i += 1) {
        const item = footerSocialLinks[i];
        const cleanLabel = item.label.replace(/[<>]/g, '').trim();
        if (!cleanLabel) {
          const msg = `Social link #${i + 1} requires a display label.`;
          setFooterValidationError(msg);
          onShowToast(msg);
          return;
        }
        const urlCheck = validateSocialLinkClientUrl(item.url);
        if (!urlCheck.valid || !urlCheck.normalized) {
          const msg = `${cleanLabel}: ${urlCheck.error || 'Invalid URL'}`;
          setFooterValidationError(msg);
          onShowToast(msg);
          return;
        }
        normalizedSocials.push({
          ...item,
          label: cleanLabel,
          url: urlCheck.normalized,
        });
      }

      const cleanCopyright = footerCopyrightText.replace(/[<>]/g, '').trim();
      if (!cleanCopyright) {
        const msg = 'Footer copyright & bottom bar text cannot be empty.';
        setFooterValidationError(msg);
        onShowToast(msg);
        return;
      }
      if (cleanCopyright.length > 300) {
        const msg = 'Footer copyright text must be 300 characters or fewer.';
        setFooterValidationError(msg);
        onShowToast(msg);
        return;
      }

      setFooterValidationError(null);
      setSaving(true);
      try {
        const updated = await saveAdminMarketplaceSettings({
          footerLegalLinks: normalizedLinks,
          footerCopyrightText: cleanCopyright,
          footerBrandDescription: cleanBrandDescription,
          footerCompanyAddress: cleanCompanyAddress,
          footerContactPhone: cleanContactPhone,
          footerContactEmail: cleanContactEmail,
          footerContactHours: cleanContactHours,
          footerSocialLinks: normalizedSocials,
        });
        syncBrandStateFromResponse(updated.branding);
        onShowToast('Marketplace Settings saved and synchronized!');
      } catch (err: any) {
        const msg = err?.message || 'Failed to save Marketplace Settings.';
        setFooterValidationError(msg);
        onShowToast(msg);
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    setTimeout(() => {
      setSaving(false);
      onShowToast(`${meta.title} updated successfully!`);
    }, 600);
  };

  const handleBrandingFileChange = async (
    slot: BrandingSlot,
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const validation = validateBrandingClientFile(file);
    if (!validation.valid) {
      const msg = validation.error || 'Only PNG, SVG, WebP, and ICO files are allowed.';
      setSlotErrors((prev) => ({ ...prev, [slot]: msg }));
      onShowToast(msg);
      return;
    }

    setSlotErrors((prev) => ({ ...prev, [slot]: undefined }));
    setUploadingSlot(slot);
    try {
      const nextBranding = await uploadBrandingLogo(slot, file);
      setBranding(nextBranding);
      onShowToast('Logo uploaded and applied across all mapped surfaces.');
    } catch (err: any) {
      const msg = err?.message || 'Logo upload failed.';
      setSlotErrors((prev) => ({ ...prev, [slot]: msg }));
      onShowToast(msg);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleCustomerRegisterImageUpload = async (
    kind: 'woman' | 'memorial',
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!isSupportedImageFile(file, false)) {
      onShowToast('Please select a valid image file (PNG, JPG, WebP, or AVIF).');
      return;
    }
    setRegisterImageUploading(kind);
    try {
      const uploaded = await uploadOptimizedImage(file, 'banners');
      const next = await saveAdminMarketplaceSettings(
        kind === 'woman'
          ? { customerRegisterWomanImageUrl: uploaded.url }
          : { customerRegisterMemorialImageUrl: uploaded.url }
      );
      // Re-read the public branding projection after saving so the customer page
      // receives the exact persisted URLs, not only the admin-side optimistic state.
      const publicBranding = await fetchSiteBranding(true);
      const savedUrl = kind === 'woman'
        ? publicBranding.customerRegisterWomanImageUrl
        : publicBranding.customerRegisterMemorialImageUrl;
      const expectedUrl = kind === 'woman' ? uploaded.url : uploaded.url;
      if (!savedUrl || savedUrl !== expectedUrl) {
        throw new Error('Image uploaded, but the saved registration image could not be confirmed. Please retry.');
      }
      setBranding({ ...next.branding, ...publicBranding });
      onShowToast(kind === 'woman' ? 'Customer registration portrait uploaded and published.' : 'Customer registration memorial image uploaded and published.');
    } catch (err: any) {
      onShowToast(err?.message || 'Customer registration image upload failed.');
    } finally {
      setRegisterImageUploading(null);
    }
  };

  const handleBrandingReset = async (slot: BrandingSlot, label: string) => {
    setSlotErrors((prev) => ({ ...prev, [slot]: undefined }));
    setResettingSlot(slot);
    try {
      const nextBranding = await resetBrandingLogo(slot);
      setBranding(nextBranding);
      onShowToast(`${label} restored to default AR Market BD branding.`);
    } catch (err: any) {
      const msg = err?.message || 'Failed to reset logo.';
      setSlotErrors((prev) => ({ ...prev, [slot]: msg }));
      onShowToast(msg);
    } finally {
      setResettingSlot(null);
    }
  };

  // --- Main Slider Handlers ---
  const handleOpenAddMain = () => {
    if (!canEdit) return;
    setEditingMainId(null);
    setMainImageUrl('');
    setMainCtaLink('/shop');
    setIsMainModalOpen(true);
  };

  const handleOpenEditMain = (item: MainSliderItem) => {
    if (!canEdit) return;
    setEditingMainId(item.id);
    setMainImageUrl(item.imageUrl || '');
    setMainCtaLink(item.ctaLink || '/shop');
    setIsMainModalOpen(true);
  };

  const handleSaveMainSlider = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!mainImageUrl.trim()) {
      onShowToast('Banner Picture is required.');
      return;
    }
    const payload = {
      badge: '',
      title: 'Main Slider Banner',
      desktopTitle: 'Main Slider Banner',
      subheading: '',
      description: '',
      imageUrl: mainImageUrl.trim(),
      ctaText: 'Shop Now',
      ctaLink: mainCtaLink.trim() || '/shop',
      isActive: true,
    };

    if (editingMainId) {
      sliderService.updateMainSlider(editingMainId, payload);
      onShowToast('Main Slider updated successfully!');
    } else {
      sliderService.addMainSlider(payload);
      onShowToast('New Main Slider added successfully!');
    }
    setIsMainModalOpen(false);
    loadSliders();
  };

  const handleToggleMainStatus = (item: MainSliderItem) => {
    if (!canEdit) return;
    sliderService.updateMainSlider(item.id, { isActive: !item.isActive });
    onShowToast(`Main Slider status changed to ${!item.isActive ? 'ACTIVE' : 'DISABLED'}`);
    loadSliders();
  };

  const handleDeleteMainSlider = (item: MainSliderItem) => {
    if (!canEdit) return;
    if (window.confirm(`Delete Main Slider?`)) {
      sliderService.deleteMainSlider(item.id);
      onShowToast(`Main Slider deleted.`);
      loadSliders();
    }
  };

  // --- Side Banner Handlers ---
  const handleOpenAddSide = () => {
    if (!canEdit) return;
    setEditingSideId(null);
    setSideImageUrl('');
    setIsSideModalOpen(true);
  };

  const handleOpenEditSide = (item: SideBannerItem) => {
    if (!canEdit) return;
    setEditingSideId(item.id);
    setSideImageUrl(item.imageUrl || '');
    setIsSideModalOpen(true);
  };

  const handleSaveSideBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!sideImageUrl.trim()) {
      onShowToast('Banner Picture is required.');
      return;
    }
    const payload = {
      badge: '',
      title: 'Side Promo Card',
      subtitle: '',
      description: '',
      imageUrl: sideImageUrl.trim(),
      ctaText: '',
      ctaLink: '',
      badgeColor: '#0f766e',
      isActive: true,
    };

    if (editingSideId) {
      sliderService.updateSideBanner(editingSideId, payload);
      onShowToast('Side Banner Card updated successfully!');
    } else {
      sliderService.addSideBanner(payload);
      onShowToast('New Side Banner Card added successfully!');
    }
    setIsSideModalOpen(false);
    loadSliders();
  };

  const handleToggleSideStatus = (item: SideBannerItem) => {
    if (!canEdit) return;
    sliderService.updateSideBanner(item.id, { isActive: !item.isActive });
    onShowToast(`Side Banner status changed to ${!item.isActive ? 'ACTIVE' : 'DISABLED'}`);
    loadSliders();
  };

  const handleDeleteSideBanner = (item: SideBannerItem) => {
    if (!canEdit) return;
    if (window.confirm(`Delete Side Banner?`)) {
      sliderService.deleteSideBanner(item.id);
      onShowToast(`Side Banner deleted.`);
      loadSliders();
    }
  };

  // Image File upload handler helper (Server Sharp Queue)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, setUrl: (url: string) => void) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isSupportedImageFile(file)) {
      onShowToast('Invalid image format. Please choose JPG, PNG, WebP, AVIF, or SVG.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onShowToast('Image size must be under 10MB');
      return;
    }
    try {
      const res = await uploadOptimizedImage(file, 'banners');
      setUrl(res.url);
    } catch (err: any) {
      onShowToast(err?.message || 'Image upload failed.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#008080] bg-teal-50 px-2 py-0.5 rounded">
              {meta.category}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Icon className="w-5 h-5 text-[#008080]" />
            {meta.title}
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">{meta.description}</p>
        </div>

        {/* Hide top Save button for Slider Settings since sliders save instantly per item */}
        {viewKey !== 'slider-settings' && (
          canEdit ? (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 bg-[#008080] hover:bg-[#006666] text-white text-xs font-semibold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving Changes...' : 'Save Settings'}</span>
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-500 text-xs font-semibold border border-slate-200 self-start sm:self-auto">
              View Only
            </span>
          )
        )}
      </div>

      {/* Direct Content rendering without inner tab bar (Requirement #1 & #2) */}
      {viewKey === 'slider-settings' ? (
        <div className="space-y-8">
              {/* SECTION A: MAIN LARGE BANNER SLIDERS MANAGER */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                        <ImageIcon className="w-5 h-5 text-[#0f766e]" />
                        <span>Main Large Banner Sliders (Hero Carousel)</span>
                      </h3>
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 text-[#0f766e] text-[10px] font-bold">
                        {mainSliders.length} Sliders
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Main homepage carousel sliders displayed on the left side (8 Columns on PC).
                    </p>
                  </div>

                  {/* Separate "Add Main Slider" Button (Requirement #1) */}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={handleOpenAddMain}
                      className="px-4 py-2.5 rounded-xl bg-[#0f766e] hover:bg-[#064e3b] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer self-start sm:self-auto shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Main Slider</span>
                    </button>
                  )}
                </div>

                {/* Recommended Image Dimensions Notice Box (Requirement #2) */}
                <div className="p-3.5 bg-teal-50/80 border border-teal-200/90 rounded-2xl flex items-start gap-3 text-xs text-teal-900">
                  <Info className="w-4 h-4 text-[#0f766e] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-extrabold text-[#0f766e] block">
                      📌 Recommended Image Dimensions & Aspect Ratio:
                    </span>
                    <p className="leading-relaxed font-medium">
                      <strong>Recommended Size: 1200 x 380 px</strong> (Aspect Ratio ~ 3:1 Slim Ratio).
                      Images will fill the hero banner seamlessly across PC and Mobile devices with <code className="bg-white/80 px-1 py-0.5 rounded text-[11px] font-mono text-teal-800">object-cover</code> without cropping key creative elements.
                    </p>
                  </div>
                </div>

                {/* Main Sliders Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  {mainSliders.map((item) => (
                    <div
                      key={item.id}
                      className="bg-slate-50/60 rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between space-y-3 hover:border-teal-300 transition-all"
                    >
                      {/* Image Thumbnail Preview */}
                      <div className="relative h-28 w-full rounded-xl overflow-hidden bg-slate-900 border border-slate-200/80">
                        {item.imageUrl?.trim() ? (
                          <img
                            src={item.imageUrl.trim()}
                            alt={item.title}
                            className="w-full h-full object-cover object-center"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <ImageIcon className="w-6 h-6" />
                          </div>
                        )}
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-[#0f766e] text-white shadow-xs">
                          {item.badge}
                        </span>
                        <span
                          className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                            item.isActive
                              ? 'bg-emerald-500 text-white'
                              : 'bg-slate-600 text-white'
                          }`}
                        >
                          {item.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </div>

                      {/* Content Info */}
                      <div>
                        <h4 className="font-black text-sm text-slate-900 line-clamp-1">
                          {item.title && item.title !== 'Main Slider Banner' ? item.title : `Main Banner Slider`}
                        </h4>
                        <p className="text-xs font-bold text-[#0f766e] truncate mt-1 flex items-center gap-1">
                          <span>Redirect Link:</span>
                          <code className="bg-teal-50 px-1.5 py-0.5 rounded text-[11px] font-mono text-teal-800 border border-teal-200">
                            {item.ctaLink || '/shop'}
                          </code>
                        </p>
                      </div>

                      {/* Actions Footer */}
                      {canEdit && (
                        <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => handleToggleMainStatus(item)}
                            className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                              item.isActive
                                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                                : 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                            }`}
                          >
                            {item.isActive ? 'Disable' : 'Enable'}
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditMain(item)}
                              className="p-1.5 rounded-lg text-slate-600 hover:text-[#0f766e] hover:bg-teal-50 transition-colors cursor-pointer"
                              title="Edit Main Slider"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMainSlider(item)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete Main Slider"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* SECTION B: RIGHT SIDE BANNER CARDS MANAGER */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                        <Layers className="w-5 h-5 text-amber-600" />
                        <span>Right Side Banner Cards (Secondary Promo Cards)</span>
                      </h3>
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[10px] font-bold">
                        {sideBanners.length} Cards
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Promotional cards displayed on the right side next to main slider (4 Columns on PC).
                    </p>
                  </div>

                  {/* Separate "Add Side Banner Slider" Button (Requirement #1) */}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={handleOpenAddSide}
                      className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer self-start sm:self-auto shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Side Banner Slider</span>
                    </button>
                  )}
                </div>

                {/* Recommended Image Dimensions Notice Box (Requirement #2) */}
                <div className="p-3.5 bg-amber-50/80 border border-amber-200/90 rounded-2xl flex items-start gap-3 text-xs text-amber-950">
                  <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-extrabold text-amber-900 block">
                      📌 Recommended Image Dimensions & Aspect Ratio:
                    </span>
                    <p className="leading-relaxed font-medium">
                      <strong>Recommended Size: 500 x 380 px</strong> (Aspect Ratio ~ 4:3 Compact Card Ratio).
                      Automatically matches the slim equal height of the main hero slider on PC & Mobile views.
                    </p>
                  </div>
                </div>

                {/* Side Banners Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  {sideBanners.map((item) => (
                    <div
                      key={item.id}
                      className="bg-slate-50/60 rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between space-y-3 hover:border-amber-400 transition-all"
                    >
                      {/* Image Thumbnail Preview with Permanent Static Overlay */}
                      <div className="relative h-32 w-full rounded-xl overflow-hidden bg-slate-900 border border-slate-200/80">
                        {item.imageUrl?.trim() ? (
                          <img
                            src={item.imageUrl.trim()}
                            alt="Side Banner"
                            className="w-full h-full object-cover object-center"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <ImageIcon className="w-6 h-6" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/20 p-2.5 flex flex-col justify-between text-white pointer-events-none">
                          <div className="flex items-center justify-between">
                            <span
                              className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase text-white shadow-2xs"
                              style={{ backgroundColor: item.badgeColor || '#0f766e' }}
                            >
                              AI ASSISTANT
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase ${
                                item.isActive
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-slate-600 text-white'
                              }`}
                            >
                              {item.isActive ? 'Active' : 'Disabled'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-teal-200 block">Meet Sobai AI</span>
                            <h5 className="text-xs font-black text-white leading-tight">Your Smart Shopping Assistant</h5>
                          </div>
                        </div>
                      </div>

                      {/* Content Info */}
                      <div>
                        <h4 className="font-black text-sm text-slate-900 line-clamp-1">
                          {item.title && item.title !== 'Side Promo Card' ? item.title : `Right Side Banner Card`}
                        </h4>
                        <p className="text-xs font-medium text-slate-500 mt-0.5">
                          Side Promo Banner Card (500 x 380 px)
                        </p>
                      </div>

                      {/* Actions Footer */}
                      {canEdit && (
                        <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => handleToggleSideStatus(item)}
                            className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                              item.isActive
                                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                                : 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                            }`}
                          >
                            {item.isActive ? 'Disable' : 'Enable'}
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditSide(item)}
                              className="p-1.5 rounded-lg text-slate-600 hover:text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                              title="Edit Side Banner"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSideBanner(item)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete Side Banner"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* SECTION C: SHOP BY CATEGORY BANNER CARD MANAGER */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                        <ImageIcon className="w-5 h-5 text-[#0f766e]" />
                        <span>Shop by Category Banner Card Image</span>
                      </h3>
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 text-[#0f766e] text-[10px] font-bold">
                        {categoryBanners.length} Banners Active
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Upload and manage multiple background images for the "Shop by Category" card with auto-play & swipe support.
                    </p>
                  </div>

                  {/* "+ Add New Category Banner" Button (Requirement #2) */}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={handleOpenAddCategory}
                      className="px-4 py-2.5 rounded-xl bg-[#0f766e] hover:bg-[#064e3b] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer self-start sm:self-auto shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>+ Add New Category Banner</span>
                    </button>
                  )}
                </div>

                {/* Recommended Dimensions & Display Notice (Requirement #3) */}
                <div className="p-3.5 bg-teal-50/80 border border-teal-200/90 rounded-2xl flex items-start gap-3 text-xs text-teal-900">
                  <Info className="w-4 h-4 text-[#0f766e] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-extrabold text-[#0f766e] block">
                      📌 Recommended Image Dimensions & Display Rules:
                    </span>
                    <p className="leading-relaxed font-medium">
                      <strong>Recommended Size: 500 x 300 px or 500 x 250 px (Aspect Ratio - 2:1 Compact Slim)</strong>.
                      Multiple banners will auto-play on the right side of the card with <code className="bg-white/80 px-1 py-0.5 rounded text-[11px] font-mono text-teal-800">object-contain</code> so no part is cropped. Users can also drag/swipe. 'Shop by Category' text and 'Browse All' button remain fixed.
                    </p>
                  </div>
                </div>

                {/* Category Banners Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  {categoryBanners.map((item) => (
                    <div
                      key={item.id}
                      className="bg-slate-50/60 rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between space-y-3 hover:border-teal-400 transition-all"
                    >
                      {/* Live Card Preview Thumbnail */}
                      <div className="bg-gradient-to-r from-[#042f24] via-[#064e3b] to-[#0f766e] text-white p-3.5 relative overflow-hidden shadow-xs h-28 rounded-xl border border-teal-600/30">
                        <div className="absolute right-0 top-0 bottom-0 w-1/2 pointer-events-none overflow-hidden flex items-center justify-end p-2">
                          {item.imageUrl?.trim() && (
                            <img
                              src={item.imageUrl.trim()}
                              alt="Category Banner Preview"
                              className="max-w-full max-h-full object-contain object-right"
                            />
                          )}
                        </div>
                        <div className="space-y-0.5 relative z-10 max-w-[50%]">
                          <h5 className="text-xs font-black text-white leading-tight font-display">
                            Shop by<br />Category
                          </h5>
                          <p className="text-[8px] font-medium text-emerald-100">
                            Find what you need.
                          </p>
                        </div>
                        <div className="relative z-10 pt-1 flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[8px] font-bold text-slate-900 bg-white rounded-full shadow-2xs">
                            Browse All →
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase ${
                              item.isActive ? 'bg-emerald-500 text-white' : 'bg-slate-600 text-white'
                            }`}
                          >
                            {item.isActive ? 'Active' : 'Disabled'}
                          </span>
                        </div>
                      </div>

                      {/* Actions Footer */}
                      {canEdit && (
                        <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => handleToggleCategoryStatus(item)}
                            className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                              item.isActive
                                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                                : 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                            }`}
                          >
                            {item.isActive ? 'Disable' : 'Enable'}
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditCategory(item)}
                              className="p-1.5 rounded-lg text-slate-600 hover:text-[#0f766e] hover:bg-teal-50 transition-colors cursor-pointer"
                              title="Edit Category Banner"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategoryBanner(item)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete Category Banner"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
      ) : viewKey === 'marketplace-settings' ? (
        <div className="space-y-6">
          {marketplaceLoadError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-4 py-3 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{marketplaceLoadError}</span>
            </div>
          )}

          {/* Brand Identity & Platform Logos Section */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2 font-display">
                  <ImageIcon className="w-4.5 h-4.5 text-[#008080]" />
                  <span>Platform Logos &amp; Site Icons</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Upload independent logos for dashboards, storefront navigation &amp; footer, order invoices, and browser/search icons. Accepted formats: PNG, SVG, WebP, ICO (max 5 MB).
                </p>
              </div>
              {loadingMarketplaceState && (
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#008080]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Syncing...</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {(
                [
                  {
                    slot: 'dashboard_logo' as BrandingSlot,
                    title: 'Dashboard Logo',
                    subtitle: 'Seller Dashboard · Customer Dashboard · Admin Dashboard',
                    hint: 'Recommended: 240 × 64 px · Replaces AR Market BD lockup across all 3 dashboards',
                    url: branding.dashboardLogoUrl,
                    icon: LayoutDashboard,
                    previewKind: 'light' as const,
                  },
                  {
                    slot: 'storefront_logo' as BrandingSlot,
                    title: 'Storefront Header & Footer Logo',
                    subtitle: 'Marketplace Navbar · Marketplace Footer',
                    hint: 'Recommended: 260 × 68 px · Shown in top navigation bar & dark footer',
                    url: branding.storefrontLogoUrl,
                    icon: Store,
                    previewKind: 'dual' as const,
                  },
                  {
                    slot: 'invoice_logo' as BrandingSlot,
                    title: 'Invoice Logo',
                    subtitle: 'Order Invoice Header · Print · PDF Download',
                    hint: 'Recommended: 280 × 76 px · Same-origin crisp rendering for PDF export',
                    url: branding.invoiceLogoUrl,
                    icon: Receipt,
                    previewKind: 'light' as const,
                  },
                  {
                    slot: 'favicon' as BrandingSlot,
                    title: 'Search Result Favicon / Site Icon',
                    subtitle: 'Browser Tab · Social Share Meta · Schema.org',
                    hint: 'Recommended: 64 × 64 px or 512 × 512 px · Updates tab icon & search metadata',
                    url: branding.faviconUrl,
                    icon: Globe,
                    previewKind: 'favicon' as const,
                  },
                ] as const
              ).map((card) => {
                const CardIcon = card.icon;
                const isUploading = uploadingSlot === card.slot;
                const isResetting = resettingSlot === card.slot;
                const errorMsg = slotErrors[card.slot];
                const inputId = `branding-upload-${card.slot}`;

                return (
                  <div
                    key={card.slot}
                    className="rounded-2xl border border-slate-200/90 bg-white p-5 flex flex-col justify-between gap-4 hover:border-teal-300/80 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <CardIcon className="w-4 h-4 text-[#008080] shrink-0" />
                            <span className="truncate">{card.title}</span>
                          </h4>
                          <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                            {card.subtitle}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            card.url ? 'text-[#008080]' : 'text-slate-400'
                          }`}
                        >
                          {card.url ? 'Custom Active' : 'Default'}
                        </span>
                      </div>

                      {/* Preview Well */}
                      {card.previewKind === 'dual' ? (
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="h-24 rounded-xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-3 overflow-hidden">
                            <span className="text-[10px] font-medium text-slate-400 mb-1">
                              Header (Light)
                            </span>
                            {card.url ? (
                              <img
                                src={card.url}
                                alt={`${card.title} light preview`}
                                referrerPolicy="no-referrer"
                                className="max-h-11 max-w-full object-contain"
                              />
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <div className="w-7 h-7 rounded-lg bg-[#008080] text-white flex items-center justify-center">
                                  <Store className="w-4 h-4" />
                                </div>
                                <span className="text-xs font-bold text-slate-900">
                                  AR Market <span className="text-[#008080]">BD</span>
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="h-24 rounded-xl border border-slate-800 bg-[#111827] flex flex-col items-center justify-center p-3 overflow-hidden">
                            <span className="text-[10px] font-medium text-slate-400 mb-1">
                              Footer (Dark)
                            </span>
                            {card.url ? (
                              <img
                                src={card.url}
                                alt={`${card.title} dark preview`}
                                referrerPolicy="no-referrer"
                                className="max-h-11 max-w-full object-contain"
                              />
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <div className="w-7 h-7 rounded-lg bg-[#008080] text-white flex items-center justify-center">
                                  <Store className="w-4 h-4" />
                                </div>
                                <span className="text-xs font-bold text-white">
                                  AR Market <span className="text-teal-400">BD</span>
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : card.previewKind === 'favicon' ? (
                        <div className="h-24 rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-3 flex items-center gap-4 overflow-hidden">
                          <div className="w-12 h-12 rounded-xl border border-slate-200 bg-white flex items-center justify-center shrink-0 overflow-hidden p-1.5">
                            {card.url ? (
                              <img
                                src={card.url}
                                alt="Site Favicon Preview"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-[#008080] text-white font-black text-xs flex items-center justify-center">
                                AR
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-t-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 max-w-full">
                              {card.url ? (
                                <img
                                  src={card.url}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-3.5 h-3.5 object-contain shrink-0"
                                />
                              ) : (
                                <span className="w-3.5 h-3.5 rounded-sm bg-[#008080] text-white text-[8px] font-black flex items-center justify-center shrink-0">
                                  A
                                </span>
                              )}
                              <span className="truncate">AR Market BD - Multi-Vendor Marketplace</span>
                            </div>
                            <p className="text-[11px] text-slate-500 truncate">
                              armarketbd.com · Search &amp; social preview icon
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div
                          className="h-24 rounded-xl border border-slate-200 flex items-center justify-center p-4 overflow-hidden"
                          style={{
                            backgroundImage:
                              'linear-gradient(45deg, #f8fafc 25%, transparent 25%), linear-gradient(-45deg, #f8fafc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f8fafc 75%), linear-gradient(-45deg, transparent 75%, #f8fafc 75%)',
                            backgroundSize: '16px 16px',
                            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
                            backgroundColor: '#ffffff',
                          }}
                        >
                          {card.url ? (
                            <img
                              src={card.url}
                              alt={`${card.title} preview`}
                              referrerPolicy="no-referrer"
                              className="max-h-14 max-w-full object-contain"
                            />
                          ) : card.slot === 'invoice_logo' ? (
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-lg bg-[#008080] text-white font-black text-sm flex items-center justify-center">
                                AR
                              </div>
                              <div className="text-left">
                                <div className="text-xs font-extrabold text-slate-900 tracking-tight">
                                  AR MARKET <span className="text-[#008080]">BD</span>
                                </div>
                                <div className="text-[10px] text-slate-500">Default Invoice Header</div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-lg bg-[#008080] text-white font-black text-xs flex items-center justify-center">
                                AR
                              </div>
                              <span className="text-sm font-bold text-slate-900">
                                AR Market <span className="text-[#008080]">BD</span>
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      <p className="text-[11px] text-slate-500">{card.hint}</p>

                      {errorMsg && (
                        <p className="text-[11px] font-medium text-rose-600 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{errorMsg}</span>
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      {canEdit ? (
                        <div className="flex items-center gap-2">
                          <input
                            id={inputId}
                            type="file"
                            accept=".png,.svg,.webp,.ico,image/png,image/svg+xml,image/webp,image/x-icon,image/vnd.microsoft.icon"
                            onChange={(e) => handleBrandingFileChange(card.slot, e)}
                            disabled={isUploading || isResetting || !canEdit}
                            className="sr-only"
                          />
                          <label
                            htmlFor={inputId}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                              isUploading || isResetting
                                ? 'bg-slate-200 text-slate-500 pointer-events-none'
                                : 'bg-[#008080] hover:bg-[#006666] text-white'
                            }`}
                          >
                            {isUploading ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Uploading...</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>{card.url ? 'Replace Logo' : 'Upload Logo'}</span>
                              </>
                            )}
                          </label>

                          {card.url && (
                            <button
                              type="button"
                              onClick={() => handleBrandingReset(card.slot, card.title)}
                              disabled={isUploading || isResetting || !canEdit}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {isResetting ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="w-3.5 h-3.5" />
                              )}
                              <span>Remove / Reset</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-400">Read-only view</span>
                      )}

                      <span className="text-[11px] text-slate-400">PNG · SVG · WebP · ICO</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="pb-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2"><ImageIcon className="w-4 h-4 text-[#008080]" /> Customer Registration Banner Images</h3>
              <p className="mt-1 text-xs text-slate-500">These two images appear only on the desktop Customer Registration page. Mobile devices show the form only.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {([
                { key: 'woman' as const, title: 'Customer Registration Portrait', url: branding.customerRegisterWomanImageUrl, hint: 'Recommended: vertical transparent/portrait image, WebP or PNG.' },
                { key: 'memorial' as const, title: 'National Martyrs’ Memorial Background', url: branding.customerRegisterMemorialImageUrl, hint: 'Recommended: wide landscape image of the memorial.' },
              ]).map((item) => (
                <div key={item.key} className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="text-sm font-semibold text-slate-800">{item.title}</div>
                  <div className="h-40 rounded-lg bg-[#effaf9] border border-slate-100 overflow-hidden flex items-center justify-center">
                    {item.url ? <img src={item.url} alt={item.title} className="w-full h-full object-contain" /> : <span className="text-xs text-slate-400">No image uploaded · Default artwork will show</span>}
                  </div>
                  <p className="text-[11px] text-slate-500">{item.hint}</p>
                  {canEdit ? (
                    <label className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-white cursor-pointer ${registerImageUploading === item.key ? 'bg-slate-400 pointer-events-none' : 'bg-[#008080] hover:bg-[#006666]'}`}>
                      {registerImageUploading === item.key ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                      {registerImageUploading === item.key ? 'Uploading…' : item.url ? 'Replace Image' : 'Upload Image'}
                      <input type="file" accept="image/png,image/jpeg,image/webp,image/avif" className="sr-only" disabled={registerImageUploading !== null} onChange={(event) => handleCustomerRegisterImageUpload(item.key, event)} />
                    </label>
                  ) : <span className="text-xs text-slate-400">Read-only view</span>}
                </div>
              ))}
            </div>
          </div>

          {footerValidationError && (
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-4 py-3 text-xs flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{footerValidationError}</span>
            </div>
          )}

          {/* Footer Brand Description, Address & Contact Info Management */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2 font-display">
                  <MapPin className="w-4 h-4 text-[#008080]" />
                  <span>Footer Brand Description &amp; Company Contact Info</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Customize the tagline under the storefront footer logo along with your company address, support phone, and email details. Click Save Settings above to publish.
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={handleRestoreDefaultBrandContact}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Default Info</span>
                </button>
              )}
            </div>

            <fieldset disabled={!canEdit} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="footer-brand-description-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Footer Brand Description / Tagline
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {footerBrandDescription.length} / 500
                  </span>
                </div>
                <textarea
                  id="footer-brand-description-input"
                  rows={3}
                  maxLength={500}
                  value={footerBrandDescription}
                  onChange={(e) => {
                    setFooterValidationError(null);
                    setFooterBrandDescription(e.target.value);
                  }}
                  placeholder={DEFAULT_FOOTER_BRAND_DESCRIPTION}
                  className="w-full px-3.5 py-2.5 text-xs text-slate-900 bg-white rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="footer-company-address-input"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#008080]" />
                    <span>Company Address</span>
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {footerCompanyAddress.length} / 300
                  </span>
                </div>
                <input
                  id="footer-company-address-input"
                  type="text"
                  maxLength={300}
                  value={footerCompanyAddress}
                  onChange={(e) => {
                    setFooterValidationError(null);
                    setFooterCompanyAddress(e.target.value);
                  }}
                  placeholder={DEFAULT_FOOTER_COMPANY_ADDRESS}
                  className="w-full px-3.5 py-2.5 text-xs text-slate-900 bg-white rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="footer-contact-phone-input"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#008080]" />
                      <span>Support Phone / Hotline</span>
                    </label>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {footerContactPhone.length} / 160
                    </span>
                  </div>
                  <input
                    id="footer-contact-phone-input"
                    type="text"
                    maxLength={160}
                    value={footerContactPhone}
                    onChange={(e) => {
                      setFooterValidationError(null);
                      setFooterContactPhone(e.target.value);
                    }}
                    placeholder={DEFAULT_FOOTER_CONTACT_PHONE}
                    className="w-full px-3.5 py-2.5 text-xs text-slate-900 bg-white rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="footer-contact-email-input"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#008080]" />
                      <span>Support &amp; Trade Email</span>
                    </label>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {footerContactEmail.length} / 160
                    </span>
                  </div>
                  <input
                    id="footer-contact-email-input"
                    type="text"
                    maxLength={160}
                    value={footerContactEmail}
                    onChange={(e) => {
                      setFooterValidationError(null);
                      setFooterContactEmail(e.target.value);
                    }}
                    placeholder={DEFAULT_FOOTER_CONTACT_EMAIL}
                    className="w-full px-3.5 py-2.5 text-xs text-slate-900 bg-white rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                  />
                </div>

                <div className="space-y-1.5 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="footer-contact-hours-input"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                    >
                      <Clock className="w-3.5 h-3.5 text-[#008080]" />
                      <span>Working / Support Hours (Optional)</span>
                    </label>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {footerContactHours.length} / 160
                    </span>
                  </div>
                  <input
                    id="footer-contact-hours-input"
                    type="text"
                    maxLength={160}
                    value={footerContactHours}
                    onChange={(e) => {
                      setFooterValidationError(null);
                      setFooterContactHours(e.target.value);
                    }}
                    placeholder={DEFAULT_FOOTER_CONTACT_HOURS}
                    className="w-full px-3.5 py-2.5 text-xs text-slate-900 bg-white rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                  />
                </div>
              </div>
            </fieldset>
          </div>

          {/* Social Media Links Management */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2 font-display">
                  <Share2 className="w-4 h-4 text-[#008080]" />
                  <span>Social Media Links</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Add, edit, reorder, or toggle social media channels shown beneath the footer brand &amp; contact column. Only valid https:// or http:// URLs are allowed.
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => handleOpenAddSocialLinkModal('facebook')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Add Social Link</span>
                </button>
              )}
            </div>

            {/* Quick-Add Platform Buttons */}
            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">Quick Add:</span>
                {SOCIAL_PLATFORM_PRESETS.slice(0, 7).map((preset) => (
                  <button
                    key={preset.platform}
                    type="button"
                    onClick={() => handleOpenAddSocialLinkModal(preset.platform)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 hover:text-[#008080] text-slate-700 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <SocialPlatformIcon platform={preset.platform} className="w-3.5 h-3.5" />
                    <span>+ {preset.label}</span>
                  </button>
                ))}
              </div>
            )}

            {footerSocialLinks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-5 text-center space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">
                  No social media links configured yet
                </p>
                <p className="text-[11px] text-slate-500">
                  Click <strong>+ Add Social Link</strong> or choose a platform preset above to connect Facebook, Instagram, YouTube, LinkedIn, X/Twitter, WhatsApp, or TikTok.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {footerSocialLinks.map((socialItem, idx) => (
                  <div
                    key={socialItem.id}
                    className={`rounded-xl border p-4 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                      socialItem.visible
                        ? 'border-slate-200 bg-slate-50/50'
                        : 'border-slate-200/70 bg-slate-100/70 opacity-80'
                    }`}
                  >
                    <div className="min-w-0 flex-1 flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-[#008080] flex items-center justify-center shrink-0">
                        <SocialPlatformIcon platform={socialItem.platform} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {socialItem.label}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-[11px] font-medium text-slate-500 capitalize">
                            {socialItem.platform}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-[11px] font-medium text-slate-500">
                            {socialItem.visible ? 'Visible' : 'Hidden'}
                          </span>
                        </div>
                        <code className="block text-xs font-mono text-[#008080] truncate">
                          {socialItem.url}
                        </code>
                      </div>
                    </div>

                    {canEdit && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditSocialLinkModal(socialItem)}
                          aria-label={`Edit ${socialItem.label || 'social'} social link`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:text-[#008080] hover:border-teal-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleSocialLinkVisibility(socialItem)}
                          aria-pressed={socialItem.visible}
                          aria-label={`${socialItem.visible ? 'Hide' : 'Show'} ${socialItem.label || 'social'} social link`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                            socialItem.visible
                              ? 'bg-teal-50 text-[#008080] border-teal-200 hover:bg-teal-100'
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {socialItem.visible ? (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Visible</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Hidden</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleMoveSocialLink(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move ${socialItem.label || 'social'} social link up`}
                          className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#008080] hover:border-teal-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleMoveSocialLink(idx, 1)}
                          disabled={idx === footerSocialLinks.length - 1}
                          aria-label={`Move ${socialItem.label || 'social'} social link down`}
                          className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#008080] hover:border-teal-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveSocialLink(socialItem.id)}
                          aria-label={`Remove ${socialItem.label || 'social'} social link`}
                          className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer Legal & Information Links Management */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2 font-display">
                  <Link2 className="w-4 h-4 text-[#008080]" />
                  <span>Footer Legal &amp; Information Links</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Customize labels, destination routes or URLs, order, and visibility for bottom footer links (About Us, Contact Us, Privacy Policy, Terms &amp; Conditions, or custom links). Click Save Settings above to publish.
                </p>
              </div>
              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleRestoreDefaultFooterLinks}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore Default Links</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenAddFooterLinkModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Link</span>
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3">
              {footerLinks.map((linkItem, idx) => {
                const excerpt = linkItem.content ? stripHtmlToPlainText(linkItem.content) : '';
                return (
                  <div
                    key={linkItem.id}
                    className={`rounded-xl border p-4 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                      linkItem.visible
                        ? 'border-slate-200 bg-slate-50/50'
                        : 'border-slate-200/70 bg-slate-100/70 opacity-80'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {linkItem.label}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <code className="text-xs font-mono text-[#008080] break-all">
                          {linkItem.url}
                        </code>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-[11px] font-medium text-slate-500">
                          {linkItem.visible ? 'Visible' : 'Hidden'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {excerpt
                          ? excerpt
                          : linkItem.url.startsWith('http')
                          ? 'External link destination'
                          : 'Uses default page template unless custom details are added'}
                      </p>
                    </div>

                    {canEdit && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditFooterLinkModal(linkItem)}
                          aria-label={`Edit ${linkItem.label || 'link'}`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:text-[#008080] hover:border-teal-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleFooterLinkVisibility(linkItem)}
                          aria-pressed={linkItem.visible}
                          aria-label={`${linkItem.visible ? 'Hide' : 'Show'} ${linkItem.label || 'link'}`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                            linkItem.visible
                              ? 'bg-teal-50 text-[#008080] border-teal-200 hover:bg-teal-100'
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {linkItem.visible ? (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Visible</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Hidden</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleMoveFooterLink(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move ${linkItem.label || 'link'} up`}
                          className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#008080] hover:border-teal-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleMoveFooterLink(idx, 1)}
                          disabled={idx === footerLinks.length - 1}
                          aria-label={`Move ${linkItem.label || 'link'} down`}
                          className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#008080] hover:border-teal-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveFooterLink(linkItem.id)}
                          disabled={footerLinks.length <= 1}
                          aria-label={`Remove ${linkItem.label || 'link'}`}
                          className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-500">
              Click <strong>+ Add Link</strong> or <strong>Edit</strong> to manage Page Name, Page URL, and formatted Details / Paragraph content. External <code className="font-mono text-slate-700">https://</code> links open in a new tab; internal routes render your saved page details automatically.
            </p>
          </div>

          {/* Footer Copyright & Bottom Bar Text Management */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2 font-display">
                  <FileText className="w-4 h-4 text-[#008080]" />
                  <span>Footer Copyright &amp; Bottom Bar Text</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Edit the copyright notice and architectural statement displayed in the storefront footer bottom bar.
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={handleRestoreDefaultCopyright}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Default Text</span>
                </button>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="footer-copyright-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Bottom Bar Copyright Text
                </label>
                <span className="text-[11px] text-slate-400">
                  {footerCopyrightText.length} / 300
                </span>
              </div>
              <input
                id="footer-copyright-input"
                type="text"
                maxLength={300}
                disabled={!canEdit}
                value={footerCopyrightText}
                onChange={(e) => {
                  setFooterValidationError(null);
                  setFooterCopyrightText(e.target.value);
                }}
                placeholder="© 2026 AR Market BD. All rights reserved..."
                className="w-full px-3.5 py-2.5 text-xs text-slate-900 bg-white rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-[11px] font-semibold text-slate-500">
                Storefront Bottom Bar Preview
              </span>
              <div className="rounded-xl bg-[#111827] border border-slate-800 px-4 py-3.5 flex items-center justify-between gap-3 text-xs text-slate-400">
                <div className="truncate">
                  {footerCopyrightText.trim() || DEFAULT_FOOTER_COPYRIGHT_TEXT}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Standard Fallback for other general modules and Social & Footer Links */
        <fieldset disabled={!canEdit} className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-6">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold text-slate-900">Module Status</h4>
              <p className="text-[11px] text-slate-500">
                Enable or temporarily disable this module functionality across the AR Market platform.
              </p>
            </div>

            <label className="relative inline-flex items-center cursor-pointer ml-4 shrink-0">
              <input
                type="checkbox"
                checked={toggleActive}
                onChange={(e) => setToggleActive(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#008080]"></div>
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Primary Parameter Value
            </label>
            <input
              type="text"
              value={fieldVal}
              onChange={(e) => setFieldVal(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Audit Documentation & Internal Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
            />
          </div>

          <div className="p-3 bg-teal-50 border border-teal-200/80 rounded-xl text-xs text-teal-900 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#008080]" />
              <span>
                Active under authenticated Admin session (<strong className="font-mono text-slate-900">{user?.email || 'Administrator'}</strong>)
              </span>
            </div>
            <span className="text-[10px] text-teal-700 font-semibold uppercase tracking-wider">Synchronized</span>
          </div>
        </fieldset>
      )}

      {/* MODAL 1: ADD / EDIT MAIN SLIDER FORM */}
      {isMainModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-[#0f766e]" />
                <span>{editingMainId ? 'Edit Main Slider' : 'Add New Main Slider'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsMainModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMainSlider} className="space-y-4">
              <div className="p-3 bg-teal-50 border border-teal-200 rounded-2xl text-xs text-teal-900 font-medium">
                📌 Recommended Dimensions: <strong>1200 x 380 px</strong> (3:1 Aspect Ratio).
              </div>

              {/* FIELD 1: PICTURE UPLOAD */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  1. Picture Upload (Banner Image)
                </label>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <label className="px-3.5 py-2 bg-teal-50 hover:bg-teal-100 text-[#0f766e] border border-teal-300 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Browse File</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileUpload(e, setMainImageUrl)}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={mainImageUrl}
                      onChange={(e) => setMainImageUrl(e.target.value)}
                      placeholder="or paste image URL..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#0f766e]"
                    />
                  </div>

                  {mainImageUrl?.trim() && (
                    <div className="relative h-28 w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
                      <img src={mainImageUrl.trim()} alt="Preview" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>
              </div>

              {/* FIELD 2: NAVIGATION LINK INPUT */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  2. Navigation Link Input (Redirect URL)
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  When users click this slider on the homepage, they will be redirected to this link.
                </p>
                <input
                  type="text"
                  value={mainCtaLink}
                  onChange={(e) => setMainCtaLink(e.target.value)}
                  placeholder="e.g. /shop, /wholesale, /import, or https://..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#0f766e] font-semibold text-slate-800"
                />

                {/* Quick route badges */}
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="text-[10px] text-slate-400 font-bold">Quick Routes:</span>
                  {[
                    { label: 'Shop All', path: '/shop' },
                    { label: 'Wholesale B2B', path: '/wholesale' },
                    { label: 'Direct Import', path: '/import' },
                    { label: 'Special Offers', path: '/special-offers' },
                  ].map((route) => (
                    <button
                      key={route.path}
                      type="button"
                      onClick={() => setMainCtaLink(route.path)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                        mainCtaLink === route.path
                          ? 'bg-[#0f766e] text-white border-[#0f766e]'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      }`}
                    >
                      {route.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsMainModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#0f766e] hover:bg-[#064e3b] transition-all shadow-xs cursor-pointer"
                >
                  {editingMainId ? 'Save Changes' : 'Publish Main Slider'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD / EDIT SIDE BANNER FORM */}
      {isSideModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Layers className="w-5 h-5 text-amber-600" />
                <span>{editingSideId ? 'Edit Side Banner Card' : 'Add New Side Banner Card'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsSideModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSideBanner} className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-950 font-medium">
                📌 Recommended Dimensions: <strong>500 x 380 px</strong> (4:3 Aspect Ratio).
              </div>

              {/* SINGLE FIELD: PICTURE UPLOAD ONLY */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Picture Upload (Banner Image)
                </label>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <label className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Browse File</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileUpload(e, setSideImageUrl)}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={sideImageUrl}
                      onChange={(e) => setSideImageUrl(e.target.value)}
                      placeholder="or paste image URL..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  {sideImageUrl?.trim() && (
                    <div className="relative h-32 w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
                      <img src={sideImageUrl.trim()} alt="Preview" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsSideModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 transition-all shadow-xs cursor-pointer"
                >
                  {editingSideId ? 'Save Changes' : 'Publish Side Banner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ADD / EDIT CATEGORY BANNER FORM */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-[#0f766e]" />
                <span>{editingCategoryId ? 'Edit Category Banner' : 'Add New Category Banner'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategoryBannerModal} className="space-y-4">
              <div className="p-3 bg-teal-50 border border-teal-200 rounded-2xl text-xs text-teal-900 font-medium">
                📌 Recommended Dimensions: <strong>500 x 300 px or 500 x 250 px (Aspect Ratio - 2:1 Compact Slim)</strong>.
              </div>

              {/* SINGLE FIELD: PICTURE UPLOAD ONLY */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Picture Upload (Category Banner Image)
                </label>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <label className="px-3.5 py-2 bg-teal-50 hover:bg-teal-100 text-[#0f766e] border border-teal-300 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Browse File</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileUpload(e, setCategoryImageUrl)}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={categoryImageUrl}
                      onChange={(e) => setCategoryImageUrl(e.target.value)}
                      placeholder="or paste image URL..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#0f766e]"
                    />
                  </div>

                  {categoryImageUrl?.trim() && (
                    <div className="bg-gradient-to-r from-[#042f24] via-[#064e3b] to-[#0f766e] text-white p-3.5 relative overflow-hidden shadow-xs h-32 rounded-2xl border border-teal-600/30">
                      <div className="absolute right-0 top-0 bottom-0 w-1/2 pointer-events-none overflow-hidden flex items-center justify-end p-2">
                        <img
                          src={categoryImageUrl.trim()}
                          alt="Preview"
                          className="max-w-full max-h-full object-contain object-right"
                        />
                      </div>
                      <div className="space-y-0.5 relative z-10 max-w-[50%]">
                        <h5 className="text-xs font-black text-white leading-tight font-display">
                          Shop by<br />Category
                        </h5>
                        <p className="text-[8px] font-medium text-emerald-100">
                          Find what you need.
                        </p>
                      </div>
                      <div className="relative z-10 pt-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[9px] font-bold text-slate-900 bg-white rounded-full shadow-2xs">
                          Browse All →
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#0f766e] hover:bg-[#064e3b] transition-all shadow-xs cursor-pointer"
                >
                  {editingCategoryId ? 'Save Changes' : 'Publish Category Banner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <FooterLinkEditorModal
        isOpen={isFooterLinkModalOpen}
        mode={footerLinkModalMode}
        initialLink={editingFooterLink}
        saving={savingFooterModal}
        onClose={() => {
          if (savingFooterModal) return;
          setIsFooterLinkModalOpen(false);
          setEditingFooterLink(null);
        }}
        onSave={handleSaveFooterLinkFromModal}
      />

      <SocialLinkEditorModal
        isOpen={isSocialLinkModalOpen}
        mode={socialLinkModalMode}
        initialLink={editingSocialLink}
        presetPlatform={presetSocialPlatform}
        saving={savingSocialModal}
        onClose={() => {
          if (savingSocialModal) return;
          setIsSocialLinkModalOpen(false);
          setEditingSocialLink(null);
        }}
        onSave={handleSaveSocialLinkFromModal}
      />
    </div>
  );
};

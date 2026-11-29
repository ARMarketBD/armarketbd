import React, { useState, useRef } from 'react';
import {
  Zap,
  ShieldCheck,
  Users,
  PlusCircle,
  List,
  Ticket,
  LayoutGrid,
  ChevronDown,
  UploadCloud,
  Pencil,
  AlignLeft,
  Send,
  ArrowRight,
  FileSearch,
  FileText,
  X,
} from 'lucide-react';
import { OptimizedImage } from './OptimizedImage';

export interface SupportCategoryOption {
  value: string;
  label: string;
}

export interface SupportTicketItem {
  id: string;
  title?: string;
  subject?: string;
  category?: string;
  description?: string;
  message?: string;
  attachment_url?: string;
  status?: string;
  date?: string;
  created_at?: string;
}

export interface HelpSupportPortalProps {
  tickets: SupportTicketItem[];
  categories: SupportCategoryOption[];
  category: string;
  onCategoryChange: (value: string) => void;
  title: string;
  onTitleChange: (value: string) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  attachment: File | null;
  previewUrl: string | null;
  onFileSelect: (file: File) => void;
  onRemoveAttachment: () => void;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting?: boolean;
  fileInputId: string;
  onShowToast?: (msg: string) => void;
}

const MAX_TICKET_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export const HelpSupportPortal: React.FC<HelpSupportPortalProps> = ({
  tickets,
  categories,
  category,
  onCategoryChange,
  title,
  onTitleChange,
  description,
  onDescriptionChange,
  attachment,
  previewUrl,
  onFileSelect,
  onRemoveAttachment,
  onSubmit,
  isSubmitting = false,
  fileInputId,
  onShowToast,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'create' | 'tickets'>('create');
  const [isDragging, setIsDragging] = useState(false);
  const categorySelectRef = useRef<HTMLSelectElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const validateAndAcceptFile = (file: File | undefined | null) => {
    if (!file) return;
    if (file.size > MAX_TICKET_FILE_SIZE_BYTES) {
      onShowToast?.('File size exceeds 10MB limit. Please choose a smaller file.');
      return;
    }
    const mime = (file.type || '').toLowerCase();
    const name = (file.name || '').toLowerCase();
    const isAllowed =
      mime === 'image/jpeg' ||
      mime === 'image/jpg' ||
      mime === 'image/png' ||
      mime === 'image/webp' ||
      mime === 'application/pdf' ||
      /\.(jpe?g|png|webp|pdf)$/i.test(name);
    if (!isAllowed) {
      onShowToast?.('Unsupported file format. Please upload JPG, PNG, or PDF (Max 10MB).');
      return;
    }
    onFileSelect(file);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    validateAndAcceptFile(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    validateAndAcceptFile(file);
  };

  const handleFocusCreateForm = () => {
    setActiveSubTab('create');
    setTimeout(() => {
      titleInputRef.current?.focus();
    }, 60);
  };

  const isPdfAttachment = Boolean(
    attachment &&
      (attachment.type === 'application/pdf' ||
        attachment.name.toLowerCase().endsWith('.pdf'))
  );

  const renderTicketRow = (t: SupportTicketItem) => {
    const statusLower = String(t.status || 'pending').toLowerCase();
    const statusClasses =
      statusLower === 'resolved'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : statusLower === 'rejected'
        ? 'bg-rose-50 text-rose-700 border-rose-200'
        : 'bg-amber-50 text-amber-700 border-amber-200';

    return (
      <div
        key={t.id}
        className="p-4 sm:p-5 border border-slate-200/80 rounded-2xl bg-white hover:border-[#99F6E4] transition-colors flex flex-col sm:flex-row justify-between sm:items-center gap-3 text-xs shadow-2xs"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <strong className="text-slate-900 font-bold text-sm">
              {t.title || t.subject}
            </strong>
          </div>
          {(t.description || t.message) && (
            <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
              {t.description || t.message}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-2">
            <span className="font-mono text-slate-500">ID: {t.id}</span>
            <span aria-hidden="true">·</span>
            <span>Category: {t.category || 'General'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {t.date || (t.created_at ? t.created_at.split('T')[0] : '')}
            </span>
            {t.attachment_url && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={t.attachment_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#059669] hover:underline font-semibold"
                >
                  View Attachment
                </a>
              </>
            )}
          </div>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-[10px] font-bold border self-start sm:self-center shrink-0 tracking-wide ${statusClasses}`}
        >
          {(t.status || 'Pending').toUpperCase()}
        </span>
      </div>
    );
  };

  return (
    <div
      data-testid="help-support-portal"
      className="rounded-2xl overflow-hidden bg-[#F4F8FA] border border-slate-200/70"
    >
      {/* ================= HERO BANNER (Dark Emerald-Teal Gradient + 3D Vector Illustration) ================= */}
      <div
        className="relative overflow-hidden text-white px-5 sm:px-8 lg:px-10 pt-8 pb-16 sm:pt-10 sm:pb-20"
        style={{
          background:
            'linear-gradient(125deg, #022C2A 0%, #034B3E 45%, #066B53 100%)',
        }}
      >
        {/* Ambient Emerald Glow & Translucent Wave Ribbons */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 320"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-45"
        >
          <defs>
            <linearGradient id="hs-ribbon-1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.35" />
              <stop offset="55%" stopColor="#14B8A6" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#34D399" stopOpacity="0.32" />
            </linearGradient>
            <linearGradient id="hs-ribbon-2" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#047857" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <path
            d="M-40,180 C220,40 480,290 790,110 C980,0 1120,60 1240,140 L1240,320 L-40,320 Z"
            fill="url(#hs-ribbon-1)"
          />
          <path
            d="M-40,95 C260,220 510,20 840,170 C1020,250 1140,160 1240,95"
            fill="none"
            stroke="url(#hs-ribbon-2)"
            strokeWidth="2.5"
          />
          <path
            d="M-20,250 C290,130 580,310 920,165 C1080,95 1170,135 1240,185"
            fill="none"
            stroke="#34D399"
            strokeOpacity="0.22"
            strokeWidth="1.5"
          />
        </svg>

        {/* Right-Side Dot Grid Accent */}
        <div
          aria-hidden="true"
          className="hidden sm:grid grid-cols-5 gap-2.5 absolute right-6 top-1/2 -translate-y-1/2 opacity-25 pointer-events-none"
        >
          {Array.from({ length: 20 }).map((_, idx) => (
            <span
              key={idx}
              className="w-1.5 h-1.5 rounded-full bg-[#34D399]"
            />
          ))}
        </div>

        {/* Bottom Curved White Transition Sweep */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 64"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-0 right-0 w-full h-10 sm:h-12 pointer-events-none"
        >
          <path
            d="M0,48 C280,0 920,0 1200,48 L1200,64 L0,64 Z"
            fill="#F4F8FA"
          />
        </svg>

        {/* Hero Inner Grid */}
        <div className="relative z-10 max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-center gap-6 lg:gap-8">
          {/* Left Side Support Illustration */}
          <div className="hidden lg:flex lg:col-span-5 items-center justify-center">
            <svg
              aria-hidden="true"
              viewBox="0 0 360 220"
              className="w-full max-w-[330px] h-auto drop-shadow-[0_18px_28px_rgba(2,44,42,0.55)]"
            >
              <defs>
                <radialGradient id="hs-aura" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#022C2A" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="hs-screen" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="100%" stopColor="#ECFDF5" />
                </linearGradient>
                <linearGradient id="hs-laptop-base" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#64748B" />
                  <stop offset="50%" stopColor="#CBD5E1" />
                  <stop offset="100%" stopColor="#475569" />
                </linearGradient>
                <linearGradient id="hs-shield" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#34D399" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
                <linearGradient id="hs-bubble-blue" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#60A5FA" />
                  <stop offset="100%" stopColor="#2563EB" />
                </linearGradient>
              </defs>

              <ellipse cx="180" cy="118" rx="140" ry="86" fill="url(#hs-aura)" />

              {/* Potted Plant (Bottom Left) */}
              <g transform="translate(36, 108)">
                <path
                  d="M24,42 C10,28 8,14 20,8 C27,18 28,30 26,42 Z"
                  fill="#22C55E"
                />
                <path
                  d="M27,42 C24,22 30,6 40,2 C44,16 38,30 30,42 Z"
                  fill="#16A34A"
                />
                <path
                  d="M31,42 C38,28 50,22 55,28 C50,38 40,42 31,42 Z"
                  fill="#4ADE80"
                />
                <path
                  d="M15,40 L45,40 L41,68 C40,72 20,72 19,68 Z"
                  fill="#F1F5F9"
                />
                <ellipse cx="30" cy="40" rx="15" ry="3.5" fill="#CBD5E1" />
              </g>

              {/* Laptop Frame & White Screen */}
              <g transform="translate(88, 28)">
                {/* Lid */}
                <rect
                  x="18"
                  y="10"
                  width="162"
                  height="112"
                  rx="11"
                  fill="#1E293B"
                  stroke="#94A3B8"
                  strokeWidth="2.5"
                />
                {/* Glowing Screen */}
                <rect
                  x="26"
                  y="18"
                  width="146"
                  height="96"
                  rx="6"
                  fill="url(#hs-screen)"
                />
                {/* Headset Illustration on Screen */}
                <g transform="translate(99, 66)">
                  <circle cx="0" cy="0" r="29" fill="#D1FAE5" fillOpacity="0.65" />
                  <path
                    d="M-19,2 A19,19 0 0,1 19,2"
                    fill="none"
                    stroke="#0D9488"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <rect x="-24" y="-1" width="9" height="18" rx="4.5" fill="#10B981" />
                  <rect x="15" y="-1" width="9" height="18" rx="4.5" fill="#10B981" />
                  <path
                    d="M19,15 C19,24 10,27 2,27"
                    fill="none"
                    stroke="#0F766E"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <circle cx="0" cy="27" r="3" fill="#0F766E" />
                </g>

                {/* Laptop Keyboard Deck */}
                <polygon
                  points="18,122 180,122 208,150 -10,150"
                  fill="url(#hs-laptop-base)"
                />
                <polygon
                  points="24,126 174,126 192,141 6,141"
                  fill="#334155"
                  fillOpacity="0.85"
                />
                <rect x="74" y="143" width="50" height="4" rx="2" fill="#94A3B8" />
                <rect x="-10" y="150" width="218" height="5" rx="2.5" fill="#1E293B" />
              </g>

              {/* Floating Emerald Chat Bubble (Top Right) */}
              <g transform="translate(244, 24)">
                <rect x="0" y="0" width="58" height="36" rx="10" fill="#10B981" />
                <polygon points="12,35 22,35 10,44" fill="#10B981" />
                <circle cx="18" cy="18" r="3" fill="#FFFFFF" />
                <circle cx="29" cy="18" r="3" fill="#FFFFFF" />
                <circle cx="40" cy="18" r="3" fill="#FFFFFF" />
              </g>

              {/* Floating Blue Chat Bubble */}
              <g transform="translate(216, 74)">
                <rect x="0" y="0" width="54" height="34" rx="10" fill="url(#hs-bubble-blue)" />
                <polygon points="36,33 46,33 48,42" fill="#2563EB" />
                <circle cx="17" cy="17" r="2.7" fill="#FFFFFF" />
                <circle cx="27" cy="17" r="2.7" fill="#FFFFFF" />
                <circle cx="37" cy="17" r="2.7" fill="#FFFFFF" />
              </g>

              {/* Security Shield with Checkmark (Front Right) */}
              <g transform="translate(274, 114)">
                <path
                  d="M28,2 L52,12 L52,32 C52,48 40,60 28,66 C16,60 4,48 4,32 L4,12 Z"
                  fill="url(#hs-shield)"
                  stroke="#A7F3D0"
                  strokeWidth="2"
                />
                <path
                  d="M18,34 L25,41 L39,26"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            </svg>
          </div>

          {/* Right Side Heading & 3 Trust Highlights */}
          <div className="lg:col-span-7 space-y-4">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#A7F3D0] text-xs font-medium backdrop-blur-xs">
                <Zap className="w-3.5 h-3.5 text-[#34D399]" />
                <span>We&apos;re here to help</span>
              </span>

              <h2 className="mt-3 text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight">
                <span className="text-white">Help &amp; </span>
                <span className="text-[#2DD4BF]">Support</span>
              </h2>

              <p className="mt-2 text-xs sm:text-sm text-[#D1FAE5]/90 max-w-xl leading-relaxed">
                Submit a support ticket or get help directly from our team.
              </p>
            </div>

            {/* 3 Feature Highlights */}
            <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#064E3B]/80 border border-[#34D399]/35 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4 text-[#34D399]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white leading-tight">
                    Fast Response
                  </p>
                  <p className="text-[11px] text-[#A7F3D0]/85 mt-0.5">
                    Within 24-48 Hours
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#064E3B]/80 border border-[#34D399]/35 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-[#34D399]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white leading-tight">
                    Trusted Support
                  </p>
                  <p className="text-[11px] text-[#A7F3D0]/85 mt-0.5">
                    Your Data is Safe
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#064E3B]/80 border border-[#34D399]/35 flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4 text-[#34D399]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white leading-tight">
                    Expert Team
                  </p>
                  <p className="text-[11px] text-[#A7F3D0]/85 mt-0.5">
                    Always Here
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ================= MAIN CONTENT STACK (Overlapping Hero Curve) ================= */}
      <div className="relative z-10 -mt-10 sm:-mt-12 px-3 sm:px-6 lg:px-8 pb-6 sm:pb-8 space-y-5 max-w-6xl mx-auto">
        {/* Card 1: Top Tabs + Open a Support Ticket Form Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-lg shadow-emerald-950/5 relative overflow-hidden">
          {/* Subtle Bottom-Right Mint Wave Accent */}
          <svg
            aria-hidden="true"
            viewBox="0 0 500 120"
            preserveAspectRatio="none"
            className="absolute bottom-0 right-0 w-72 sm:w-96 h-24 pointer-events-none opacity-65"
          >
            <path
              d="M80,120 C190,65 320,95 500,18 L500,120 Z"
              fill="#ECFDF5"
            />
            <path
              d="M190,120 C290,82 390,98 500,48 L500,120 Z"
              fill="#D1FAE5"
              fillOpacity="0.45"
            />
          </svg>

          {/* Top Segmented Pill Tabs */}
          <div className="px-3.5 sm:px-6 pt-3.5 pb-3 border-b border-slate-100 bg-white relative z-10">
            <div
              role="tablist"
              aria-label="Support workspace tabs"
              className="grid grid-cols-2 w-full sm:inline-flex sm:w-auto items-center p-1 rounded-full bg-[#F1F5F9]/90 border border-slate-200/70 gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeSubTab === 'create'}
                aria-label="Create New Ticket"
                title="Create New Ticket"
                onClick={() => setActiveSubTab('create')}
                className={`min-w-0 inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  activeSubTab === 'create'
                    ? 'bg-[#064E46] text-white shadow-sm'
                    : 'text-[#1E293B] hover:text-[#064E46]'
                }`}
              >
                <PlusCircle className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                <span className="hidden min-[360px]:inline sm:hidden truncate">New Ticket</span>
                <span className="hidden sm:inline">Create New Ticket</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeSubTab === 'tickets'}
                aria-label={
                  tickets.length > 0
                    ? `My Support Tickets (${tickets.length})`
                    : 'My Support Tickets'
                }
                title={
                  tickets.length > 0
                    ? `My Support Tickets (${tickets.length})`
                    : 'My Support Tickets'
                }
                onClick={() => setActiveSubTab('tickets')}
                className={`min-w-0 inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  activeSubTab === 'tickets'
                    ? 'bg-[#064E46] text-white shadow-sm'
                    : 'text-[#1E293B] hover:text-[#064E46]'
                }`}
              >
                <List className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                <span className="hidden min-[360px]:inline sm:hidden truncate">Tickets</span>
                <span className="hidden sm:inline">My Support Tickets</span>
                {tickets.length > 0 && (
                  <span
                    className={`ml-0.5 text-[11px] font-bold tabular-nums shrink-0 ${
                      activeSubTab === 'tickets' ? 'text-[#A7F3D0]' : 'text-[#059669]'
                    }`}
                  >
                    ({tickets.length})
                  </span>
                )}
              </button>
            </div>
          </div>

          {activeSubTab === 'create' ? (
            <div className="relative z-10 p-5 sm:p-7">
              {/* Form Header */}
              <div className="flex items-start sm:items-center gap-3.5">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#D1FAE5]/80 text-[#059669] flex items-center justify-center shrink-0 border border-[#A7F3D0]/50">
                  <Ticket className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-[#0F172A] tracking-tight">
                    Open a Support Ticket
                  </h3>
                  <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                    Fill out the form below and we&apos;ll get back to you as soon as possible.
                  </p>
                </div>
              </div>

              {/* Ticket Form */}
              <form onSubmit={onSubmit} className="mt-6 space-y-5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                  {/* Issue Category */}
                  <div>
                    <label
                      htmlFor={`${fileInputId}-category`}
                      className="block text-xs sm:text-sm font-semibold text-[#1E293B] mb-2"
                    >
                      Issue Category <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <LayoutGrid className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        id={`${fileInputId}-category`}
                        ref={categorySelectRef}
                        required
                        value={category}
                        onChange={(e) => onCategoryChange(e.target.value)}
                        className={`w-full appearance-none bg-white border border-[#CBD5E1]/90 rounded-xl pl-10 pr-10 py-3 text-xs sm:text-sm focus:outline-none focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 transition-colors cursor-pointer ${
                          category ? 'text-[#0F172A]' : 'text-[#64748B]'
                        }`}
                      >
                        <option value="">Select a category</option>
                        {categories.map((cat) => (
                          <option key={cat.value} value={cat.value} className="text-[#0F172A]">
                            {cat.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-[#475569] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Attach Screenshot / Document */}
                  <div>
                    <label
                      htmlFor={fileInputId}
                      className="block text-xs sm:text-sm font-semibold text-[#1E293B] mb-2"
                    >
                      Attach Screenshot / Document
                    </label>
                    <div
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      className={`rounded-xl border border-dashed px-4 py-2.5 text-center transition-colors ${
                        isDragging
                          ? 'border-[#059669] bg-[#ECFDF5]'
                          : 'border-[#CBD5E1] bg-[#F8FAFC]/80 hover:border-[#10B981]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <UploadCloud className="w-5 h-5 text-[#10B981] shrink-0" />
                        <span className="text-xs font-medium text-[#334155]">
                          Drag &amp; drop files here or
                        </span>
                        <label
                          htmlFor={fileInputId}
                          className="px-3.5 py-1 bg-white border border-[#CBD5E1] hover:border-[#059669] rounded-full text-xs font-semibold text-[#0F172A] shadow-2xs cursor-pointer transition-colors"
                        >
                          Browse Files
                        </label>
                        <input
                          id={fileInputId}
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                          onChange={handleInputChange}
                          className="hidden"
                        />
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-1">
                        Supports: JPG, PNG, PDF (Max 10MB)
                      </p>
                    </div>

                    {attachment && (
                      <div className="mt-2.5 inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#F0FDF9] border border-[#99F6E4]/80 text-xs">
                        {isPdfAttachment ? (
                          <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                        ) : previewUrl ? (
                          <OptimizedImage
                            src={previewUrl}
                            alt="Attachment preview"
                            sizes="40px"
                            className="w-9 h-9 object-cover rounded-lg border border-slate-200 shrink-0"
                          />
                        ) : null}
                        <div className="min-w-0 max-w-[200px]">
                          <p className="font-semibold text-slate-800 truncate">
                            {attachment.name}
                          </p>
                          <p className="text-[10px] text-slate-500 tabular-nums">
                            {(attachment.size / 1024).toFixed(0)} KB
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={onRemoveAttachment}
                          aria-label="Remove attachment"
                          className="p-1 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Brief Issue Title */}
                <div>
                  <label
                    htmlFor={`${fileInputId}-title`}
                    className="block text-xs sm:text-sm font-semibold text-[#1E293B] mb-2"
                  >
                    Brief Issue Title <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Pencil className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id={`${fileInputId}-title`}
                      ref={titleInputRef}
                      type="text"
                      required
                      value={title}
                      onChange={(e) => onTitleChange(e.target.value)}
                      placeholder="Enter a short title about your issue"
                      className="w-full bg-white border border-[#CBD5E1]/90 rounded-xl pl-10 pr-4 py-3 text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 transition-colors"
                    />
                  </div>
                </div>

                {/* Full Description */}
                <div>
                  <label
                    htmlFor={`${fileInputId}-desc`}
                    className="block text-xs sm:text-sm font-semibold text-[#1E293B] mb-2"
                  >
                    Full Description <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <AlignLeft className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3.5 pointer-events-none" />
                    <textarea
                      id={`${fileInputId}-desc`}
                      required
                      rows={4}
                      value={description}
                      onChange={(e) => onDescriptionChange(e.target.value)}
                      placeholder="Please provide detailed information about your issue..."
                      className="w-full bg-white border border-[#CBD5E1]/90 rounded-xl pl-10 pr-4 py-3 text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 transition-colors resize-y"
                    />
                  </div>
                </div>

                {/* Footer Notice + Submit Button */}
                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F0FDF9] border border-[#CCFBF1] text-xs font-medium text-[#0F766E]">
                    <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>
                      Your ticket will be tracked and you&apos;ll get updates via email.
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-[#047857] to-[#065F46] hover:from-[#059669] hover:to-[#047857] text-white text-xs sm:text-sm font-bold shadow-md shadow-emerald-950/20 transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{isSubmitting ? 'Submitting...' : 'Submit Ticket'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* Full My Support Tickets Tab View */
            <div className="relative z-10 p-5 sm:p-7 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-[#D1FAE5]/80 text-[#059669] flex items-center justify-center shrink-0 border border-[#A7F3D0]/50">
                    <Ticket className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-[#0F172A]">
                      My Support Tickets
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Track the status of your support requests.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleFocusCreateForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap self-start sm:self-center"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Create New Ticket</span>
                </button>
              </div>

              {tickets.length === 0 ? (
                <div className="rounded-2xl border border-slate-100 py-10 px-6 flex flex-col sm:flex-row items-center justify-center gap-5 bg-gradient-to-r from-[#ECFDF5]/60 via-white to-[#ECFDF5]/60">
                  <FileSearch className="w-12 h-12 text-[#64748B] stroke-[1.5] shrink-0" />
                  <div className="text-center sm:text-left">
                    <p className="text-sm font-bold text-[#0F172A]">
                      No support tickets found.
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      If you have an issue, please create a new ticket.
                    </p>
                    <button
                      type="button"
                      onClick={handleFocusCreateForm}
                      className="mt-3 px-5 py-2 rounded-full bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      Create a Ticket
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">{tickets.map(renderTicketRow)}</div>
              )}
            </div>
          )}
        </div>

        {/* Card 2: Bottom "My Support Tickets" Summary Card (Visible below form on Create New Ticket view) */}
        {activeSubTab === 'create' && (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden relative">
            <div className="px-5 sm:px-7 py-4 sm:py-5 flex items-center justify-between gap-4 border-b border-slate-100">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#D1FAE5]/80 text-[#059669] flex items-center justify-center shrink-0 border border-[#A7F3D0]/50">
                  <Ticket className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
                    My Support Tickets
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5 truncate">
                    Track the status of your support requests.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveSubTab('tickets')}
                className="px-4 py-2 rounded-full border border-[#99F6E4] bg-white hover:bg-[#F0FDF9] text-[#047857] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>View All Tickets</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {tickets.length === 0 ? (
              <div className="relative py-8 sm:py-10 px-6 flex flex-col sm:flex-row items-center justify-center gap-5 bg-gradient-to-r from-[#ECFDF5]/65 via-white to-[#ECFDF5]/65 overflow-hidden">
                <FileSearch className="w-12 h-12 text-[#64748B] stroke-[1.5] shrink-0" />
                <div className="text-center sm:text-left">
                  <p className="text-sm font-bold text-[#0F172A]">
                    No support tickets found.
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    If you have an issue, please create a new ticket.
                  </p>
                  <button
                    type="button"
                    onClick={handleFocusCreateForm}
                    className="mt-3 px-5 py-2 rounded-full bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    Create a Ticket
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 sm:p-6 space-y-3 bg-gradient-to-b from-white to-[#F8FCFB]">
                {tickets.slice(0, 3).map(renderTicketRow)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { UploadCloud, X, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { KYC_MAX_FILE_BYTES, isStrictKycImageFile } from '../services/imageUploadService';

interface KycFileUploadProps {
  label: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  onUploadingChange?: (isUploading: boolean) => void;
  fieldType?: 'nid_front' | 'nid_back' | 'trade_license' | 'photo' | 'general';
  helperText?: string;
  aspectHint?: string;
}

function formatReadableSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export const KycFileUpload: React.FC<KycFileUploadProps> = ({
  label,
  required = false,
  value,
  onChange,
  onUploadingChange,
  fieldType = 'general',
  helperText = 'JPG, JPEG, PNG, WebP, or AVIF · Max 15 MB (Private Auto-AVIF)',
  aspectHint,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewObjectUrlRef = useRef<string | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fileDetails, setFileDetails] = useState<{ name: string; size: string; format?: string } | null>(null);

  const revokeLocalPreview = () => {
    if (previewObjectUrlRef.current) {
      URL.revokeObjectURL(previewObjectUrlRef.current);
      previewObjectUrlRef.current = null;
    }
    setLocalPreviewUrl(null);
  };

  useEffect(() => {
    return () => {
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
      }
    };
  }, []);

  const pollUntilDocumentReady = async (docId: string): Promise<{
    url: string;
    size?: number | null;
    format?: string;
  }> => {
    const maxAttempts = 100; // ~25 seconds
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise((r) => setTimeout(r, 250));
      const statusRes = await fetch(`/api/kyc/documents/${encodeURIComponent(docId)}/status`, {
        credentials: 'include',
      });
      const statusData = await statusRes.json().catch(() => ({}));
      if (!statusRes.ok || !statusData.success) {
        throw new Error(statusData.error || 'Failed to verify KYC image conversion status.');
      }
      if (statusData.status === 'ready') {
        return {
          url: statusData.url,
          size: statusData.size,
          format: statusData.format || 'avif',
        };
      }
      if (statusData.status === 'failed') {
        throw new Error(statusData.error || 'KYC image conversion failed. Please upload another valid image.');
      }
    }
    throw new Error('KYC image optimization timed out. Please try again.');
  };

  const processFile = async (file: File) => {
    setErrorMessage(null);

    if (!isStrictKycImageFile(file)) {
      setErrorMessage('Unsupported file format. Strictly JPG, JPEG, PNG, WebP, or AVIF images are allowed.');
      return;
    }

    if (file.size > KYC_MAX_FILE_BYTES) {
      setErrorMessage('File size exceeds the 15 MB limit. Please upload a smaller image.');
      return;
    }

    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        const w = bitmap.width;
        const h = bitmap.height;
        bitmap.close();
        if (w > 6000 || h > 6000) {
          setErrorMessage(`Image dimensions (${w}x${h}) exceed the 6000x6000 px limit.`);
          return;
        }
      } catch {
        // Fallback to authoritative server Sharp dimension check
      }
    }

    setIsUploading(true);
    onUploadingChange?.(true);

    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      revokeLocalPreview();
      const objUrl = URL.createObjectURL(file);
      previewObjectUrlRef.current = objUrl;
      setLocalPreviewUrl(objUrl);
    }

    try {
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('fieldType', fieldType);

      const res = await fetch('/api/seller/kyc/upload-image', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.url) {
        throw new Error(data.error || 'Failed to upload and convert KYC image.');
      }

      let finalUrl: string = data.url;
      let finalSize = Number(data.size) || file.size;
      let finalFormat = String(data.format || 'avif').toUpperCase();

      if ((data.status === 'pending' || data.status === 'processing') && data.docId) {
        const ready = await pollUntilDocumentReady(data.docId);
        finalUrl = ready.url || data.url;
        if (ready.size) finalSize = Number(ready.size);
        if (ready.format) finalFormat = String(ready.format).toUpperCase();
      }

      onChange(finalUrl);
      revokeLocalPreview();
      setFileDetails({
        name: file.name,
        size: formatReadableSize(finalSize),
        format: finalFormat,
      });
    } catch (err: any) {
      revokeLocalPreview();
      setErrorMessage(err?.message || 'Failed to upload selected image. Please try again.');
    } finally {
      setIsUploading(false);
      onUploadingChange?.(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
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
    if (file) {
      void processFile(file);
    }
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    revokeLocalPreview();
    onChange('');
    setFileDetails(null);
    setErrorMessage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const previewSrc = (localPreviewUrl || value || '').trim();

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold text-slate-700">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
        {aspectHint && (
          <span className="text-[10px] text-slate-400 font-medium">{aspectHint}</span>
        )}
      </div>

      {/* Hidden native input enforcing JPG, JPEG, PNG, WebP, and AVIF */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp,image/avif,.jpg,.jpeg,.png,.webp,.avif"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* When no image is selected (or while initial upload runs) -> Drag & Drop Dropzone */}
      {!previewSrc ? (
        <div
          onClick={() => !isUploading && fileInputRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`relative border-2 border-dashed rounded-2xl p-5 text-center transition-all duration-200 flex flex-col items-center justify-center gap-2.5 ${
            isUploading
              ? 'border-[#008080] bg-[#008080]/5 cursor-wait'
              : isDragging
              ? 'border-[#008080] bg-[#008080]/10 scale-[1.01] cursor-pointer'
              : 'border-slate-300 hover:border-[#008080] bg-slate-50/70 hover:bg-[#008080]/5 cursor-pointer'
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform">
            {isUploading ? (
              <Loader2 className="w-5 h-5 text-[#008080] animate-spin" />
            ) : (
              <UploadCloud className="w-5 h-5 text-[#008080]" />
            )}
          </div>

          <div>
            <div className="text-xs font-bold text-slate-800">
              {isUploading ? (
                <span className="text-[#008080]">Optimizing to private AVIF...</span>
              ) : (
                <>
                  <span className="text-[#008080] underline underline-offset-2">Click to browse</span> or drag &amp; drop image
                </>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">{helperText}</p>
          </div>
        </div>
      ) : (
        /* When image is uploaded -> Live Preview with Close/Delete button */
        <div className="relative rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs group">
          {/* Top-Right Prominent Close / Delete Button */}
          <button
            type="button"
            onClick={handleRemove}
            className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white shadow-md hover:scale-110 active:scale-95 transition-all cursor-pointer z-10 flex items-center justify-center"
            title="Remove image and re-upload"
            aria-label="Remove image"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Live Image Thumbnail Preview */}
          <div className="relative w-full h-44 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 flex items-center justify-center">
            <img
              src={previewSrc}
              alt={label}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-contain"
              onError={() => {
                if (!isUploading) {
                  setErrorMessage('Unable to preview image file.');
                }
              }}
            />
            {isUploading && (
              <div className="absolute inset-0 bg-white/80 backdrop-blur-2xs flex items-center justify-center gap-2 text-xs font-bold text-[#008080]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Converting to private AVIF...</span>
              </div>
            )}
          </div>

          {/* Preview Details & Status */}
          <div className="mt-2.5 flex items-center justify-between text-xs gap-2">
            <div className="flex items-center gap-1.5 text-emerald-700 font-bold text-[11px] min-w-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate max-w-[180px]">
                {fileDetails ? fileDetails.name : 'Image uploaded ready'}
              </span>
              {fileDetails?.format && (
                <span className="px-1.5 py-0.5 rounded bg-teal-50 text-[#008080] border border-teal-200 text-[9px] font-extrabold shrink-0">
                  {fileDetails.format}
                </span>
              )}
              {fileDetails?.size && (
                <span className="text-[10px] text-slate-400 font-medium shrink-0">
                  ({fileDetails.size})
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="text-[11px] font-bold text-[#008080] hover:underline cursor-pointer shrink-0 disabled:opacity-50"
            >
              Change Photo
            </button>
          </div>
        </div>
      )}

      {/* Error message */}
      {errorMessage && (
        <div className="flex items-center gap-1.5 text-xs text-rose-600 pt-0.5 animate-in fade-in">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
};

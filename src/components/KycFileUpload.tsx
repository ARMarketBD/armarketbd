import React, { useEffect, useRef, useState } from 'react';
import { UploadCloud, X, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { KYC_MAX_FILE_BYTES, isStrictKycImageFile } from '../services/imageUploadService';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Card } from './ui/card';
import { Badge } from './ui/badge';
import { Spinner } from './ui/spinner';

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
        <label className="block text-xs font-bold text-foreground">
          {label} {required && <span className="text-destructive">*</span>}
        </label>
        {aspectHint && (
          <span className="text-2xs text-muted-foreground font-medium">{aspectHint}</span>
        )}
      </div>

      {/* Hidden native input enforcing JPG, JPEG, PNG, WebP, and AVIF */}
      <Input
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
              ? 'border-primary bg-primary/5 cursor-wait'
              : isDragging
              ? 'border-primary bg-primary/10 scale-[1.01] cursor-pointer'
              : 'border-border hover:border-primary bg-muted hover:bg-primary/5 cursor-pointer'
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-primary/8 text-primary flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform">
            {isUploading ? (
              <Spinner className="w-5 h-5 text-primary" />
            ) : (
              <UploadCloud className="w-5 h-5 text-primary" />
            )}
          </div>

          <div>
            <div className="text-xs font-bold text-foreground">
              {isUploading ? (
                <span className="text-primary">Optimizing to private AVIF...</span>
              ) : (
                <>
                  <span className="text-primary underline underline-offset-2">Click to browse</span> or drag &amp; drop image
                </>
              )}
            </div>
            <p className="text-2xs text-muted-foreground mt-0.5">{helperText}</p>
          </div>
        </div>
      ) : (
        /* When image is uploaded -> Live Preview with Close/Delete button */
        <Card className="block relative p-3 group gap-0 overflow-visible">
          {/* Top-Right Prominent Close / Delete Button */}
          <Button
            type="button"
            onClick={handleRemove}
            variant="destructive" size="icon-sm" className="absolute top-2.5 right-2.5 z-10 rounded-full"
            title="Remove image and re-upload"
            aria-label="Remove image"
          >
            <X />
          </Button>

          {/* Live Image Thumbnail Preview */}
          <div className="relative w-full h-44 rounded-xl overflow-hidden bg-muted border border-border flex items-center justify-center">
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
              <div className="absolute inset-0 bg-card/80 backdrop-blur-2xs flex items-center justify-center gap-2 text-xs font-bold text-primary">
                <Spinner className="w-4 h-4" />
                <span>Converting to private AVIF...</span>
              </div>
            )}
          </div>

          {/* Preview Details & Status */}
          <div className="mt-2.5 flex items-center justify-between text-xs gap-2">
            <div className="flex items-center gap-1.5 text-success font-bold text-2xs min-w-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />
              <span className="truncate max-w-[180px]">
                {fileDetails ? fileDetails.name : 'Image uploaded ready'}
              </span>
              {fileDetails?.format && (
                <Badge variant="soft" className="shrink-0">
                  {fileDetails.format}
                </Badge>
              )}
              {fileDetails?.size && (
                <span className="text-2xs text-muted-foreground font-medium shrink-0">
                  ({fileDetails.size})
                </span>
              )}
            </div>

            <Button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              variant="link" size="sm"
            >
              Change Photo
            </Button>
          </div>
        </Card>
      )}

      {/* Error message */}
      {errorMessage && (
        <div className="flex items-center gap-1.5 text-xs text-destructive pt-0.5 animate-in fade-in">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
};

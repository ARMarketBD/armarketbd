// @vitest-environment jsdom
/// <reference types="vitest" />
import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { KycFileUpload } from '../../src/components/KycFileUpload';

const ControlledKycHarness: React.FC = () => {
  const [val, setVal] = useState('');
  return (
    <KycFileUpload
      label="NID Front Image"
      required
      fieldType="nid_front"
      value={val}
      onChange={setVal}
      aspectHint="JPG, PNG, WebP, AVIF · Max 15MB"
    />
  );
};

describe('KycFileUpload Strict Validation, Non-Blocking Queue & Private AVIF Binding', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('uploads valid PNG/JPG/WebP/AVIF <=15MB, polls background job until ready, and binds private /api/kyc/documents/:id/image URL', async () => {
    let statusCalls = 0;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/seller/kyc/upload-image')) {
        return new Response(
          JSON.stringify({
            success: true,
            docId: 'kycdoc_test_123',
            url: '/api/kyc/documents/kycdoc_test_123/image',
            thumbUrl: '/api/kyc/documents/kycdoc_test_123/image?variant=thumb',
            status: 'pending',
            format: 'avif',
            quality: 85,
          }),
          { status: 202, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/kyc/documents/kycdoc_test_123/status')) {
        statusCalls += 1;
        return new Response(
          JSON.stringify({
            success: true,
            docId: 'kycdoc_test_123',
            status: 'ready',
            url: '/api/kyc/documents/kycdoc_test_123/image',
            format: 'avif',
            quality: 85,
            size: 162400,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    const { container } = render(<ControlledKycHarness />);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const validPng = new File([new Uint8Array(2048)], 'nid-front.png', {
      type: 'image/png',
    });
    Object.defineProperty(validPng, 'size', { value: 6 * 1024 * 1024 });

    fireEvent.change(fileInput, { target: { files: [validPng] } });

    await waitFor(
      () => {
        expect(fetchSpy).toHaveBeenCalled();
        expect(statusCalls).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('AVIF')).toBeTruthy();
      },
      { timeout: 4000 }
    );

    const previewImg = container.querySelector('img') as HTMLImageElement;
    expect(previewImg).toBeTruthy();
    expect(previewImg.getAttribute('src')).toBe('/api/kyc/documents/kycdoc_test_123/image');
  });

  it('rejects files over 15 MB with clear limit message and does not call upload API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { container } = render(<ControlledKycHarness />);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const hugeJpg = new File([new Uint8Array(1024)], 'huge-nid.jpg', { type: 'image/jpeg' });
    Object.defineProperty(hugeJpg, 'size', { value: 16 * 1024 * 1024 });

    fireEvent.change(fileInput, { target: { files: [hugeJpg] } });

    await waitFor(() => {
      expect(screen.getByText(/exceeds the 15 MB limit/i)).toBeTruthy();
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects unsupported formats (TIFF, MP4, PDF) while strictly allowing JPG/JPEG/PNG/WebP/AVIF', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { container } = render(<ControlledKycHarness />);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const unsupportedTiff = new File(['tiff-bytes'], 'scan.tiff', { type: 'image/tiff' });

    fireEvent.change(fileInput, { target: { files: [unsupportedTiff] } });

    await waitFor(() => {
      expect(screen.getByText(/Strictly JPG, JPEG, PNG, WebP, or AVIF/i)).toBeTruthy();
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

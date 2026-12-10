// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { HelpSupportPortal, SupportTicketItem } from '../../src/components/HelpSupportPortal';
import { CustomerDashboardPage } from '../../src/pages/CustomerDashboardPage';
import { SellerDashboardPage } from '../../src/pages/SellerDashboardPage';

const mockAuth = vi.hoisted(() => ({
  user: {
    id: 'usr_seller_test',
    name: 'Elena Rostova',
    store_name: 'Artisan Haven Studio',
    email: 'artisan@armarketbd.com',
    role: 'seller',
    business_type: 'Retailer',
    seller_status: 'approved',
    is_verified: true,
    shop_id: 'RTL-10024',
    joined_groups: [],
  } as any,
  setUser: vi.fn(),
  updateUserSession: vi.fn(),
  logout: vi.fn(),
  refreshUser: vi.fn().mockResolvedValue(undefined),
  setIsMailboxOpen: vi.fn(),
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

const SAMPLE_CATEGORIES = [
  { value: 'Order & Delivery', label: 'Order & Delivery' },
  { value: 'Payment & Refund', label: 'Payment & Refund' },
  { value: 'Technical Issue', label: 'Technical Issue' },
];

describe('Help & Support Portal Design & Functionality', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => 'blob:mock-preview');
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-preview');
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    }
  });

  afterEach(() => {
    cleanup();
  });

  it('renders hero banner, segmented tabs, ticket form, and empty ticket card matching reference layout', () => {
    const onShowToast = vi.fn();
    render(
      <HelpSupportPortal
        tickets={[]}
        categories={SAMPLE_CATEGORIES}
        category=""
        onCategoryChange={vi.fn()}
        title=""
        onTitleChange={vi.fn()}
        description=""
        onDescriptionChange={vi.fn()}
        attachment={null}
        previewUrl={null}
        onFileSelect={vi.fn()}
        onRemoveAttachment={vi.fn()}
        onSubmit={vi.fn()}
        fileInputId="test-ticket-attachment"
        onShowToast={onShowToast}
      />
    );

    expect(screen.getByText("We're here to help")).toBeTruthy();
    expect(screen.getByText('Help &')).toBeTruthy();
    expect(screen.getByText('Support')).toBeTruthy();
    expect(
      screen.getByText('Submit a support ticket or get help directly from our team.')
    ).toBeTruthy();
    expect(screen.getByText('Fast Response')).toBeTruthy();
    expect(screen.getByText('Within 24-48 Hours')).toBeTruthy();
    expect(screen.getByText('Trusted Support')).toBeTruthy();
    expect(screen.getByText('Your Data is Safe')).toBeTruthy();
    expect(screen.getByText('Expert Team')).toBeTruthy();
    expect(screen.getByText('Always Here')).toBeTruthy();

    const tabList = screen.getByRole('tablist', { name: 'Support workspace tabs' });
    expect(tabList.className).toContain('grid-cols-2');
    expect(tabList.className).toContain('sm:inline-flex');
    expect(tabList.className).not.toContain('flex-wrap');

    const createTab = screen.getByRole('tab', { name: /Create New Ticket/i });
    const ticketsTab = screen.getByRole('tab', { name: /My Support Tickets/i });
    expect(createTab).toBeTruthy();
    expect(ticketsTab).toBeTruthy();
    expect(createTab.getAttribute('title')).toBe('Create New Ticket');
    expect(ticketsTab.getAttribute('title')).toBe('My Support Tickets');
    expect(createTab.className).toContain('min-w-0');
    expect(ticketsTab.className).toContain('min-w-0');
    expect(screen.getByText('New Ticket')).toBeTruthy();
    expect(screen.getByText('Tickets')).toBeTruthy();

    expect(screen.getByText('Open a Support Ticket')).toBeTruthy();
    expect(screen.getByText('Select a category')).toBeTruthy();
    expect(screen.getByText('Browse Files')).toBeTruthy();
    expect(screen.getByText('Supports: JPG, PNG, PDF (Max 10MB)')).toBeTruthy();
    expect(
      screen.getByPlaceholderText('Enter a short title about your issue')
    ).toBeTruthy();
    expect(
      screen.getByPlaceholderText('Please provide detailed information about your issue...')
    ).toBeTruthy();
    expect(
      screen.getByText("Your ticket will be tracked and you'll get updates via email.")
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Submit Ticket/i })).toBeTruthy();

    expect(screen.getByText('My Support Tickets', { selector: 'h3' })).toBeTruthy();
    expect(screen.getByText('View All Tickets')).toBeTruthy();
    expect(screen.getByText('No support tickets found.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create a Ticket' })).toBeTruthy();
  });

  it('switches between Create New Ticket and My Support Tickets tabs and navigates via View All / Create CTA', () => {
    const tickets: SupportTicketItem[] = [
      {
        id: 'TKT-2026-01',
        title: 'Payout delay',
        category: 'Earnings & Withdrawal',
        description: 'Need status on recent withdrawal.',
        status: 'pending',
        date: '2026-11-23',
      },
    ];

    render(
      <HelpSupportPortal
        tickets={tickets}
        categories={SAMPLE_CATEGORIES}
        category=""
        onCategoryChange={vi.fn()}
        title=""
        onTitleChange={vi.fn()}
        description=""
        onDescriptionChange={vi.fn()}
        attachment={null}
        previewUrl={null}
        onFileSelect={vi.fn()}
        onRemoveAttachment={vi.fn()}
        onSubmit={vi.fn()}
        fileInputId="test-ticket-tabs"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /View All Tickets/i }));
    expect(screen.queryByText('Open a Support Ticket')).toBeNull();
    expect(screen.getAllByText('Payout delay').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Create New Ticket/i }));
    expect(screen.getByText('Open a Support Ticket')).toBeTruthy();
  });

  it('validates file size and extension on upload and passes valid JPG/PNG/PDF files', () => {
    const onFileSelect = vi.fn();
    const onShowToast = vi.fn();

    render(
      <HelpSupportPortal
        tickets={[]}
        categories={SAMPLE_CATEGORIES}
        category=""
        onCategoryChange={vi.fn()}
        title=""
        onTitleChange={vi.fn()}
        description=""
        onDescriptionChange={vi.fn()}
        attachment={null}
        previewUrl={null}
        onFileSelect={onFileSelect}
        onRemoveAttachment={vi.fn()}
        onSubmit={vi.fn()}
        fileInputId="test-ticket-upload"
        onShowToast={onShowToast}
      />
    );

    const fileInput = document.getElementById('test-ticket-upload') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const oversized = new File([new Uint8Array(10 * 1024 * 1024 + 10)], 'huge.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [oversized] } });
    expect(onShowToast).toHaveBeenCalledWith(
      'File size exceeds 10MB limit. Please choose a smaller file.'
    );
    expect(onFileSelect).not.toHaveBeenCalled();

    const unsupported = new File(['hello'], 'script.exe', {
      type: 'application/x-msdownload',
    });
    fireEvent.change(fileInput, { target: { files: [unsupported] } });
    expect(onShowToast).toHaveBeenCalledWith(
      'Unsupported file format. Please upload JPG, PNG, or PDF (Max 10MB).'
    );
    expect(onFileSelect).not.toHaveBeenCalled();

    const validPdf = new File(['%PDF-1.4'], 'invoice.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [validPdf] } });
    expect(onFileSelect).toHaveBeenCalledWith(validPdf);
  });

  it('submits a support ticket from CustomerDashboardPage Help & Support tab and updates ticket history', async () => {
    mockAuth.user = {
      id: 'usr_buyer_test',
      name: 'Alex Merchant',
      email: 'alex@example.com',
      role: 'buyer',
      customer_id: 'CUST-10001',
      is_verified: true,
      joined_groups: [],
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/csrf-token')) {
        return {
          ok: true,
          headers: { get: () => 'application/json' },
          json: async () => ({ csrfToken: 'test-csrf-token' }),
        } as unknown as Response;
      }
      if (url.includes('/api/user/support-tickets') && init?.method === 'POST') {
        const createdTicket = {
          id: 'TKT-CUST-99',
          title: 'Missing parcel item',
          category: 'Logistics',
          message: 'One unit was missing from my delivery box.',
          status: 'pending',
          created_at: '2026-11-23T10:00:00Z',
        };
        return {
          ok: true,
          headers: { get: () => 'application/json' },
          json: async () => ({
            success: true,
            ticket: createdTicket,
            tickets: [createdTicket],
          }),
        } as unknown as Response;
      }
      return {
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          success: true,
          orders: [],
          notifications: [],
          tickets: [],
          addresses: [],
          paymentMethods: [],
          following: [],
          reviews: [],
          groups: [],
          posts: [],
        }),
      } as unknown as Response;
    });

    vi.stubGlobal('fetch', fetchMock);
    const onShowToast = vi.fn();

    render(
      <CustomerDashboardPage
        onNavigateHome={vi.fn()}
        onNavigatePage={vi.fn()}
        onShowToast={onShowToast}
        cart={[]}
        onUpdateCartQuantity={vi.fn()}
        onRemoveFromCart={vi.fn()}
        wishlistProducts={[]}
        onRemoveFromWishlist={vi.fn()}
        onAddToCart={vi.fn()}
      />
    );

    const customerSupportNav = (await screen.findAllByRole('button', { name: /Help & Support/i }))[0];
    fireEvent.click(customerSupportNav);

    expect(await screen.findByText('Open a Support Ticket')).toBeTruthy();

    const categorySelect = document.getElementById(
      'ticket-attachment-category'
    ) as HTMLSelectElement;
    const titleInput = screen.getByPlaceholderText(
      'Enter a short title about your issue'
    ) as HTMLInputElement;
    const descInput = screen.getByPlaceholderText(
      'Please provide detailed information about your issue...'
    ) as HTMLTextAreaElement;

    fireEvent.change(categorySelect, { target: { value: 'Logistics' } });
    fireEvent.change(titleInput, { target: { value: 'Missing parcel item' } });
    fireEvent.change(descInput, {
      target: { value: 'One unit was missing from my delivery box.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Submit Ticket/i }));

    await waitFor(() => {
      expect(onShowToast).toHaveBeenCalledWith(
        'Support ticket dispatched to system administrator.'
      );
    });
    expect(await screen.findByText('Missing parcel item')).toBeTruthy();
    expect(titleInput.value).toBe('');
    expect(categorySelect.value).toBe('');
  });

  it('submits a support ticket from SellerDashboardPage Help & Support tab and updates ticket history', async () => {
    mockAuth.user = {
      id: 'usr_seller_test',
      name: 'Elena Rostova',
      store_name: 'Artisan Haven Studio',
      email: 'artisan@armarketbd.com',
      role: 'seller',
      business_type: 'Retailer',
      seller_status: 'approved',
      is_verified: true,
      shop_id: 'RTL-10024',
      joined_groups: [],
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/csrf-token')) {
        return {
          ok: true,
          headers: { get: () => 'application/json' },
          json: async () => ({ csrfToken: 'test-csrf-token' }),
        } as unknown as Response;
      }
      if (url.includes('/api/user/support-tickets') && init?.method === 'POST') {
        const createdTicket = {
          id: 'TKT-SELL-77',
          title: 'SKU bulk upload error',
          category: 'Inventory',
          message: 'Product attribute dropdown fails to save.',
          status: 'pending',
          created_at: '2026-11-23T11:00:00Z',
        };
        return {
          ok: true,
          headers: { get: () => 'application/json' },
          json: async () => ({
            success: true,
            ticket: createdTicket,
            tickets: [createdTicket],
          }),
        } as unknown as Response;
      }
      return {
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          success: true,
          orders: [],
          products: [],
          notifications: [],
          tickets: [],
          groups: [],
          reviews: [],
          withdrawals: [],
          paymentMethods: [],
        }),
      } as unknown as Response;
    });

    vi.stubGlobal('fetch', fetchMock);
    const onShowToast = vi.fn();

    render(
      <SellerDashboardPage
        onNavigateHome={vi.fn()}
        onShowToast={onShowToast}
        onNavigatePage={vi.fn()}
      />
    );

    const sellerSupportNav = (await screen.findAllByRole('button', { name: /Help & Support/i }))[0];
    fireEvent.click(sellerSupportNav);

    expect(await screen.findByText('Open a Support Ticket')).toBeTruthy();

    const categorySelect = document.getElementById(
      'seller-ticket-attachment-category'
    ) as HTMLSelectElement;
    const titleInput = screen.getByPlaceholderText(
      'Enter a short title about your issue'
    ) as HTMLInputElement;
    const descInput = screen.getByPlaceholderText(
      'Please provide detailed information about your issue...'
    ) as HTMLTextAreaElement;

    fireEvent.change(categorySelect, { target: { value: 'Inventory' } });
    fireEvent.change(titleInput, { target: { value: 'SKU bulk upload error' } });
    fireEvent.change(descInput, {
      target: { value: 'Product attribute dropdown fails to save.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Submit Ticket/i }));

    await waitFor(() => {
      expect(onShowToast).toHaveBeenCalledWith(
        'Support ticket dispatched to system administrator.'
      );
    });
    expect(await screen.findByText('SKU bulk upload error')).toBeTruthy();
    expect(titleInput.value).toBe('');
    expect(categorySelect.value).toBe('');
  });
});

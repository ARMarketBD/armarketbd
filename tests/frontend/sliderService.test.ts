import { beforeEach, describe, expect, it, vi } from 'vitest';

const secureFetch = vi.fn();
vi.mock('../../src/services/authApi', () => ({ secureFetch }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const banner = (id: string, extra = {}) => ({ id, imageUrl: '/uploads/banners/a.webp', subheading: 'Sub', isActive: true, ...extra });

describe('sliderService', () => {
  let service: (typeof import('../../src/services/sliderService'))['sliderService'];

  beforeEach(async () => {
    vi.resetModules();
    secureFetch.mockReset();
    vi.stubGlobal('fetch', vi.fn());
    ({ sliderService: service } = await import('../../src/services/sliderService'));
  });

  it('keeps the default banners when the API fails, and tries again later', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'));
    await service.load();
    expect(service.getMainSliders().length).toBeGreaterThan(0);

    vi.mocked(fetch).mockResolvedValueOnce(json({ success: true, banners: { main: [banner('main-x')], side: [], category: [] } }));
    await service.load();
    expect(service.getMainSliders().map((b) => b.id)).toEqual(['main-x']);
  });

  it('sends one request for all homepage sections', async () => {
    vi.mocked(fetch).mockResolvedValue(json({ success: true, banners: { main: [], side: [banner('side-x')], category: [] } }));
    await Promise.all([service.load(), service.load()]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(service.getSideBanners()[0].subtitle).toBe('Sub');
  });

  it('keeps the stable name of a bundled image when an admin saves it', async () => {
    secureFetch.mockResolvedValueOnce(json({ success: true, banners: { main: [banner('main-1', { imageUrl: 'default:hero-marketplace' })], side: [], category: [] } }));
    const [item] = (await service.listAll()).main;
    expect(item.imageUrl).not.toContain('default:');

    secureFetch.mockResolvedValueOnce(json({ success: true }));
    await service.update('main-1', { imageUrl: item.imageUrl });
    expect(JSON.parse(secureFetch.mock.calls[1][1].body)).toEqual({ imageUrl: 'default:hero-marketplace' });
  });

  it('reports a failed save instead of hiding it', async () => {
    secureFetch.mockResolvedValueOnce(json({ success: false, error: 'A banner image is required.' }, 400));
    await expect(service.add('main', {})).rejects.toThrow('A banner image is required.');
  });
});

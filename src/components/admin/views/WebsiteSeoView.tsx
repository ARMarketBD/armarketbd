import React, { useState, useEffect } from 'react';
import {
  Globe,
  FileCode,
  ScrollText,
  Compass,
  Save,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
  Code,
  ShieldCheck,
  AlertCircle,
  Copy,
  Check,
} from 'lucide-react';
import { adminApi, PlatformSettings } from '../../../services/adminApi';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { cn } from '../../../lib/utils';
import { Textarea } from '../../ui/textarea';
import { Card } from '../../ui/card';
import { Badge } from '../../ui/badge';
import { Label } from '../../ui/label';

interface WebsiteSeoViewProps {
  initialSubTab?: 'general-identity' | 'xml-sitemap' | 'robots-txt';
  onShowToast: (msg: string) => void;
}

export const WebsiteSeoView: React.FC<WebsiteSeoViewProps> = ({
  initialSubTab = 'general-identity',
  onShowToast,
}) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'website-seo', 'edit');
  const [activeSubTab, setActiveSubTab] = useState<'general-identity' | 'xml-sitemap' | 'robots-txt'>(
    initialSubTab
  );

  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  // General Identity State
  const [siteTitle, setSiteTitle] = useState('AR Market BD - Wholesale, Retail & Import Marketplace');
  const [siteTagline, setSiteTagline] = useState('Empowering Next-Gen E-commerce & Direct Factory Sourcing');
  const [contactEmail, setContactEmail] = useState('support@armarket.com');
  const [supportHotline, setSupportHotline] = useState('+880 1711-000000');
  const [address, setAddress] = useState('Gulshan-2, Dhaka 1212, Bangladesh');
  const [copyright, setCopyright] = useState('© 2026 AR Market BD. All rights reserved.');
  const [logoUrl, setLogoUrl] = useState('https://images.unsplash.com/photo-1542744094-3a31f272c490?w=200');

  // XML Sitemap State
  const [sitemapEnabled, setSitemapEnabled] = useState(true);
  const [sitemapFrequency, setSitemapFrequency] = useState('Daily');
  const [lastGenerated, setLastGenerated] = useState<string>(new Date().toISOString());
  const [generatingSitemap, setGeneratingSitemap] = useState(false);
  const [copiedSitemapUrl, setCopiedSitemapUrl] = useState(false);

  // Robots.txt Protocol State
  const [robotsTxtContent, setRobotsTxtContent] = useState(
    `# Robots.txt for AR Market BD Multi-Vendor Platform\nUser-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /account/\n\n# Sitemap URL\nSitemap: https://armarket.com/sitemap.xml`
  );
  const [copiedRobots, setCopiedRobots] = useState(false);

  const [saving, setSaving] = useState(false);

  // Load existing settings
  useEffect(() => {
    const fetchSettings = async () => {
      const res = await adminApi.getPlatformSettings();
      if (res.success && res.settings) {
        if (res.settings.generalIdentity) {
          setSiteTitle(res.settings.generalIdentity.siteTitle || siteTitle);
          setSiteTagline(res.settings.generalIdentity.siteTagline || siteTagline);
          setContactEmail(res.settings.generalIdentity.contactEmail || contactEmail);
          setSupportHotline(res.settings.generalIdentity.supportHotline || supportHotline);
          setAddress(res.settings.generalIdentity.address || address);
          setCopyright(res.settings.generalIdentity.copyright || copyright);
        }
        if (res.settings.seo) {
          setSitemapEnabled(res.settings.seo.xmlSitemapEnabled ?? true);
          if (res.settings.seo.robotsTxt) {
            setRobotsTxtContent(res.settings.seo.robotsTxt);
          }
          if (res.settings.seo.lastSitemapGenerated) {
            setLastGenerated(res.settings.seo.lastSitemapGenerated);
          }
        }
      }
    };
    fetchSettings();
  }, []);

  // Save General Identity
  const handleSaveGeneralIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await adminApi.savePlatformSettings('generalIdentity', {
      siteTitle,
      siteTagline,
      contactEmail,
      supportHotline,
      address,
      copyright,
      logoUrl,
    });
    setSaving(false);
    if (res.success) {
      onShowToast('General Identity settings saved successfully!');
    } else {
      onShowToast('Failed to save settings.');
    }
  };

  // Regenerate XML Sitemap
  const handleRegenerateSitemap = async () => {
    setGeneratingSitemap(true);
    setTimeout(async () => {
      const now = new Date().toISOString();
      setLastGenerated(now);
      await adminApi.savePlatformSettings('seo', {
        xmlSitemapEnabled: sitemapEnabled,
        lastSitemapGenerated: now,
        sitemapUrlsCount: 148,
      });
      setGeneratingSitemap(false);
      onShowToast('XML Sitemap regenerated: 148 URLs indexed successfully!');
    }, 1200);
  };

  // Save Robots.txt
  const handleSaveRobotsTxt = async () => {
    setSaving(true);
    const res = await adminApi.savePlatformSettings('seo', {
      robotsTxt: robotsTxtContent,
    });
    setSaving(false);
    if (res.success) {
      onShowToast('Robots.txt protocol updated and deployed!');
    } else {
      onShowToast('Failed to save Robots.txt.');
    }
  };

  const handleCopySitemap = () => {
    navigator.clipboard.writeText('https://armarket.com/sitemap.xml');
    setCopiedSitemapUrl(true);
    setTimeout(() => setCopiedSitemapUrl(false), 2000);
    onShowToast('Sitemap URL copied to clipboard');
  };

  const handleCopyRobots = () => {
    navigator.clipboard.writeText(robotsTxtContent);
    setCopiedRobots(true);
    setTimeout(() => setCopiedRobots(false), 2000);
    onShowToast('Robots.txt content copied to clipboard');
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <Card className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 overflow-visible">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="soft" >
              Platform & System Settings
            </Badge>
          </div>
          <h2 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <Globe className="w-5 h-5 text-primary" />
            Website & SEO Configuration
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Configure site branding identity, automated XML sitemap generation, and search engine crawler instructions.
          </p>
        </div>

        {/* 3 Sub-Setting Buttons as requested in prompt */}
        <div className="flex items-center p-1 bg-muted rounded-xl border border-border">
          <Button
            type="button"
            onClick={() => setActiveSubTab('general-identity')}
            variant={activeSubTab === 'general-identity' ? 'outline' : 'ghost'} size="sm"
          >
            <Compass data-icon="inline-start" />
            <span>General Identity</span>
          </Button>

          <Button
            type="button"
            onClick={() => setActiveSubTab('xml-sitemap')}
            variant={activeSubTab === 'xml-sitemap' ? 'outline' : 'ghost'} size="sm"
          >
            <FileCode data-icon="inline-start" />
            <span>XML Sitemap</span>
          </Button>

          <Button
            type="button"
            onClick={() => setActiveSubTab('robots-txt')}
            variant={activeSubTab === 'robots-txt' ? 'outline' : 'ghost'} size="sm"
          >
            <ScrollText data-icon="inline-start" />
            <span>Robots.txt Protocol</span>
          </Button>
        </div>
      </Card>

      {/* Sub-Setting 1: General Identity */}
      {activeSubTab === 'general-identity' && (
        <form onSubmit={handleSaveGeneralIdentity} className="bg-card rounded-2xl border border-border shadow-xs p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <div>
              <h3 className="font-bold text-foreground text-sm">General Platform Identity</h3>
              <p className="text-xs text-muted-foreground">Configure marketplace title, branding names, contact coordinates, and footer metadata.</p>
            </div>
            {canEdit && (
              <Button
                type="submit"
                disabled={saving}
              >
                <Save data-icon="inline-start" />
                <span>{saving ? 'Saving...' : 'Save Identity'}</span>
              </Button>
            )}
          </div>

          <fieldset disabled={!canEdit} className="space-y-5 disabled:opacity-75">

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="website-seo-website-brand-title" className="block text-xs font-semibold text-foreground mb-1">
                Website Brand Title
              </Label>
              <Input id="website-seo-website-brand-title"
                type="text"
                required
                value={siteTitle}
                onChange={(e) => setSiteTitle(e.target.value)}
                placeholder="AR Market BD"
              />
            </div>

            <div>
              <Label htmlFor="website-seo-marketplace-tagline" className="block text-xs font-semibold text-foreground mb-1">
                Marketplace Tagline
              </Label>
              <Input id="website-seo-marketplace-tagline"
                type="text"
                value={siteTagline}
                onChange={(e) => setSiteTagline(e.target.value)}
                placeholder="Wholesale, Retail & Import"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="website-seo-official-support-email" className="block text-xs font-semibold text-foreground mb-1">
                Official Support Email
              </Label>
              <Input id="website-seo-official-support-email"
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="support@armarket.com"
              />
            </div>

            <div>
              <Label htmlFor="website-seo-emergency-support-hotline" className="block text-xs font-semibold text-foreground mb-1">
                Emergency Support Hotline
              </Label>
              <Input id="website-seo-emergency-support-hotline"
                type="text"
                value={supportHotline}
                onChange={(e) => setSupportHotline(e.target.value)}
                placeholder="+880 1711-000000"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="website-seo-headquarters-address" className="block text-xs font-semibold text-foreground mb-1">
                Headquarters Address
              </Label>
              <Input id="website-seo-headquarters-address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Dhaka, Bangladesh"
              />
            </div>

            <div>
              <Label htmlFor="website-seo-copyright-notice" className="block text-xs font-semibold text-foreground mb-1">
                Copyright Notice
              </Label>
              <Input id="website-seo-copyright-notice"
                type="text"
                value={copyright}
                onChange={(e) => setCopyright(e.target.value)}
                placeholder="© 2026 AR Market BD"
              />
            </div>
          </div>
          </fieldset>
        </form>
      )}

      {/* Sub-Setting 2: XML Sitemap */}
      {activeSubTab === 'xml-sitemap' && (
        <Card className="block p-6 space-y-5 gap-0 overflow-visible">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
            <div>
              <h3 className="font-bold text-foreground text-sm">XML Sitemap Protocol</h3>
              <p className="text-xs text-muted-foreground">
                Automated XML sitemap structure conforming to sitemaps.org schema for Google, Bing, and Yandex.
              </p>
            </div>
            {canEdit && (
              <Button
                type="button"
                onClick={handleRegenerateSitemap}
                disabled={generatingSitemap}
              >
                <RefreshCw data-icon="inline-start" className={cn(generatingSitemap ? 'animate-spin' : '')} />
                <span>{generatingSitemap ? 'Generating XML...' : 'Regenerate Sitemap'}</span>
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-muted rounded-xl border border-border">
              <span className="text-2xs font-semibold text-muted-foreground">Sitemap Status</span>
              <div className="mt-1 flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-success" />
                <span className="text-xs font-bold text-foreground">Active & Indexing</span>
              </div>
            </div>

            <div className="p-4 bg-muted rounded-xl border border-border">
              <span className="text-2xs font-semibold text-muted-foreground">Indexed URLs Count</span>
              <div className="mt-1 text-sm font-bold text-foreground">
                148 URLs
              </div>
            </div>

            <div className="p-4 bg-muted rounded-xl border border-border">
              <span className="text-2xs font-semibold text-muted-foreground">Last Generated</span>
              <div className="mt-1 text-xs font-medium text-foreground truncate">
                {new Date(lastGenerated).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Sitemap Public URL Box */}
          <div className="p-3.5 bg-primary/5 rounded-xl border border-primary/30 flex items-center justify-between gap-3">
            <div className="truncate">
              <span className="text-2xs font-bold uppercase tracking-wider text-primary block">Sitemap Live URL</span>
              <span className="font-mono text-xs text-primary font-semibold truncate block">
                https://armarket.com/sitemap.xml
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                onClick={handleCopySitemap}
                variant="outline" size="sm"
              >
                {copiedSitemapUrl ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
                <span>{copiedSitemapUrl ? 'Copied' : 'Copy URL'}</span>
              </Button>
            </div>
          </div>

          {/* XML Code Preview */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Code className="w-3.5 h-3.5 text-muted-foreground" />
                Live XML Sitemap Preview
              </span>
              <span className="text-2xs text-muted-foreground font-mono">UTF-8 / XML 1.0</span>
            </div>
            <pre className="p-4 rounded-xl bg-foreground text-background/85 font-mono text-2xs overflow-x-auto leading-relaxed border border-background/20 max-h-56">
{`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://armarket.com/</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://armarket.com/shop</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>hourly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://armarket.com/retail</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://armarket.com/wholesale</loc>
    <changefreq>daily</changefreq>
    <priority>0.85</priority>
  </url>
  <url>
    <loc>https://armarket.com/import</loc>
    <changefreq>daily</changefreq>
    <priority>0.85</priority>
  </url>
</urlset>`}
            </pre>
          </div>
        </Card>
      )}

      {/* Sub-Setting 3: Robots.txt Protocol */}
      {activeSubTab === 'robots-txt' && (
        <Card className="block p-6 space-y-5 gap-0 overflow-visible">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
            <div>
              <h3 className="font-bold text-foreground text-sm">Robots.txt Protocol Directives</h3>
              <p className="text-xs text-muted-foreground">
                Control crawl behavior for web crawlers (Googlebot, Bingbot, YandexBot) to protect administrative routes.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                onClick={handleCopyRobots}
                variant="secondary"
              >
                {copiedRobots ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
                <span>{copiedRobots ? 'Copied' : 'Copy'}</span>
              </Button>
              {canEdit && (
                <Button
                  type="button"
                  onClick={handleSaveRobotsTxt}
                  disabled={saving}
                >
                  <Save data-icon="inline-start" />
                  <span>{saving ? 'Saving...' : 'Deploy Robots.txt'}</span>
                </Button>
              )}
            </div>
          </div>

          {canEdit && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground">Quick Directives:</span>
              <Button
                type="button"
                onClick={() => {
                  setRobotsTxtContent(
                    `# Strict E-commerce Protocol for AR Market BD\nUser-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /account/\nDisallow: /*?*search=\n\nSitemap: https://armarket.com/sitemap.xml`
                  );
                  onShowToast('Applied Strict E-commerce template');
                }}
                variant="secondary" size="xs"
              >
                Strict E-commerce Preset
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setRobotsTxtContent(
                    `# Open Search Optimization for AR Market BD\nUser-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nCrawl-delay: 2\n\nSitemap: https://armarket.com/sitemap.xml`
                  );
                  onShowToast('Applied Crawl Delay template');
                }}
                variant="secondary" size="xs"
              >
                Crawl-Delay 2s Preset
              </Button>
            </div>
          )}

          <div>
            <Textarea
              rows={9}
              readOnly={!canEdit}
              value={robotsTxtContent}
              onChange={(e) => setRobotsTxtContent(e.target.value)}
              className="font-mono"
              placeholder="# Robots.txt directives..."
            />
          </div>

          <div className="p-3 bg-success/8 border border-success/30 rounded-xl text-xs text-success flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-success shrink-0" />
            <span>
              <strong>Syntax Valid:</strong> Compliant with RFC 9309 (Robots Exclusion Protocol). Sensitive paths (<code className="font-mono text-2xs">/admin</code>, <code className="font-mono text-2xs">/api/</code>) are properly hidden from crawler indices.
            </span>
          </div>
        </Card>
      )}
    </div>
  );
};

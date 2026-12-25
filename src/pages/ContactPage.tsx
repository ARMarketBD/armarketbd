import React, { useState } from 'react';
import { Mail, Phone, Send, CheckCircle2, Clock } from 'lucide-react';
import { FooterLegalLinkItem } from '../services/brandingService';
import { RichContentRenderer } from '../components/RichContentRenderer';
import { Input } from '../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../components/ui/native-select';
import { Textarea } from '../components/ui/textarea';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '../components/ui/empty';
import { Label } from '../components/ui/label';

interface ContactPageProps {
  customLink?: FooterLegalLinkItem | null;
  onNavigatePage?: (pageId: string, urlPath: string) => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({ customLink, onNavigatePage }) => {
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('Wholesale Inquiry');
  const [message, setMessage] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  const customTitle = customLink?.label?.trim();
  const customContent = customLink?.content?.trim();

  return (
    <div className="py-8 bg-muted/40 min-h-[calc(100vh-200px)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <Card className="block p-8 sm:p-12 gap-0 overflow-visible">
          <div className="text-center max-w-xl mx-auto mb-10">
            <Badge variant="soft" >
              Merchant & Customer Support
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground font-display mt-3">
              {customTitle || 'Contact AR Market BD'}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Have questions about bulk orders, customs clearance, or vendor onboarding? We are available 24/7.
            </p>
          </div>

          {customContent && (
            <div className="mb-8 p-6 rounded-2xl bg-muted border border-border">
              <RichContentRenderer
                html={customContent}
                onNavigateInternal={(path) =>
                  onNavigatePage?.(path === '/' ? 'home' : 'footer-page', path)
                }
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
            <div className="p-4 rounded-2xl bg-muted border border-border text-center">
              <Phone className="w-6 h-6 text-primary mx-auto mb-2" />
              <div className="text-xs font-bold text-foreground">Direct Phone</div>
              <div className="text-xs text-muted-foreground mt-0.5">+880 1800-AR-BD</div>
              <div className="text-2xs text-muted-foreground">+1 (800) 555-ARBD</div>
            </div>

            <div className="p-4 rounded-2xl bg-muted border border-border text-center">
              <Mail className="w-6 h-6 text-primary mx-auto mb-2" />
              <div className="text-xs font-bold text-foreground">Email Support</div>
              <div className="text-xs text-muted-foreground mt-0.5">support@armarketbd.com</div>
              <div className="text-2xs text-muted-foreground">trade@armarketbd.com</div>
            </div>

            <div className="p-4 rounded-2xl bg-muted border border-border text-center">
              <Clock className="w-6 h-6 text-primary mx-auto mb-2" />
              <div className="text-xs font-bold text-foreground">Hours of Service</div>
              <div className="text-xs text-muted-foreground mt-0.5">24/7 Escrow & Trade</div>
              <div className="text-2xs text-muted-foreground">Live agents on duty</div>
            </div>
          </div>

          {submitted ? (
            <Empty className="border border-primary/30 rounded-2xl">
<EmptyHeader>
<EmptyMedia variant="icon">
<CheckCircle2 />
</EmptyMedia>
<EmptyTitle>Message Transmitted!</EmptyTitle>
<EmptyDescription>
                A dedicated multi-vendor support agent will reply to {email} within 2 hours.
              </EmptyDescription>
</EmptyHeader>
</Empty>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 max-w-xl mx-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="contact-your-name" className="block text-xs font-semibold text-foreground mb-1">Your Name</Label>
                  <Input id="contact-your-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Tariq Ahmed"
                  />
                </div>
                <div>
                  <Label htmlFor="contact-email-address" className="block text-xs font-semibold text-foreground mb-1">Email Address</Label>
                  <Input id="contact-email-address"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="contact-inquiry-topic" className="block text-xs font-semibold text-foreground mb-1">Inquiry Topic</Label>
                <NativeSelect id="contact-inquiry-topic"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full"
                >
                  <NativeSelectOption value="Wholesale Inquiry">Wholesale MOQ & Volume Pricing</NativeSelectOption>
                  <NativeSelectOption value="Import Customs">Foreign Import Tariffs & Customs</NativeSelectOption>
                  <NativeSelectOption value="Retail Order">Retail Delivery & Tracking</NativeSelectOption>
                  <NativeSelectOption value="Become a Seller">Become a Verified Seller / Vendor</NativeSelectOption>
                  <NativeSelectOption value="Other">Other Inquiry</NativeSelectOption>
                </NativeSelect>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Message Details</label>
                <Textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Please describe your procurement requirements or issue..."
                />
              </div>

              <Button
                type="submit"
                size="lg" className="w-full"
              >
                <Send data-icon="inline-start" />
                <span>Send Message to Support</span>
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
};

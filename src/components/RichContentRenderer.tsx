import React from 'react';
import {
  SafeRichNode,
  parseSanitizedHtmlToNodes,
  sanitizeSafeLinkHref,
} from '../utils/safeRichText';
import { Button } from './ui/button';

interface RichContentRendererProps {
  html: string;
  className?: string;
  onNavigateInternal?: (path: string) => void;
}

function renderNode(
  node: SafeRichNode,
  key: string,
  onNavigateInternal?: (path: string) => void
): React.ReactNode {
  if (node.type === 'text') {
    return node.text;
  }

  const children = node.children.map((child, idx) =>
    renderNode(child, `${key}-${idx}`, onNavigateInternal)
  );

  switch (node.tag) {
    case 'br':
      return <br key={key} />;
    case 'h1':
      return (
        <h1 key={key} className="text-xl sm:text-2xl font-bold text-foreground mt-5 mb-2 font-display">
          {children}
        </h1>
      );
    case 'h2':
      return (
        <h2 key={key} className="text-lg sm:text-xl font-bold text-foreground mt-5 mb-2 font-display">
          {children}
        </h2>
      );
    case 'h3':
      return (
        <h3 key={key} className="text-base font-bold text-foreground mt-4 mb-1.5">
          {children}
        </h3>
      );
    case 'h4':
      return (
        <h4 key={key} className="text-sm font-bold text-foreground mt-3 mb-1">
          {children}
        </h4>
      );
    case 'p':
      return (
        <p key={key} className="text-sm text-muted-foreground leading-relaxed mb-3">
          {children}
        </p>
      );
    case 'div':
      return (
        <div key={key} className="text-sm text-muted-foreground leading-relaxed mb-2">
          {children}
        </div>
      );
    case 'span':
      return <span key={key}>{children}</span>;
    case 'strong':
    case 'b':
      return (
        <strong key={key} className="font-semibold text-foreground">
          {children}
        </strong>
      );
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    case 'u':
      return (
        <u key={key} className="underline underline-offset-2">
          {children}
        </u>
      );
    case 'ul':
      return (
        <ul key={key} className="list-disc pl-5 space-y-1.5 text-sm text-muted-foreground mb-3">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="list-decimal pl-5 space-y-1.5 text-sm text-muted-foreground mb-3">
          {children}
        </ol>
      );
    case 'li':
      return (
        <li key={key} className="leading-relaxed">
          {children}
        </li>
      );
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="pl-4 py-1 my-3 border-l-2 border-primary/50 text-sm italic text-muted-foreground bg-primary/4 rounded-r-lg"
        >
          {children}
        </blockquote>
      );
    case 'a': {
      const safeHref = sanitizeSafeLinkHref(node.href);
      if (!safeHref) {
        return <span key={key}>{children}</span>;
      }
      const isExternal = /^https?:\/\//i.test(safeHref);
      if (!isExternal && safeHref.startsWith('/') && onNavigateInternal) {
        return (
          <Button
            key={key}
            type="button"
            onClick={() => onNavigateInternal(safeHref)}
            variant="link" size="sm"
          >
            {children}
          </Button>
        );
      }
      return (
        <a
          key={key}
          href={safeHref}
          {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          className="text-primary hover:underline font-medium"
        >
          {children}
        </a>
      );
    }
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

export const RichContentRenderer: React.FC<RichContentRendererProps> = ({
  html,
  className = '',
  onNavigateInternal,
}) => {
  const nodes = React.useMemo(() => parseSanitizedHtmlToNodes(html), [html]);

  if (nodes.length === 0) {
    return null;
  }

  return (
    <div className={`space-y-1 text-muted-foreground ${className}`}>
      {nodes.map((node, idx) => renderNode(node, `rich-${idx}`, onNavigateInternal))}
    </div>
  );
};

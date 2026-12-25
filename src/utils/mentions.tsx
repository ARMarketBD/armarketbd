import React, { useState, useEffect, useRef } from 'react';
import { OptimizedImage } from '../components/OptimizedImage';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';

export interface MentionUser {
  id: string;
  name: string;
  store_name?: string;
  avatar?: string;
  role?: string;
}

let cachedUsers: MentionUser[] = [];

export function setCachedUsers(users: MentionUser[]): void {
  if (Array.isArray(users) && users.length > 0) {
    const existingIds = new Set(cachedUsers.map((u) => u.id));
    const toAdd = users.filter((u) => !existingIds.has(u.id));
    cachedUsers = [...cachedUsers, ...toAdd];
  }
}

export function getCachedUsers(): MentionUser[] {
  return cachedUsers;
}

if (typeof window !== 'undefined') {
  fetch('/api/market-feed/users-list', { credentials: 'include' })
    .then((r) => r.json())
    .then((d) => {
      if (d?.success && Array.isArray(d.users)) {
        setCachedUsers(d.users);
      }
    })
    .catch(() => {});
}

/**
 * Renders text content with @mentions highlighted in #008080 teal and clickable to open user profiles.
 */
export function renderTextWithMentions(
  text: string,
  onSelectProfile: (userIdOrName: string) => void,
  userList?: MentionUser[]
): React.ReactNode {
  if (!text) return null;

  const users = userList && userList.length > 0 ? userList : cachedUsers;

  const knownPatterns: string[] = [];
  const nameToIdMap: Record<string, string> = {};

  if (users.length > 0) {
    const sorted = [...users].sort((a, b) => {
      const lenA = (a.store_name || a.name).length;
      const lenB = (b.store_name || b.name).length;
      return lenB - lenA;
    });

    for (const u of sorted) {
      if (u.name) {
        const escaped = u.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (!knownPatterns.includes(escaped)) {
          knownPatterns.push(escaped);
          nameToIdMap[u.name.toLowerCase()] = u.id;
        }
      }
      if (u.store_name && u.store_name !== u.name) {
        const escaped = u.store_name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (!knownPatterns.includes(escaped)) {
          knownPatterns.push(escaped);
          nameToIdMap[u.store_name.toLowerCase()] = u.id;
        }
      }
      if (u.id) {
        const escaped = u.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (!knownPatterns.includes(escaped)) {
          knownPatterns.push(escaped);
          nameToIdMap[u.id.toLowerCase()] = u.id;
        }
      }
    }
  }

  // Regex matches known multi-word names first, or fallback to single word token
  const pattern = knownPatterns.length > 0
    ? `@(${knownPatterns.join('|')}|[a-zA-Z0-9_\u0980-\u09ff]+)`
    : `@([a-zA-Z0-9_\u0980-\u09ff]+)`;
  const mentionRegex = new RegExp(pattern, 'g');

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = mentionRegex.exec(text)) !== null) {
    const fullMatch = match[0];
    const mentionName = match[1].trim();
    const startIndex = match.index;

    if (startIndex > lastIndex) {
      parts.push(text.substring(lastIndex, startIndex));
    }

    const resolvedId = nameToIdMap[mentionName.toLowerCase()] || mentionName;

    parts.push(
      <Button
        key={`mention-${startIndex}-${mentionName}`}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSelectProfile(resolvedId);
        }}
        variant="secondary" size="sm"
      >
        {fullMatch}
      </Button>
    );

    lastIndex = startIndex + fullMatch.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }

  return <span className="whitespace-pre-wrap break-words">{parts}</span>;
}

export interface MentionInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  rows?: number;
  isSingleLine?: boolean;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  dropdownPosition?: 'above' | 'below';
}

export const MentionInput: React.FC<MentionInputProps> = ({
  value,
  onChange,
  placeholder = 'What are you thinking? Type @ to mention...',
  className = 'w-full p-3 text-xs sm:text-sm bg-card border border-border rounded-xl focus:outline-none focus:border-primary focus:ring-1 focus:ring-ring/30',
  rows = 3,
  isSingleLine = false,
  onKeyDown,
  dropdownPosition = 'below',
}) => {
  const [users, setUsers] = useState<MentionUser[]>(() => getCachedUsers());
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [cursorPos, setCursorPos] = useState<number>(0);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const inputRef = useRef<HTMLTextAreaElement | HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/market-feed/users-list', { credentials: 'include' })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.users)) {
          setUsers(data.users);
          setCachedUsers(data.users);
        }
      })
      .catch(() => {});
  }, []);

  const filteredUsers = users.filter((u) => {
    const q = query.toLowerCase();
    const name = (u.store_name || u.name).toLowerCase();
    return name.includes(q) || u.id.toLowerCase().includes(q);
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    const val = e.target.value;
    const pos = e.target.selectionStart ?? val.length;
    onChange(val);
    setCursorPos(pos);

    // Check if user just typed '@' or is typing a mention query
    const textBeforeCursor = val.substring(0, pos);
    const lastAtIdx = textBeforeCursor.lastIndexOf('@');
    if (lastAtIdx !== -1) {
      const queryPart = textBeforeCursor.substring(lastAtIdx + 1);
      if (!queryPart.includes(' ') && queryPart.length >= 0) {
        setQuery(queryPart);
        setShowSuggestions(true);
        setSelectedIndex(0);
        return;
      }
    }
    setShowSuggestions(false);
  };

  const handleSelectUser = (u: MentionUser) => {
    const pos = cursorPos > 0 ? cursorPos : value.length;
    const textBeforeCursor = value.substring(0, pos);
    const textAfterCursor = value.substring(pos);
    const lastAtIdx = textBeforeCursor.lastIndexOf('@');

    setCachedUsers([u]);
    const userName = u.store_name || u.name;

    if (lastAtIdx === -1) {
      const globalAt = value.lastIndexOf('@');
      if (globalAt === -1) return;
      const nextVal = value.substring(0, globalAt) + `@${userName} `;
      onChange(nextVal);
      setShowSuggestions(false);
      return;
    }

    const nextVal = textBeforeCursor.substring(0, lastAtIdx) + `@${userName} ` + textAfterCursor;
    onChange(nextVal);
    setShowSuggestions(false);
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
      }
    }, 10);
  };

  const handleKeyDownInternal = (e: React.KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    if (showSuggestions && filteredUsers.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % Math.min(filteredUsers.length, 6));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + Math.min(filteredUsers.length, 6)) % Math.min(filteredUsers.length, 6));
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = filteredUsers[selectedIndex] || filteredUsers[0];
        if (chosen) {
          handleSelectUser(chosen);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowSuggestions(false);
        return;
      }
    }

    onKeyDown?.(e);
  };

  const positionClasses =
    dropdownPosition === 'above'
      ? 'bottom-full mb-2 left-0 right-0 animate-in fade-in slide-in-from-bottom-2 duration-150'
      : 'top-full mt-1.5 left-0 right-0 animate-in fade-in slide-in-from-top-2 duration-150';

  return (
    <div className="relative w-full">
      {isSingleLine ? (
        <Input aria-label={placeholder}
          ref={inputRef as React.RefObject<HTMLInputElement>}
          type="text"
          value={value}
          onChange={handleInputChange}
          onKeyDown={handleKeyDownInternal}
          onBlur={() => {
            setTimeout(() => setShowSuggestions(false), 200);
          }}
          placeholder={placeholder}
          className={className}
        />
      ) : (
        <Textarea aria-label={placeholder}
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          value={value}
          onChange={handleInputChange}
          onKeyDown={handleKeyDownInternal}
          onBlur={() => {
            setTimeout(() => setShowSuggestions(false), 200);
          }}
          placeholder={placeholder}
          rows={rows}
          className={className}
        />
      )}

      {showSuggestions && filteredUsers.length > 0 && (
        <div
          data-testid="mention-suggestions-dropdown"
          data-position={dropdownPosition}
          role="listbox"
          aria-label="User mention suggestions"
          className={`absolute ${positionClasses} bg-card border border-border rounded-xl shadow-2xl max-h-56 overflow-y-auto z-[90]`}
        >
          <div className="p-2.5 text-2xs font-bold text-muted-foreground uppercase tracking-wider border-b border-border flex items-center justify-between bg-muted rounded-t-xl sticky top-0 backdrop-blur-xs">
            <span className="flex items-center gap-1.5 text-primary">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              Mention User or Merchant
            </span>
            <span className="text-2xs text-muted-foreground font-normal">Press Enter or click to choose</span>
          </div>
          {filteredUsers.slice(0, 6).map((u, idx) => (
            <Button variant="plain" size="plain"
              key={u.id}
              type="button"
              role="option"
              aria-selected={idx === selectedIndex}
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelectUser(u);
              }}
              onClick={() => handleSelectUser(u)}
              className={`w-full text-left px-3 py-2.5 transition-colors flex items-center gap-2.5 cursor-pointer ${
                idx === selectedIndex ? 'bg-primary/8 text-primary' : 'hover:bg-muted text-foreground'
              }`}
            >
              <div className="w-7 h-7 rounded-full bg-primary/14 text-primary font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                {u.avatar ? (
                  <OptimizedImage src={u.avatar} alt={u.name} className="w-full h-full object-cover" />
                ) : (
                  <span>{(u.store_name || u.name).charAt(0).toUpperCase()}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold truncate">{u.store_name || u.name}</div>
                <div className="text-2xs text-muted-foreground capitalize">{u.role}</div>
              </div>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
};

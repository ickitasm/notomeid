/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SocialProfile } from '../../types';
import { isSafeImageUrl } from '../../lib/imageCompression';

export interface MentionMatchCandidate {
  query: string;
  startIndex: number;
  endIndex: number;
}

const CARET_MENTION_REGEX = /(?:^|[\s(])@([a-zA-Z0-9_]{1,24})$/;

export function detectMentionAtCaret(
  text: string,
  caretIndex: number
): MentionMatchCandidate | null {
  if (!text || caretIndex <= 0) return null;
  const beforeCaret = text.slice(0, caretIndex);
  const match = beforeCaret.match(CARET_MENTION_REGEX);
  if (!match) return null;
  const query = match[1] || '';
  if (!query) return null;
  const startIndex = caretIndex - query.length - 1;
  return {
    query,
    startIndex,
    endIndex: caretIndex,
  };
}

export function filterMentionProfiles(
  profiles: SocialProfile[],
  query: string,
  limit = 5
): SocialProfile[] {
  const q = query.trim().toLowerCase();
  if (!q || profiles.length === 0) return [];

  const matched = profiles.filter((p) => {
    const uname = (p.username || '').toLowerCase();
    const dname = (p.displayName || '').toLowerCase();
    return uname.includes(q) || dname.includes(q);
  });

  matched.sort((a, b) => {
    const au = a.username.toLowerCase();
    const bu = b.username.toLowerCase();
    const aStarts = au.startsWith(q) ? 0 : 1;
    const bStarts = bu.startsWith(q) ? 0 : 1;
    if (aStarts !== bStarts) return aStarts - bStarts;
    return au.localeCompare(bu);
  });

  return matched.slice(0, limit);
}

export function applyMentionSelection(
  text: string,
  candidate: MentionMatchCandidate,
  username: string
): { nextText: string; nextCaretIndex: number } {
  const before = text.slice(0, candidate.startIndex);
  const after = text.slice(candidate.endIndex);
  const needsSpace = !after || !after.startsWith(' ');
  const inserted = `@${username}${needsSpace ? ' ' : ''}`;
  const nextText = `${before}${inserted}${after}`;
  return {
    nextText,
    nextCaretIndex: before.length + inserted.length,
  };
}

interface MentionAutocompleteDropdownProps {
  profiles: SocialProfile[];
  activeIndex: number;
  isDark?: boolean;
  placement?: 'above' | 'below';
  onSelect: (profile: SocialProfile) => void;
}

export const MentionAutocompleteDropdown: React.FC<MentionAutocompleteDropdownProps> = ({
  profiles,
  activeIndex,
  isDark = false,
  placement = 'below',
  onSelect,
}) => {
  if (profiles.length === 0) return null;

  return (
    <div
      role="listbox"
      aria-label="Saran mention pengguna"
      className={`z-40 w-full rounded-[2px] border shadow-lg overflow-hidden ${
        placement === 'above'
          ? 'absolute left-0 right-0 bottom-full mb-1.5'
          : 'absolute left-0 right-0 top-full mt-1.5'
      } ${
        isDark
          ? 'bg-[#121212] border-[#262626] text-[#F5F5F5]'
          : 'bg-[#FFFDF9] border-[#D9CEBF] text-[#2B241E]'
      }`}
    >
      <div
        className={`divide-y ${isDark ? 'divide-[#262626]' : 'divide-[#EAE2D8]'}`}
      >
        {profiles.map((prof, idx) => {
          const isHighlighted = idx === activeIndex;
          const initial = (prof.displayName || prof.username || 'N').charAt(0).toUpperCase();

          return (
            <button
              key={prof.id}
              type="button"
              role="option"
              aria-selected={isHighlighted}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(prof);
              }}
              onClick={() => onSelect(prof)}
              className={`w-full min-h-[44px] px-3 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer touch-manipulation ${
                isHighlighted
                  ? isDark
                    ? 'bg-[#1F1F1F] text-[#C85A32]'
                    : 'bg-[#F4ECE3] text-[#C85A32]'
                  : isDark
                  ? 'hover:bg-[#1A1A1A]'
                  : 'hover:bg-[#FAF7F2]'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-[2px] overflow-hidden border bg-[#C85A32] text-white flex items-center justify-center text-xs font-bold shrink-0 ${
                  isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
                }`}
              >
                {isSafeImageUrl(prof.avatarUrl) ? (
                  <img
                    src={prof.avatarUrl}
                    alt={`@${prof.username}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initial
                )}
              </span>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-xs font-bold truncate ${
                    isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                  }`}
                >
                  {prof.displayName}
                </p>
                <p className="text-[11px] font-semibold text-[#C85A32] truncate">
                  @{prof.username}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

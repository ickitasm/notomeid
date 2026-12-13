/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SocialProfile } from '../../types';
import { splitTextWithMentions } from '../../lib/notomediaContent';

interface MentionTextProps {
  text: string;
  profilesByUsername?: Record<string, SocialProfile>;
  onSelectAuthor?: (userId: string) => void;
  linkClassName?: string;
}

export const MentionText: React.FC<MentionTextProps> = ({
  text,
  profilesByUsername,
  onSelectAuthor,
  linkClassName = 'font-bold text-[#C85A32] hover:underline cursor-pointer',
}) => {
  if (!text) return null;
  if (!profilesByUsername || !onSelectAuthor) {
    return <>{text}</>;
  }

  const parts = splitTextWithMentions(text);
  if (parts.length === 0) return <>{text}</>;

  return (
    <>
      {parts.map((part, idx) => {
        if (part.type === 'text') {
          return <React.Fragment key={idx}>{part.value}</React.Fragment>;
        }
        const matchedProfile = profilesByUsername[part.username.toLowerCase()];
        if (!matchedProfile) {
          return <React.Fragment key={idx}>{part.raw}</React.Fragment>;
        }
        return (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectAuthor(matchedProfile.id);
            }}
            className={linkClassName}
          >
            {part.raw}
          </button>
        );
      })}
    </>
  );
};

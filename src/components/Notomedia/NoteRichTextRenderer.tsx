/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { SocialProfile } from '../../types';
import { hasHtmlTags } from '../../lib/notomediaContent';
import { MentionText } from './MentionText';

interface NoteRichTextRendererProps {
  content: string;
  isDark?: boolean;
  forceLightSurface?: boolean;
  forceDarkSurface?: boolean;
  profilesByUsername?: Record<string, SocialProfile>;
  onSelectAuthor?: (userId: string) => void;
}

const DROP_WITH_CONTENT = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
]);

function getAlignClass(el: HTMLElement): string {
  const inlineAlign = el.style?.textAlign?.toLowerCase().trim();
  const attrAlign = el.getAttribute('align')?.toLowerCase().trim();
  const resolved = inlineAlign || attrAlign || '';
  if (resolved === 'center') return 'text-center';
  if (resolved === 'right') return 'text-right';
  if (resolved === 'left') return 'text-left';
  return '';
}

function renderDomNode(
  node: Node,
  key: string,
  isDark: boolean,
  profilesByUsername?: Record<string, SocialProfile>,
  onSelectAuthor?: (userId: string) => void
): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent || '';
    if (profilesByUsername && onSelectAuthor && text.includes('@')) {
      return (
        <MentionText
          key={key}
          text={text}
          profilesByUsername={profilesByUsername}
          onSelectAuthor={onSelectAuthor}
        />
      );
    }
    return text;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (DROP_WITH_CONTENT.has(tag)) {
    return null;
  }

  if (tag === 'br') {
    return <br key={key} />;
  }

  const children = Array.from(el.childNodes).map((child, idx) =>
    renderDomNode(child, `${key}-${idx}`, isDark, profilesByUsername, onSelectAuthor)
  );

  const alignClass = getAlignClass(el);

  switch (tag) {
    case 'b':
    case 'strong':
      return (
        <strong key={key} className="font-bold">
          {children}
        </strong>
      );
    case 'i':
    case 'em':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    case 'u':
      return (
        <span key={key} className="underline underline-offset-2">
          {children}
        </span>
      );
    case 's':
    case 'strike':
    case 'del':
      return (
        <s key={key} className="line-through">
          {children}
        </s>
      );
    case 'h1':
      return (
        <h3
          key={key}
          className={`text-xl font-bold leading-snug my-1.5 ${alignClass} ${
            isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
          }`}
        >
          {children}
        </h3>
      );
    case 'h2':
      return (
        <h4
          key={key}
          className={`text-lg font-bold leading-snug my-1 ${alignClass} ${
            isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
          }`}
        >
          {children}
        </h4>
      );
    case 'ul':
      return (
        <ul key={key} className={`list-disc pl-5 my-1.5 space-y-0.5 ${alignClass}`}>
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className={`list-decimal pl-5 my-1.5 space-y-0.5 ${alignClass}`}>
          {children}
        </ol>
      );
    case 'li':
      return (
        <li key={key} className={`leading-relaxed ${alignClass}`}>
          {children}
        </li>
      );
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className={`border-l-2 border-[#C85A32] pl-3 my-2 italic leading-relaxed ${alignClass} ${
            isDark ? 'text-[#D4D4D4]' : 'text-[#594E44]'
          }`}
        >
          {children}
        </blockquote>
      );
    case 'p':
    case 'div':
      return (
        <p key={key} className={`my-1 leading-relaxed break-words ${alignClass}`}>
          {children}
        </p>
      );
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

export const NoteRichTextRenderer: React.FC<NoteRichTextRendererProps> = ({
  content,
  isDark = false,
  forceLightSurface = false,
  forceDarkSurface = false,
  profilesByUsername,
  onSelectAuthor,
}) => {
  const effectiveDark = forceDarkSurface ? true : forceLightSurface ? false : isDark;
  const isMarkup = hasHtmlTags(content);

  const renderedNodes = useMemo(() => {
    if (!isMarkup || typeof DOMParser === 'undefined') return null;
    const parser = new DOMParser();
    const doc = parser.parseFromString(content, 'text/html');
    return Array.from(doc.body.childNodes).map((node, idx) =>
      renderDomNode(node, `rich-${idx}`, effectiveDark, profilesByUsername, onSelectAuthor)
    );
  }, [content, effectiveDark, isMarkup, onSelectAuthor, profilesByUsername]);

  if (!content.trim()) return null;

  if (!isMarkup || !renderedNodes) {
    return (
      <p
        className={`whitespace-pre-wrap break-words leading-relaxed text-[16px] sm:text-[17px] ${
          effectiveDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
        }`}
      >
        <MentionText
          text={content}
          profilesByUsername={profilesByUsername}
          onSelectAuthor={onSelectAuthor}
        />
      </p>
    );
  }

  return (
    <div
      className={`text-[16px] sm:text-[17px] leading-relaxed break-words [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 ${
        effectiveDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
      }`}
    >
      {renderedNodes}
    </div>
  );
};

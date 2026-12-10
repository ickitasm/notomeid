/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { ArrowDownRight, X } from 'lucide-react';
import { FootnoteItem } from '../../types';
import { Language, translations } from '../../lib/translations';

interface NoteContentRendererProps {
  content: string;
  className?: string;
  clamp?: boolean;
  emptyPlaceholder?: string;
  footnotes?: FootnoteItem[];
  onJumpToFootnote?: (index: number) => void;
  interactiveFootnotes?: boolean;
  language?: Language;
}

interface ActiveFootnotePopover {
  index: number;
  anchorEl: HTMLButtonElement;
}

export const NoteContentRenderer: React.FC<NoteContentRendererProps> = ({
  content,
  className = '',
  clamp = false,
  emptyPlaceholder,
  footnotes = [],
  onJumpToFootnote,
  interactiveFootnotes,
  language = 'id',
}) => {
  const t = translations[language].notes;
  const isInteractive =
    interactiveFootnotes !== undefined ? interactiveFootnotes : !clamp;

  const [activePopover, setActivePopover] = useState<ActiveFootnotePopover | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updatePopoverPosition = useCallback(() => {
    if (!activePopover || !popoverRef.current) return;
    const { anchorEl } = activePopover;

    if (!document.body.contains(anchorEl)) {
      setActivePopover(null);
      return;
    }

    const rect = anchorEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const safeMargin = 12;

    // Close automatically if anchor scrolled far out of viewport
    if (rect.bottom < 0 || rect.top > vh) {
      setActivePopover(null);
      return;
    }

    const popEl = popoverRef.current;
    const popWidth = Math.min(320, Math.max(220, vw - safeMargin * 2));
    popEl.style.setProperty('--fn-pop-width', `${popWidth}px`);
    popEl.style.setProperty('--fn-pop-max-h', `${Math.max(140, vh - safeMargin * 2)}px`);

    const popHeight = popEl.offsetHeight || 168;
    const anchorCenterX = rect.left + rect.width / 2;
    const desiredLeft = anchorCenterX - popWidth / 2;
    const clampedLeft = Math.max(
      safeMargin,
      Math.min(vw - popWidth - safeMargin, desiredLeft)
    );

    const spaceBelow = vh - rect.bottom - safeMargin;
    const spaceAbove = rect.top - safeMargin;
    const desiredTop =
      spaceBelow >= popHeight + 8 || spaceBelow >= spaceAbove
        ? rect.bottom + 8
        : rect.top - popHeight - 8;

    const clampedTop = Math.max(
      safeMargin,
      Math.min(vh - popHeight - safeMargin, desiredTop)
    );

    popEl.style.setProperty('--fn-pop-left', `${Math.round(clampedLeft)}px`);
    popEl.style.setProperty('--fn-pop-top', `${Math.round(clampedTop)}px`);
  }, [activePopover]);

  useLayoutEffect(() => {
    updatePopoverPosition();
  }, [updatePopoverPosition]);

  useEffect(() => {
    if (!activePopover) return;

    const handleResizeOrScroll = () => {
      updatePopoverPosition();
    };

    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        !activePopover.anchorEl.contains(target)
      ) {
        setActivePopover(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setActivePopover(null);
      }
    };

    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [activePopover, updatePopoverPosition]);

  const handleToggleFootnote = (
    e: React.MouseEvent<HTMLButtonElement>,
    fnIndex: number
  ) => {
    e.stopPropagation();
    const anchorEl = e.currentTarget;
    setActivePopover((prev) =>
      prev && prev.index === fnIndex && prev.anchorEl === anchorEl
        ? null
        : { index: fnIndex, anchorEl }
    );
  };

  /**
   * Parses inline formatting and footnote markers:
   * - <u>text</u> -> underline
   * - **text** -> bold
   * - ~~text~~ -> strikethrough
   * - *text* -> italic
   * - `text` -> inline code
   * - [1] / [^1] -> footnote marker
   */
  const parseInline = (text: string): React.ReactNode[] => {
    if (!text) return [];

    const regex =
      /(<u>[\s\S]*?<\/u>|\*\*[\s\S]*?\*\*|~~[\s\S]*?~~|\*[^\s*][\s\S]*?[^\s*]\*|`[\s\S]*?`|\[\^?\d+\])/g;
    const parts = text.split(regex);

    return parts.map((part, index) => {
      if (!part) return null;

      if (part.startsWith('<u>') && part.endsWith('</u>')) {
        const inner = part.slice(3, -4);
        return (
          <u
            key={index}
            className="underline underline-offset-3 decoration-[#D97706]/70 decoration-2 font-medium"
          >
            {parseInline(inner)}
          </u>
        );
      }

      if (part.startsWith('**') && part.endsWith('**')) {
        const inner = part.slice(2, -2);
        return (
          <strong key={index} className="font-bold text-[#2B241E] dark:text-[#F3ECE4]">
            {parseInline(inner)}
          </strong>
        );
      }

      if (part.startsWith('~~') && part.endsWith('~~')) {
        const inner = part.slice(2, -2);
        return (
          <del
            key={index}
            className="line-through text-[#8F8275] dark:text-[#7E7367] opacity-80"
          >
            {parseInline(inner)}
          </del>
        );
      }

      if (part.startsWith('*') && part.endsWith('*')) {
        const inner = part.slice(1, -1);
        return (
          <em key={index} className="italic text-[#433A31] dark:text-[#DDD1C3]">
            {parseInline(inner)}
          </em>
        );
      }

      if (part.startsWith('`') && part.endsWith('`')) {
        const inner = part.slice(1, -1);
        return (
          <code
            key={index}
            className="px-1.5 py-0.5 rounded-[2px] bg-[#EFE8DF] dark:bg-[#2A231E] text-[#D97706] font-mono text-xs sm:text-sm"
          >
            {inner}
          </code>
        );
      }

      const fnMatch = part.match(/^\[\^?(\d+)\]$/);
      if (fnMatch) {
        const fnIndex = Number(fnMatch[1]);
        if (!isInteractive) {
          return (
            <sup
              key={index}
              className="mx-0.5 font-mono font-bold text-xs text-[#D97706]"
            >
              [{fnIndex}]
            </sup>
          );
        }

        const isSelected = activePopover?.index === fnIndex;
        return (
          <button
            key={index}
            type="button"
            onClick={(e) => handleToggleFootnote(e, fnIndex)}
            aria-label={`${t.footnoteLabelPrefix || 'Catatan kaki'} ${fnIndex}`}
            aria-expanded={isSelected}
            className={`inline-flex items-center justify-center align-baseline mx-0.5 px-1.5 py-0.5 rounded-[2px] font-mono font-bold text-xs leading-none transition-colors cursor-pointer touch-manipulation ${
              isSelected
                ? 'bg-[#D97706] text-white shadow-xs'
                : 'bg-[#D97706]/15 text-[#D97706] hover:bg-[#D97706]/25'
            }`}
          >
            [{fnIndex}]
          </button>
        );
      }

      return <span key={index}>{part}</span>;
    });
  };

  if (!content || !content.trim()) {
    if (emptyPlaceholder) {
      return (
        <p className="text-xs sm:text-sm text-[#8F8275] italic py-3 select-none">
          {emptyPlaceholder}
        </p>
      );
    }
    return null;
  }

  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  const proseTextClass = clamp
    ? 'text-sm leading-relaxed'
    : 'text-sm sm:text-base leading-[1.75]';

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed === '') {
      blocks.push(<div key={`gap-${i}`} className="h-2.5" aria-hidden="true" />);
      i++;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      blocks.push(
        <h4
          key={`h4-${i}`}
          className="font-bold text-base sm:text-lg text-[#2B241E] dark:text-[#EFE9E2] mt-4 mb-1.5"
        >
          {parseInline(trimmed.slice(4))}
        </h4>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      blocks.push(
        <h3
          key={`h3-${i}`}
          className="font-bold text-lg sm:text-xl text-[#2B241E] dark:text-[#EFE9E2] border-b border-[#EAE2D8] dark:border-[#2E2823] pb-1.5 mt-4 mb-2"
        >
          {parseInline(trimmed.slice(3))}
        </h3>
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={`quote-${i}`}
          className={`border border-[#E5DDD2] dark:border-[#2D2722] bg-[#FAF7F2] dark:bg-[#14110F] rounded-[2px] px-4 py-2.5 my-3 italic text-[#594E44] dark:text-[#C5B8AA] ${proseTextClass}`}
        >
          {quoteLines.map((ql, qIdx) => (
            <p key={qIdx} className={qIdx > 0 ? 'mt-1.5' : ''}>
              {parseInline(ql)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const listItems: string[] = [];
      while (
        i < lines.length &&
        (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))
      ) {
        listItems.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          className={`list-disc pl-5 my-2.5 space-y-1.5 text-[#3E352D] dark:text-[#D5C9BC] ${proseTextClass}`}
        >
          {listItems.map((item, lIdx) => (
            <li key={lIdx}>{parseInline(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className={`list-decimal pl-5 my-2.5 space-y-1.5 text-[#3E352D] dark:text-[#D5C9BC] ${proseTextClass}`}
        >
          {listItems.map((item, lIdx) => (
            <li key={lIdx}>{parseInline(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    blocks.push(
      <p
        key={`p-${i}`}
        className={`text-[#3E352D] dark:text-[#D5C9BC] ${proseTextClass}`}
      >
        {parseInline(rawLine)}
      </p>
    );
    i++;
  }

  const matchedFootnote = activePopover
    ? footnotes.find((fn) => fn.index === activePopover.index)
    : undefined;

  return (
    <>
      <div
        className={`note-rendered-content ${
          clamp ? 'space-y-1 line-clamp-6' : 'space-y-2 max-w-[70ch]'
        } ${className}`}
      >
        {blocks}
      </div>

      {/* Viewport-Safe Floating Footnote Preview Popover */}
      {isInteractive && activePopover && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={`${t.footnoteLabelPrefix || 'Catatan kaki'} ${activePopover.index}`}
          className="fixed z-[70] left-[var(--fn-pop-left,12px)] top-[var(--fn-pop-top,80px)] w-[var(--fn-pop-width,calc(100vw-24px))] max-h-[var(--fn-pop-max-h,60vh)] overflow-y-auto rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] p-3.5 shadow-2xl animate-in fade-in duration-150"
        >
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#EAE2D8] dark:border-[#2E2823]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-1.5 py-0.5 rounded-[2px] bg-[#D97706]/15 text-[#D97706] font-mono font-bold text-xs shrink-0">
                [{activePopover.index}]
              </span>
              <span className="text-xs sm:text-sm font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                {matchedFootnote?.label ||
                  `${t.footnoteLabelPrefix || 'Catatan kaki'} #${activePopover.index}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActivePopover(null)}
              aria-label={t.closePopover || 'Tutup'}
              className="p-1 rounded-[2px] text-[#8F8275] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="pt-2.5 text-xs sm:text-sm leading-relaxed text-[#594E44] dark:text-[#C5B8AA]">
            {matchedFootnote?.content ? (
              <p>{matchedFootnote.content}</p>
            ) : (
              <p className="italic text-[#8F8275]">
                {t.footnoteMissing || 'Belum ada detail untuk catatan kaki ini.'}
              </p>
            )}
          </div>

          {matchedFootnote && onJumpToFootnote && (
            <div className="pt-2.5 mt-2.5 border-t border-[#EAE2D8]/80 dark:border-[#2E2823]">
              <button
                type="button"
                onClick={() => {
                  const targetIndex = activePopover.index;
                  setActivePopover(null);
                  onJumpToFootnote(targetIndex);
                }}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-[2px] bg-[#F4ECE3] dark:bg-[#25201C] hover:bg-[#EFE8DD] dark:hover:bg-[#2A231D] text-xs sm:text-sm font-semibold text-[#D97706] transition-colors cursor-pointer"
              >
                <span>{t.jumpToFootnote || 'Gulir ke catatan kaki'}</span>
                <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
};

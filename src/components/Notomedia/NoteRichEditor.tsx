/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  Quote,
  AlignLeft,
  AlignCenter,
  AlignRight,
  RemoveFormatting,
} from 'lucide-react';
import { NoteBackgroundId, SocialProfile } from '../../types';
import {
  getNoteBackgroundOption,
  sanitizeNotomediaRichHtml,
  stripNotomediaHtmlToPlainText,
} from '../../lib/notomediaContent';
import {
  MentionAutocompleteDropdown,
  MentionMatchCandidate,
  applyMentionSelection,
  detectMentionAtCaret,
  filterMentionProfiles,
} from './MentionAutocompleteDropdown';

interface NoteRichEditorProps {
  value: string;
  onChange: (sanitizedHtml: string) => void;
  isDark?: boolean;
  noteBackground?: NoteBackgroundId;
  maxPlainLength?: number;
  placeholder?: string;
  profiles?: SocialProfile[];
}

interface ActiveFormats {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikeThrough: boolean;
  h1: boolean;
  h2: boolean;
  blockquote: boolean;
  unorderedList: boolean;
  orderedList: boolean;
  alignLeft: boolean;
  alignCenter: boolean;
  alignRight: boolean;
}

const DEFAULT_FORMATS: ActiveFormats = {
  bold: false,
  italic: false,
  underline: false,
  strikeThrough: false,
  h1: false,
  h2: false,
  blockquote: false,
  unorderedList: false,
  orderedList: false,
  alignLeft: false,
  alignCenter: false,
  alignRight: false,
};

export const NoteRichEditor: React.FC<NoteRichEditorProps> = ({
  value,
  onChange,
  isDark = false,
  noteBackground = 'default',
  maxPlainLength = 1500,
  placeholder = 'Tulis gagasan, kutipan, atau ulasan ringkas untuk dibagikan...',
  profiles = [],
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const mentionTargetNodeRef = useRef<Text | null>(null);
  const [formats, setFormats] = useState<ActiveFormats>(DEFAULT_FORMATS);
  const [isFocused, setIsFocused] = useState(false);
  const [mentionCandidate, setMentionCandidate] = useState<MentionMatchCandidate | null>(null);
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);

  const mentionMatches = useMemo(
    () =>
      mentionCandidate
        ? filterMentionProfiles(profiles, mentionCandidate.query, 5)
        : [],
    [mentionCandidate, profiles]
  );

  const plainText = stripNotomediaHtmlToPlainText(value);
  const isEmpty = plainText.length === 0;
  const noteBgOption = getNoteBackgroundOption(noteBackground);
  const effectiveEditorDark = noteBgOption ? Boolean(noteBgOption.isDarkSurface) : isDark;

  // Sync external reset/clear without disturbing user cursor during typing
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (!value && el.innerHTML !== '') {
      el.innerHTML = '';
    }
  }, [value]);

  const refreshActiveFormats = useCallback(() => {
    if (typeof document === 'undefined') return;
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    if (!el.contains(sel.anchorNode)) return;

    try {
      const blockTag = (document.queryCommandValue('formatBlock') || '')
        .toLowerCase()
        .replace(/[<>]/g, '');

      setFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strikeThrough: document.queryCommandState('strikeThrough'),
        h1: blockTag === 'h1',
        h2: blockTag === 'h2',
        blockquote: blockTag === 'blockquote',
        unorderedList: document.queryCommandState('insertUnorderedList'),
        orderedList: document.queryCommandState('insertOrderedList'),
        alignLeft: document.queryCommandState('justifyLeft'),
        alignCenter: document.queryCommandState('justifyCenter'),
        alignRight: document.queryCommandState('justifyRight'),
      });
    } catch {
      // ignore queryCommand exceptions in unsupported contexts
    }
  }, []);

  const refreshMentionTrigger = useCallback(() => {
    const el = editorRef.current;
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (!el || !sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
      mentionTargetNodeRef.current = null;
      setMentionCandidate(null);
      return;
    }

    const anchorNode = sel.anchorNode;
    if (anchorNode && anchorNode.nodeType === Node.TEXT_NODE) {
      const textNode = anchorNode as Text;
      const detected = detectMentionAtCaret(textNode.textContent || '', sel.anchorOffset);
      if (detected) {
        mentionTargetNodeRef.current = textNode;
        setMentionCandidate(detected);
        setMentionActiveIdx(0);
        return;
      }
    }

    mentionTargetNodeRef.current = null;
    setMentionCandidate(null);
  }, []);

  useEffect(() => {
    const onSelectionChange = () => {
      refreshActiveFormats();
      refreshMentionTrigger();
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [refreshActiveFormats, refreshMentionTrigger]);

  const emitSanitizedHtml = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const sanitized = sanitizeNotomediaRichHtml(el.innerHTML);
    onChange(sanitized);
    refreshActiveFormats();
    refreshMentionTrigger();
  }, [onChange, refreshActiveFormats, refreshMentionTrigger]);

  const handleSelectMention = useCallback(
    (profile: SocialProfile) => {
      const el = editorRef.current;
      const textNode = mentionTargetNodeRef.current;
      if (!el || !textNode || !mentionCandidate || !el.contains(textNode)) return;

      const currentText = textNode.textContent || '';
      const { nextText, nextCaretIndex } = applyMentionSelection(
        currentText,
        mentionCandidate,
        profile.username
      );
      textNode.textContent = nextText;

      const sel = window.getSelection();
      if (sel) {
        const range = document.createRange();
        const clampedOffset = Math.min(nextCaretIndex, nextText.length);
        range.setStart(textNode, clampedOffset);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }

      el.focus();
      setMentionCandidate(null);
      mentionTargetNodeRef.current = null;
      emitSanitizedHtml();
    },
    [emitSanitizedHtml, mentionCandidate]
  );

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (mentionMatches.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setMentionActiveIdx((prev) => (prev + 1) % mentionMatches.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setMentionActiveIdx((prev) => (prev - 1 + mentionMatches.length) % mentionMatches.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const target = mentionMatches[mentionActiveIdx] || mentionMatches[0];
      if (target) handleSelectMention(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setMentionCandidate(null);
    }
  };

  const execFormat = (command: string, commandValue?: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();

    if (command === 'formatBlock' && commandValue) {
      const currentBlock = (document.queryCommandValue('formatBlock') || '')
        .toLowerCase()
        .replace(/[<>]/g, '');
      const targetTag = commandValue.toLowerCase().replace(/[<>]/g, '');
      document.execCommand('formatBlock', false, currentBlock === targetTag ? '<p>' : commandValue);
    } else if (command === 'clearFormatting') {
      document.execCommand('removeFormat');
      document.execCommand('formatBlock', false, '<p>');
    } else {
      document.execCommand(command, false, commandValue);
    }

    emitSanitizedHtml();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    const text = e.clipboardData.getData('text/plain');
    if (html) {
      const safeHtml = sanitizeNotomediaRichHtml(html);
      if (safeHtml) {
        document.execCommand('insertHTML', false, safeHtml);
        emitSanitizedHtml();
        return;
      }
    }
    if (text) {
      document.execCommand('insertText', false, text);
      emitSanitizedHtml();
    }
  };

  const toolbarBtnClass = (active: boolean) =>
    `min-w-[34px] min-h-[34px] px-2 rounded-[2px] border flex items-center justify-center text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
      active
        ? 'border-[#C85A32] bg-[#C85A32]/15 text-[#C85A32]'
        : isDark
        ? 'border-transparent text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#1E1E1E]'
        : 'border-transparent text-[#6F645A] hover:text-[#2B241E] hover:bg-[#EAE2D8]/70'
    }`;

  const dividerClass = `w-px h-5 mx-0.5 shrink-0 ${
    isDark ? 'bg-[#262626]' : 'bg-[#D9CEBF]'
  }`;

  return (
    <div className="relative">
      <div
        className={`rounded-[2px] border overflow-hidden transition-colors ${
          isFocused
            ? 'border-[#C85A32]'
            : isDark
            ? 'border-[#262626]'
            : 'border-[#D9CEBF]'
        } ${isDark ? 'bg-[#000000]' : 'bg-[#FFFDF9]'}`}
      >
      {/* MS Word-Style Formatting Toolbar */}
      <div
        role="toolbar"
        aria-label="Toolbar pemformatan teks catatan"
        className={`px-2 py-1.5 border-b flex flex-wrap items-center gap-1 ${
          isDark ? 'border-[#262626] bg-[#121212]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
        }`}
      >
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('bold')}
          aria-pressed={formats.bold}
          aria-label="Tebal (Bold)"
          title="Bold"
          className={toolbarBtnClass(formats.bold)}
        >
          <Bold className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('italic')}
          aria-pressed={formats.italic}
          aria-label="Miring (Italic)"
          title="Italic"
          className={toolbarBtnClass(formats.italic)}
        >
          <Italic className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('underline')}
          aria-pressed={formats.underline}
          aria-label="Garis bawah (Underline)"
          title="Underline"
          className={toolbarBtnClass(formats.underline)}
        >
          <Underline className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('strikeThrough')}
          aria-pressed={formats.strikeThrough}
          aria-label="Coret (Strikethrough)"
          title="Strikethrough"
          className={toolbarBtnClass(formats.strikeThrough)}
        >
          <Strikethrough className="w-4 h-4" />
        </button>

        <span className={dividerClass} aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('formatBlock', '<h1>')}
          aria-pressed={formats.h1}
          aria-label="Judul Besar (H1)"
          title="Heading 1 (H1)"
          className={toolbarBtnClass(formats.h1)}
        >
          <Heading1 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('formatBlock', '<h2>')}
          aria-pressed={formats.h2}
          aria-label="Subjudul (H2)"
          title="Heading 2 (H2)"
          className={toolbarBtnClass(formats.h2)}
        >
          <Heading2 className="w-4 h-4" />
        </button>

        <span className={dividerClass} aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('insertUnorderedList')}
          aria-pressed={formats.unorderedList}
          aria-label="Daftar Berbutir (Bullet List)"
          title="Bullet List"
          className={toolbarBtnClass(formats.unorderedList)}
        >
          <List className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('insertOrderedList')}
          aria-pressed={formats.orderedList}
          aria-label="Daftar Bernomor (Numbered List)"
          title="Numbered List"
          className={toolbarBtnClass(formats.orderedList)}
        >
          <ListOrdered className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('formatBlock', '<blockquote>')}
          aria-pressed={formats.blockquote}
          aria-label="Kutipan (Blockquote)"
          title="Blockquote"
          className={toolbarBtnClass(formats.blockquote)}
        >
          <Quote className="w-4 h-4" />
        </button>

        <span className={dividerClass} aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('justifyLeft')}
          aria-pressed={formats.alignLeft}
          aria-label="Rata Kiri (Align Left)"
          title="Align Left"
          className={toolbarBtnClass(formats.alignLeft)}
        >
          <AlignLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('justifyCenter')}
          aria-pressed={formats.alignCenter}
          aria-label="Rata Tengah (Align Center)"
          title="Align Center"
          className={toolbarBtnClass(formats.alignCenter)}
        >
          <AlignCenter className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('justifyRight')}
          aria-pressed={formats.alignRight}
          aria-label="Rata Kanan (Align Right)"
          title="Align Right"
          className={toolbarBtnClass(formats.alignRight)}
        >
          <AlignRight className="w-4 h-4" />
        </button>

        <span className={dividerClass} aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execFormat('clearFormatting')}
          aria-label="Hapus Pemformatan (Clear Formatting)"
          title="Clear Formatting"
          className={toolbarBtnClass(false)}
        >
          <RemoveFormatting className="w-4 h-4" />
        </button>
      </div>

      {/* Editable Rich Text Area (Live Pastel/Gradient Preview when selected) */}
      <div className={`relative transition-colors ${noteBgOption ? noteBgOption.bgClass : ''}`}>
        {isEmpty && (
          <p
            aria-hidden="true"
            className={`pointer-events-none absolute top-3 left-3.5 right-3.5 text-[15px] leading-relaxed select-none ${
              effectiveEditorDark
                ? 'text-[#D6CEC2]/75'
                : noteBgOption
                ? 'text-[#6F645A]'
                : 'text-[#8F8275]'
            }`}
          >
            {placeholder}
          </p>
        )}

        <div
          ref={editorRef}
          id="notomedia-note-editor"
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="ISI CATATAN"
          onFocus={() => {
            setIsFocused(true);
            refreshActiveFormats();
          }}
          onBlur={() => {
            setIsFocused(false);
            window.setTimeout(() => setMentionCandidate(null), 150);
            emitSanitizedHtml();
          }}
          onInput={emitSanitizedHtml}
          onKeyDown={handleEditorKeyDown}
          onKeyUp={() => {
            refreshActiveFormats();
            refreshMentionTrigger();
          }}
          onMouseUp={() => {
            refreshActiveFormats();
            refreshMentionTrigger();
          }}
          onPaste={handlePaste}
          className={`min-h-[200px] max-h-[420px] overflow-y-auto px-3.5 py-3 text-[15px] leading-relaxed focus:outline-hidden break-words [&_p]:my-1 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:leading-snug [&_h1]:my-1.5 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:leading-snug [&_h2]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1.5 [&_li]:my-0.5 [&_blockquote]:border-l-2 [&_blockquote]:border-[#C85A32] [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:my-2 ${
            effectiveEditorDark
              ? 'text-[#F5F5F5] [&_blockquote]:text-[#D4D4D4]'
              : 'text-[#2B241E] [&_blockquote]:text-[#594E44]'
          }`}
        />
      </div>

      {/* Footer Plain-Text Character Count */}
      <div
        className={`px-3.5 py-1.5 border-t flex items-center justify-end text-[11px] tabular-nums ${
          plainText.length > maxPlainLength
            ? 'text-rose-500 font-semibold'
            : isDark
            ? 'border-[#262626] bg-[#121212] text-[#A8A8A8]'
            : 'border-[#EAE2D8] bg-[#FAF7F2] text-[#8F8275]'
        } ${isDark ? 'border-[#262626]' : 'border-[#EAE2D8]'}`}
      >
        <span>
          {plainText.length}/{maxPlainLength}
        </span>
      </div>
      </div>

      {mentionMatches.length > 0 && (
        <MentionAutocompleteDropdown
          profiles={mentionMatches}
          activeIndex={mentionActiveIdx}
          isDark={isDark}
          placement="below"
          onSelect={handleSelectMention}
        />
      )}
    </div>
  );
};

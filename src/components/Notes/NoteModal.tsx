/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  X,
  Pin,
  Plus,
  Trash2,
  Tag,
  BookOpen,
  Layers,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Heading2,
  Quote,
  CaseUpper,
  CaseLower,
  CaseSensitive,
  RemoveFormatting,
  PenLine,
  Eye,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { NoteItem, NoteCategory, FootnoteItem } from '../../types';
import { translations, Language } from '../../lib/translations';
import { NoteContentRenderer } from './NoteContentRenderer';

interface NoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (note: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onTogglePin?: (id: string) => void;
  initialNote?: NoteItem | null;
  initialMode?: 'read' | 'edit';
  language: Language;
}

const CATEGORY_COLORS: Record<NoteCategory, string> = {
  idea: '#2563EB',
  project: '#C85A32',
  personal: '#5B7A58',
  research: '#D97706',
  archive: '#78716C',
};

const CATEGORY_NAMES: Record<NoteCategory, { id: string; en: string }> = {
  idea: { id: 'Ide', en: 'Idea' },
  project: { id: 'Proyek', en: 'Project' },
  personal: { id: 'Pribadi', en: 'Personal' },
  research: { id: 'Riset', en: 'Research' },
  archive: { id: 'Arsip', en: 'Archive' },
};

const CATEGORY_ACCENT: Record<NoteCategory, string> = {
  idea: 'text-blue-600 dark:text-blue-400',
  project: 'text-[#C85A32]',
  personal: 'text-[#5B7A58]',
  research: 'text-[#D97706]',
  archive: 'text-stone-500',
};

type FormatAction =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'bullet'
  | 'number'
  | 'heading'
  | 'quote'
  | 'upper'
  | 'lower'
  | 'title'
  | 'clear';

function normalizeTagsList(tags: string[]): string {
  return tags
    .map((item) => item.trim())
    .filter(Boolean)
    .join(',');
}

function normalizeFootnotesList(items: FootnoteItem[]): string {
  return items
    .map((fn, idx) => `${idx + 1}|${fn.label.trim()}|${fn.content.trim()}`)
    .join(';;');
}

export const NoteModal: React.FC<NoteModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onTogglePin,
  initialNote,
  initialMode,
  language,
}) => {
  const t = translations[language].notes;

  const resolvedInitialMode: 'read' | 'edit' =
    initialMode || (initialNote ? 'read' : 'edit');

  const [mode, setMode] = useState<'read' | 'edit'>(resolvedInitialMode);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<NoteCategory>('idea');
  const [tagInput, setTagInput] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [baselinePinned, setBaselinePinned] = useState(false);
  const [color, setColor] = useState('#D97706');
  const [footnotes, setFootnotes] = useState<FootnoteItem[]>([]);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [highlightedFootnote, setHighlightedFootnote] = useState<number | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const footnoteRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialNote) {
      setTitle(initialNote.title || '');
      setContent(initialNote.content || '');
      setCategory(initialNote.category || 'idea');
      setTagInput((initialNote.tags || []).join(', '));
      const pinned = Boolean(initialNote.isPinned);
      setIsPinned(pinned);
      setBaselinePinned(pinned);
      setColor(initialNote.color || CATEGORY_COLORS[initialNote.category] || '#D97706');
      setFootnotes(initialNote.footnotes ? initialNote.footnotes.map((fn) => ({ ...fn })) : []);
    } else {
      setTitle('');
      setContent('');
      setCategory('idea');
      setTagInput('');
      setIsPinned(false);
      setBaselinePinned(false);
      setColor('#D97706');
      setFootnotes([]);
    }
    setMode(initialMode || (initialNote ? 'read' : 'edit'));
    setShowDiscardConfirm(false);
    setHighlightedFootnote(null);
  }, [initialNote, initialMode, isOpen]);

  // Dynamic visualViewport tracking for mobile full-screen sheet above soft keyboard
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const updateViewportHeight = () => {
      const vv = window.visualViewport;
      const height = vv ? vv.height : window.innerHeight;
      document.documentElement.style.setProperty(
        '--note-sheet-height',
        `${Math.round(height)}px`
      );
    };

    updateViewportHeight();
    window.visualViewport?.addEventListener('resize', updateViewportHeight);
    window.visualViewport?.addEventListener('scroll', updateViewportHeight);
    window.addEventListener('resize', updateViewportHeight);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.visualViewport?.removeEventListener('resize', updateViewportHeight);
      window.visualViewport?.removeEventListener('scroll', updateViewportHeight);
      window.removeEventListener('resize', updateViewportHeight);
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const isDirty = useMemo(() => {
    const currentTags = normalizeTagsList(tagInput.split(','));
    const initialTags = normalizeTagsList(initialNote?.tags || []);
    const currentFootnotes = normalizeFootnotesList(footnotes);
    const initialFootnotes = normalizeFootnotesList(initialNote?.footnotes || []);

    return (
      title.trim() !== (initialNote?.title || '').trim() ||
      content.trim() !== (initialNote?.content || '').trim() ||
      category !== (initialNote?.category || 'idea') ||
      currentTags !== initialTags ||
      isPinned !== baselinePinned ||
      currentFootnotes !== initialFootnotes
    );
  }, [title, content, category, tagInput, isPinned, baselinePinned, footnotes, initialNote]);

  const handleAttemptClose = useCallback(() => {
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  }, [isDirty, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
        } else {
          handleAttemptClose();
        }
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, showDiscardConfirm, handleAttemptClose]);

  if (!isOpen) return null;

  const applyFormat = (action: FormatAction) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const currentVal = textarea.value;
    const selectedText = currentVal.substring(start, end);

    let newVal = currentVal;
    let newStart = start;
    let newEnd = end;

    switch (action) {
      case 'bold': {
        const placeholder = language === 'id' ? 'teks tebal' : 'bold text';
        if (selectedText) {
          if (selectedText.startsWith('**') && selectedText.endsWith('**')) {
            const unwrapped = selectedText.slice(2, -2);
            newVal = currentVal.slice(0, start) + unwrapped + currentVal.slice(end);
            newEnd = start + unwrapped.length;
          } else {
            const wrapped = `**${selectedText}**`;
            newVal = currentVal.slice(0, start) + wrapped + currentVal.slice(end);
            newEnd = start + wrapped.length;
          }
        } else {
          const insert = `**${placeholder}**`;
          newVal = currentVal.slice(0, start) + insert + currentVal.slice(end);
          newStart = start + 2;
          newEnd = newStart + placeholder.length;
        }
        break;
      }

      case 'italic': {
        const placeholder = language === 'id' ? 'teks miring' : 'italic text';
        if (selectedText) {
          if (selectedText.startsWith('*') && selectedText.endsWith('*')) {
            const unwrapped = selectedText.slice(1, -1);
            newVal = currentVal.slice(0, start) + unwrapped + currentVal.slice(end);
            newEnd = start + unwrapped.length;
          } else {
            const wrapped = `*${selectedText}*`;
            newVal = currentVal.slice(0, start) + wrapped + currentVal.slice(end);
            newEnd = start + wrapped.length;
          }
        } else {
          const insert = `*${placeholder}*`;
          newVal = currentVal.slice(0, start) + insert + currentVal.slice(end);
          newStart = start + 1;
          newEnd = newStart + placeholder.length;
        }
        break;
      }

      case 'underline': {
        const placeholder = language === 'id' ? 'teks garis bawah' : 'underlined text';
        if (selectedText) {
          if (selectedText.startsWith('<u>') && selectedText.endsWith('</u>')) {
            const unwrapped = selectedText.slice(3, -4);
            newVal = currentVal.slice(0, start) + unwrapped + currentVal.slice(end);
            newEnd = start + unwrapped.length;
          } else {
            const wrapped = `<u>${selectedText}</u>`;
            newVal = currentVal.slice(0, start) + wrapped + currentVal.slice(end);
            newEnd = start + wrapped.length;
          }
        } else {
          const insert = `<u>${placeholder}</u>`;
          newVal = currentVal.slice(0, start) + insert + currentVal.slice(end);
          newStart = start + 3;
          newEnd = newStart + placeholder.length;
        }
        break;
      }

      case 'strike': {
        const placeholder = language === 'id' ? 'teks coret' : 'strikethrough text';
        if (selectedText) {
          if (selectedText.startsWith('~~') && selectedText.endsWith('~~')) {
            const unwrapped = selectedText.slice(2, -2);
            newVal = currentVal.slice(0, start) + unwrapped + currentVal.slice(end);
            newEnd = start + unwrapped.length;
          } else {
            const wrapped = `~~${selectedText}~~`;
            newVal = currentVal.slice(0, start) + wrapped + currentVal.slice(end);
            newEnd = start + wrapped.length;
          }
        } else {
          const insert = `~~${placeholder}~~`;
          newVal = currentVal.slice(0, start) + insert + currentVal.slice(end);
          newStart = start + 2;
          newEnd = newStart + placeholder.length;
        }
        break;
      }

      case 'heading': {
        const lineStart = currentVal.lastIndexOf('\n', start - 1) + 1;
        const lineEnd = currentVal.indexOf('\n', end);
        const actualLineEnd = lineEnd === -1 ? currentVal.length : lineEnd;
        const lineText = currentVal.slice(lineStart, actualLineEnd);

        const newLineText = lineText.startsWith('## ') ? lineText.slice(3) : `## ${lineText}`;
        newVal = currentVal.slice(0, lineStart) + newLineText + currentVal.slice(actualLineEnd);
        newStart = lineStart + newLineText.length;
        newEnd = newStart;
        break;
      }

      case 'quote': {
        const lineStart = currentVal.lastIndexOf('\n', start - 1) + 1;
        const lineEnd = currentVal.indexOf('\n', end);
        const actualLineEnd = lineEnd === -1 ? currentVal.length : lineEnd;
        const lineText = currentVal.slice(lineStart, actualLineEnd);

        const newLineText = lineText.startsWith('> ') ? lineText.slice(2) : `> ${lineText}`;
        newVal = currentVal.slice(0, lineStart) + newLineText + currentVal.slice(actualLineEnd);
        newStart = lineStart + newLineText.length;
        newEnd = newStart;
        break;
      }

      case 'bullet': {
        const lineStart = currentVal.lastIndexOf('\n', start - 1) + 1;
        const lineEnd = currentVal.indexOf('\n', end);
        const actualLineEnd = lineEnd === -1 ? currentVal.length : lineEnd;
        const block = currentVal.slice(lineStart, actualLineEnd);
        const lines = block.split('\n');

        const allBulleted = lines.every((l) => l.startsWith('- '));
        const transformedLines = lines.map((l) =>
          allBulleted
            ? l.replace(/^- \s*/, '')
            : `- ${l.replace(/^[-*]\s*/, '').replace(/^\d+\.\s*/, '')}`
        );
        const newBlock = transformedLines.join('\n');
        newVal = currentVal.slice(0, lineStart) + newBlock + currentVal.slice(actualLineEnd);
        newStart = lineStart;
        newEnd = lineStart + newBlock.length;
        break;
      }

      case 'number': {
        const lineStart = currentVal.lastIndexOf('\n', start - 1) + 1;
        const lineEnd = currentVal.indexOf('\n', end);
        const actualLineEnd = lineEnd === -1 ? currentVal.length : lineEnd;
        const block = currentVal.slice(lineStart, actualLineEnd);
        const lines = block.split('\n');

        const allNumbered = lines.every((l) => /^\d+\.\s/.test(l));
        const transformedLines = lines.map((l, idx) =>
          allNumbered
            ? l.replace(/^\d+\.\s*/, '')
            : `${idx + 1}. ${l.replace(/^[-*]\s*/, '').replace(/^\d+\.\s*/, '')}`
        );
        const newBlock = transformedLines.join('\n');
        newVal = currentVal.slice(0, lineStart) + newBlock + currentVal.slice(actualLineEnd);
        newStart = lineStart;
        newEnd = lineStart + newBlock.length;
        break;
      }

      case 'upper': {
        if (selectedText) {
          const transformed = selectedText.toUpperCase();
          newVal = currentVal.slice(0, start) + transformed + currentVal.slice(end);
          newStart = start;
          newEnd = start + transformed.length;
        } else {
          const lineStart = currentVal.lastIndexOf('\n', start - 1) + 1;
          const lineEnd = currentVal.indexOf('\n', end);
          const actualLineEnd = lineEnd === -1 ? currentVal.length : lineEnd;
          const transformed = currentVal.slice(lineStart, actualLineEnd).toUpperCase();
          newVal = currentVal.slice(0, lineStart) + transformed + currentVal.slice(actualLineEnd);
          newStart = lineStart;
          newEnd = lineStart + transformed.length;
        }
        break;
      }

      case 'lower': {
        if (selectedText) {
          const transformed = selectedText.toLowerCase();
          newVal = currentVal.slice(0, start) + transformed + currentVal.slice(end);
          newStart = start;
          newEnd = start + transformed.length;
        } else {
          const lineStart = currentVal.lastIndexOf('\n', start - 1) + 1;
          const lineEnd = currentVal.indexOf('\n', end);
          const actualLineEnd = lineEnd === -1 ? currentVal.length : lineEnd;
          const transformed = currentVal.slice(lineStart, actualLineEnd).toLowerCase();
          newVal = currentVal.slice(0, lineStart) + transformed + currentVal.slice(actualLineEnd);
          newStart = lineStart;
          newEnd = lineStart + transformed.length;
        }
        break;
      }

      case 'title': {
        const toTitleCase = (str: string) =>
          str.replace(
            /\b\w+/g,
            (txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase()
          );

        if (selectedText) {
          const transformed = toTitleCase(selectedText);
          newVal = currentVal.slice(0, start) + transformed + currentVal.slice(end);
          newStart = start;
          newEnd = start + transformed.length;
        } else {
          const lineStart = currentVal.lastIndexOf('\n', start - 1) + 1;
          const lineEnd = currentVal.indexOf('\n', end);
          const actualLineEnd = lineEnd === -1 ? currentVal.length : lineEnd;
          const transformed = toTitleCase(currentVal.slice(lineStart, actualLineEnd));
          newVal = currentVal.slice(0, lineStart) + transformed + currentVal.slice(actualLineEnd);
          newStart = lineStart;
          newEnd = lineStart + transformed.length;
        }
        break;
      }

      case 'clear': {
        if (selectedText) {
          const cleaned = selectedText
            .replace(/<\/?u>/g, '')
            .replace(/\*\*/g, '')
            .replace(/~~/g, '')
            .replace(/(^|[^\*])\*([^\*]+)\*([^\*]|$)/g, '$1$2$3')
            .replace(/^#+\s+/gm, '')
            .replace(/^>\s+/gm, '')
            .replace(/^[-*]\s+/gm, '')
            .replace(/^\d+\.\s+/gm, '');
          newVal = currentVal.slice(0, start) + cleaned + currentVal.slice(end);
          newStart = start;
          newEnd = start + cleaned.length;
        }
        break;
      }
    }

    setContent(newVal);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(newStart, newEnd);
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase();
      if (key === 'b') {
        e.preventDefault();
        applyFormat('bold');
      } else if (key === 'i') {
        e.preventDefault();
        applyFormat('italic');
      } else if (key === 'u') {
        e.preventDefault();
        applyFormat('underline');
      }
    }
  };

  const handleAddFootnote = () => {
    const nextIndex = footnotes.length + 1;
    const newFn: FootnoteItem = {
      id: `fn-${Date.now()}-${nextIndex}`,
      index: nextIndex,
      label: `${language === 'id' ? 'Sumber/Catatan' : 'Source/Note'} #${nextIndex}`,
      content: '',
    };
    setFootnotes([...footnotes, newFn]);
  };

  const handleUpdateFootnote = (id: string, updates: Partial<FootnoteItem>) => {
    setFootnotes((prev) =>
      prev.map((fn) => (fn.id === id ? { ...fn, ...updates } : fn))
    );
  };

  const handleRemoveFootnote = (id: string) => {
    setFootnotes((prev) => {
      const filtered = prev.filter((fn) => fn.id !== id);
      return filtered.map((fn, idx) => ({ ...fn, index: idx + 1 }));
    });
  };

  const handleJumpToFootnote = (index: number) => {
    const el = footnoteRefs.current.get(index);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedFootnote(index);
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedFootnote(null);
      }, 2000);
    }
  };

  const handleCopyReadView = () => {
    const validFootnotes = footnotes.filter((fn) => fn.content.trim() || fn.label.trim());
    let textToCopy = `${title}\n\n${content}`;
    if (validFootnotes.length > 0) {
      textToCopy += `\n\n--- ${language === 'id' ? 'Catatan Kaki' : 'Footnotes'} ---`;
      validFootnotes.forEach((fn) => {
        textToCopy += `\n[${fn.index}] ${fn.label}: ${fn.content}`;
      });
    }
    navigator.clipboard.writeText(textToCopy);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handlePinInReadMode = () => {
    if (initialNote && onTogglePin && !isDirty) {
      onTogglePin(initialNote.id);
      const next = !isPinned;
      setIsPinned(next);
      setBaselinePinned(next);
    } else {
      setIsPinned((prev) => !prev);
    }
  };

  const saveCurrentNote = () => {
    if (!title.trim() && !content.trim()) return;

    const parsedTags = tagInput
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    onSave({
      title:
        title.trim() ||
        (language === 'id' ? 'Catatan Tanpa Judul' : 'Untitled Note'),
      content: content.trim(),
      category,
      tags: parsedTags,
      isPinned,
      color,
      footnotes: footnotes.filter((fn) => fn.content.trim() || fn.label.trim()),
    });
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveCurrentNote();
  };

  const trimmed = content.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const charCount = content.length;
  const wordCountDisplay = t.wordCounter
    ? t.wordCounter
        .replace('{words}', String(wordCount))
        .replace('{chars}', String(charCount))
    : `${wordCount} words · ${charCount} chars`;

  const parsedTags = tagInput
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const readableFootnotes = footnotes.filter(
    (fn) => fn.content.trim() || fn.label.trim()
  );
  const formattedDate = initialNote
    ? new Date(initialNote.updatedAt || initialNote.createdAt).toLocaleDateString(
        language === 'id' ? 'id-ID' : 'en-US',
        { month: 'short', day: 'numeric', year: 'numeric' }
      )
    : new Date().toLocaleDateString(language === 'id' ? 'id-ID' : 'en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
  const categoryLabel = CATEGORY_NAMES[category]?.[language] || category;
  const accentClass = CATEGORY_ACCENT[category] || 'text-[#D97706]';

  const renderFormattingButtons = (isStickyMobile = false) => (
    <div
      className={`flex items-center gap-1 overflow-x-auto scrollbar-none touch-pan-x ${
        isStickyMobile
          ? 'px-3 py-2 bg-[#F4ECE3] dark:bg-[#1E1916] border-t border-[#E5DDD2] dark:border-[#2F2722]'
          : 'p-1.5 bg-[#F4ECE3]/70 dark:bg-[#1E1916]/80 border-b border-[#E8DFD3] dark:border-[#2F2722]'
      }`}
    >
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('bold')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#FFFDF9] hover:bg-[#EAE0D4] dark:hover:bg-[#2D2621] transition-colors cursor-pointer"
          title={t.toolbarBold || 'Tebal (Ctrl+B)'}
          aria-label="Bold"
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('italic')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#FFFDF9] hover:bg-[#EAE0D4] dark:hover:bg-[#2D2621] transition-colors cursor-pointer"
          title={t.toolbarItalic || 'Miring (Ctrl+I)'}
          aria-label="Italic"
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('underline')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#FFFDF9] hover:bg-[#EAE0D4] dark:hover:bg-[#2D2621] transition-colors cursor-pointer"
          title={t.toolbarUnderline || 'Garis Bawah (Ctrl+U)'}
          aria-label="Underline"
        >
          <Underline className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('strike')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#FFFDF9] hover:bg-[#EAE0D4] dark:hover:bg-[#2D2621] transition-colors cursor-pointer"
          title={t.toolbarStrike || 'Coret'}
          aria-label="Strikethrough"
        >
          <Strikethrough className="w-4 h-4" />
        </button>
      </div>

      <div className="w-px h-4 bg-[#E0D7CB] dark:bg-[#352D26] mx-0.5 shrink-0" />

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('bullet')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#FFFDF9] hover:bg-[#EAE0D4] dark:hover:bg-[#2D2621] transition-colors cursor-pointer"
          title={t.toolbarBullet || 'Daftar Poin'}
          aria-label="Bulleted List"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('number')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#FFFDF9] hover:bg-[#EAE0D4] dark:hover:bg-[#2D2621] transition-colors cursor-pointer"
          title={t.toolbarNumbered || 'Daftar Angka'}
          aria-label="Numbered List"
        >
          <ListOrdered className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('heading')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#FFFDF9] hover:bg-[#EAE0D4] dark:hover:bg-[#2D2621] transition-colors cursor-pointer"
          title={t.toolbarHeading || 'Judul Bagian'}
          aria-label="Section Heading"
        >
          <Heading2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('quote')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#FFFDF9] hover:bg-[#EAE0D4] dark:hover:bg-[#2D2621] transition-colors cursor-pointer"
          title={t.toolbarQuote || 'Kutipan (Quote)'}
          aria-label="Blockquote"
        >
          <Quote className="w-4 h-4" />
        </button>
      </div>

      <div className="w-px h-4 bg-[#E0D7CB] dark:bg-[#352D26] mx-0.5 shrink-0" />

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('upper')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#FFFDF9] hover:bg-[#EAE0D4] dark:hover:bg-[#2D2621] transition-colors cursor-pointer"
          title={t.toolbarCaseUpper || 'HURUF BESAR'}
          aria-label="UPPERCASE"
        >
          <CaseUpper className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('lower')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#FFFDF9] hover:bg-[#EAE0D4] dark:hover:bg-[#2D2621] transition-colors cursor-pointer"
          title={t.toolbarCaseLower || 'huruf kecil'}
          aria-label="lowercase"
        >
          <CaseLower className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('title')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#FFFDF9] hover:bg-[#EAE0D4] dark:hover:bg-[#2D2621] transition-colors cursor-pointer"
          title={t.toolbarCaseTitle || 'Kapital Tiap Kata'}
          aria-label="Title Case"
        >
          <CaseSensitive className="w-4 h-4" />
        </button>
      </div>

      <div className="w-px h-4 bg-[#E0D7CB] dark:bg-[#352D26] mx-0.5 shrink-0" />

      <div className="flex items-center shrink-0">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat('clear')}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#8F8275] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
          title={t.toolbarClear || 'Hapus Pemformatan'}
          aria-label="Clear formatting"
        >
          <RemoveFormatting className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleAttemptClose();
        }
      }}
      className="fixed inset-0 z-50 md:flex md:items-center md:justify-center md:p-6 md:bg-black/60 md:backdrop-blur-xs"
    >
      {/* Adaptive Sheet (Mobile Full-Screen) / Centered Dialog (Tablet & Desktop max-w-3xl) */}
      <div className="relative w-full h-[var(--note-sheet-height,100dvh)] md:h-auto md:max-w-3xl md:max-h-[90vh] bg-[#FFFDF9] dark:bg-[#1C1815] md:rounded-2xl md:border md:border-[#E5DDD2] dark:md:border-[#38312B] md:shadow-2xl flex flex-col overflow-hidden transition-colors">
        {/* Sticky Top Action Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-[#EAE2D8] dark:border-[#2E2823] bg-[#FFFDF9] dark:bg-[#1C1815] safe-area-pt">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#D97706]/15 text-[#D97706] flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <h3 className="font-serif text-base sm:text-lg font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate hidden sm:block">
              {initialNote ? t.modalTitleEdit : t.modalTitleAdd}
            </h3>
          </div>

          {/* Read Mode / Edit Mode Segmented Toggle + Quick Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center p-0.5 rounded-xl bg-[#F0EAE1] dark:bg-[#25201C] border border-[#E2D8CC] dark:border-[#352D27]">
              <button
                type="button"
                onClick={() => setMode('read')}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'read'
                    ? 'bg-[#FFFDF9] dark:bg-[#1C1815] text-[#D97706] shadow-xs'
                    : 'text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
                }`}
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>{t.readMode || 'Read Mode'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'edit'
                    ? 'bg-[#FFFDF9] dark:bg-[#1C1815] text-[#D97706] shadow-xs'
                    : 'text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
                }`}
              >
                <PenLine className="w-3.5 h-3.5 shrink-0" />
                <span>{t.editMode || 'Edit Mode'}</span>
              </button>
            </div>

            {mode === 'read' && (
              <>
                <button
                  type="button"
                  onClick={handlePinInReadMode}
                  title={isPinned ? t.unpinTooltip : t.pinTooltip}
                  aria-label={isPinned ? t.unpinTooltip : t.pinTooltip}
                  className={`p-2 rounded-xl transition-colors cursor-pointer ${
                    isPinned
                      ? 'text-[#D97706] bg-[#D97706]/10'
                      : 'text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C]'
                  }`}
                >
                  <Pin className={`w-4 h-4 ${isPinned ? 'fill-[#D97706]' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleCopyReadView}
                  title={t.copyNote}
                  aria-label={t.copyNote}
                  className="p-2 rounded-xl text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
                >
                  {isCopied ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </>
            )}

            {/* Mobile Quick Save Button inside Header in Edit Mode */}
            {mode === 'edit' && (
              <button
                type="button"
                onClick={saveCurrentNote}
                disabled={!title.trim() && !content.trim()}
                className="md:hidden px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#D97706] hover:bg-[#B45309] disabled:opacity-45 text-white shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                {language === 'id' ? 'Simpan' : 'Save'}
              </button>
            )}

            <button
              type="button"
              onClick={handleAttemptClose}
              className="p-2 rounded-xl text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] transition-colors cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Region */}
        {mode === 'read' ? (
          <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-6 sm:py-8">
            <div className="max-w-[70ch] mx-auto space-y-6">
              {/* Unboxed Editorial Metadata Header */}
              <div className="space-y-3 pb-5 border-b border-[#EAE2D8] dark:border-[#2E2823]">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <span className={`uppercase tracking-wider font-semibold ${accentClass}`}>
                    {categoryLabel}
                  </span>
                  <span className="text-[#A09384]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#8F8275] tabular-nums">
                    {t.updatedLabel || 'Updated'} {formattedDate}
                  </span>
                  <span className="text-[#A09384]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#8F8275] tabular-nums">{wordCountDisplay}</span>
                </div>

                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#2B241E] dark:text-[#EFE9E2] leading-tight tracking-tight">
                  {title.trim() ||
                    (language === 'id' ? 'Catatan Tanpa Judul' : 'Untitled Note')}
                </h2>

                {parsedTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {parsedTags.map((tag, idx) => (
                      <span
                        key={`${tag}-${idx}`}
                        className="text-xs text-[#7B6F63] dark:text-[#9F9184] font-medium"
                      >
                        #{tag}
                        {idx < parsedTags.length - 1 && (
                          <span className="text-[#A09384] ml-2">·</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Prose Reader with Interactive Footnotes */}
              <NoteContentRenderer
                content={content}
                footnotes={readableFootnotes}
                interactiveFootnotes={true}
                onJumpToFootnote={handleJumpToFootnote}
                emptyPlaceholder={t.emptyReadContent}
                language={language}
              />

              {/* Structured Footnotes List Below */}
              {readableFootnotes.length > 0 && (
                <section
                  aria-label={t.modalFootnotesTitle}
                  className="pt-6 mt-8 border-t border-[#EAE2D8] dark:border-[#2E2823] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-serif text-sm sm:text-base font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                      {t.modalFootnotesTitle}
                    </h4>
                    <span className="text-xs font-mono text-[#8F8275] tabular-nums">
                      {readableFootnotes.length} {t.footnotesCount}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {readableFootnotes.map((fn) => {
                      const isHighlighted = highlightedFootnote === fn.index;
                      return (
                        <div
                          key={fn.id}
                          id={`note-footnote-${fn.index}`}
                          ref={(el) => {
                            if (el) {
                              footnoteRefs.current.set(fn.index, el);
                            } else {
                              footnoteRefs.current.delete(fn.index);
                            }
                          }}
                          className={`p-3.5 rounded-xl border transition-all duration-300 ${
                            isHighlighted
                              ? 'border-[#D97706] bg-[#D97706]/10 ring-2 ring-[#D97706]/40'
                              : 'border-[#E0D7CB] dark:border-[#332C26] bg-[#FAF7F2] dark:bg-[#14110F]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[#594E44] dark:text-[#C5B8AA]">
                            <span className="px-1.5 py-0.5 rounded-md bg-[#D97706]/15 text-[#D97706] font-mono font-bold text-[11px] shrink-0 mt-0.5 tabular-nums">
                              [{fn.index}]
                            </span>
                            <div className="space-y-0.5 leading-relaxed">
                              {fn.label && (
                                <div className="font-semibold text-[#2B241E] dark:text-[#EFE9E2]">
                                  {fn.label}
                                </div>
                              )}
                              {fn.content && <p>{fn.content}</p>}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </div>
        ) : (
          <form
            id="note-edit-form"
            onSubmit={handleSubmit}
            className="flex-1 flex flex-col min-h-0"
          >
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 text-xs sm:text-sm">
              {/* Title */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
                  {t.modalTitlePlaceholder}
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.modalTitlePlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden focus:ring-2 focus:ring-[#D97706]/30 font-medium"
                />
              </div>

              {/* Category & Pin Option */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>{t.modalCategoryLabel}</span>
                  </label>
                  <select
                    value={category}
                    onChange={(e) => {
                      const newCat = e.target.value as NoteCategory;
                      setCategory(newCat);
                      setColor(CATEGORY_COLORS[newCat]);
                    }}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#D97706]/30"
                  >
                    <option value="idea">{t.categoryIdea}</option>
                    <option value="project">{t.categoryProject}</option>
                    <option value="personal">{t.categoryPersonal}</option>
                    <option value="research">{t.categoryResearch}</option>
                    <option value="archive">{t.categoryArchive}</option>
                  </select>
                </div>

                <div className="pt-1 sm:pt-5">
                  <label className="flex items-center gap-2.5 p-2 rounded-xl border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] cursor-pointer hover:border-[#D97706]/50 transition-colors">
                    <input
                      type="checkbox"
                      checked={isPinned}
                      onChange={(e) => setIsPinned(e.target.checked)}
                      className="rounded text-[#D97706] focus:ring-[#D97706] w-4 h-4"
                    />
                    <Pin
                      className={`w-4 h-4 ${
                        isPinned ? 'text-[#D97706] fill-[#D97706]' : 'text-[#7B6F63]'
                      }`}
                    />
                    <span className="text-xs font-medium text-[#2B241E] dark:text-[#EFE9E2] select-none">
                      {t.modalPinLabel}
                    </span>
                  </label>
                </div>
              </div>

              {/* Editor Box (Desktop/Tablet Top Formatting Toolbar + Textarea) */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184]">
                    {t.writeTab || 'Write'}
                  </span>
                  <span className="text-[11px] font-mono text-[#8F8275] tabular-nums">
                    {wordCountDisplay}
                  </span>
                </div>

                <div className="rounded-xl border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] overflow-hidden focus-within:ring-2 focus-within:ring-[#D97706]/30 transition-all">
                  <div className="hidden md:block">{renderFormattingButtons(false)}</div>

                  <textarea
                    ref={textareaRef}
                    rows={7}
                    required
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={t.modalContentPlaceholder}
                    className="w-full px-3.5 py-3 bg-transparent text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden leading-relaxed resize-y min-h-[160px]"
                  />
                </div>
              </div>

              {/* Tags */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>{t.modalTagsLabel}</span>
                </label>
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  placeholder="Desain, Ide, Riset, Notome"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden focus:ring-2 focus:ring-[#D97706]/30"
                />
              </div>

              {/* Footnotes Builder */}
              <div className="pt-2 border-t border-[#EAE2D8] dark:border-[#2E2823]">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-serif font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                      {t.modalFootnotesTitle}
                    </span>
                    <span className="text-[11px] font-mono text-[#8F8275] tabular-nums">
                      ({footnotes.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddFootnote}
                    className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#D97706] hover:bg-[#D97706]/10 rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t.modalAddFootnote}</span>
                  </button>
                </div>

                {footnotes.length === 0 ? (
                  <p className="text-xs text-[#8F8275] italic py-2">
                    {language === 'id'
                      ? 'Belum ada catatan kaki. Tandai nomor [1] di teks lalu klik "+ Tambah Footnote".'
                      : 'No footnotes yet. Reference [1] in your text and click "+ Add Footnote".'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {footnotes.map((fn) => (
                      <div
                        key={fn.id}
                        className="p-3 rounded-xl border border-[#E0D7CB] dark:border-[#36302A] bg-[#FAF7F2]/80 dark:bg-[#151210]/80 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-1">
                            <span className="w-5 h-5 rounded-md bg-[#D97706]/15 text-[#D97706] font-mono font-bold text-[11px] flex items-center justify-center shrink-0 tabular-nums">
                              [{fn.index}]
                            </span>
                            <input
                              type="text"
                              value={fn.label}
                              onChange={(e) =>
                                handleUpdateFootnote(fn.id, { label: e.target.value })
                              }
                              placeholder={t.modalFootnoteLabel}
                              className="w-full px-2.5 py-1 text-xs rounded-lg border border-[#DED4C7] dark:border-[#3A332C] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#2B241E] dark:text-[#EFE9E2]"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFootnote(fn.id)}
                            className="p-1 rounded-md text-[#8F8275] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                            title="Hapus Footnote"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={fn.content}
                          onChange={(e) =>
                            handleUpdateFootnote(fn.id, { content: e.target.value })
                          }
                          placeholder={t.modalFootnoteContent}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#DED4C7] dark:border-[#3A332C] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Mobile Sticky Formatting Toolbar Above Keyboard (< 768px) */}
            <div className="md:hidden shrink-0 safe-area-pb">
              {renderFormattingButtons(true)}
            </div>

            {/* Tablet & Desktop Action Footer (>= 768px) */}
            <div className="hidden md:flex shrink-0 items-center justify-between gap-3 px-6 py-4 border-t border-[#EAE2D8] dark:border-[#2E2823] bg-[#FFFDF9] dark:bg-[#1C1815]">
              <span className="text-xs font-mono text-[#8F8275] tabular-nums">
                {wordCountDisplay}
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleAttemptClose}
                  className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
                >
                  {t.modalCancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#D97706] hover:bg-[#B45309] text-white shadow-xs active:scale-95 transition-all cursor-pointer"
                >
                  {t.modalSave}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Read Mode Bottom Action Bar */}
        {mode === 'read' && (
          <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-t border-[#EAE2D8] dark:border-[#2E2823] bg-[#FFFDF9] dark:bg-[#1C1815] safe-area-pb">
            <button
              type="button"
              onClick={handleAttemptClose}
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
            >
              {t.closePopover || 'Close'}
            </button>
            <button
              type="button"
              onClick={() => setMode('edit')}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#D97706] hover:bg-[#B45309] text-white shadow-xs active:scale-95 transition-all cursor-pointer"
            >
              <PenLine className="w-4 h-4" />
              <span>{t.switchToEdit || 'Edit Note'}</span>
            </button>
          </div>
        )}

        {/* Unsaved Changes Confirmation Overlay */}
        {showDiscardConfirm && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="unsaved-changes-title"
            className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150"
          >
            <div className="w-full max-w-sm rounded-2xl border border-[#E5DDD2] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] p-5 shadow-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4
                    id="unsaved-changes-title"
                    className="font-serif text-base font-bold text-[#2B241E] dark:text-[#EFE9E2]"
                  >
                    {t.unsavedChangesTitle}
                  </h4>
                  <p className="text-xs text-[#7B6F63] dark:text-[#9F9184] mt-1 leading-relaxed">
                    {t.unsavedChangesDesc}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDiscardConfirm(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
                >
                  {t.keepEditing}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDiscardConfirm(false);
                    onClose();
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-colors cursor-pointer"
                >
                  {t.discardChanges}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

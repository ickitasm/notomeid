/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { Search, Pin, BookOpen, Layers, PenLine, BarChart3, FileText } from 'lucide-react';
import { NoteItem } from '../../types';
import { NoteCard } from './NoteCard';
import { NoteModal } from './NoteModal';
import { ConfirmDeleteModal } from '../Common/ConfirmDeleteModal';
import { FloatingActionCluster } from '../Common/FloatingActionCluster';
import { KpiSummaryDialog } from '../Common/KpiSummaryDialog';
import { translations, Language } from '../../lib/translations';
import { CloudSyncResult } from '../../hooks/useStorage';

interface NotesViewProps {
  notes: NoteItem[];
  onAddNote: (note: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<CloudSyncResult<NoteItem> | void> | void;
  onUpdateNote: (id: string, updates: Partial<NoteItem>) => Promise<CloudSyncResult<NoteItem> | void> | void;
  onDeleteNote: (id: string) => Promise<CloudSyncResult | void> | void;
  onTogglePin: (id: string) => Promise<CloudSyncResult<NoteItem> | void> | void;
  language: Language;
}

export const NotesView: React.FC<NotesViewProps> = ({
  notes,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onTogglePin,
  language,
}) => {
  const t = translations[language].notes;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'read' | 'edit'>('read');
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [noteToDelete, setNoteToDelete] = useState<NoteItem | null>(null);
  const [isKpiOpen, setIsKpiOpen] = useState(false);

  const kpiStats = useMemo(() => {
    const totalNotes = notes.length;
    const pinnedCount = notes.filter((n) => n.isPinned).length;
    const totalFootnotes = notes.reduce((sum, n) => sum + (n.footnotes?.length || 0), 0);
    const totalWords = notes.reduce((sum, n) => {
      const plain = (n.content || '')
        .replace(/<[^>]+>/g, ' ')
        .trim();
      if (!plain) return sum;
      return sum + plain.split(/\s+/).filter(Boolean).length;
    }, 0);
    return { totalNotes, pinnedCount, totalFootnotes, totalWords };
  }, [notes]);

  // Filter notes based on category and search query
  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      const matchesCategory =
        selectedCategory === 'all' || n.category === selectedCategory;

      if (!matchesCategory) return false;

      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase().trim();
      const inTitle = n.title.toLowerCase().includes(q);
      const inContent = n.content.toLowerCase().includes(q);
      const inFootnotes = n.footnotes?.some(
        (fn) =>
          fn.label.toLowerCase().includes(q) ||
          fn.content.toLowerCase().includes(q)
      );

      return inTitle || inContent || inFootnotes;
    });
  }, [notes, selectedCategory, searchQuery]);

  // Separate pinned vs standard
  const pinnedNotes = useMemo(
    () => filteredNotes.filter((n) => n.isPinned),
    [filteredNotes]
  );
  const regularNotes = useMemo(
    () => filteredNotes.filter((n) => !n.isPinned),
    [filteredNotes]
  );

  const handleOpenAdd = () => {
    setEditingNote(null);
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleOpenRead = (note: NoteItem) => {
    setEditingNote(note);
    setModalMode('read');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (note: NoteItem) => {
    setEditingNote(note);
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleSaveModal = async (data: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>) => {
    const res = editingNote
      ? await onUpdateNote(editingNote.id, data)
      : await onAddNote(data);
    if (!res || res.success !== false) {
      setEditingNote(null);
    }
    return res;
  };

  const categories: { id: string; label: string }[] = [
    { id: 'all', label: t.allCategories },
    { id: 'idea', label: t.categoryIdea },
    { id: 'project', label: t.categoryProject },
    { id: 'personal', label: t.categoryPersonal },
    { id: 'research', label: t.categoryResearch },
    { id: 'archive', label: t.categoryArchive },
  ];

  return (
    <div className="space-y-6 pb-36 md:pb-24 animate-fade-in">
      {isModalOpen ? (
        <NoteModal
          key={editingNote ? `${editingNote.id}-${modalMode}` : 'new-note'}
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingNote(null);
          }}
          onSave={handleSaveModal}
          onTogglePin={onTogglePin}
          initialNote={editingNote}
          initialMode={modalMode}
          language={language}
        />
      ) : (
        <>
          {/* Toolbar: Search & Category Filter Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3.5">
            {/* Search Input */}
            <div className="relative flex-1 max-w-lg">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-[#8F8275]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full h-12 pl-11 pr-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden focus:ring-2 focus:ring-[#D97706]/30 transition-all"
              />
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center flex-wrap gap-1.5">
              {categories.map((cat) => {
                const isActive = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`min-h-[44px] h-11 px-4 py-2 rounded-[2px] text-sm font-medium whitespace-nowrap transition-colors touch-manipulation cursor-pointer shrink-0 flex items-center ${
                      isActive
                        ? 'bg-[#EFE8DD] dark:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] font-semibold shadow-xs'
                        : 'text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#201B17]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Grid View */}
          {filteredNotes.length === 0 ? (
            <div className="text-center py-14 sm:py-16 px-6 rounded-[2px] border border-dashed border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9]/60 dark:bg-[#1C1815]/60">
              <BookOpen className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#D97706] mb-4" />
              <h4 className="text-xl md:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                {searchQuery || selectedCategory !== 'all' ? t.noFilterResults : t.noNotes}
              </h4>
              <p className="text-sm md:text-base text-[#7B6F63] dark:text-[#9F9184] mt-2 max-w-md mx-auto leading-relaxed">
                {searchQuery || selectedCategory !== 'all'
                  ? t.noFilterResultsDesc
                  : t.noNotesDesc}
              </p>
              {searchQuery || selectedCategory !== 'all' ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('all');
                  }}
                  className="mt-6 h-11 px-6 rounded-[2px] text-sm md:text-base font-semibold bg-[#EFE8DD] dark:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] hover:bg-[#E5DDD2] transition-colors inline-flex items-center justify-center cursor-pointer"
                >
                  {t.resetFilters}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="mt-6 h-11 px-6 rounded-[2px] text-sm md:text-base font-semibold bg-[#D97706] text-white hover:bg-[#B45309] transition-colors inline-flex items-center justify-center cursor-pointer"
                >
                  {t.addBtn}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Pinned Notes Section */}
              {pinnedNotes.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3 text-xs font-mono font-semibold uppercase tracking-wider text-[#D97706]">
                    <Pin className="w-3.5 h-3.5 fill-[#D97706]" />
                    <span>{t.pinnedSection} ({pinnedNotes.length})</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {pinnedNotes.map((note) => (
                      <NoteCard
                        key={note.id}
                        note={note}
                        onOpen={handleOpenRead}
                        onEdit={handleOpenEdit}
                        onDelete={setNoteToDelete}
                        onTogglePin={onTogglePin}
                        language={language}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Regular Notes Section */}
              {regularNotes.length > 0 && (
                <div>
                  {pinnedNotes.length > 0 && (
                    <div className="flex items-center gap-2 mb-3 text-xs font-mono font-semibold uppercase tracking-wider text-[#8F8275]">
                      <Layers className="w-3.5 h-3.5" />
                      <span>{t.otherSection} ({regularNotes.length})</span>
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {regularNotes.map((note) => (
                      <NoteCard
                        key={note.id}
                        note={note}
                        onOpen={handleOpenRead}
                        onEdit={handleOpenEdit}
                        onDelete={setNoteToDelete}
                        onTogglePin={onTogglePin}
                        language={language}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bottom-Right Dual FAB Stack */}
          <FloatingActionCluster
            primaryLabel={t.addBtn}
            primaryIcon={<PenLine className="w-6 h-6" />}
            onPrimaryClick={handleOpenAdd}
            primaryAccentClass="bg-[#D97706] hover:bg-[#B45309]"
            kpiLabel={t.kpiBtnLabel}
            onKpiClick={() => setIsKpiOpen(true)}
          />
        </>
      )}

      {/* Delete Note Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(noteToDelete)}
        onClose={() => setNoteToDelete(null)}
        onConfirm={() => {
          if (noteToDelete) {
            void onDeleteNote(noteToDelete.id);
            setNoteToDelete(null);
          }
        }}
        title="Hapus Catatan?"
        itemName={noteToDelete?.title}
        description="Catatan beserta semua referensi dan catatan kakinya akan dihapus secara permanen."
        confirmText="Hapus Catatan"
        cancelText="Batal"
      />

      {/* Minimalist KPI Summary Dialog */}
      <KpiSummaryDialog
        isOpen={isKpiOpen}
        onClose={() => setIsKpiOpen(false)}
        title={t.kpiTitle}
        icon={<BarChart3 className="w-4.5 h-4.5 text-[#D97706]" />}
        closeLabel={t.modalCancel}
      >
        <div className="grid grid-cols-2 gap-3.5">
          <div className="p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
            <div className="flex items-center justify-between text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
              <span>{t.kpiTotalNotes}</span>
              <BookOpen className="w-4 h-4 text-[#D97706]" />
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
              {kpiStats.totalNotes}
            </div>
          </div>

          <div className="p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
            <div className="flex items-center justify-between text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
              <span>{t.kpiPinnedNotes}</span>
              <Pin className="w-4 h-4 text-[#D97706]" />
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#D97706]">
              {kpiStats.pinnedCount}
            </div>
          </div>

          <div className="p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
            <div className="flex items-center justify-between text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
              <span>{t.kpiTotalFootnotes}</span>
              <Layers className="w-4 h-4 text-[#5B7A58]" />
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#5B7A58]">
              {kpiStats.totalFootnotes}
            </div>
          </div>

          <div className="p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
            <div className="flex items-center justify-between text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
              <span>{t.kpiTotalWords}</span>
              <FileText className="w-4 h-4 text-[#8C6D4F]" />
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
              {kpiStats.totalWords.toLocaleString('id-ID')}
            </div>
          </div>
        </div>
      </KpiSummaryDialog>
    </div>
  );
};

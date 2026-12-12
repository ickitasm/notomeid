/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { Search, MoonStar, Sparkles, AlertCircle, RefreshCw, BarChart3 } from 'lucide-react';
import { DreamLog } from '../../types';
import { DreamCard } from './DreamCard';
import { DreamModal } from './DreamModal';
import { DreamKpiDashboard } from './DreamKpiDashboard';
import { ConfirmDeleteModal } from '../Common/ConfirmDeleteModal';
import { FloatingActionCluster } from '../Common/FloatingActionCluster';
import { KpiSummaryDialog } from '../Common/KpiSummaryDialog';
import { translations, Language } from '../../lib/translations';
import { CloudSyncResult } from '../../hooks/useStorage';

interface DreamCatcherViewProps {
  dreams: DreamLog[];
  onAddDream: (dream: Omit<DreamLog, 'id' | 'createdAt' | 'updatedAt'>) => Promise<CloudSyncResult<DreamLog> | void> | void;
  onUpdateDream: (id: string, updates: Partial<DreamLog>) => Promise<CloudSyncResult<DreamLog> | void> | void;
  onDeleteDream: (id: string) => Promise<CloudSyncResult | void> | void;
  language: Language;
}

export const DreamCatcherView: React.FC<DreamCatcherViewProps> = ({
  dreams,
  onAddDream,
  onUpdateDream,
  onDeleteDream,
  language,
}) => {
  const t = translations[language].dreams;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'lucid' | 'nightmare' | 'recurring'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDream, setEditingDream] = useState<DreamLog | null>(null);
  const [dreamToDelete, setDreamToDelete] = useState<DreamLog | null>(null);
  const [isKpiOpen, setIsKpiOpen] = useState(false);

  // Filter dreams based on search & mode
  const filteredDreams = useMemo(() => {
    return dreams
      .filter((d) => {
        if (filterMode === 'lucid' && d.lucidityLevel === 'biasa') return false;
        if (filterMode === 'nightmare' && !d.isNightmare) return false;
        if (filterMode === 'recurring' && !d.isRecurring) return false;

        if (!searchQuery.trim()) return true;

        const q = searchQuery.toLowerCase().trim();
        const inTitle = d.title.toLowerCase().includes(q);
        const inStory = d.story.toLowerCase().includes(q);
        const inTags = d.tags?.some((tag) => tag.toLowerCase().includes(q));
        const inNotes = d.privateNotes?.toLowerCase().includes(q);

        return inTitle || inStory || inTags || inNotes;
      })
      .sort((a, b) => {
        const aKey = a.dreamDate || a.createdAt.slice(0, 10);
        const bKey = b.dreamDate || b.createdAt.slice(0, 10);
        const cmp = bKey.localeCompare(aKey);
        if (cmp !== 0) return cmp;
        return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
      });
  }, [dreams, filterMode, searchQuery]);

  const handleOpenAdd = () => {
    setEditingDream(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (dream: DreamLog) => {
    setEditingDream(dream);
    setIsModalOpen(true);
  };

  const handleSaveModal = async (data: Omit<DreamLog, 'id' | 'createdAt' | 'updatedAt'>) => {
    const res = editingDream
      ? await onUpdateDream(editingDream.id, data)
      : await onAddDream(data);
    if (!res || res.success !== false) {
      setEditingDream(null);
    }
    return res;
  };

  return (
    <div className="space-y-6 pb-36 md:pb-24 animate-fade-in">
      {isModalOpen ? (
        <DreamModal
          key={editingDream ? editingDream.id : 'new-dream'}
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingDream(null);
          }}
          onSave={handleSaveModal}
          initialDream={editingDream}
          language={language}
        />
      ) : (
        <>
          {/* Toolbar: Search & Segmented Filter Modes */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3.5">
            {/* Search */}
            <div className="relative flex-1 max-w-lg">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-[#8F8275]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full h-12 pl-11 pr-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden focus:ring-2 focus:ring-[#6366F1]/30 transition-all"
              />
            </div>

            {/* Segmented Filter Buttons */}
            <div className="flex items-center flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`min-h-[44px] h-11 px-4 py-2 rounded-[2px] text-sm font-medium whitespace-nowrap transition-colors touch-manipulation cursor-pointer shrink-0 flex items-center ${
                  filterMode === 'all'
                    ? 'bg-[#EFE8DD] dark:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] font-semibold shadow-xs'
                    : 'text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#201B17]'
                }`}
              >
                {t.allFilter}
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('lucid')}
                className={`min-h-[44px] h-11 flex items-center gap-2 px-4 py-2 rounded-[2px] text-sm font-medium whitespace-nowrap transition-colors touch-manipulation cursor-pointer shrink-0 ${
                  filterMode === 'lucid'
                    ? 'bg-[#6366F1]/15 text-[#6366F1] font-semibold shadow-xs'
                    : 'text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#201B17]'
                }`}
              >
                <Sparkles className="w-4 h-4 text-[#6366F1]" />
                <span>{t.lucidOnly}</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('nightmare')}
                className={`min-h-[44px] h-11 flex items-center gap-2 px-4 py-2 rounded-[2px] text-sm font-medium whitespace-nowrap transition-colors touch-manipulation cursor-pointer shrink-0 ${
                  filterMode === 'nightmare'
                    ? 'bg-rose-500/15 text-rose-600 font-semibold shadow-xs'
                    : 'text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#201B17]'
                }`}
              >
                <AlertCircle className="w-4 h-4 text-rose-500" />
                <span>{t.nightmareOnly}</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('recurring')}
                className={`min-h-[44px] h-11 flex items-center gap-2 px-4 py-2 rounded-[2px] text-sm font-medium whitespace-nowrap transition-colors touch-manipulation cursor-pointer shrink-0 ${
                  filterMode === 'recurring'
                    ? 'bg-sky-500/15 text-sky-600 font-semibold shadow-xs'
                    : 'text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#201B17]'
                }`}
              >
                <RefreshCw className="w-4 h-4 text-sky-500" />
                <span>{t.recurringOnly}</span>
              </button>
            </div>
          </div>

          {/* Main Grid of Dream Cards */}
          {filteredDreams.length === 0 ? (
            <div className="text-center py-14 sm:py-16 px-6 rounded-[2px] border border-dashed border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9]/60 dark:bg-[#1C1815]/60">
              <MoonStar className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#6366F1] mb-4" />
              <h4 className="text-xl md:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                {searchQuery || filterMode !== 'all' ? 'Tidak ada mimpi yang cocok' : t.noDreams}
              </h4>
              <p className="text-sm md:text-base text-[#7B6F63] dark:text-[#9F9184] mt-2 max-w-md mx-auto leading-relaxed">
                {searchQuery || filterMode !== 'all'
                  ? 'Coba ubah kata kunci atau pilih filter mode lain.'
                  : t.noDreamsDesc}
              </p>
              {searchQuery || filterMode !== 'all' ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterMode('all');
                  }}
                  className="mt-6 h-11 px-6 rounded-[2px] text-sm md:text-base font-semibold bg-[#EFE8DD] dark:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] hover:bg-[#E5DDD2] transition-colors inline-flex items-center justify-center cursor-pointer"
                >
                  Reset Filter
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="mt-6 h-11 px-6 rounded-[2px] text-sm md:text-base font-semibold bg-[#6366F1] text-white hover:bg-[#4F46E5] transition-colors inline-flex items-center justify-center cursor-pointer"
                >
                  {t.addBtn}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
              {filteredDreams.map((dream) => (
                <DreamCard
                  key={dream.id}
                  dream={dream}
                  onEdit={handleOpenEdit}
                  onDelete={setDreamToDelete}
                  language={language}
                />
              ))}
            </div>
          )}

          {/* Bottom-Right Dual FAB Stack */}
          <FloatingActionCluster
            primaryLabel={t.addBtn}
            primaryIcon={<MoonStar className="w-6 h-6" />}
            onPrimaryClick={handleOpenAdd}
            primaryAccentClass="bg-[#6366F1] hover:bg-[#4F46E5]"
            kpiLabel={t.kpiBtnLabel}
            onKpiClick={() => setIsKpiOpen(true)}
          />
        </>
      )}

      {/* Delete Dream Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(dreamToDelete)}
        onClose={() => setDreamToDelete(null)}
        onConfirm={() => {
          if (dreamToDelete) {
            void onDeleteDream(dreamToDelete.id);
            setDreamToDelete(null);
          }
        }}
        title="Hapus Catatan Mimpi?"
        itemName={dreamToDelete?.title}
        description="Catatan mimpi ini akan dihapus permanen dari jurnal impian Anda."
        confirmText="Hapus Mimpi"
        cancelText="Batal"
      />

      {/* Minimalist KPI Summary Dialog */}
      <KpiSummaryDialog
        isOpen={isKpiOpen}
        onClose={() => setIsKpiOpen(false)}
        title={t.kpiTitle}
        icon={<BarChart3 className="w-4.5 h-4.5 text-[#6366F1]" />}
        maxWidthClass="max-w-2xl"
        closeLabel={t.modalCancel}
      >
        <DreamKpiDashboard dreams={dreams} language={language} />
      </KpiSummaryDialog>
    </div>
  );
};

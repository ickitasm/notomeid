/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { Check, Lock, Package } from 'lucide-react';
import { NotoplayCatalogItem, NotoplayItemCategory, NotoplayRarity } from '../../types';
import { NOTOPLAY_ITEM_CATALOG, NOTOPLAY_RARITY_META } from '../../lib/notoplayCatalog';
import { playNotoplaySfx } from '../../lib/notomediaAudioManager';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';
import { ItemMiniPreview } from './NotoplayCosmetics';

const RARITY_SORT_ORDER: Record<NotoplayRarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  very_rare: 3,
};

const CATALOG_INDEX_BY_ID = new Map<string, number>(
  NOTOPLAY_ITEM_CATALOG.map((item, idx) => [item.id, idx])
);

export function sortPlayCollectionItems(
  items: NotoplayCatalogItem[],
  unlockedItems: string[]
): NotoplayCatalogItem[] {
  const ownedSet = new Set(unlockedItems);
  return items
    .filter((item) => !item.eventOnly || ownedSet.has(item.id))
    .slice()
    .sort((a, b) => {
      const aOwned = ownedSet.has(a.id) ? 0 : 1;
      const bOwned = ownedSet.has(b.id) ? 0 : 1;
      if (aOwned !== bOwned) return aOwned - bOwned;

      const aRarity = RARITY_SORT_ORDER[a.rarity] ?? 99;
      const bRarity = RARITY_SORT_ORDER[b.rarity] ?? 99;
      if (aRarity !== bRarity) return aRarity - bRarity;

      const aIdx = CATALOG_INDEX_BY_ID.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const bIdx = CATALOG_INDEX_BY_ID.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return aIdx - bIdx;
    });
}

const COLLECTION_FILTERS: {
  id: 'all' | NotoplayItemCategory;
  label: string;
}[] = [
  { id: 'all', label: 'Semua' },
  { id: 'frame', label: 'Ava Frame' },
  { id: 'note_theme', label: 'Note Pallete' },
  { id: 'mini_badge', label: 'Stickon-Name' },
  { id: 'pet', label: 'Virtual Pet' },
];

export interface NotoplayWardrobeTabProps {
  isDark: boolean;
  surfaceCardClass: string;
  unlockedCount: number;
  totalCatalogCount: number;
  collectionFilter: 'all' | NotoplayItemCategory;
  onChangeFilter: (filter: 'all' | NotoplayItemCategory) => void;
  filteredCatalogItems: NotoplayCatalogItem[];
  unlockedItems: string[];
  getEquippedIdForCategory: (cat: NotoplayItemCategory) => string | null;
  onToggleEquip: (item: NotoplayCatalogItem) => Promise<void> | void;
}

export const NotoplayWardrobeTab: React.FC<NotoplayWardrobeTabProps> = ({
  isDark,
  surfaceCardClass,
  unlockedCount,
  totalCatalogCount,
  collectionFilter,
  onChangeFilter,
  filteredCatalogItems,
  unlockedItems,
  getEquippedIdForCategory,
  onToggleEquip,
}) => {
  const sortedItems = useMemo(
    () => sortPlayCollectionItems(filteredCatalogItems, unlockedItems),
    [filteredCatalogItems, unlockedItems]
  );

  return (
    <section className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="text-sm font-bold uppercase tracking-wider shrink-0">
            PLAY COLLECTION
          </h2>
          <span
            className={`text-xs font-semibold tabular-nums truncate ${
              isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
            }`}
          >
            {unlockedCount}/{totalCatalogCount}
          </span>
        </div>

        <select
          aria-label="Filter Kategori Koleksi"
          value={collectionFilter}
          onChange={(e) => {
            playNotoplaySfx('tap');
            onChangeFilter(e.target.value as 'all' | NotoplayItemCategory);
          }}
          className={`min-h-[36px] px-2.5 py-1 rounded-[2px] border text-xs font-semibold focus:outline-hidden focus:border-[#C85A32] cursor-pointer ${
            isDark
              ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
              : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
          }`}
        >
          {COLLECTION_FILTERS.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {collectionFilter === 'note_theme' && (
        <p
          className={`text-xs px-3 py-2 rounded-[2px] border ${
            isDark
              ? 'border-[#262626] bg-[#141414] text-[#A8A8A8]'
              : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44]'
          }`}
        >
          Note Pallete yang sudah terbuka otomatis tersedia di pembuat postingan
          Catatan Notomedia.
        </p>
      )}

      {/* Direct Item List (Visual Preview, Name Top / Rarity Bottom, Pasang/Lepas Only) */}
      <div className="space-y-2">
        {sortedItems.map((item) => {
          const owned = unlockedItems.includes(item.id);
          const equipped = getEquippedIdForCategory(item.category) === item.id;
          const rarityMeta = NOTOPLAY_RARITY_META[item.rarity];

          return (
            <div
              key={item.id}
              className={`p-3 rounded-[2px] border flex items-center justify-between gap-3 ${
                owned
                  ? isDark
                    ? 'border-[#262626] bg-[#121212]'
                    : 'border-[#D9CEBF] bg-[#FAF7F2]'
                  : isDark
                  ? 'border-[#1E1E1E] bg-[#0D0D0D] opacity-60'
                  : 'border-[#EAE2D8] bg-[#F6F1EA] opacity-65'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <ItemMiniPreview item={item} isDark={isDark} />
                <div className="min-w-0 flex flex-col">
                  <span className="text-sm font-bold truncate">{item.name}</span>
                  <span
                    className={`text-[11px] font-bold leading-tight mt-0.5 ${
                      isDark ? 'opacity-90' : ''
                    }`}
                    style={{ color: rarityMeta.colorHex }}
                  >
                    {rarityMeta.label}
                  </span>
                </div>
              </div>

              <div className="shrink-0">
                {!owned ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold opacity-80 px-2">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Terkunci</span>
                  </span>
                ) : equipped ? (
                  <button
                    type="button"
                    onClick={() => void onToggleEquip(item)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      isDark
                        ? 'border-[#C85A32] bg-[#C85A32]/15 text-[#F5F5F5]'
                        : 'border-[#C85A32] bg-[#FAF7F2] text-[#C85A32]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Lepas</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onToggleEquip(item)}
                    className="min-h-[38px] px-3 py-1.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs font-semibold cursor-pointer"
                  >
                    Pasang
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export interface NotoplayCollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  unlockedCount: number;
  totalCatalogCount: number;
  collectionFilter: 'all' | NotoplayItemCategory;
  onChangeFilter: (filter: 'all' | NotoplayItemCategory) => void;
  filteredCatalogItems: NotoplayCatalogItem[];
  unlockedItems: string[];
  getEquippedIdForCategory: (cat: NotoplayItemCategory) => string | null;
  onToggleEquip: (item: NotoplayCatalogItem) => Promise<void> | void;
}

export const NotoplayCollectionModal: React.FC<NotoplayCollectionModalProps> = ({
  isOpen,
  onClose,
  isDark,
  unlockedCount,
  totalCatalogCount,
  collectionFilter,
  onChangeFilter,
  filteredCatalogItems,
  unlockedItems,
  getEquippedIdForCategory,
  onToggleEquip,
}) => {
  const sortedItems = useMemo(
    () => sortPlayCollectionItems(filteredCatalogItems, unlockedItems),
    [filteredCatalogItems, unlockedItems]
  );

  return (
    <AdaptiveModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Play Collection"
      subtitle={`${unlockedCount}/${totalCatalogCount} item terbuka`}
      icon={<Package className="w-5 h-5 text-[#C85A32]" />}
      maxWidthClass="md:max-w-xl"
      forceDark={isDark}
    >
      <div className="space-y-3.5">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter Kategori Koleksi">
          {COLLECTION_FILTERS.map(({ id, label }) => {
            const active = collectionFilter === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  playNotoplaySfx('tap');
                  onChangeFilter(id);
                }}
                className={`min-h-[34px] px-2.5 py-1 rounded-[2px] border text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#C85A32] bg-[#C85A32] text-white'
                    : isDark
                    ? 'border-[#262626] bg-[#161616] text-[#A8A8A8] hover:text-[#F5F5F5]'
                    : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44] hover:text-[#2B241E]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {collectionFilter === 'note_theme' && (
          <p
            className={`text-xs px-3 py-2 rounded-[2px] border ${
              isDark
                ? 'border-[#262626] bg-[#141414] text-[#A8A8A8]'
                : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44]'
            }`}
          >
            Note Pallete yang sudah terbuka otomatis tersedia di pembuat postingan
            Catatan Notomedia.
          </p>
        )}

        <div className="space-y-2">
          {sortedItems.map((item) => {
            const owned = unlockedItems.includes(item.id);
            const equipped = getEquippedIdForCategory(item.category) === item.id;
            const rarityMeta = NOTOPLAY_RARITY_META[item.rarity];

            return (
              <div
                key={item.id}
                className={`p-3 rounded-[2px] border flex items-center justify-between gap-3 ${
                  owned
                    ? isDark
                      ? 'border-[#262626] bg-[#161616]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2]'
                    : isDark
                    ? 'border-[#1E1E1E] bg-[#0D0D0D] opacity-60'
                    : 'border-[#EAE2D8] bg-[#F6F1EA] opacity-65'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ItemMiniPreview item={item} isDark={isDark} />
                  <div className="min-w-0 flex flex-col">
                    <span className="text-sm font-bold truncate">{item.name}</span>
                    <span
                      className={`text-[11px] font-bold leading-tight mt-0.5 ${
                        isDark ? 'opacity-90' : ''
                      }`}
                      style={{ color: rarityMeta.colorHex }}
                    >
                      {rarityMeta.label}
                    </span>
                  </div>
                </div>

                <div className="shrink-0">
                  {!owned ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold opacity-80 px-2">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Terkunci</span>
                    </span>
                  ) : equipped ? (
                    <button
                      type="button"
                      onClick={() => void onToggleEquip(item)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        isDark
                          ? 'border-[#C85A32] bg-[#C85A32]/15 text-[#F5F5F5]'
                          : 'border-[#C85A32] bg-[#FAF7F2] text-[#C85A32]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Lepas</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onToggleEquip(item)}
                      className="min-h-[38px] px-3 py-1.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs font-semibold cursor-pointer"
                    >
                      Pasang
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AdaptiveModalShell>
  );
};

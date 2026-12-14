/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, RefreshCw, Search, Send } from 'lucide-react';
import {
  NotoplayCatalogItem,
  NotoplayPublicCosmetics,
  NotoplayTrade,
  SocialProfile,
} from '../../types';
import {
  NOTOPLAY_RARITY_META,
  NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE,
  getNotoplayItemById,
} from '../../lib/notoplayCatalog';
import { ItemMiniPreview } from './NotoplayCosmetics';

export interface NotoplayTradeTabProps {
  isDark: boolean;
  surfaceCardClass: string;
  currentUserId: string;
  loading: boolean;
  tradeTab: 'create' | 'inbox';
  pendingIncomingTradesCount: number;
  partnerSearchQuery: string;
  selectedPartnerId: string;
  tradePartnerCandidates: SocialProfile[];
  cosmeticsByUserId: Record<string, NotoplayPublicCosmetics>;
  selectedPartnerProfile: SocialProfile | null;
  requestablePartnerItems: NotoplayCatalogItem[];
  offerableOwnItems: NotoplayCatalogItem[];
  offeredItemIds: string[];
  requestedItemIds: string[];
  lockedOutgoingItemSet: Set<string>;
  availableTradeCoins: number;
  offeredCoinsInput: string;
  submittingTrade: boolean;
  respondingTradeId: string | null;
  pendingIncomingTrades: NotoplayTrade[];
  pendingOutgoingTrades: NotoplayTrade[];
  completedTradeHistory: NotoplayTrade[];
  profileByUserId: Map<string, SocialProfile>;
  onSetTradeTab: (tab: 'create' | 'inbox') => void;
  onRefresh: () => Promise<void> | void;
  onSetPartnerSearchQuery: (query: string) => void;
  onSelectPartner: (partnerId: string) => void;
  onToggleRequestedItem: (itemId: string) => void;
  onToggleOfferedItem: (itemId: string) => void;
  onSetOfferedCoinsInput: (value: string) => void;
  onSubmitTradeOffer: () => Promise<void> | void;
  onTradeAction: (
    tradeId: string,
    action: 'accept' | 'decline' | 'cancel'
  ) => Promise<void> | void;
  onBackToAccount: () => void;
}

export const NotoplayTradeTab: React.FC<NotoplayTradeTabProps> = ({
  isDark,
  surfaceCardClass,
  currentUserId,
  loading,
  tradeTab,
  pendingIncomingTradesCount,
  partnerSearchQuery,
  selectedPartnerId,
  tradePartnerCandidates,
  cosmeticsByUserId,
  selectedPartnerProfile,
  requestablePartnerItems,
  offerableOwnItems,
  offeredItemIds,
  requestedItemIds,
  lockedOutgoingItemSet,
  availableTradeCoins,
  offeredCoinsInput,
  submittingTrade,
  respondingTradeId,
  pendingIncomingTrades,
  pendingOutgoingTrades,
  completedTradeHistory,
  profileByUserId,
  onSetTradeTab,
  onRefresh,
  onSetPartnerSearchQuery,
  onSelectPartner,
  onToggleRequestedItem,
  onToggleOfferedItem,
  onSetOfferedCoinsInput,
  onSubmitTradeOffer,
  onTradeAction,
  onBackToAccount,
}) => {
  return (
    <>
      <div className="space-y-4">
        <div
          className={`flex items-stretch rounded-[2px] border overflow-hidden ${
            isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-[#FFFDF9]'
          }`}
          role="tablist"
          aria-label="Tab Play Trade"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tradeTab === 'create'}
            onClick={() => onSetTradeTab('create')}
            className={`flex-1 min-w-0 min-h-[44px] px-3 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              tradeTab === 'create'
                ? 'bg-[#C85A32] text-white'
                : isDark
                ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                : 'text-[#6F645A] hover:text-[#2B241E]'
            }`}
          >
            Buat Penawaran
          </button>
          <div className="flex-1 min-w-0 flex items-stretch">
            <button
              type="button"
              role="tab"
              aria-selected={tradeTab === 'inbox'}
              onClick={() => onSetTradeTab('inbox')}
              className={`flex-1 min-w-0 min-h-[44px] px-2.5 py-2 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                tradeTab === 'inbox'
                  ? 'bg-[#C85A32] text-white'
                  : isDark
                  ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                  : 'text-[#6F645A] hover:text-[#2B241E]'
              }`}
            >
              <span className="truncate">Penawaran</span>
              {pendingIncomingTradesCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums shrink-0 ${
                    tradeTab === 'inbox'
                      ? 'bg-white text-[#C85A32]'
                      : 'bg-[#DC2626] text-white'
                  }`}
                >
                  {pendingIncomingTradesCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={loading}
              aria-label="Segarkan data Play Trade"
              title="Segarkan data Play Trade"
              className={`w-11 shrink-0 min-h-[44px] border-l flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
                isDark
                  ? 'border-[#262626] bg-[#121212] text-[#A8A8A8] hover:text-[#F5F5F5]'
                  : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A] hover:text-[#2B241E]'
              }`}
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? 'animate-spin text-[#C85A32]' : ''}`}
              />
            </button>
          </div>
        </div>

        {tradeTab === 'create' ? (
          <div className="space-y-3.5">
            {/* Step 1: Cari & Pilih Anggota (@username) */}
            <section className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                  1. TRADE WITH
                </h2>
                <span className={`text-[11px] tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                  Maks. {NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE} item/sisi
                </span>
              </div>

              <div className="relative">
                <Search
                  className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
                  }`}
                />
                <input
                  type="text"
                  value={partnerSearchQuery}
                  onChange={(e) => onSetPartnerSearchQuery(e.target.value)}
                  placeholder="Cari @username atau nama anggota..."
                  className={`w-full min-h-[42px] pl-9 pr-3 py-2 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
                    isDark
                      ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] placeholder-[#737373]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] placeholder-[#8F8275]'
                  }`}
                />
              </div>

              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
                {tradePartnerCandidates.length === 0 ? (
                  <p className={`text-xs py-3 text-center ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                    Tidak ada anggota yang cocok.
                  </p>
                ) : (
                  tradePartnerCandidates.map((member) => {
                    const isSelected = selectedPartnerId === member.id;
                    const memberItemCount =
                      cosmeticsByUserId[member.id]?.unlocked_items.length ?? 0;

                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => onSelectPartner(member.id)}
                        className={`w-full p-2.5 rounded-[2px] border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#C85A32] bg-[#C85A32]/12'
                            : isDark
                            ? 'border-[#262626] bg-[#121212] hover:border-[#404040]'
                            : 'border-[#EAE2D8] bg-[#FAF7F2] hover:border-[#C85A32]/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {member.avatarUrl ? (
                            <img
                              src={member.avatarUrl}
                              alt={member.displayName}
                              className="w-8 h-8 rounded-[2px] object-cover shrink-0"
                            />
                          ) : (
                            <div
                              className={`w-8 h-8 rounded-[2px] flex items-center justify-center text-xs font-bold shrink-0 ${
                                isDark
                                  ? 'bg-[#262626] text-[#F5F5F5]'
                                  : 'bg-[#E6DCCE] text-[#2B241E]'
                              }`}
                            >
                              {member.displayName.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold truncate">
                              {member.displayName}
                            </p>
                            <p className={`text-[11px] truncate ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                              @{member.username}
                            </p>
                          </div>
                        </div>

                        <span className={`text-[11px] font-semibold tabular-nums shrink-0 ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                          {memberItemCount} item
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {selectedPartnerProfile && (
              <>
                {/* Step 2: Preview & Pilih Item Diminta dari Partner */}
                <section className={`p-4 rounded-[2px] border space-y-2.5 ${surfaceCardClass}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider truncate">
                      2. ASK @{selectedPartnerProfile.username}
                    </h2>
                    <span className="text-xs font-bold tabular-nums text-[#C85A32] shrink-0">
                      {requestedItemIds.length}/{NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE}
                    </span>
                  </div>

                  {requestablePartnerItems.length === 0 ? (
                    <p className={`text-xs py-2 ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                      Tidak ada item milik @{selectedPartnerProfile.username} yang belum Anda miliki.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                      {requestablePartnerItems.map((item) => {
                        const selected = requestedItemIds.includes(item.id);
                        const disableNewPick =
                          !selected &&
                          requestedItemIds.length >= NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE;
                        const rarityMeta = NOTOPLAY_RARITY_META[item.rarity];

                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={disableNewPick}
                            onClick={() => onToggleRequestedItem(item.id)}
                            className={`w-full p-2.5 rounded-[2px] border flex items-center justify-between gap-2.5 text-left transition-colors ${
                              selected
                                ? 'border-[#C85A32] bg-[#C85A32]/12 cursor-pointer'
                                : disableNewPick
                                ? 'opacity-45 cursor-not-allowed border-[#262626]/40'
                                : isDark
                                ? 'border-[#262626] bg-[#121212] hover:border-[#404040] cursor-pointer'
                                : 'border-[#EAE2D8] bg-[#FAF7F2] hover:border-[#C85A32]/60 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <ItemMiniPreview item={item} isDark={isDark} />
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-bold truncate">
                                  {item.name}
                                </p>
                                <p
                                  className="text-[11px] font-bold"
                                  style={{ color: rarityMeta.colorHex }}
                                >
                                  {rarityMeta.label}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                                selected
                                  ? 'border-[#C85A32] bg-[#C85A32] text-white'
                                  : isDark
                                  ? 'border-[#333333]'
                                  : 'border-[#D9CEBF]'
                              }`}
                            >
                              {selected && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Step 3: Pilih Item Ditawarkan & Opsional Play Coins */}
                <section className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                      3. YOUR OFFER
                    </h2>
                    <span className="text-xs font-bold tabular-nums text-[#C85A32] shrink-0">
                      {offeredItemIds.length}/{NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE}
                    </span>
                  </div>

                  {offerableOwnItems.length === 0 ? (
                    <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                      Tidak ada item milikmu yang belum dimiliki @{selectedPartnerProfile.username}.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                      {offerableOwnItems.map((item) => {
                        const selected = offeredItemIds.includes(item.id);
                        const isLockedPending = lockedOutgoingItemSet.has(item.id);
                        const disableNewPick =
                          isLockedPending ||
                          (!selected &&
                            offeredItemIds.length >= NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE);
                        const rarityMeta = NOTOPLAY_RARITY_META[item.rarity];

                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={disableNewPick}
                            onClick={() => onToggleOfferedItem(item.id)}
                            className={`w-full p-2.5 rounded-[2px] border flex items-center justify-between gap-2.5 text-left transition-colors ${
                              selected
                                ? 'border-[#C85A32] bg-[#C85A32]/12 cursor-pointer'
                                : disableNewPick
                                ? 'opacity-45 cursor-not-allowed border-[#262626]/40'
                                : isDark
                                ? 'border-[#262626] bg-[#121212] hover:border-[#404040] cursor-pointer'
                                : 'border-[#EAE2D8] bg-[#FAF7F2] hover:border-[#C85A32]/60 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <ItemMiniPreview item={item} isDark={isDark} />
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-bold truncate">
                                  {item.name}
                                </p>
                                <p
                                  className="text-[11px] font-bold"
                                  style={{ color: rarityMeta.colorHex }}
                                >
                                  {isLockedPending
                                    ? 'Terkunci di penawaran aktif'
                                    : rarityMeta.label}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                                selected
                                  ? 'border-[#C85A32] bg-[#C85A32] text-white'
                                  : isDark
                                  ? 'border-[#333333]'
                                  : 'border-[#D9CEBF]'
                              }`}
                            >
                              {selected && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="pt-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label htmlFor="notoplay-trade-coins" className="font-semibold">
                        Tambah Play Coins (Opsional)
                      </label>
                      <span className={`tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                        PC: {availableTradeCoins.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <input
                      id="notoplay-trade-coins"
                      type="number"
                      min={0}
                      max={availableTradeCoins}
                      value={offeredCoinsInput}
                      onChange={(e) => {
                        const raw = Math.max(
                          0,
                          Math.min(availableTradeCoins, Math.round(Number(e.target.value) || 0))
                        );
                        onSetOfferedCoinsInput(String(raw));
                      }}
                      className={`w-full min-h-[42px] px-3 py-2 rounded-[2px] border text-sm font-bold tabular-nums focus:outline-hidden focus:border-[#C85A32] ${
                        isDark
                          ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                          : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                      }`}
                    />
                  </div>

                  <button
                    type="button"
                    disabled={
                      submittingTrade ||
                      (offeredItemIds.length === 0 &&
                        requestedItemIds.length === 0 &&
                        (Math.round(Number(offeredCoinsInput) || 0) <= 0))
                    }
                    onClick={() => void onSubmitTradeOffer()}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-45 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>
                      {submittingTrade ? 'Mengirim...' : 'Kirim Penawaran Trade'}
                    </span>
                  </button>
                </section>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Penawaran Masuk */}
            <section className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                Penawaran Masuk ({pendingIncomingTrades.length})
              </h2>

              {pendingIncomingTrades.length === 0 ? (
                <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                  Belum ada penawaran masuk saat ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pendingIncomingTrades.map((trade) => {
                    const sender = profileByUserId.get(trade.sender_id);
                    const isBusy = respondingTradeId === trade.id;
                    return (
                      <div
                        key={trade.id}
                        className={`p-3 rounded-[2px] border space-y-2.5 ${
                          isDark
                            ? 'border-[#262626] bg-[#121212]'
                            : 'border-[#D9CEBF] bg-[#FAF7F2]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold truncate">
                            Dari {sender ? `@${sender.username}` : 'Anggota'}
                          </span>
                          <span className={`tabular-nums shrink-0 ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                            {new Date(trade.created_at).toLocaleDateString('id-ID')}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          <div className="space-y-1">
                            <p className="font-bold text-emerald-600 dark:text-emerald-400">
                              Kamu Terima:
                            </p>
                            {trade.offered_item_ids.map((id) => {
                              const it = getNotoplayItemById(id);
                              return it ? (
                                <div key={id} className="flex items-center gap-2">
                                  <ItemMiniPreview item={it} isDark={isDark} />
                                  <span className="font-semibold truncate">{it.name}</span>
                                </div>
                              ) : null;
                            })}
                            {trade.offered_coins > 0 && (
                              <p className="font-bold text-[#C85A32] tabular-nums">
                                +{trade.offered_coins.toLocaleString('id-ID')} PC
                              </p>
                            )}
                            {trade.offered_item_ids.length === 0 && trade.offered_coins <= 0 && (
                              <p className="opacity-65">-</p>
                            )}
                          </div>

                          <div className="space-y-1">
                            <p className="font-bold text-[#C85A32]">Kamu Beri:</p>
                            {trade.requested_item_ids.map((id) => {
                              const it = getNotoplayItemById(id);
                              return it ? (
                                <div key={id} className="flex items-center gap-2">
                                  <ItemMiniPreview item={it} isDark={isDark} />
                                  <span className="font-semibold truncate">{it.name}</span>
                                </div>
                              ) : null;
                            })}
                            {trade.requested_item_ids.length === 0 && (
                              <p className="opacity-65">Tanpa item (hadiah gratis)</p>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={Boolean(respondingTradeId)}
                            onClick={() => void onTradeAction(trade.id, 'decline')}
                            className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold cursor-pointer ${
                              isDark
                                ? 'border-[#333333] bg-[#1A1A1A] text-[#F5F5F5]'
                                : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E]'
                            }`}
                          >
                            Tolak
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(respondingTradeId)}
                            onClick={() => void onTradeAction(trade.id, 'accept')}
                            className="min-h-[38px] px-3 py-1.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                          >
                            {isBusy ? 'Memproses...' : 'Terima Trade'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Penawaran Keluar */}
            <section className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                Penawaran Keluar ({pendingOutgoingTrades.length})
              </h2>

              {pendingOutgoingTrades.length === 0 ? (
                <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                  Tidak ada penawaran keluar yang menunggu respons.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pendingOutgoingTrades.map((trade) => {
                    const receiver = profileByUserId.get(trade.receiver_id);
                    return (
                      <div
                        key={trade.id}
                        className={`p-3 rounded-[2px] border space-y-2 ${
                          isDark
                            ? 'border-[#262626] bg-[#121212]'
                            : 'border-[#D9CEBF] bg-[#FAF7F2]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold truncate">
                            Kepada {receiver ? `@${receiver.username}` : 'Anggota'}
                          </span>
                          <button
                            type="button"
                            disabled={Boolean(respondingTradeId)}
                            onClick={() => void onTradeAction(trade.id, 'cancel')}
                            className="px-2.5 py-1 rounded-[2px] border border-[#DC2626]/60 text-[#DC2626] text-[11px] font-bold cursor-pointer"
                          >
                            Batalkan
                          </button>
                        </div>
                        <p className={`text-xs tabular-nums ${isDark ? 'text-[#D4D4D4]' : 'text-[#594E44]'}`}>
                          Menawarkan:{' '}
                          {trade.offered_item_ids
                            .map((id) => getNotoplayItemById(id)?.name || id)
                            .join(', ') || '0 item'}
                          {trade.offered_coins > 0 ? ` + ${trade.offered_coins} PC` : ''} ·
                          Meminta:{' '}
                          {trade.requested_item_ids
                            .map((id) => getNotoplayItemById(id)?.name || id)
                            .join(', ') || '0 item'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Riwayat Selesai */}
            {completedTradeHistory.length > 0 && (
              <section className={`p-4 rounded-[2px] border space-y-2.5 ${surfaceCardClass}`}>
                <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                  Riwayat Trade ({completedTradeHistory.length})
                </h2>
                <div className="space-y-2">
                  {completedTradeHistory.slice(0, 15).map((trade) => {
                    const isSender = trade.sender_id === currentUserId;
                    const partnerId = isSender ? trade.receiver_id : trade.sender_id;
                    const partner = profileByUserId.get(partnerId);
                    const statusLabel =
                      trade.status === 'accepted'
                        ? 'Diterima'
                        : trade.status === 'declined'
                        ? 'Ditolak'
                        : 'Dibatalkan';
                    const statusClass =
                      trade.status === 'accepted'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[#8F8275]';
                    const offeredNames = trade.offered_item_ids.map(
                      (id) => getNotoplayItemById(id)?.name || id
                    );
                    const offeredWithCoins = [
                      ...offeredNames,
                      ...(trade.offered_coins > 0
                        ? [`+ ${trade.offered_coins.toLocaleString('id-ID')} PC`]
                        : []),
                    ];
                    const requestedNames = trade.requested_item_ids.map(
                      (id) => getNotoplayItemById(id)?.name || id
                    );
                    const offeredText =
                      offeredWithCoins.length > 0 ? offeredWithCoins.join(', ') : '-';
                    const requestedText =
                      requestedNames.length > 0 ? requestedNames.join(', ') : '-';

                    return (
                      <div
                        key={trade.id}
                        className={`p-2.5 rounded-[2px] border flex items-start justify-between gap-2 text-xs ${
                          isDark
                            ? 'border-[#262626] bg-[#111111]'
                            : 'border-[#EAE2D8] bg-[#FAF7F2]'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-bold truncate">
                            {isSender ? 'Ke' : 'Dari'}{' '}
                            {partner ? `@${partner.username}` : 'Anggota'}
                          </p>
                          {isSender ? (
                            <div className={`text-[11px] leading-relaxed space-y-0.5 tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                              <p>
                                <span className="font-semibold text-[#C85A32]">Beri:</span>{' '}
                                {offeredText}
                              </p>
                              <p>
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">Terima:</span>{' '}
                                {requestedText}
                              </p>
                            </div>
                          ) : (
                            <div className={`text-[11px] leading-relaxed space-y-0.5 tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                              <p>
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">Terima:</span>{' '}
                                {offeredText}
                              </p>
                              <p>
                                <span className="font-semibold text-[#C85A32]">Beri:</span>{' '}
                                {requestedText}
                              </p>
                            </div>
                          )}
                        </div>
                        <span className={`font-bold shrink-0 ${statusClass}`}>
                          {statusLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-0 right-0 z-40 pointer-events-none">
            <div className="max-w-[680px] w-full mx-auto px-4 sm:px-5 flex justify-end">
              <button
                type="button"
                onClick={onBackToAccount}
                aria-label="Kembali ke Play Account"
                title="Kembali ke Play Account"
                className="pointer-events-auto w-14 h-14 rounded-full bg-[#C85A32] hover:bg-[#B24E29] text-white shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer border border-black/25 dark:border-white/20 touch-manipulation focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#C85A32]"
              >
                <ArrowLeft className="w-6 h-6" />
                <span className="sr-only">Kembali ke Play Account</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

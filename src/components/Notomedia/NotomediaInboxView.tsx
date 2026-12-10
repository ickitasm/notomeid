/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Inbox,
  Heart,
  MessageSquare,
  CornerDownRight,
  Upload,
  Trash2,
  CheckCheck,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { NotomediaInboxItem } from '../../types';
import { formatRelativeTimeId } from '../../hooks/useNotomedia';
import { isSafeImageUrl } from '../../lib/imageCompression';
import { StatusEmblemBadge } from '../Common/StatusEmblemBadge';

interface NotomediaInboxViewProps {
  items: NotomediaInboxItem[];
  unreadCount: number;
  loading?: boolean;
  isAuthorAdmin: (userId?: string | null, username?: string | null) => boolean;
  onRefresh: () => void;
  onMarkAllRead: () => void;
  onSelectItem: (item: NotomediaInboxItem) => void;
}

type InboxFilter = 'all' | 'activity' | 'personal_log';

export const NotomediaInboxView: React.FC<NotomediaInboxViewProps> = ({
  items,
  unreadCount,
  loading = false,
  isAuthorAdmin,
  onRefresh,
  onMarkAllRead,
  onSelectItem,
}) => {
  const [filter, setFilter] = useState<InboxFilter>('all');

  const activityCount = useMemo(
    () => items.filter((item) => item.category === 'activity').length,
    [items]
  );
  const logCount = useMemo(
    () => items.filter((item) => item.category === 'personal_log').length,
    [items]
  );

  const filteredItems = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => item.category === filter);
  }, [filter, items]);

  const renderItemBadgeIcon = (item: NotomediaInboxItem) => {
    switch (item.kind) {
      case 'social_like':
        return (
          <div className="w-9 h-9 rounded-[2px] border border-[#E0D7CB] bg-[#C85A32]/10 text-[#C85A32] flex items-center justify-center shrink-0">
            <Heart className="w-4 h-4 fill-[#C85A32]" />
          </div>
        );
      case 'social_reply':
        return (
          <div className="w-9 h-9 rounded-[2px] border border-[#E0D7CB] bg-[#C85A32]/10 text-[#C85A32] flex items-center justify-center shrink-0">
            <CornerDownRight className="w-4 h-4" />
          </div>
        );
      case 'social_comment':
        return (
          <div className="w-9 h-9 rounded-[2px] border border-[#E0D7CB] bg-[#FAF7F2] text-[#2B241E] flex items-center justify-center shrink-0">
            <MessageSquare className="w-4 h-4 text-[#C85A32]" />
          </div>
        );
      case 'log_post_created':
        return (
          <div className="w-9 h-9 rounded-[2px] border border-[#5B7A58]/35 bg-[#5B7A58]/10 text-[#5B7A58] flex items-center justify-center shrink-0">
            <Upload className="w-4 h-4" />
          </div>
        );
      case 'log_post_deleted':
        return (
          <div className="w-9 h-9 rounded-[2px] border border-rose-200 bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <Trash2 className="w-4 h-4" />
          </div>
        );
    }
  };

  const renderActionPhrase = (item: NotomediaInboxItem) => {
    switch (item.kind) {
      case 'social_like':
        return 'mengapresiasi postingan Anda';
      case 'social_reply':
        return 'membalas komentar Anda';
      case 'social_comment':
        return 'mengomentari postingan Anda';
      case 'log_post_created':
        return item.postType === 'photo'
          ? 'Anda mengunggah postingan foto'
          : 'Anda menerbitkan kartu catatan';
      case 'log_post_deleted':
        return item.postType === 'photo'
          ? 'Anda menghapus postingan foto'
          : 'Anda menghapus postingan catatan';
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Header & Filter Strip */}
      <section className="bg-[#FFFDF9] border border-[#E0D7CB] rounded-[2px] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Inbox className="w-4 h-4 text-[#C85A32] shrink-0" />
            <h1 className="text-base sm:text-lg font-bold text-[#2B241E]">Kotak Masuk</h1>
            <span className="font-mono text-xs text-[#7B6F63] tabular-nums">
              · {unreadCount > 0 ? `${unreadCount} belum dibaca` : 'Semua dibaca'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Segarkan Inbox"
              title="Segarkan Inbox"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[2px] border border-[#D9CEBF] bg-[#FAF7F2] hover:border-[#C85A32]/60 text-[#6F645A] hover:text-[#2B241E] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="min-h-[36px] px-3 py-1.5 rounded-[2px] border border-[#D9CEBF] bg-[#FAF7F2] hover:border-[#5B7A58] text-xs font-semibold text-[#2B241E] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5 text-[#5B7A58]" />
                <span>Tandai semua dibaca</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Tabs: Semua / Aktivitas / Log Pribadi */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-[2px] border border-[#D9CEBF] bg-[#FAF7F2]">
          {(
            [
              { id: 'all', label: 'Semua', count: items.length },
              { id: 'activity', label: 'Aktivitas', count: activityCount },
              { id: 'personal_log', label: 'Log Pribadi', count: logCount },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] px-2 rounded-[2px] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FFFDF9] text-[#C85A32] border border-[#C85A32]/40'
                    : 'text-[#6F645A] hover:text-[#2B241E] border border-transparent'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                <span className="font-mono text-[11px] opacity-80 tabular-nums">{tab.count}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Notification List */}
      {filteredItems.length === 0 ? (
        <div className="bg-[#FFFDF9] border border-[#E0D7CB] rounded-[2px] p-10 text-center space-y-2">
          <Inbox className="w-10 h-10 mx-auto text-[#C85A32]/50" />
          <p className="text-base font-bold text-[#2B241E]">Belum ada pemberitahuan</p>
          <p className="text-sm text-[#7B6F63] max-w-md mx-auto">
            {filter === 'activity'
              ? 'Komentar, balasan, dan apresiasi dari anggota lain akan muncul di sini.'
              : filter === 'personal_log'
              ? 'Riwayat unggahan dan penghapusan postingan Anda akan tercatat otomatis di sini.'
              : 'Aktivitas interaksi dan log aksi pribadi Anda akan tampil berurutan di sini.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const isSocial = item.category === 'activity';
            const actor = item.actorProfile;
            const actorIsAdmin = actor ? isAuthorAdmin(actor.id, actor.username) : false;

            return (
              <div
                key={item.id}
                onClick={() => onSelectItem(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectItem(item);
                  }
                }}
                className={`w-full text-left p-3.5 sm:p-4 rounded-[2px] border transition-colors cursor-pointer flex items-start gap-3 ${
                  item.isRead
                    ? 'border-[#E0D7CB] bg-[#FFFDF9] hover:bg-[#FAF7F2]'
                    : 'border-[#C85A32]/45 bg-[#C85A32]/8 hover:bg-[#C85A32]/12'
                }`}
              >
                {/* Avatar or Action Icon */}
                {isSocial && actor ? (
                  <div className="relative shrink-0">
                    <div className="w-9 h-9 rounded-[2px] overflow-hidden border border-[#D9CEBF] bg-[#C85A32] text-white flex items-center justify-center font-bold text-xs">
                      {isSafeImageUrl(actor.avatarUrl) ? (
                        <img
                          src={actor.avatarUrl}
                          alt={actor.displayName}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        (actor.displayName || actor.username || 'N').charAt(0).toUpperCase()
                      )}
                    </div>
                  </div>
                ) : (
                  renderItemBadgeIcon(item)
                )}

                {/* Content */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
                    {!item.isRead && (
                      <span
                        aria-label="Belum dibaca"
                        className="w-2 h-2 rounded-[2px] bg-[#C85A32] shrink-0"
                      />
                    )}

                    {isSocial && actor ? (
                      <>
                        <span className="font-bold text-[#2B241E] truncate max-w-[180px]">
                          {actor.displayName}
                        </span>
                        <StatusEmblemBadge
                          variant={actorIsAdmin ? 'admin' : 'verified'}
                          size="xs"
                          forceWarmPaper
                        />
                        <span className="text-[#594E44]">{renderActionPhrase(item)}</span>
                      </>
                    ) : (
                      <span className="font-semibold text-[#2B241E]">
                        {renderActionPhrase(item)}
                      </span>
                    )}

                    <span className="text-[#8F8275]">·</span>
                    <time
                      dateTime={item.createdAt}
                      className="font-mono text-xs text-[#8F8275] tabular-nums"
                    >
                      {formatRelativeTimeId(item.createdAt)}
                    </time>
                  </div>

                  {item.previewText && (
                    <p className="text-sm text-[#2B241E] line-clamp-2 break-words">
                      {item.previewText}
                    </p>
                  )}

                  {item.targetSnippet && (
                    <p className="text-xs text-[#7B6F63] font-mono truncate">
                      Pada: “{item.targetSnippet}”
                    </p>
                  )}
                </div>

                {item.postId && item.kind !== 'log_post_deleted' && (
                  <ChevronRight className="w-4 h-4 text-[#8F8275] shrink-0 mt-1" />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

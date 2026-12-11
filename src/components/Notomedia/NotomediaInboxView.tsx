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
  Shield,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react';
import { NotomediaInboxItem } from '../../types';
import { formatRelativeTimeId } from '../../hooks/useNotomedia';
import { isSafeImageUrl } from '../../lib/imageCompression';

interface NotomediaInboxViewProps {
  items: NotomediaInboxItem[];
  unreadCount: number;
  loading?: boolean;
  isDark?: boolean;
  onMarkAllRead: () => void;
  onSelectItem: (item: NotomediaInboxItem) => void;
}

type InboxFilter = 'all' | 'activity' | 'personal_log';

export const NotomediaInboxView: React.FC<NotomediaInboxViewProps> = ({
  items,
  unreadCount,
  loading = false,
  isDark = false,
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
          <div
            className={`w-9 h-9 rounded-[2px] border bg-[#C85A32]/12 text-[#C85A32] flex items-center justify-center shrink-0 ${
              isDark ? 'border-[#262626]' : 'border-[#E0D7CB]'
            }`}
          >
            <Heart className="w-4 h-4 fill-[#C85A32]" />
          </div>
        );
      case 'social_reply':
        return (
          <div
            className={`w-9 h-9 rounded-[2px] border bg-[#C85A32]/12 text-[#C85A32] flex items-center justify-center shrink-0 ${
              isDark ? 'border-[#262626]' : 'border-[#E0D7CB]'
            }`}
          >
            <CornerDownRight className="w-4 h-4" />
          </div>
        );
      case 'social_comment':
        return (
          <div
            className={`w-9 h-9 rounded-[2px] border flex items-center justify-center shrink-0 ${
              isDark
                ? 'border-[#262626] bg-[#000000] text-[#F5F5F5]'
                : 'border-[#E0D7CB] bg-[#FAF7F2] text-[#2B241E]'
            }`}
          >
            <MessageSquare className="w-4 h-4 text-[#C85A32]" />
          </div>
        );
      case 'log_post_created':
        return (
          <div className="w-9 h-9 rounded-[2px] border border-[#5B7A58]/40 bg-[#5B7A58]/15 text-[#5B7A58] flex items-center justify-center shrink-0">
            <Upload className="w-4 h-4" />
          </div>
        );
      case 'log_post_deleted':
        return (
          <div
            className={`w-9 h-9 rounded-[2px] border flex items-center justify-center shrink-0 ${
              isDark
                ? 'border-rose-900/50 bg-rose-950/40 text-rose-400'
                : 'border-rose-200 bg-rose-50 text-rose-600'
            }`}
          >
            <Trash2 className="w-4 h-4" />
          </div>
        );
      case 'admin_quota_updated':
        return (
          <div
            className={`w-9 h-9 rounded-[2px] border flex items-center justify-center shrink-0 ${
              isDark
                ? 'border-[#C85A32]/50 bg-[#C85A32]/15 text-[#C85A32]'
                : 'border-[#C85A32]/40 bg-[#C85A32]/10 text-[#C85A32]'
            }`}
          >
            <Shield className="w-4 h-4" />
          </div>
        );
      case 'moderation_warning':
        return (
          <div
            className={`w-9 h-9 rounded-[2px] border flex items-center justify-center shrink-0 ${
              isDark
                ? 'border-amber-700/60 bg-amber-950/40 text-amber-400'
                : 'border-amber-300 bg-amber-50 text-amber-600'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </div>
        );
      case 'moderation_deleted':
        return (
          <div
            className={`w-9 h-9 rounded-[2px] border flex items-center justify-center shrink-0 ${
              isDark
                ? 'border-rose-900/60 bg-rose-950/50 text-rose-400'
                : 'border-rose-300 bg-rose-50 text-rose-600'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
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
      case 'admin_quota_updated':
        return 'Pembaruan kuota harian oleh Admin';
      case 'moderation_warning':
        return 'Peringatan moderasi dari Admin';
      case 'moderation_deleted':
        return 'Postingan dihapus oleh Admin';
    }
  };

  return (
    <div className="font-sans pb-28">
      {/* Clean Flush Header & Filter Strip */}
      <section
        className={`border-b px-4 sm:px-5 py-3.5 sm:py-4 space-y-3 ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        <h1 className={`text-base sm:text-lg font-bold ${isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}`}>
          Inbox
        </h1>

        {/* Filter Bar: Semua / Aktivitas / Log Pribadi + Divider + Icon-Only Tandai Semua Dibaca */}
        <div
          className={`flex items-stretch p-1 rounded-[2px] border ${
            isDark ? 'border-[#262626] bg-[#000000]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
          }`}
        >
          <div className="flex-1 grid grid-cols-3 gap-1 min-w-0">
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
                      ? isDark
                        ? 'bg-[#121212] text-[#C85A32] border border-[#C85A32]/50'
                        : 'bg-[#FFFDF9] text-[#C85A32] border border-[#C85A32]/40'
                      : isDark
                      ? 'text-[#A8A8A8] hover:text-[#F5F5F5] border border-transparent'
                      : 'text-[#6F645A] hover:text-[#2B241E] border border-transparent'
                  }`}
                >
                  <span className="truncate">{tab.label}</span>
                  <span className="text-[11px] opacity-80 tabular-nums">{tab.count}</span>
                </button>
              );
            })}
          </div>

          <div
            className={`mx-1 w-px self-stretch shrink-0 ${isDark ? 'bg-[#262626]' : 'bg-[#D9CEBF]'}`}
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={onMarkAllRead}
            disabled={unreadCount === 0}
            aria-label="Tandai semua dibaca"
            title={unreadCount > 0 ? 'Tandai semua dibaca' : 'Semua sudah dibaca'}
            className={`min-h-[36px] min-w-[38px] px-2.5 rounded-[2px] flex items-center justify-center transition-colors shrink-0 ${
              unreadCount > 0
                ? isDark
                  ? 'text-[#5B7A58] hover:bg-[#121212] hover:text-[#7FA57B] cursor-pointer'
                  : 'text-[#5B7A58] hover:bg-[#FFFDF9] hover:text-[#3D5A3A] cursor-pointer'
                : isDark
                ? 'text-[#555555] cursor-default'
                : 'text-[#B5AAA0] cursor-default'
            }`}
          >
            <CheckCheck className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Subtle Sync Indicator when Refreshing via Inbox Nav Tab */}
      {loading && (
        <div
          className={`flex items-center justify-center gap-2 py-2 border-b text-xs ${
            isDark
              ? 'border-[#262626] bg-[#000000] text-[#A8A8A8]'
              : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#7B6F63]'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C85A32]" />
          <span>Menyegarkan Inbox...</span>
        </div>
      )}

      {/* Flush Notification List */}
      {filteredItems.length === 0 ? (
        <div
          className={`border-b p-10 text-center space-y-2 ${
            isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
          }`}
        >
          <Inbox className="w-10 h-10 mx-auto text-[#C85A32]/50" />
          <p className={`text-base font-bold ${isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}`}>
            Belum ada pemberitahuan
          </p>
          <p className={`text-sm max-w-md mx-auto ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
            {filter === 'activity'
              ? 'Komentar, balasan, dan apresiasi dari anggota lain akan muncul di sini.'
              : filter === 'personal_log'
              ? 'Riwayat unggahan dan penghapusan postingan Anda akan tercatat otomatis di sini.'
              : 'Aktivitas interaksi dan log aksi pribadi Anda akan tampil berurutan di sini.'}
          </p>
        </div>
      ) : (
        <div
          className={`divide-y border-b ${
            isDark
              ? 'divide-[#262626] border-[#262626]'
              : 'divide-[#D9CEBF] border-[#D9CEBF]'
          }`}
        >
          {filteredItems.map((item) => {
            const isSocial = item.category === 'activity';
            const actor = item.actorProfile;
            const actorUsername = actor?.username || 'anggota';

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
                className={`w-full text-left px-4 sm:px-5 py-3.5 sm:py-4 transition-colors cursor-pointer flex items-start gap-3 ${
                  item.isRead
                    ? isDark
                      ? 'bg-[#000000] hover:bg-[#121212]'
                      : 'bg-[#FAF7F2] hover:bg-[#F2ECE3]'
                    : isDark
                    ? 'bg-[#C85A32]/12 hover:bg-[#C85A32]/18'
                    : 'bg-[#C85A32]/8 hover:bg-[#C85A32]/12'
                }`}
              >
                {/* Avatar or Action Icon */}
                {isSocial && actor ? (
                  <div className="relative shrink-0">
                    <div
                      className={`w-9 h-9 rounded-[2px] overflow-hidden border bg-[#C85A32] text-white flex items-center justify-center font-bold text-xs ${
                        isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
                      }`}
                    >
                      {isSafeImageUrl(actor.avatarUrl) ? (
                        <img
                          src={actor.avatarUrl}
                          alt={`@${actorUsername}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        actorUsername.charAt(0).toUpperCase()
                      )}
                    </div>
                  </div>
                ) : (
                  renderItemBadgeIcon(item)
                )}

                {/* Content (@username only, DM Sans) */}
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
                        <span
                          className={`font-bold truncate max-w-[180px] ${
                            isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                          }`}
                        >
                          @{actorUsername}
                        </span>
                        <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]'}>
                          {renderActionPhrase(item)}
                        </span>
                      </>
                    ) : (
                      <span
                        className={`font-semibold ${
                          isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                        }`}
                      >
                        {renderActionPhrase(item)}
                      </span>
                    )}

                    {item.badgeLabel && (
                      <>
                        <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}>·</span>
                        <span className="text-xs font-semibold text-[#C85A32]">
                          {item.badgeLabel}
                        </span>
                      </>
                    )}

                    <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}>·</span>
                    <time
                      dateTime={item.createdAt}
                      className={`text-xs tabular-nums ${
                        isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
                      }`}
                    >
                      {formatRelativeTimeId(item.createdAt)}
                    </time>
                  </div>

                  {item.previewText && (
                    <p
                      className={`text-sm line-clamp-2 break-words ${
                        isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                      }`}
                    >
                      {item.previewText}
                    </p>
                  )}

                  {item.targetSnippet && (
                    <p
                      className={`text-xs truncate ${
                        isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'
                      }`}
                    >
                      Pada: “{item.targetSnippet}”
                    </p>
                  )}
                </div>

                {item.postId &&
                  item.kind !== 'log_post_deleted' &&
                  item.kind !== 'moderation_deleted' && (
                    <ChevronRight
                      className={`w-4 h-4 shrink-0 mt-1 ${
                        isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
                      }`}
                    />
                  )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

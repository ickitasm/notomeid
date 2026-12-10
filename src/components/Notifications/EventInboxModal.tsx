/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Inbox,
  Bell,
  BellRing,
  BellOff,
  Calendar,
  Clock,
  CheckCheck,
  Trash2,
  ChevronRight,
  Send,
} from 'lucide-react';
import { EventInboxItem } from '../../types';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';
import { BrowserNotificationPermission } from '../../hooks/useCalendarReminders';

interface EventInboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  inboxItems: EventInboxItem[];
  unreadCount: number;
  permission: BrowserNotificationPermission;
  onRequestPermission: () => Promise<BrowserNotificationPermission>;
  onSendTestNotification: () => Promise<{ ok: boolean; reason?: string }>;
  onSelectItem: (item: EventInboxItem) => void;
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
}

function formatEventDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateStr;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatTriggeredAt(isoStr: string): string {
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '';

  const now = new Date();
  const isToday =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();

  const timeText = dt.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (isToday) {
    return `Hari ini, ${timeText}`;
  }

  const dateText = dt.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
  });
  return `${dateText}, ${timeText}`;
}

export const EventInboxModal: React.FC<EventInboxModalProps> = ({
  isOpen,
  onClose,
  inboxItems,
  unreadCount,
  permission,
  onRequestPermission,
  onSendTestNotification,
  onSelectItem,
  onMarkAllAsRead,
  onClearAll,
}) => {
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  const handleRequestPermission = async () => {
    setTestFeedback(null);
    const result = await onRequestPermission();
    if (result === 'granted') {
      setTestFeedback('Notifikasi browser berhasil diaktifkan.');
    } else if (result === 'denied') {
      setTestFeedback('Izin ditolak. Aktifkan melalui pengaturan situs browser Anda.');
    }
  };

  const handleTest = async () => {
    setIsTesting(true);
    setTestFeedback(null);
    const res = await onSendTestNotification();
    setTestFeedback(res.ok ? 'Notifikasi tes berhasil dikirim.' : res.reason || 'Gagal mengirim tes.');
    setIsTesting(false);
  };

  return (
    <AdaptiveModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="md:max-w-xl"
      title="Kotak Masuk Acara"
      subtitle="Pengingat jadwal kalender & notifikasi browser"
      closeLabel="Tutup Kotak Masuk"
      icon={
        <div className="w-8 h-8 rounded-[2px] bg-[#C85A32]/15 text-[#C85A32] flex items-center justify-center">
          <Inbox className="w-4 h-4" />
        </div>
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-[#7B6F63] dark:text-[#9F9184]">
            Ketuk pesan untuk membuka Kalender
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-xs sm:text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Browser Notification Status Strip */}
        <div className="p-3.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              {permission === 'granted' ? (
                <BellRing className="w-4 h-4 text-[#5B7A58] shrink-0" />
              ) : permission === 'denied' || permission === 'unsupported' ? (
                <BellOff className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              ) : (
                <Bell className="w-4 h-4 text-[#C85A32] shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2]">
                  {permission === 'granted'
                    ? 'Notifikasi Browser Aktif'
                    : permission === 'denied'
                    ? 'Notifikasi Browser Diblokir'
                    : permission === 'unsupported'
                    ? 'Notifikasi Browser Tidak Didukung'
                    : 'Notifikasi Browser Belum Aktif'}
                </div>
                {permission === 'denied' && (
                  <p className="text-xs text-[#7B6F63] dark:text-[#9F9184]">
                    Buka ikon gembok / pengaturan situs di browser untuk mengizinkan pop-up.
                  </p>
                )}
              </div>
            </div>

            {permission === 'default' && (
              <button
                type="button"
                onClick={handleRequestPermission}
                className="min-h-[36px] px-3 py-1.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B34B25] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
              >
                Aktifkan Notifikasi Browser
              </button>
            )}

            {permission === 'granted' && (
              <button
                type="button"
                onClick={handleTest}
                disabled={isTesting}
                className="min-h-[36px] px-3 py-1.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:bg-[#EFE8DD] dark:hover:bg-[#25201C] text-xs font-semibold text-[#2B241E] dark:text-[#EFE9E2] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5 text-[#C85A32]" />
                <span>{isTesting ? 'Mengirim...' : 'Tes'}</span>
              </button>
            )}
          </div>

          {testFeedback && (
            <p className="text-xs text-[#7B6F63] dark:text-[#9F9184] pt-1 border-t border-[#EAE2D8] dark:border-[#2E2823]">
              {testFeedback}
            </p>
          )}
        </div>

        {/* Inbox Header Actions */}
        {inboxItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">
              {unreadCount > 0 ? `${unreadCount} pesan belum dibaca` : 'Semua pesan telah dibaca'}
            </span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllAsRead}
                  className="min-h-[34px] px-2.5 py-1 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] hover:bg-[#EFE8DD] dark:hover:bg-[#25201C] text-xs font-medium text-[#594E44] dark:text-[#C5B8AA] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-[#5B7A58]" />
                  <span>Tandai semua dibaca</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClearAll}
                className="min-h-[34px] px-2.5 py-1 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus semua</span>
              </button>
            </div>
          </div>
        )}

        {/* Chronological Reminder Messages */}
        {inboxItems.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <Inbox className="w-14 h-14 mx-auto text-[#C85A32]/65 mb-3.5" />
            <h4 className="text-lg font-bold text-[#2B241E] dark:text-[#EFE9E2]">
              Kotak Masuk Masih Kosong
            </h4>
            <p className="text-sm text-[#7B6F63] dark:text-[#9F9184] mt-1.5 max-w-sm mx-auto leading-relaxed">
              Pengingat acara kalender yang tiba waktunya akan tersimpan rapi di sini.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {inboxItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectItem(item)}
                className={`w-full text-left p-3.5 rounded-[2px] border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                  item.isRead
                    ? 'border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2]/60 dark:bg-[#14110F]/60 hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                    : 'border-[#C85A32]/45 bg-[#C85A32]/8 hover:bg-[#C85A32]/12'
                }`}
              >
                <div className="min-w-0 space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!item.isRead && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[#C85A32] text-white text-[11px] font-bold">
                        Baru
                      </span>
                    )}
                    <span className="text-xs font-medium text-[#C85A32]">
                      {item.reminderLabel}
                    </span>
                    <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] ml-auto">
                      {formatTriggeredAt(item.triggeredAt)}
                    </span>
                  </div>

                  <div className="font-bold text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2] leading-snug">
                    {item.eventTitle}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{formatEventDate(item.eventDate)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{item.eventTime}</span>
                    </span>
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-[#8F8275] shrink-0 mt-1" />
              </button>
            ))}
          </div>
        )}
      </div>
    </AdaptiveModalShell>
  );
};

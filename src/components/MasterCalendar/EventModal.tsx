/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Calendar as CalendarIcon, Bell } from 'lucide-react';
import { CalendarEvent, EventCategory } from '../../types';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';

interface EventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (event: Omit<CalendarEvent, 'id'>) => void;
  initialDate?: string;
  initialEvent?: CalendarEvent | null;
}

const REMINDER_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Tanpa pengingat' },
  { value: '0', label: 'Saat acara dimulai' },
  { value: '15', label: '15 menit sebelum acara' },
  { value: '60', label: '1 jam sebelum acara' },
  { value: '1440', label: '1 hari sebelum acara' },
];

export const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialDate,
  initialEvent,
}) => {
  const [title, setTitle] = useState(initialEvent?.title || '');
  const [date, setDate] = useState(initialEvent?.date || initialDate || new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(initialEvent?.time || '19:00');
  const [category, setCategory] = useState<EventCategory>(initialEvent?.category || 'personal');
  const [description, setDescription] = useState(initialEvent?.description || '');
  const [reminderMinutes, setReminderMinutes] = useState<number | null>(() => {
    if (initialEvent) {
      return initialEvent.reminderMinutes ?? null;
    }
    return 15;
  });

  // Synchronize state when initialEvent, initialDate, or isOpen changes
  useEffect(() => {
    if (initialEvent) {
      setTitle(initialEvent.title || '');
      setDate(initialEvent.date || initialDate || new Date().toISOString().slice(0, 10));
      setTime(initialEvent.time || '');
      setCategory(initialEvent.category || 'personal');
      setDescription(initialEvent.description || '');
      setReminderMinutes(initialEvent.reminderMinutes ?? null);
    } else {
      setTitle('');
      setDate(initialDate || new Date().toISOString().slice(0, 10));
      setTime('19:00');
      setCategory('personal');
      setDescription('');
      setReminderMinutes(15);
    }
  }, [initialEvent, initialDate, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    onSave({
      title: title.trim(),
      date,
      time: time || undefined,
      category,
      description: description.trim() || undefined,
      reminderMinutes,
    });
    onClose();
  };

  return (
    <AdaptiveModalShell
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      maxWidthClass="md:max-w-2xl"
      title={initialEvent ? 'Edit Acara Kalender' : 'Tambah Acara Kalender'}
      subtitle="Jadwalkan pengingat pribadi, sesi menonton, atau jadwal hewan."
      icon={
        <div className="w-8 h-8 rounded-[2px] bg-[#C4933F]/15 text-[#C4933F] flex items-center justify-center">
          <CalendarIcon className="w-4 h-4" />
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm font-medium hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C4933F] text-white text-xs sm:text-sm font-semibold hover:bg-[#AE7F30] active:scale-95 transition-all cursor-pointer"
          >
            {initialEvent ? 'Simpan Perubahan' : 'Tambah Acara'}
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-sm">
        <div>
          <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Judul Acara <span className="text-[#C85A32]">*</span>
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-sm focus:outline-hidden focus:border-[#C4933F]"
          />
        </div>

        <div>
          <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Kategori
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {[
              { id: 'personal', label: 'Personal & Kebiasaan', color: '#C4933F' },
              { id: 'media', label: 'Film & Serial', color: '#C85A32' },
              { id: 'pet', label: 'Kesehatan Hewan', color: '#A86438' },
              { id: 'nutrition', label: 'Nutrisi & Timbang Badan', color: '#5B7A58' },
            ].map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id as EventCategory)}
                className={`min-h-[44px] py-2 px-3 rounded-[2px] border text-xs sm:text-sm font-medium text-left transition-colors cursor-pointer flex items-center ${
                  category === c.id
                    ? 'border-[#C4933F] bg-[#C4933F]/10 text-[#C4933F] font-semibold'
                    : 'border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                }`}
              >
                <span
                  className="inline-block w-2.5 h-2.5 rounded-none mr-2 shrink-0"
                  style={{ backgroundColor: c.color }}
                />
                <span>{c.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Tanggal
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] font-mono text-sm focus:outline-hidden focus:border-[#C4933F]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Waktu
            </label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] font-mono text-sm focus:outline-hidden focus:border-[#C4933F]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="calendar-event-reminder"
            className="flex items-center gap-1.5 font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]"
          >
            <Bell className="w-3.5 h-3.5 text-[#C4933F]" />
            <span>Pengingat Notifikasi</span>
          </label>
          <select
            id="calendar-event-reminder"
            value={reminderMinutes === null ? '' : String(reminderMinutes)}
            onChange={(e) => {
              const val = e.target.value;
              setReminderMinutes(val === '' ? null : Number(val));
            }}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-sm focus:outline-hidden focus:border-[#C4933F] cursor-pointer"
          >
            {REMINDER_OPTIONS.map((opt) => (
              <option key={opt.value || 'none'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {!time && reminderMinutes !== null && (
            <p className="mt-1.5 text-xs text-[#7B6F63] dark:text-[#9F9184]">
              Karena waktu acara kosong, pengingat akan dihitung berdasarkan pukul 08:00 waktu lokal.
            </p>
          )}
        </div>

        <div>
          <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Catatan / Deskripsi (opsional)
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-sm focus:outline-hidden focus:border-[#C4933F]"
          />
        </div>
      </div>
    </AdaptiveModalShell>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  CalendarPlus,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  Bell,
  Trash2,
  Edit2,
} from 'lucide-react';
import {
  CalendarEvent,
  MediaItem,
  DailyNutritionLog,
  PetMedicalRecord,
  PetProfile,
  EventCategory,
} from '../../types';
import { EventModal } from './EventModal';
import { ConfirmDeleteModal } from '../Common/ConfirmDeleteModal';
import { FloatingActionCluster } from '../Common/FloatingActionCluster';
import { KpiSummaryDialog } from '../Common/KpiSummaryDialog';
import { translations, Language } from '../../lib/translations';

interface MasterCalendarViewProps {
  customEvents: CalendarEvent[];
  mediaItems: MediaItem[];
  nutritionLogs: DailyNutritionLog[];
  medicalRecords: PetMedicalRecord[];
  pets: PetProfile[];
  onAddEvent: (event: Omit<CalendarEvent, 'id'>) => void;
  onUpdateEvent?: (id: string, updates: Partial<CalendarEvent>) => void;
  onDeleteEvent: (id: string) => void;
  language?: Language;
}

export const MasterCalendarView: React.FC<MasterCalendarViewProps> = ({
  customEvents,
  mediaItems,
  nutritionLogs,
  medicalRecords,
  pets,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  language = 'id',
}) => {
  const t = translations[language].calendar;
  const [selectedCategory, setSelectedCategory] = useState<EventCategory | 'all'>('all');
  const [viewMode, setViewMode] = useState<'month' | 'agenda'>('month');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [eventToDelete, setEventToDelete] = useState<CalendarEvent | null>(null);
  const [isKpiOpen, setIsKpiOpen] = useState(false);

  const handleOpenAddEvent = () => {
    setEditingEvent(null);
    setIsModalOpen(true);
  };

  const handleEditEvent = (event: CalendarEvent) => {
    setEditingEvent(event);
    setIsModalOpen(true);
  };

  const handleSaveEvent = (data: Omit<CalendarEvent, 'id'>) => {
    if (editingEvent) {
      if (onUpdateEvent) {
        onUpdateEvent(editingEvent.id, data);
      }
    } else {
      onAddEvent(data);
    }
    setEditingEvent(null);
    setIsModalOpen(false);
  };

  // Month navigation state
  const [currentYear, setCurrentYear] = useState(() => {
    return parseInt(selectedDate.split('-')[0], 10) || 2026;
  });
  const [currentMonth, setCurrentMonth] = useState(() => {
    return parseInt(selectedDate.split('-')[1], 10) - 1 || 10;
  });

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];

  // Synthesize all events into a unified list
  const allEvents = useMemo(() => {
    const list: CalendarEvent[] = [...customEvents];

    // Media events
    mediaItems.forEach((m) => {
      if (m.scheduledWatchDate) {
        list.push({
          id: `media-watch-${m.id}`,
          title: `Tonton: ${m.title}`,
          date: m.scheduledWatchDate,
          category: 'media',
          description: m.type === 'series' && m.seriesDetails
            ? `Musim ${m.seriesDetails.currentSeason} Episode ${m.seriesDetails.currentEpisode}`
            : 'Sesi menonton film',
          relatedId: m.id,
        });
      }
      if (m.releaseDate && m.releaseDate !== m.scheduledWatchDate) {
        list.push({
          id: `media-rel-${m.id}`,
          title: `Rilis: ${m.title}`,
          date: m.releaseDate,
          category: 'media',
          description: `Tanggal rilis untuk ${m.title}`,
          relatedId: m.id,
        });
      }
    });

    // Nutrition events (weigh-ins and high-intake milestones)
    nutritionLogs.forEach((log) => {
      if (log.weightKg) {
        list.push({
          id: `nutr-wt-${log.date}`,
          title: `Timbang Badan: ${log.weightKg.toFixed(1)} kg`,
          date: log.date,
          category: 'nutrition',
          description: `${log.caloriesConsumed} kcal terkonsumsi · ${log.sugarGrams}g gula`,
        });
      }
    });

    // Pet health events
    medicalRecords.forEach((r) => {
      const pet = pets.find((p) => p.id === r.petId);
      const petName = pet ? pet.name : 'Hewan';

      if (r.nextDueDate) {
        list.push({
          id: `pet-due-${r.id}`,
          title: `${petName}: ${r.title} (Jadwal Booster)`,
          date: r.nextDueDate,
          category: 'pet',
          description: r.clinicName ? `Di ${r.clinicName}` : undefined,
          relatedId: r.id,
        });
      }
      if (!r.completed && r.date) {
        list.push({
          id: `pet-appt-${r.id}`,
          title: `${petName}: ${r.title} (Kunjungan Dokter)`,
          date: r.date,
          category: 'pet',
          description: r.clinicName ? `Di ${r.clinicName}` : undefined,
          relatedId: r.id,
        });
      }
    });

    // Sort by date then time
    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [customEvents, mediaItems, nutritionLogs, medicalRecords, pets]);

  // Filtered events
  const filteredEvents = useMemo(() => {
    if (selectedCategory === 'all') return allEvents;
    return allEvents.filter((e) => e.category === selectedCategory);
  }, [allEvents, selectedCategory]);

  // Group events by date for month grid
  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    filteredEvents.forEach((e) => {
      if (!map[e.date]) map[e.date] = [];
      map[e.date].push(e);
    });
    return map;
  }, [filteredEvents]);

  // Selected date events
  const selectedDateEvents = useMemo(() => {
    return allEvents.filter((e) => e.date === selectedDate);
  }, [allEvents, selectedDate]);

  // Month navigation
  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  // Days calculation
  const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

  const days: { day: number; dateStr: string; isCurrentMonth: boolean }[] = [];

  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const d = daysInPrevMonth - i;
    const m = currentMonth === 0 ? 12 : currentMonth;
    const y = currentMonth === 0 ? currentYear - 1 : currentYear;
    days.push({
      day: d,
      dateStr: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      isCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const m = currentMonth + 1;
    days.push({
      day: d,
      dateStr: `${currentYear}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      isCurrentMonth: true,
    });
  }

  const remainingCells = (7 - (days.length % 7)) % 7;
  for (let d = 1; d <= remainingCells; d++) {
    const m = currentMonth === 11 ? 1 : currentMonth + 2;
    const y = currentMonth === 11 ? currentYear + 1 : currentYear;
    days.push({
      day: d,
      dateStr: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      isCurrentMonth: false,
    });
  }

  const categoryColor = (cat: EventCategory) => {
    switch (cat) {
      case 'media':
        return { dot: '#C85A32', text: 'text-[#C85A32]', bg: 'bg-[#C85A32]/10', label: 'Film & Serial' };
      case 'nutrition':
        return { dot: '#5B7A58', text: 'text-[#5B7A58]', bg: 'bg-[#5B7A58]/10', label: 'Nutrisi' };
      case 'pet':
        return { dot: '#A86438', text: 'text-[#A86438]', bg: 'bg-[#A86438]/10', label: 'Hewan' };
      default:
        return { dot: '#C4933F', text: 'text-[#C4933F]', bg: 'bg-[#C4933F]/10', label: 'Personal' };
    }
  };

  const calendarStats = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const upcoming = allEvents.filter((e) => e.date >= todayStr).length;
    const byCategory = {
      media: allEvents.filter((e) => e.category === 'media').length,
      nutrition: allEvents.filter((e) => e.category === 'nutrition').length,
      pet: allEvents.filter((e) => e.category === 'pet').length,
      personal: allEvents.filter((e) => e.category === 'personal').length,
    };
    return {
      total: allEvents.length,
      upcoming,
      selectedCount: selectedDateEvents.length,
      byCategory,
    };
  }, [allEvents, selectedDateEvents]);

  return (
    <div className="space-y-6 pb-36 md:pb-24">
      {isModalOpen ? (
        <EventModal
          key={editingEvent ? editingEvent.id : `new-evt-${selectedDate}`}
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingEvent(null);
          }}
          onSave={handleSaveEvent}
          initialDate={selectedDate}
          initialEvent={editingEvent}
        />
      ) : (
        <>
          {/* Control Toolbar */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5 p-3 sm:p-3.5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs">
            {/* Category Filters */}
            <div className="flex flex-wrap items-center gap-1.5 text-sm min-w-0">
              {[
                { id: 'all', label: t.allEvents },
                { id: 'media', label: t.mediaCategory, color: '#C85A32' },
                { id: 'nutrition', label: t.nutritionCategory, color: '#5B7A58' },
                { id: 'pet', label: t.petCategory, color: '#A86438' },
                { id: 'personal', label: t.personalCategory, color: '#C4933F' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id as EventCategory | 'all')}
                  className={`min-h-[44px] h-11 px-3.5 py-2 rounded-[2px] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center ${
                    selectedCategory === cat.id
                      ? 'bg-[#EFE8DD] dark:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] font-semibold shadow-xs'
                      : 'text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C]'
                  }`}
                >
                  {cat.color && (
                    <span
                      className="inline-block w-2.5 h-2.5 rounded-none mr-2 shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                  )}
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>

            {/* View mode toggle */}
            <div className="grid grid-cols-2 md:inline-flex items-center gap-1.5 p-1 bg-[#F4ECE3] dark:bg-[#25201C] rounded-[2px] w-full lg:w-auto shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`min-h-[42px] px-4 py-2 text-sm font-medium rounded-[2px] transition-colors whitespace-nowrap text-center cursor-pointer ${
                  viewMode === 'month'
                    ? 'bg-white dark:bg-[#161311] text-[#2B241E] dark:text-[#EFE9E2] shadow-xs font-semibold'
                    : 'text-[#6F645A] dark:text-[#A89C90]'
                }`}
              >
                {t.monthGrid}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('agenda')}
                className={`min-h-[42px] px-4 py-2 text-sm font-medium rounded-[2px] transition-colors whitespace-nowrap text-center cursor-pointer ${
                  viewMode === 'agenda'
                    ? 'bg-white dark:bg-[#161311] text-[#2B241E] dark:text-[#EFE9E2] shadow-xs font-semibold'
                    : 'text-[#6F645A] dark:text-[#A89C90]'
                }`}
              >
                {t.agendaTimeline}
              </button>
            </div>
          </div>

          {/* Main Content Area */}
          {viewMode === 'month' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-start">
              {/* Left Panel: Month Calendar Grid */}
              <div className="lg:col-span-7 xl:col-span-8 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-4 sm:p-6 shadow-xs min-w-0">
                {/* Month Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4 sm:mb-5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CalendarIcon className="w-5 h-5 text-[#C4933F] shrink-0" />
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
                      {monthNames[currentMonth]} {currentYear}
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const today = new Date();
                        setCurrentYear(today.getFullYear());
                        setCurrentMonth(today.getMonth());
                        setSelectedDate(today.toISOString().slice(0, 10));
                      }}
                      className="min-h-[40px] px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {t.currentMonth}
                    </button>
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      aria-label="Bulan sebelumnya"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[2px] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] text-[#6F645A] dark:text-[#A89C90] cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextMonth}
                      aria-label="Bulan berikutnya"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[2px] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] text-[#6F645A] dark:text-[#A89C90] cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>

            {/* Days of Week header */}
            <div className="grid grid-cols-7 text-center mb-2.5 font-mono text-xs text-[#8F8275] font-semibold">
              {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
                <div key={d} className="py-1">
                  <span className="hidden sm:inline">{d}</span>
                  <span className="sm:hidden">{d.slice(0, 2)}</span>
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {days.map((item) => {
                const dayEvents = eventsByDate[item.dateStr] || [];
                const isSelected = item.dateStr === selectedDate;
                const isToday = item.dateStr === new Date().toISOString().slice(0, 10);

                return (
                  <button
                    type="button"
                    key={item.dateStr}
                    onClick={() => setSelectedDate(item.dateStr)}
                    className={`min-h-[62px] sm:min-h-[96px] lg:min-h-[108px] p-1.5 sm:p-2.5 rounded-[2px] border transition-all cursor-pointer flex flex-col justify-between text-left ${
                      isSelected
                        ? 'border-[#C4933F] bg-[#FAF3E8] dark:bg-[#2A2318] shadow-xs ring-1 ring-[#C4933F]/30'
                        : item.isCurrentMonth
                        ? 'border-[#EAE2D8] dark:border-[#2D2621] bg-white/60 dark:bg-[#161311]/60 hover:border-[#C4933F]/40'
                        : 'border-transparent bg-transparent opacity-40 hover:opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs sm:text-sm font-mono tabular-nums ${
                          isToday
                            ? 'w-5 h-5 sm:w-6 sm:h-6 rounded-[2px] bg-[#C4933F] text-white flex items-center justify-center font-bold'
                            : 'font-medium text-[#2B241E] dark:text-[#EFE9E2]'
                        }`}
                      >
                        {item.day}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="text-xs font-mono tabular-nums font-semibold text-[#7B6F63]">
                          {dayEvents.length}
                        </span>
                      )}
                    </div>

                    {/* Mobile compact category dots */}
                    {dayEvents.length > 0 && (
                      <div className="flex sm:hidden flex-wrap gap-1 mt-1">
                        {dayEvents.slice(0, 3).map((ev) => {
                          const style = categoryColor(ev.category);
                          return (
                            <span
                              key={ev.id}
                              className="w-1.5 h-1.5 rounded-none"
                              style={{ backgroundColor: style.dot }}
                            />
                          );
                        })}
                      </div>
                    )}

                    {/* Tablet/Desktop event title strips */}
                    <div className="hidden sm:block space-y-1 mt-1.5 overflow-hidden w-full">
                      {dayEvents.slice(0, 2).map((ev) => {
                        const style = categoryColor(ev.category);
                        return (
                          <div
                            key={ev.id}
                            className="text-xs truncate px-1.5 py-0.5 rounded-[2px] leading-tight font-medium"
                            style={{ backgroundColor: `${style.dot}20`, color: style.dot }}
                            title={ev.title}
                          >
                            {ev.title}
                          </div>
                        );
                      })}
                      {dayEvents.length > 2 && (
                        <div className="text-xs text-[#8F8275] font-mono">
                          +{dayEvents.length - 2}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Selected Date Event Details & Legend (Sticky on Desktop) */}
          <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6 space-y-5 min-w-0">
            <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-[#EAE2D8] dark:border-[#2E2823]">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                    {t.eventsOn} {selectedDate}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#7B6F63] font-mono tabular-nums mt-0.5">
                    {selectedDateEvents.length} {t.scheduledItems}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenAddEvent}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[2px] bg-[#C4933F]/10 hover:bg-[#C4933F]/20 text-[#C4933F] transition-colors cursor-pointer shrink-0"
                  title={t.addEventBtn}
                  aria-label={t.addEventBtn}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {selectedDateEvents.length === 0 ? (
                <div className="py-10 px-3 text-center">
                  <CalendarIcon className="w-14 h-14 mx-auto text-[#C4933F] mb-3.5" />
                  <h4 className="text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                    Jadwal Kosong
                  </h4>
                  <p className="text-sm md:text-base text-[#7B6F63] dark:text-[#9F9184] mt-1.5 leading-relaxed">
                    {t.noEventsDay}
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenAddEvent}
                    className="mt-5 h-11 px-6 rounded-[2px] bg-[#C4933F] hover:bg-[#AE7F30] text-white text-sm md:text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t.addEventBtn}</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#EAE2D8] dark:divide-[#2E2823] mt-2">
                  {selectedDateEvents.map((ev) => {
                    const style = categoryColor(ev.category);
                    const isCustom = ev.id.startsWith('evt-');

                    return (
                      <div key={ev.id} className="py-3.5 text-sm space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-xs font-mono uppercase tracking-wider font-semibold"
                            style={{ color: style.dot }}
                          >
                            {style.label}
                          </span>
                          {isCustom && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleEditEvent(ev)}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[2px] text-[#8F8275] hover:text-[#C4933F] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] cursor-pointer transition-colors"
                                title="Edit acara"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEventToDelete(ev)}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[2px] text-[#8F8275] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer transition-colors"
                                title="Hapus acara"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="font-semibold text-[#2B241E] dark:text-[#EFE9E2] leading-snug">
                          {ev.title}
                        </div>

                        {ev.description && (
                          <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
                            {ev.description}
                          </p>
                        )}

                        {(ev.time || ev.reminderMinutes != null) && (
                          <div className="flex flex-wrap items-center gap-3 text-xs text-[#8F8275] font-mono tabular-nums">
                            {ev.time && (
                              <span className="inline-flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5" />
                                <span>{ev.time}</span>
                              </span>
                            )}
                            {ev.reminderMinutes != null && (
                              <span className="inline-flex items-center gap-1 text-[#C4933F]">
                                <Bell className="w-3.5 h-3.5" />
                                <span>
                                  {ev.reminderMinutes === 0
                                    ? 'Saat mulai'
                                    : ev.reminderMinutes === 60
                                    ? '1 jam sblm'
                                    : ev.reminderMinutes === 1440
                                    ? '1 hari sblm'
                                    : `${ev.reminderMinutes} mnt sblm`}
                                </span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quick Color Legend Card */}
            <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-4 sm:p-5 text-xs sm:text-sm space-y-2.5 shadow-xs">
              <div className="font-bold text-sm text-[#2B241E] dark:text-[#EFE9E2] mb-1">
                {t.categoryLegend}
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-none bg-[#C85A32] shrink-0" />
                <span className="text-[#6F645A] dark:text-[#A89C90]">{t.cinemaLegend}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-none bg-[#5B7A58] shrink-0" />
                <span className="text-[#6F645A] dark:text-[#A89C90]">{t.nutritionLegend}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-none bg-[#A86438] shrink-0" />
                <span className="text-[#6F645A] dark:text-[#A89C90]">{t.petLegend}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-none bg-[#C4933F] shrink-0" />
                <span className="text-[#6F645A] dark:text-[#A89C90]">{t.personalLegend}</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Agenda View */
        <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-5 sm:p-6 max-w-4xl mx-auto space-y-4 shadow-xs">
          <h2 className="text-lg sm:text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
            {t.upcomingAgenda}
          </h2>

          {filteredEvents.length === 0 ? (
            <div className="py-14 sm:py-16 px-4 text-center">
              <CalendarIcon className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#C4933F] mb-4" />
              <h3 className="text-xl md:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                Belum Ada Agenda Terjadwal
              </h3>
              <p className="text-sm md:text-base text-[#7B6F63] dark:text-[#9F9184] mt-2 max-w-md mx-auto leading-relaxed">
                {t.noEventsDay}
              </p>
              <button
                type="button"
                onClick={handleOpenAddEvent}
                className="mt-6 h-11 px-6 rounded-[2px] bg-[#C4933F] hover:bg-[#AE7F30] text-white text-sm md:text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addEventBtn}</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#EAE2D8] dark:divide-[#2E2823]">
              {filteredEvents.map((ev) => {
                const style = categoryColor(ev.category);
                const isCustom = ev.id.startsWith('evt-');

                return (
                  <div key={ev.id} className="py-4 flex items-start justify-between gap-4 text-sm">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="text-xs font-mono uppercase tracking-wider font-semibold"
                          style={{ color: style.dot }}
                        >
                          {style.label}
                        </span>
                        <span className="text-xs text-[#8F8275]">·</span>
                        <span className="font-mono tabular-nums text-xs text-[#7B6F63] font-semibold">
                          {ev.date}
                        </span>
                        {ev.time && (
                          <span className="font-mono text-xs text-[#8F8275]">{ev.time}</span>
                        )}
                        {ev.reminderMinutes != null && (
                          <span className="inline-flex items-center gap-1 font-mono text-xs text-[#C4933F]">
                            <Bell className="w-3 h-3" />
                            <span>
                              {ev.reminderMinutes === 0
                                ? 'Saat mulai'
                                : ev.reminderMinutes === 60
                                ? '1 jam sblm'
                                : ev.reminderMinutes === 1440
                                ? '1 hari sblm'
                                : `${ev.reminderMinutes} mnt sblm`}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="text-base font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                        {ev.title}
                      </div>

                      {ev.description && (
                        <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184]">
                          {ev.description}
                        </p>
                      )}
                    </div>

                    {isCustom && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditEvent(ev)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[2px] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] text-[#8F8275] hover:text-[#C4933F] transition-colors cursor-pointer"
                          title="Edit acara kustom"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEventToDelete(ev)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[2px] hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[#8F8275] hover:text-rose-600 transition-colors cursor-pointer"
                          title="Hapus acara kustom"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

          {/* Bottom-Right Dual FAB Stack */}
          <FloatingActionCluster
            primaryLabel={t.addEventBtn}
            primaryIcon={<CalendarPlus className="w-6 h-6" />}
            onPrimaryClick={handleOpenAddEvent}
            primaryAccentClass="bg-[#C4933F] hover:bg-[#AE7F30]"
            kpiLabel={t.kpiBtnLabel}
            onKpiClick={() => setIsKpiOpen(true)}
          />
        </>
      )}

      {/* Delete Calendar Event Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(eventToDelete)}
        onClose={() => setEventToDelete(null)}
        onConfirm={() => {
          if (eventToDelete) {
            onDeleteEvent(eventToDelete.id);
            setEventToDelete(null);
          }
        }}
        title="Hapus Agenda Kalender?"
        itemName={eventToDelete?.title}
        description="Agenda pribadi ini akan dihapus dari jadwal kalender Anda."
        confirmText="Hapus Agenda"
        cancelText="Batal"
      />

      {/* Minimalist KPI Summary Dialog */}
      <KpiSummaryDialog
        isOpen={isKpiOpen}
        onClose={() => setIsKpiOpen(false)}
        title={t.kpiTitle}
        subtitle={`${monthNames[currentMonth]} ${currentYear}`}
        icon={<BarChart3 className="w-4.5 h-4.5 text-[#C4933F]" />}
        closeLabel="Tutup"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3.5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
              <div className="text-xs font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                {t.kpiTotalEvents}
              </div>
              <div className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                {calendarStats.total}
              </div>
            </div>
            <div className="p-3.5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
              <div className="text-xs font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                {t.kpiUpcomingEvents}
              </div>
              <div className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#C4933F]">
                {calendarStats.upcoming}
              </div>
            </div>
            <div className="p-3.5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
              <div className="text-xs font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                {t.kpiSelectedDateEvents}
              </div>
              <div className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#5B7A58]">
                {calendarStats.selectedCount}
              </div>
            </div>
          </div>

          <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19] p-4 space-y-2.5 text-sm">
            {[
              { label: t.mediaCategory, count: calendarStats.byCategory.media, color: '#C85A32' },
              { label: t.nutritionCategory, count: calendarStats.byCategory.nutrition, color: '#5B7A58' },
              { label: t.petCategory, count: calendarStats.byCategory.pet, color: '#A86438' },
              { label: t.personalCategory, count: calendarStats.byCategory.personal, color: '#C4933F' },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 text-[#594E44] dark:text-[#C5B8AA]">
                  <span
                    className="w-2.5 h-2.5 rounded-none shrink-0"
                    style={{ backgroundColor: row.color }}
                  />
                  <span>{row.label}</span>
                </div>
                <span className="font-mono font-bold tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                  {row.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </KpiSummaryDialog>
    </div>
  );
};

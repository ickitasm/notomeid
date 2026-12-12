/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Utensils,
  Plus,
  Flame,
  Candy,
  Scale,
  Droplets,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Edit2,
  BarChart3,
} from 'lucide-react';
import { DailyNutritionLog, MealItem, MealType } from '../../types';
import { MiniCalendar, CalendarHighlight } from '../MiniCalendar';
import { MealModal } from './MealModal';
import { NutritionCharts } from './NutritionCharts';
import { ConfirmDeleteModal } from '../Common/ConfirmDeleteModal';
import { FloatingActionCluster } from '../Common/FloatingActionCluster';
import { KpiSummaryDialog } from '../Common/KpiSummaryDialog';
import { translations, Language } from '../../lib/translations';

interface NutritionViewProps {
  logs: DailyNutritionLog[];
  getLogForDate: (date: string) => DailyNutritionLog;
  onAddMeal: (date: string, meal: Omit<MealItem, 'id'>) => void;
  onUpdateMeal?: (date: string, mealId: string, updates: Partial<MealItem>) => void;
  onDeleteMeal: (date: string, mealId: string) => void;
  onUpdateWeight: (date: string, weightKg: number) => void;
  onUpdateWater: (date: string, deltaMl: number) => void;
  calorieGoal: number;
  sugarLimit: number;
  language?: Language;
}

export const NutritionView: React.FC<NutritionViewProps> = ({
  logs,
  getLogForDate,
  onAddMeal,
  onUpdateMeal,
  onDeleteMeal,
  onUpdateWeight,
  onUpdateWater,
  calorieGoal,
  sugarLimit,
  language = 'id',
}) => {
  const t = translations[language].nutrition;
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [activeNutritionTab, setActiveNutritionTab] = useState<'daily' | 'trends'>('daily');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalDefaultMealType, setModalDefaultMealType] = useState<MealType>('breakfast');
  const [editingMeal, setEditingMeal] = useState<{ date: string; meal: MealItem } | null>(null);
  const [weightInputValue, setWeightInputValue] = useState('');
  const [mealToDelete, setMealToDelete] = useState<{ date: string; meal: MealItem } | null>(null);
  const [isKpiOpen, setIsKpiOpen] = useState(false);

  // Active day's data
  const currentLog = useMemo(() => getLogForDate(selectedDate), [getLogForDate, selectedDate]);

  // Handle date stepping
  const stepDate = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const isToday = selectedDate === new Date().toISOString().slice(0, 10);

  // Group meals
  const mealGroups: { type: MealType; label: string; icon: string }[] = [
    { type: 'breakfast', label: 'Sarapan', icon: '🌅' },
    { type: 'lunch', label: 'Makan Siang', icon: '☀️' },
    { type: 'dinner', label: 'Makan Malam', icon: '🌙' },
    { type: 'snack', label: 'Camilan & Minuman', icon: '🍎' },
  ];

  // Calendar highlights
  const calendarHighlights = useMemo(() => {
    const map: Record<string, CalendarHighlight> = {};
    logs.forEach((log) => {
      if (log.caloriesConsumed > 0) {
        if (log.caloriesConsumed <= log.calorieGoal) {
          map[log.date] = { color: '#5B7A58', label: `${log.caloriesConsumed} kcal (Sesuai Target)` };
        } else {
          map[log.date] = { color: '#D9822B', label: `${log.caloriesConsumed} kcal (Melebihi Target)` };
        }
      }
    });
    return map;
  }, [logs]);

  // Sugar intake status calculation
  const sugarPercent = Math.round((currentLog.sugarGrams / (currentLog.sugarLimitGrams || sugarLimit)) * 100);
  const isSugarSpike = currentLog.sugarGrams > (currentLog.sugarLimitGrams || sugarLimit);

  // Calorie calculations
  const caloriePercent = Math.round((currentLog.caloriesConsumed / (currentLog.calorieGoal || calorieGoal)) * 100);
  const remainingCalories = (currentLog.calorieGoal || calorieGoal) - currentLog.caloriesConsumed;

  const handleOpenAddMeal = (type: MealType) => {
    setEditingMeal(null);
    setModalDefaultMealType(type);
    setIsModalOpen(true);
  };

  const handleEditMeal = (meal: MealItem) => {
    setEditingMeal({ date: selectedDate, meal });
    setModalDefaultMealType(meal.mealType);
    setIsModalOpen(true);
  };

  const handleSaveMeal = (mealData: Omit<MealItem, 'id'>) => {
    if (editingMeal) {
      if (onUpdateMeal) {
        onUpdateMeal(editingMeal.date, editingMeal.meal.id, mealData);
      }
    } else {
      onAddMeal(selectedDate, mealData);
    }
    setEditingMeal(null);
    setIsModalOpen(false);
  };

  const handleSaveWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(weightInputValue);
    if (!isNaN(parsed) && parsed > 20 && parsed < 300) {
      onUpdateWeight(selectedDate, parsed);
      setWeightInputValue('');
    }
  };

  return (
    <div className="space-y-6 pb-36 md:pb-24">
      {isModalOpen ? (
        <MealModal
          key={editingMeal ? editingMeal.meal.id : `new-meal-${modalDefaultMealType}`}
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingMeal(null);
          }}
          onSave={handleSaveMeal}
          defaultMealType={modalDefaultMealType}
          initialMeal={editingMeal ? editingMeal.meal : null}
        />
      ) : (
        <>
          {/* Top Navigation Bar: Two Top Tabs + Date Selector */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
            {/* Top Nutrition Tabs: Catatan Harian | Ringkasan & Tren */}
            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1.5 p-1 bg-[#EAE2D7] dark:bg-[#25201C] rounded-[2px] border border-[#E0D7CB] dark:border-[#352F2B]">
              <button
                type="button"
                onClick={() => setActiveNutritionTab('daily')}
                className={`min-h-[44px] px-4 py-2 rounded-[2px] text-sm font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer touch-manipulation ${
                  activeNutritionTab === 'daily'
                    ? 'bg-[#FFFDF9] dark:bg-[#161311] text-[#2B241E] dark:text-[#EFE9E2] shadow-xs'
                    : 'text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
                }`}
              >
                <Utensils className="w-4 h-4 text-[#5B7A58] shrink-0" />
                <span>Catatan Harian</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveNutritionTab('trends')}
                className={`min-h-[44px] px-4 py-2 rounded-[2px] text-sm font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer touch-manipulation ${
                  activeNutritionTab === 'trends'
                    ? 'bg-[#FFFDF9] dark:bg-[#161311] text-[#2B241E] dark:text-[#EFE9E2] shadow-xs'
                    : 'text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-[#5B7A58] shrink-0" />
                <span>Ringkasan & Tren</span>
              </button>
            </div>

            {/* Date Selector */}
            <div className="w-full md:w-auto flex items-center justify-between md:justify-start gap-2 bg-[#FFFDF9] dark:bg-[#1C1815] p-1.5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] shadow-xs">
              <button
                type="button"
                onClick={() => stepDate(-1)}
                aria-label="Hari sebelumnya"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[2px] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] text-[#6F645A] dark:text-[#A89C90] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 px-3 font-mono text-sm sm:text-base font-semibold tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                <CalendarIcon className="w-4.5 h-4.5 text-[#5B7A58] shrink-0" />
                <span>{selectedDate}</span>
                {isToday && (
                  <span className="text-xs px-2 py-0.5 rounded-[2px] bg-[#5B7A58]/15 text-[#5B7A58] uppercase font-sans font-semibold">
                    {t.today}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => stepDate(1)}
                aria-label="Hari berikutnya"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[2px] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] text-[#6F645A] dark:text-[#A89C90] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              {!isToday && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(new Date().toISOString().slice(0, 10))}
                  className="ml-1 min-h-[44px] px-3 py-2 rounded-[2px] text-xs sm:text-sm font-semibold border border-[#E0D7CB] dark:border-[#38312B] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t.jumpToday}
                </button>
              )}
            </div>
          </div>

          {activeNutritionTab === 'daily' ? (
            <div className="space-y-8">
              {/* Top Section: Daftar Catatan Makanan */}
              <section className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E4DCDB] dark:border-[#352F2B]">
                  <h3 className="text-xl sm:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                    {t.foodLogTitle} ({selectedDate})
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleOpenAddMeal('breakfast')}
                    className="min-h-[44px] px-4 py-2 rounded-[2px] bg-[#5B7A58] hover:bg-[#4D674A] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t.logMealBtn}</span>
                  </button>
                </div>

                {currentLog.meals.length === 0 ? (
                  <div className="py-14 sm:py-16 px-6 text-center rounded-[2px] border border-dashed border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815]">
                    <Utensils className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#5B7A58] mb-4" />
                    <h4 className="text-xl md:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                      {t.noFoodLogged}
                    </h4>
                    <p className="text-sm md:text-base text-[#7B6F63] dark:text-[#9F9184] mt-2 max-w-md mx-auto leading-relaxed">
                      {t.noFoodDesc}
                    </p>
                    <div className="mt-6 flex flex-col items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleOpenAddMeal('breakfast')}
                        className="h-11 px-6 rounded-[2px] bg-[#5B7A58] hover:bg-[#4D674A] text-white text-sm md:text-base font-semibold inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        + Catat Makanan
                      </button>
                      <div className="flex justify-center flex-wrap gap-2">
                        {mealGroups.map((group) => (
                          <button
                            key={group.type}
                            type="button"
                            onClick={() => handleOpenAddMeal(group.type)}
                            className="h-10 px-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm font-medium hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] cursor-pointer transition-colors"
                          >
                            + {group.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                    {mealGroups.map((group) => {
                      const groupMeals = currentLog.meals.filter((m) => m.mealType === group.type);
                      const groupCal = groupMeals.reduce((s, m) => s + m.calories, 0);
                      const groupSugar = groupMeals.reduce((s, m) => s + m.sugarGrams, 0);

                      return (
                        <div
                          key={group.type}
                          className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-5 shadow-xs"
                        >
                          {/* Meal Group Header */}
                          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EAE2D8] dark:border-[#2E2823]">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-base shrink-0">{group.icon}</span>
                              <h4 className="text-base sm:text-lg font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                                {group.label}
                              </h4>
                              <span className="text-xs text-[#8F8275] shrink-0">({groupMeals.length})</span>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                              <div className="text-xs sm:text-sm font-mono tabular-nums text-[#7B6F63] dark:text-[#9F9184]">
                                <strong className="text-[#2B241E] dark:text-[#EFE9E2]">{groupCal}</strong> kcal ·{' '}
                                <span className="text-[#D9822B] font-semibold">{groupSugar}g</span> gula
                              </div>
                              <button
                                type="button"
                                onClick={() => handleOpenAddMeal(group.type)}
                                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-[2px] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] text-[#5B7A58] cursor-pointer"
                                title={`Tambah ke ${group.label}`}
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Meal Items */}
                          {groupMeals.length === 0 ? (
                            <div className="py-3 text-xs sm:text-sm text-[#8F8275] italic">
                              Belum ada catatan {group.label.toLowerCase()}.
                            </div>
                          ) : (
                            <div className="divide-y divide-[#EAE2D8] dark:divide-[#2E2823]">
                              {groupMeals.map((meal) => (
                                <div
                                  key={meal.id}
                                  className="py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                                >
                                  <div className="min-w-0">
                                    <div className="font-medium text-[#2B241E] dark:text-[#EFE9E2] text-sm sm:text-base truncate">
                                      {meal.name}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#7B6F63] dark:text-[#9F9184] font-mono mt-0.5">
                                      <span>{meal.time}</span>
                                      {meal.proteinGrams !== undefined && (
                                        <>
                                          <span>·</span>
                                          <span>{meal.proteinGrams}g pro</span>
                                        </>
                                      )}
                                      {meal.carbsGrams !== undefined && (
                                        <>
                                          <span>·</span>
                                          <span>{meal.carbsGrams}g karbo</span>
                                        </>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2.5 shrink-0">
                                    <div className="text-right font-mono tabular-nums">
                                      <div className="font-semibold text-xs sm:text-sm text-[#2B241E] dark:text-[#EFE9E2]">
                                        {meal.calories} kcal
                                      </div>
                                      <div className="text-xs text-[#D9822B]">
                                        {meal.sugarGrams}g gula
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleEditMeal(meal)}
                                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-[2px] text-[#8F8275] hover:text-[#5B7A58] hover:bg-[#5B7A58]/10 transition-colors cursor-pointer"
                                        title="Edit makanan"
                                      >
                                        <Edit2 className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setMealToDelete({ date: selectedDate, meal })}
                                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-[2px] text-[#8F8275] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                                        title="Hapus makanan"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Bottom Section: Kalender Nutrisi + Pedoman Gula */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-5 shadow-xs min-w-0">
                  <div className="mb-4">
                    <h3 className="text-base font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                      {t.nutritionCalendar}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] mt-0.5">
                      {t.nutritionCalendarSub}
                    </p>
                  </div>

                  <MiniCalendar
                    selectedDate={selectedDate}
                    onSelectDate={setSelectedDate}
                    highlights={calendarHighlights}
                    variant="nutrition"
                    className="border-0 p-0 bg-transparent"
                  />

                  <div className="mt-4 pt-3.5 border-t border-[#E4DCDB] dark:border-[#352F2B] text-xs space-y-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-none bg-[#5B7A58] shrink-0" />
                      <span className="text-[#6F645A] dark:text-[#A89C90]">{t.onTargetLegend}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-none bg-[#D9822B] shrink-0" />
                      <span className="text-[#6F645A] dark:text-[#A89C90]">{t.exceededLegend}</span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#F7F2EB] dark:bg-[#221C18] p-5 text-xs sm:text-sm text-[#594E44] dark:text-[#C5B8AA] space-y-2 min-w-0">
                  <div className="font-bold text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2]">
                    {t.sugarTipTitle}
                  </div>
                  <p className="leading-relaxed text-xs sm:text-sm">
                    {t.sugarTipDesc}
                  </p>
                </div>
              </section>
            </div>
          ) : (
            /* Dedicated Tab: Ringkasan & Tren (Daily Biometrics + Tren Biometrik & Asupan) */
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Daily Calories */}
                <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-4 flex flex-col justify-between shadow-xs">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                        {t.caloriesConsumed}
                      </span>
                      <Flame className="w-4 h-4 text-[#C85A32]" />
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                        {currentLog.caloriesConsumed}
                      </span>
                      <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">
                        / {currentLog.calorieGoal || calorieGoal} kcal
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#EAE2D8] dark:bg-[#2E2823] rounded-none mt-3 overflow-hidden">
                      <div
                        className={`h-full rounded-none transition-all duration-300 ${
                          caloriePercent > 105 ? 'bg-[#D9822B]' : 'bg-[#5B7A58]'
                        }`}
                        style={{ width: `${Math.min(caloriePercent, 100)}%` }}
                      />
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-[#EAE2D8] dark:border-[#2E2823] text-xs text-[#7B6F63] dark:text-[#9F9184]">
                    {remainingCalories >= 0 ? (
                      <span><strong className="text-[#5B7A58]">{remainingCalories} kcal</strong> {t.budgetRemaining}</span>
                    ) : (
                      <span><strong className="text-[#D9822B]">{Math.abs(remainingCalories)} kcal</strong> {t.overBudget}</span>
                    )}
                  </div>
                </div>

                {/* 2. Sugar Intake */}
                <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-4 flex flex-col justify-between shadow-xs">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                        {t.sugarIntake}
                      </span>
                      <Candy className="w-4 h-4 text-[#D9822B]" />
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                        {currentLog.sugarGrams}
                      </span>
                      <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">
                        / {currentLog.sugarLimitGrams || sugarLimit}g {t.limit}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#EAE2D8] dark:bg-[#2E2823] rounded-none mt-3 overflow-hidden">
                      <div
                        className={`h-full rounded-none transition-all duration-300 ${
                          isSugarSpike ? 'bg-[#C85A32]' : 'bg-[#D9822B]'
                        }`}
                        style={{ width: `${Math.min(sugarPercent, 100)}%` }}
                      />
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-[#EAE2D8] dark:border-[#2E2823] flex items-center justify-between text-xs">
                    {isSugarSpike ? (
                      <span className="text-[#C85A32] font-semibold flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5" /> {t.sugarSpikeAlert}
                      </span>
                    ) : (
                      <span className="text-[#5B7A58] font-medium flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {t.sugarWithinGuideline}
                      </span>
                    )}
                    <span className="font-mono text-xs text-[#7B6F63] font-semibold tabular-nums">{sugarPercent}%</span>
                  </div>
                </div>

                {/* 3. Weight Tracking */}
                <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-4 flex flex-col justify-between shadow-xs">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                        {t.dailyWeight}
                      </span>
                      <Scale className="w-4 h-4 text-[#8C6D4F]" />
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                        {currentLog.weightKg ? currentLog.weightKg.toFixed(1) : '—'}
                      </span>
                      <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">kg</span>
                    </div>
                  </div>

                  <form onSubmit={handleSaveWeight} className="mt-3 pt-2.5 border-t border-[#EAE2D8] dark:border-[#2E2823] flex items-center gap-2">
                    <input
                      type="number"
                      step="0.1"
                      min="30"
                      max="250"
                      aria-label={t.dailyWeight}
                      value={weightInputValue}
                      onChange={(e) => setWeightInputValue(e.target.value)}
                      className="w-full min-h-[38px] px-3 py-1.5 text-xs sm:text-sm rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] font-mono tabular-nums focus:outline-hidden focus:border-[#8C6D4F]"
                    />
                    <button
                      type="submit"
                      className="min-h-[38px] px-3.5 py-1.5 rounded-[2px] bg-[#8C6D4F] text-white text-xs font-semibold hover:bg-[#785C42] shrink-0 whitespace-nowrap transition-colors cursor-pointer active:scale-95"
                    >
                      {t.saveWeight}
                    </button>
                  </form>
                </div>

                {/* 4. Water Hydration */}
                <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-4 flex flex-col justify-between shadow-xs">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                        {t.waterIntake}
                      </span>
                      <Droplets className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                        {currentLog.waterMl}
                      </span>
                      <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">
                        / {t.waterTarget}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#EAE2D8] dark:bg-[#2E2823] rounded-none mt-3 overflow-hidden">
                      <div
                        className="h-full bg-cyan-600 dark:bg-cyan-500 rounded-none transition-all duration-300"
                        style={{ width: `${Math.min(Math.round((currentLog.waterMl / 2500) * 100), 100)}%` }}
                      />
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-[#EAE2D8] dark:border-[#2E2823] flex items-center justify-between">
                    <span className="text-xs text-[#7B6F63] font-mono tabular-nums">
                      ~{(currentLog.waterMl / 250).toFixed(1)} {t.glasses}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateWater(selectedDate, 250)}
                      className="min-h-[36px] px-3 py-1 rounded-[2px] bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800 text-xs font-semibold hover:bg-cyan-100 transition-colors whitespace-nowrap cursor-pointer active:scale-95"
                    >
                      {t.addWater}
                    </button>
                  </div>
                </div>
              </div>

              <NutritionCharts
                logs={logs}
                calorieGoal={calorieGoal}
                sugarLimit={sugarLimit}
              />
            </div>
          )}

          {/* Bottom-Right Dual FAB Stack */}
          <FloatingActionCluster
            primaryLabel={t.logMealBtn}
            primaryIcon={<Utensils className="w-6 h-6" />}
            onPrimaryClick={() => handleOpenAddMeal('breakfast')}
            primaryAccentClass="bg-[#5B7A58] hover:bg-[#4D674A]"
            kpiLabel={t.kpiBtnLabel}
            onKpiClick={() => setIsKpiOpen(true)}
          />
        </>
      )}

      {/* Delete Meal Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(mealToDelete)}
        onClose={() => setMealToDelete(null)}
        onConfirm={() => {
          if (mealToDelete) {
            onDeleteMeal(mealToDelete.date, mealToDelete.meal.id);
            setMealToDelete(null);
          }
        }}
        title="Hapus Entri Makanan?"
        itemName={mealToDelete?.meal.name}
        description="Entri makanan ini akan dihapus dari catatan harian nutrisi Anda."
        confirmText="Hapus Makanan"
        cancelText="Batal"
      />

      {/* Minimalist KPI Summary Dialog (Calories, Sugar, Weight Input, +250ml Water) */}
      <KpiSummaryDialog
        isOpen={isKpiOpen}
        onClose={() => setIsKpiOpen(false)}
        title={t.kpiTitle}
        subtitle={selectedDate}
        icon={<BarChart3 className="w-4.5 h-4.5 text-[#5B7A58]" />}
        maxWidthClass="max-w-2xl"
        closeLabel="Tutup"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
          {/* 1. Daily Calories */}
          <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                  {t.caloriesConsumed}
                </span>
                <Flame className="w-4 h-4 text-[#C85A32]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                  {currentLog.caloriesConsumed}
                </span>
                <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">
                  / {currentLog.calorieGoal || calorieGoal} kcal
                </span>
              </div>
              <div className="w-full h-2 bg-[#EAE2D8] dark:bg-[#2E2823] rounded-none mt-3 overflow-hidden">
                <div
                  className={`h-full rounded-none transition-all duration-300 ${
                    caloriePercent > 105 ? 'bg-[#D9822B]' : 'bg-[#5B7A58]'
                  }`}
                  style={{ width: `${Math.min(caloriePercent, 100)}%` }}
                />
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#EAE2D8] dark:border-[#2E2823] text-xs text-[#7B6F63] dark:text-[#9F9184]">
              {remainingCalories >= 0 ? (
                <span><strong className="text-[#5B7A58]">{remainingCalories} kcal</strong> {t.budgetRemaining}</span>
              ) : (
                <span><strong className="text-[#D9822B]">{Math.abs(remainingCalories)} kcal</strong> {t.overBudget}</span>
              )}
            </div>
          </div>

          {/* 2. Sugar Intake */}
          <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                  {t.sugarIntake}
                </span>
                <Candy className="w-4 h-4 text-[#D9822B]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                  {currentLog.sugarGrams}
                </span>
                <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">
                  / {currentLog.sugarLimitGrams || sugarLimit}g {t.limit}
                </span>
              </div>
              <div className="w-full h-2 bg-[#EAE2D8] dark:bg-[#2E2823] rounded-none mt-3 overflow-hidden">
                <div
                  className={`h-full rounded-none transition-all duration-300 ${
                    isSugarSpike ? 'bg-[#C85A32]' : 'bg-[#D9822B]'
                  }`}
                  style={{ width: `${Math.min(sugarPercent, 100)}%` }}
                />
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#EAE2D8] dark:border-[#2E2823] flex items-center justify-between text-xs">
              {isSugarSpike ? (
                <span className="text-[#C85A32] font-semibold flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" /> {t.sugarSpikeAlert}
                </span>
              ) : (
                <span className="text-[#5B7A58] font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {t.sugarWithinGuideline}
                </span>
              )}
              <span className="font-mono text-xs text-[#7B6F63] font-semibold tabular-nums">{sugarPercent}%</span>
            </div>
          </div>

          {/* 3. Weight Tracking (with quick input form) */}
          <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                  {t.dailyWeight}
                </span>
                <Scale className="w-4 h-4 text-[#8C6D4F]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                  {currentLog.weightKg ? currentLog.weightKg.toFixed(1) : '—'}
                </span>
                <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">kg</span>
              </div>
            </div>

            <form onSubmit={handleSaveWeight} className="mt-3 pt-2.5 border-t border-[#EAE2D8] dark:border-[#2E2823] flex items-center gap-2">
              <input
                type="number"
                step="0.1"
                min="30"
                max="250"
                aria-label={t.dailyWeight}
                value={weightInputValue}
                onChange={(e) => setWeightInputValue(e.target.value)}
                className="w-full min-h-[38px] px-3 py-1.5 text-xs sm:text-sm rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#1C1815] font-mono tabular-nums focus:outline-hidden focus:border-[#8C6D4F]"
              />
              <button
                type="submit"
                className="min-h-[38px] px-3.5 py-1.5 rounded-[2px] bg-[#8C6D4F] text-white text-xs font-semibold hover:bg-[#785C42] shrink-0 whitespace-nowrap transition-colors cursor-pointer active:scale-95"
              >
                {t.saveWeight}
              </button>
            </form>
          </div>

          {/* 4. Water Hydration (+250 ml quick button) */}
          <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                  {t.waterIntake}
                </span>
                <Droplets className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                  {currentLog.waterMl}
                </span>
                <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">
                  / {t.waterTarget}
                </span>
              </div>
              <div className="w-full h-2 bg-[#EAE2D8] dark:bg-[#2E2823] rounded-none mt-3 overflow-hidden">
                <div
                  className="h-full bg-cyan-600 dark:bg-cyan-500 rounded-none transition-all duration-300"
                  style={{ width: `${Math.min(Math.round((currentLog.waterMl / 2500) * 100), 100)}%` }}
                />
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#EAE2D8] dark:border-[#2E2823] flex items-center justify-between">
              <span className="text-xs text-[#7B6F63] font-mono tabular-nums">
                ~{(currentLog.waterMl / 250).toFixed(1)} {t.glasses}
              </span>
              <button
                type="button"
                onClick={() => onUpdateWater(selectedDate, 250)}
                className="min-h-[36px] px-3 py-1 rounded-[2px] bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800 text-xs font-semibold hover:bg-cyan-100 transition-colors whitespace-nowrap cursor-pointer active:scale-95"
              >
                {t.addWater}
              </button>
            </div>
          </div>
        </div>
      </KpiSummaryDialog>
    </div>
  );
};

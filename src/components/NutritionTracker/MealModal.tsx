/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Utensils, Sparkles } from 'lucide-react';
import { MealItem, MealType } from '../../types';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';

interface MealModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (meal: Omit<MealItem, 'id'>) => void;
  defaultMealType?: MealType;
  initialMeal?: MealItem | null;
}

const COMMON_PRESETS: { name: string; mealType: MealType; cal: number; sugar: number; protein: number }[] = [
  { name: 'Oatmeal with Blueberries & Chia', mealType: 'breakfast', cal: 350, sugar: 7, protein: 12 },
  { name: 'Sourdough & Scrambled Eggs', mealType: 'breakfast', cal: 420, sugar: 2, protein: 20 },
  { name: 'Black Americano Coffee', mealType: 'breakfast', cal: 5, sugar: 0, protein: 0 },
  { name: 'Grilled Chicken Breast Bowl', mealType: 'lunch', cal: 580, sugar: 4, protein: 46 },
  { name: 'Tuna Salad on Whole Grain', mealType: 'lunch', cal: 490, sugar: 3, protein: 34 },
  { name: 'Greek Yogurt with Drizzle of Honey', mealType: 'snack', cal: 180, sugar: 12, protein: 15 },
  { name: 'Handful Roasted Almonds (30g)', mealType: 'snack', cal: 170, sugar: 1, protein: 6 },
  { name: 'Pan-seared Salmon & Sweet Potato', mealType: 'dinner', cal: 640, sugar: 5, protein: 44 },
  { name: 'Grass-fed Beef Steak & Broccoli', mealType: 'dinner', cal: 680, sugar: 2, protein: 50 },
];

export const MealModal: React.FC<MealModalProps> = ({
  isOpen,
  onClose,
  onSave,
  defaultMealType = 'breakfast',
  initialMeal,
}) => {
  const [mealType, setMealType] = useState<MealType>(initialMeal?.mealType || defaultMealType);
  const [name, setName] = useState(initialMeal?.name || '');
  const [calories, setCalories] = useState<number>(initialMeal?.calories ?? 350);
  const [sugarGrams, setSugarGrams] = useState<number>(initialMeal?.sugarGrams ?? 5);
  const [proteinGrams, setProteinGrams] = useState<number>(initialMeal?.proteinGrams ?? 20);
  const [carbsGrams, setCarbsGrams] = useState<number>(initialMeal?.carbsGrams ?? 30);
  const [fatGrams, setFatGrams] = useState<number>(initialMeal?.fatGrams ?? 10);
  const [time, setTime] = useState(() => {
    if (initialMeal?.time) return initialMeal.time;
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });

  // Synchronize state when initialMeal or isOpen changes
  useEffect(() => {
    if (initialMeal) {
      setMealType(initialMeal.mealType || defaultMealType);
      setName(initialMeal.name || '');
      setCalories(initialMeal.calories || 0);
      setSugarGrams(initialMeal.sugarGrams || 0);
      setProteinGrams(initialMeal.proteinGrams || 0);
      setCarbsGrams(initialMeal.carbsGrams || 0);
      setFatGrams(initialMeal.fatGrams || 0);
      setTime(initialMeal.time || '');
    } else {
      setMealType(defaultMealType);
      setName('');
      setCalories(350);
      setSugarGrams(5);
      setProteinGrams(20);
      setCarbsGrams(30);
      setFatGrams(10);
      const now = new Date();
      setTime(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    }
  }, [initialMeal, defaultMealType, isOpen]);

  const applyPreset = (preset: typeof COMMON_PRESETS[0]) => {
    setName(preset.name);
    setMealType(preset.mealType);
    setCalories(preset.cal);
    setSugarGrams(preset.sugar);
    setProteinGrams(preset.protein);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onSave({
      mealType,
      name: name.trim(),
      calories: Math.max(0, Number(calories)),
      sugarGrams: Math.max(0, Number(sugarGrams)),
      proteinGrams: Math.max(0, Number(proteinGrams)),
      carbsGrams: Math.max(0, Number(carbsGrams)),
      fatGrams: Math.max(0, Number(fatGrams)),
      time,
    });
    onClose();
  };

  return (
    <AdaptiveModalShell
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      maxWidthClass="md:max-w-2xl"
      title={initialMeal ? 'Edit Food & Beverage' : 'Log Food & Beverage'}
      subtitle="Accurately track calories and watch daily sugar intake."
      icon={
        <div className="w-8 h-8 rounded-lg bg-[#5B7A58]/15 text-[#5B7A58] flex items-center justify-center">
          <Utensils className="w-4 h-4" />
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm font-medium hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#5B7A58] text-white text-xs sm:text-sm font-semibold hover:bg-[#4D674A] active:scale-95 transition-all cursor-pointer"
          >
            {initialMeal ? 'Update Food Entry' : 'Save Food Entry'}
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs sm:text-sm">
        {/* Quick Presets Strip */}
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
            <Sparkles className="w-3 h-3 text-[#D9822B]" />
            <span>Quick Suggestions</span>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {COMMON_PRESETS.slice(0, 5).map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => applyPreset(p)}
                className="min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] hover:border-[#5B7A58] whitespace-nowrap transition-colors text-left cursor-pointer"
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        {/* Meal Category */}
        <div>
          <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Meal Time
          </label>
          <div className="grid grid-cols-4 gap-2">
            {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMealType(m)}
                className={`min-h-[42px] py-2 rounded-xl border text-xs font-medium capitalize transition-colors cursor-pointer ${
                  mealType === m
                    ? 'border-[#5B7A58] bg-[#5B7A58]/10 text-[#5B7A58] font-semibold'
                    : 'border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#14110F] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Food Name */}
        <div>
          <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Food or Drink Description <span className="text-[#C85A32]">*</span>
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Avocado Toast with Poached Egg"
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-sm focus:outline-hidden focus:border-[#5B7A58]"
          />
        </div>

        {/* Calories & Sugar (Primary metrics) */}
        <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E4DCDB] dark:border-[#352F2B]">
          <div>
            <label className="block font-medium mb-1 text-[#594E44] dark:text-[#C5B8AA]">
              Calories (kcal) <span className="text-[#C85A32]">*</span>
            </label>
            <input
              type="number"
              min="0"
              step="1"
              required
              value={calories}
              onChange={(e) => setCalories(parseFloat(e.target.value) || 0)}
              className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] font-mono tabular-nums text-sm font-semibold focus:outline-hidden focus:border-[#5B7A58]"
            />
          </div>

          <div>
            <label className="block font-medium mb-1 text-[#594E44] dark:text-[#C5B8AA]">
              Sugar (grams) <span className="text-[#D9822B]">*</span>
            </label>
            <input
              type="number"
              min="0"
              step="0.5"
              required
              value={sugarGrams}
              onChange={(e) => setSugarGrams(parseFloat(e.target.value) || 0)}
              className="w-full min-h-[42px] px-3 py-1.5 rounded-lg border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] font-mono tabular-nums text-sm font-semibold focus:outline-hidden focus:border-[#5B7A58]"
            />
          </div>
        </div>

        {/* Macros & Time */}
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] text-[#7B6F63] mb-1">Protein (g)</label>
            <input
              type="number"
              min="0"
              value={proteinGrams}
              onChange={(e) => setProteinGrams(parseFloat(e.target.value) || 0)}
              className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] font-mono tabular-nums text-xs sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#7B6F63] mb-1">Carbs (g)</label>
            <input
              type="number"
              min="0"
              value={carbsGrams}
              onChange={(e) => setCarbsGrams(parseFloat(e.target.value) || 0)}
              className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] font-mono tabular-nums text-xs sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#7B6F63] mb-1">Fat (g)</label>
            <input
              type="number"
              min="0"
              value={fatGrams}
              onChange={(e) => setFatGrams(parseFloat(e.target.value) || 0)}
              className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] font-mono tabular-nums text-xs sm:text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Logged Time
          </label>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] font-mono text-xs sm:text-sm focus:outline-hidden focus:border-[#5B7A58]"
          />
        </div>
      </div>
    </AdaptiveModalShell>
  );
};

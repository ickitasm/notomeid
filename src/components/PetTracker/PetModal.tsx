/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { HeartPulse } from 'lucide-react';
import { PetProfile, PetSpecies, PetGender } from '../../types';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';

interface PetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (pet: Omit<PetProfile, 'id'>) => void;
  initialPet?: PetProfile | null;
}

export const PetModal: React.FC<PetModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialPet,
}) => {
  const [name, setName] = useState(initialPet?.name || '');
  const [species, setSpecies] = useState<PetSpecies>(initialPet?.species || 'dog');
  const [breed, setBreed] = useState(initialPet?.breed || '');
  const [birthDate, setBirthDate] = useState(initialPet?.birthDate || '2023-01-01');
  const [gender, setGender] = useState<PetGender>(initialPet?.gender || 'male');
  const [weightKg, setWeightKg] = useState<number>(initialPet?.weightKg ?? 12);
  const [microchipId, setMicrochipId] = useState(initialPet?.microchipId || '');
  const [avatarUrl, setAvatarUrl] = useState(initialPet?.avatarUrl || '');
  const [allergiesInput, setAllergiesInput] = useState(initialPet?.allergies?.join(', ') || '');
  const [dietaryNotes, setDietaryNotes] = useState(initialPet?.dietaryNotes || '');
  const [vetClinicName, setVetClinicName] = useState(initialPet?.vetClinicName || '');
  const [emergencyContact, setEmergencyContact] = useState(initialPet?.emergencyContact || '');

  // Synchronize state when initialPet or isOpen changes
  useEffect(() => {
    if (initialPet) {
      setName(initialPet.name || '');
      setSpecies(initialPet.species || 'dog');
      setBreed(initialPet.breed || '');
      setBirthDate(initialPet.birthDate || '2023-01-01');
      setGender(initialPet.gender || 'male');
      setWeightKg(typeof initialPet.weightKg === 'number' ? initialPet.weightKg : 12);
      setMicrochipId(initialPet.microchipId || '');
      setAvatarUrl(initialPet.avatarUrl || '');
      setAllergiesInput(initialPet.allergies ? initialPet.allergies.join(', ') : '');
      setDietaryNotes(initialPet.dietaryNotes || '');
      setVetClinicName(initialPet.vetClinicName || '');
      setEmergencyContact(initialPet.emergencyContact || '');
    } else {
      setName('');
      setSpecies('dog');
      setBreed('');
      setBirthDate('2023-01-01');
      setGender('male');
      setWeightKg(12);
      setMicrochipId('');
      setAvatarUrl('');
      setAllergiesInput('');
      setDietaryNotes('');
      setVetClinicName('');
      setEmergencyContact('');
    }
  }, [initialPet, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const allergies = allergiesInput
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);

    onSave({
      name: name.trim(),
      species,
      breed: breed.trim() || 'Mixed',
      birthDate,
      gender,
      weightKg: Number(weightKg) || 0,
      microchipId: microchipId.trim() || undefined,
      avatarUrl: avatarUrl.trim() || undefined,
      allergies,
      dietaryNotes: dietaryNotes.trim() || undefined,
      vetClinicName: vetClinicName.trim() || undefined,
      emergencyContact: emergencyContact.trim() || undefined,
    });
    onClose();
  };

  return (
    <AdaptiveModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={initialPet ? `Edit ${initialPet.name}'s Profile` : 'Register New Pet'}
      subtitle="Store identity details, microchip ID, and dietary specifications."
      icon={
        <div className="w-9 h-9 rounded-xl bg-[#A86438]/15 text-[#A86438] flex items-center justify-center">
          <HeartPulse className="w-4.5 h-4.5" />
        </div>
      }
      maxWidthClass="md:max-w-2xl"
      onSubmit={handleSubmit}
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
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#A86438] text-white text-xs sm:text-sm font-semibold hover:bg-[#92542B] transition-colors shadow-xs active:scale-95 cursor-pointer"
          >
            {initialPet ? 'Save Changes' : 'Register Pet'}
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs sm:text-sm">
        {/* Name & Species */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Pet Name <span className="text-[#C85A32]">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kopi, Luna"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Species
            </label>
            <select
              value={species}
              onChange={(e) => setSpecies(e.target.value as PetSpecies)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438] cursor-pointer"
            >
              <option value="dog">Dog 🐕</option>
              <option value="cat">Cat 🐈</option>
              <option value="bird">Bird 🦜</option>
              <option value="rabbit">Rabbit 🐇</option>
              <option value="other">Other Pet</option>
            </select>
          </div>
        </div>

        {/* Breed & Gender */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Breed
            </label>
            <input
              type="text"
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
              placeholder="e.g. Golden Retriever"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Gender
            </label>
            <div className="flex gap-2">
              {(['male', 'female'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={`flex-1 min-h-[44px] py-2 rounded-xl border capitalize transition-colors text-xs sm:text-sm font-medium cursor-pointer ${
                    gender === g
                      ? 'border-[#A86438] bg-[#A86438]/10 text-[#A86438] font-semibold'
                      : 'border-[#E0D7CB] dark:border-[#38312B] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Birth Date & Weight */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Birth Date / Adoption Day
            </label>
            <input
              type="date"
              required
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Current Weight (kg)
            </label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              required
              value={weightKg}
              onChange={(e) => setWeightKg(parseFloat(e.target.value) || 0)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono tabular-nums text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
        </div>

        {/* Microchip & Vet */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Microchip ID #
            </label>
            <input
              type="text"
              value={microchipId}
              onChange={(e) => setMicrochipId(e.target.value)}
              placeholder="15-digit ISO microchip code"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Primary Vet Clinic
            </label>
            <input
              type="text"
              value={vetClinicName}
              onChange={(e) => setVetClinicName(e.target.value)}
              placeholder="e.g. City Vet Care Hospital"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
        </div>

        {/* Avatar URL */}
        <div>
          <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Photo URL (optional)
          </label>
          <input
            type="url"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://..."
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
          />
        </div>

        {/* Allergies & Dietary */}
        <div>
          <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Known Allergies (comma-separated)
          </label>
          <input
            type="text"
            value={allergiesInput}
            onChange={(e) => setAllergiesInput(e.target.value)}
            placeholder="e.g. Chicken protein, Bee stings"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Dietary Instructions & Emergency Contact
          </label>
          <textarea
            rows={2}
            value={dietaryNotes}
            onChange={(e) => setDietaryNotes(e.target.value)}
            placeholder="Feeding schedule, prescription food brand, emergency phone..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
          />
        </div>
      </div>
    </AdaptiveModalShell>
  );
};

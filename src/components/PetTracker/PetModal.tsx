/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { HeartPulse } from 'lucide-react';
import { PetProfile, PetSpecies, PetGender } from '../../types';
import { FullPageFormShell } from '../Common/FullPageFormShell';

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
  const [weightUnit, setWeightUnit] = useState<'kg' | 'g'>(() =>
    initialPet && initialPet.weightKg > 0 && initialPet.weightKg < 1 ? 'g' : 'kg'
  );
  const [weightInput, setWeightInput] = useState<string>(() => {
    if (!initialPet) return '12';
    if (initialPet.weightKg > 0 && initialPet.weightKg < 1) {
      return String(Math.round(initialPet.weightKg * 1000));
    }
    return String(initialPet.weightKg ?? 12);
  });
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
      if (typeof initialPet.weightKg === 'number' && initialPet.weightKg > 0 && initialPet.weightKg < 1) {
        setWeightUnit('g');
        setWeightInput(String(Math.round(initialPet.weightKg * 1000)));
      } else {
        setWeightUnit('kg');
        setWeightInput(String(typeof initialPet.weightKg === 'number' ? initialPet.weightKg : 12));
      }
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
      setWeightUnit('kg');
      setWeightInput('12');
      setMicrochipId('');
      setAvatarUrl('');
      setAllergiesInput('');
      setDietaryNotes('');
      setVetClinicName('');
      setEmergencyContact('');
    }
  }, [initialPet, isOpen]);

  const handleWeightUnitChange = (nextUnit: 'kg' | 'g') => {
    if (nextUnit === weightUnit) return;
    const currentNum = parseFloat(weightInput);
    if (Number.isFinite(currentNum) && currentNum > 0) {
      if (nextUnit === 'g') {
        setWeightInput(String(Math.round(currentNum * 1000)));
      } else {
        setWeightInput(String(Number((currentNum / 1000).toFixed(4))));
      }
    }
    setWeightUnit(nextUnit);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const allergies = allergiesInput
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);

    const parsedWeight = parseFloat(weightInput) || 0;
    const finalWeightKg =
      weightUnit === 'g'
        ? Number((parsedWeight / 1000).toFixed(4))
        : Number(parsedWeight.toFixed(4));

    onSave({
      name: name.trim(),
      species,
      breed: breed.trim() || 'Mixed',
      birthDate,
      gender,
      weightKg: finalWeightKg,
      microchipId: microchipId.trim() || undefined,
      avatarUrl: avatarUrl.trim() || undefined,
      allergies,
      dietaryNotes: dietaryNotes.trim() || undefined,
      vetClinicName: vetClinicName.trim() || undefined,
      emergencyContact: emergencyContact.trim() || undefined,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <FullPageFormShell
      title={initialPet ? `Edit Profil ${initialPet.name}` : 'Daftarkan Hewan Baru'}
      subtitle="Simpan detail identitas, ID microchip, dan catatan diet."
      icon={
        <div className="w-9 h-9 rounded-[2px] bg-[#A86438]/15 text-[#A86438] flex items-center justify-center">
          <HeartPulse className="w-4.5 h-4.5" />
        </div>
      }
      maxWidthClass="max-w-3xl"
      onBack={onClose}
      onSubmit={handleSubmit}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm font-medium hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#A86438] text-white text-xs sm:text-sm font-semibold hover:bg-[#92542B] transition-colors shadow-xs active:scale-95 cursor-pointer"
          >
            {initialPet ? 'Simpan Perubahan' : 'Daftarkan Hewan'}
          </button>
        </>
      }
    >
      <div className="space-y-4 text-xs sm:text-sm">
        {/* Name & Species */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Nama Hewan <span className="text-[#C85A32]">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Jenis Hewan
            </label>
            <select
              value={species}
              onChange={(e) => setSpecies(e.target.value as PetSpecies)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438] cursor-pointer"
            >
              <option value="dog">Anjing 🐕</option>
              <option value="cat">Kucing 🐈</option>
              <option value="bird">Burung 🦜</option>
              <option value="rabbit">Kelinci 🐇</option>
              <option value="other">Hewan Lainnya</option>
            </select>
          </div>
        </div>

        {/* Breed & Gender */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Ras / Breed
            </label>
            <input
              type="text"
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Jenis Kelamin
            </label>
            <div className="flex gap-2">
              {([
                { id: 'male', label: 'Jantan' },
                { id: 'female', label: 'Betina' },
              ] as const).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGender(g.id)}
                  className={`flex-1 min-h-[44px] py-2 rounded-[2px] border transition-colors text-xs sm:text-sm font-medium cursor-pointer ${
                    gender === g.id
                      ? 'border-[#A86438] bg-[#A86438]/10 text-[#A86438] font-semibold'
                      : 'border-[#E0D7CB] dark:border-[#38312B] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Birth Date & Weight */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Tanggal Lahir / Adopsi
            </label>
            <input
              type="date"
              required
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Berat Saat Ini ({weightUnit === 'g' ? 'gram' : 'kg'})
            </label>
            <div className="flex items-stretch gap-2">
              <input
                type="number"
                step={weightUnit === 'g' ? '1' : '0.01'}
                min={weightUnit === 'g' ? '1' : '0.01'}
                required
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono tabular-nums text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
              />
              <select
                value={weightUnit}
                onChange={(e) => handleWeightUnitChange(e.target.value as 'kg' | 'g')}
                aria-label="Satuan berat hewan"
                className="w-28 shrink-0 min-h-[44px] px-3 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm font-medium focus:outline-hidden focus:border-[#A86438] cursor-pointer"
              >
                <option value="kg">kg</option>
                <option value="g">gram (g)</option>
              </select>
            </div>
            {weightUnit === 'g' && (parseFloat(weightInput) || 0) > 0 && (
              <p className="mt-1 text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">
                = {((parseFloat(weightInput) || 0) / 1000).toFixed(3)} kg
              </p>
            )}
          </div>
        </div>

        {/* Microchip & Vet */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              ID Microchip #
            </label>
            <input
              type="text"
              value={microchipId}
              onChange={(e) => setMicrochipId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Klinik Hewan Utama
            </label>
            <input
              type="text"
              value={vetClinicName}
              onChange={(e) => setVetClinicName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
        </div>

        {/* Avatar URL */}
        <div>
          <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            URL Foto (opsional)
          </label>
          <input
            type="url"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://..."
            className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
          />
        </div>

        {/* Allergies & Dietary */}
        <div>
          <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Riwayat Alergi (pisahkan koma)
          </label>
          <input
            type="text"
            value={allergiesInput}
            onChange={(e) => setAllergiesInput(e.target.value)}
            placeholder="cth. Protein ayam, Sengatan lebah"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Catatan Diet & Kontak Darurat
          </label>
          <textarea
            rows={2}
            value={dietaryNotes}
            onChange={(e) => setDietaryNotes(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
          />
        </div>
      </div>
    </FullPageFormShell>
  );
};

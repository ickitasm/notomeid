/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Pill, CheckCircle2, AlertCircle } from 'lucide-react';
import { PetMedication, PetProfile } from '../../types';
import { Language } from '../../lib/translations';
import { FullPageFormShell } from '../Common/FullPageFormShell';

interface MedicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Omit<PetMedication, 'id'>) => void;
  petId: string;
  petName: string;
  pets?: PetProfile[];
  initialMedication?: PetMedication | null;
  language?: Language;
}

export const MedicationModal: React.FC<MedicationModalProps> = ({
  isOpen,
  onClose,
  onSave,
  petId,
  petName,
  pets = [],
  initialMedication,
}) => {
  const [selectedPetId, setSelectedPetId] = useState(
    initialMedication?.petId || petId || pets[0]?.id || ''
  );
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialMedication) {
      setSelectedPetId(initialMedication.petId || petId || pets[0]?.id || '');
      setName(initialMedication.name || '');
      setDosage(initialMedication.dosage || '');
      setFrequency(initialMedication.frequency || '');
      setStartDate(initialMedication.startDate || new Date().toISOString().slice(0, 10));
      setEndDate(initialMedication.endDate || '');
      setIsActive(initialMedication.isActive ?? true);
      setNotes(initialMedication.notes || '');
    } else {
      setSelectedPetId(petId || pets[0]?.id || '');
      setName('');
      setDosage('1 tablet');
      setFrequency('1x sehari');
      setStartDate(new Date().toISOString().slice(0, 10));
      setEndDate('');
      setIsActive(true);
      setNotes('');
    }
    setError(null);
  }, [initialMedication, isOpen, petId, pets]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPetId) {
      setError('Daftarkan atau pilih hewan peliharaan tujuan terlebih dahulu.');
      return;
    }
    if (!name.trim()) {
      setError('Nama obat atau suplemen wajib diisi.');
      return;
    }

    onSave({
      petId: selectedPetId,
      name: name.trim(),
      dosage: dosage.trim() || '1 tablet',
      frequency: frequency.trim() || '1x sehari',
      startDate: startDate || new Date().toISOString().slice(0, 10),
      endDate: endDate || undefined,
      isActive,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  const frequencyPresets = [
    { label: '1x Sehari', val: '1x sehari' },
    { label: '2x Sehari', val: '2x sehari' },
    { label: 'Bulanan', val: 'Bulanan' },
    { label: 'Jika Perlu', val: 'Sesuai kebutuhan' },
  ];

  const dosagePresets = ['1 tablet', '1 tetes', '2 ml sirup', '1 kunyah'];

  const selectedPet = pets.find((p) => p.id === selectedPetId);
  const displayPetName = selectedPet?.name || petName || 'Hewan Peliharaan';

  const modalTitle = initialMedication
    ? 'Edit Resep & Suplemen'
    : 'Catat Obat / Suplemen Baru';

  if (!isOpen) return null;

  return (
    <div className="pet-module font-sans">
      <FullPageFormShell
        title={modalTitle}
        subtitle={`Untuk ${displayPetName}`}
        icon={
          <div className="w-9 h-9 rounded-[2px] bg-[#A86438]/15 text-[#A86438] flex items-center justify-center">
            <Pill className="w-4.5 h-4.5" />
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
              className="min-h-[48px] px-6 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-base font-semibold hover:bg-[#EAE2D8] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[48px] px-6 py-2.5 rounded-[2px] bg-[#A86438] hover:bg-[#92542B] text-white text-base font-semibold transition-all shadow-xs active:scale-95 cursor-pointer"
            >
              {initialMedication ? 'Simpan Perubahan' : 'Simpan Resep'}
            </button>
          </>
        }
      >
        <div className="space-y-5 sm:space-y-6">
          {error && (
            <div className="p-3.5 rounded-[2px] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/40 text-rose-700 dark:text-rose-300 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Target Pet Selector */}
          <div>
            <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
              Hewan <span className="text-[#C85A32]">*</span>
            </label>
            {pets.length > 0 ? (
              <select
                value={selectedPetId}
                onChange={(e) => {
                  setSelectedPetId(e.target.value);
                  if (error) setError(null);
                }}
                required
                aria-label="Pilih hewan peliharaan"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base focus:outline-hidden focus:border-[#A86438] cursor-pointer"
              >
                {pets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.breed || p.species})
                  </option>
                ))}
              </select>
            ) : (
              <div className="p-3.5 rounded-[2px] border border-[#D9822B]/40 bg-[#FAF4ED] dark:bg-[#251F19] text-sm text-[#D9822B]">
                Belum ada profil hewan terdaftar. Daftarkan profil hewan terlebih dahulu sebelum mencatat obat.
              </div>
            )}
          </div>

          {/* Medication Name */}
          <div>
            <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
              Nama Obat / Vitamin / Suplemen <span className="text-[#C85A32]">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base sm:text-lg focus:outline-hidden focus:border-[#A86438] focus:ring-1 focus:ring-[#A86438] transition-all"
            />
          </div>

          {/* Dosage & Frequency Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Dosage */}
            <div>
              <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                Dosis <span className="text-[#C85A32]">*</span>
              </label>
              <input
                type="text"
                required
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base focus:outline-hidden focus:border-[#A86438] focus:ring-1 focus:ring-[#A86438] transition-all"
              />
              <div className="flex flex-wrap gap-2 mt-2.5">
                {dosagePresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDosage(preset)}
                    className="min-h-[36px] px-3 py-1.5 rounded-[2px] bg-[#ECE4D8] dark:bg-[#2B241E] text-[#6F645A] dark:text-[#B3A698] hover:bg-[#A86438]/20 hover:text-[#A86438] text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Frequency */}
            <div>
              <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                Frekuensi Pemberian <span className="text-[#C85A32]">*</span>
              </label>
              <input
                type="text"
                required
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base focus:outline-hidden focus:border-[#A86438] focus:ring-1 focus:ring-[#A86438] transition-all"
              />
              <div className="flex flex-wrap gap-2 mt-2.5">
                {frequencyPresets.map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setFrequency(preset.val)}
                    className="min-h-[36px] px-3 py-1.5 rounded-[2px] bg-[#ECE4D8] dark:bg-[#2B241E] text-[#6F645A] dark:text-[#B3A698] hover:bg-[#A86438]/20 hover:text-[#A86438] text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Dates: Start Date & End Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                Mulai Konsumsi
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base font-sans tabular-nums focus:outline-hidden focus:border-[#A86438]"
              />
            </div>
            <div>
              <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                Selesai / Hingga (Opsional)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base font-sans tabular-nums focus:outline-hidden focus:border-[#A86438]"
              />
            </div>
          </div>

          {/* Active Status Toggle (Sharp Rectangular) */}
          <div className="flex items-center justify-between p-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#221C18]">
            <div className="flex items-center gap-3">
              <CheckCircle2 className={`w-5 h-5 shrink-0 ${isActive ? 'text-[#5B7A58]' : 'text-[#8F8275]'}`} />
              <div>
                <span className="text-sm sm:text-base font-semibold">
                  Status Rutinitas Aktif
                </span>
                <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184]">
                  {isActive
                    ? 'Saat ini masih rutin diberikan kepada hewan'
                    : 'Resep sudah selesai atau dihentikan sementara'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsActive(!isActive)}
              className={`relative inline-flex h-6 w-11 items-center rounded-[2px] transition-colors cursor-pointer shrink-0 ${
                isActive ? 'bg-[#5B7A58]' : 'bg-[#D5CBC0] dark:bg-[#3D352F]'
              }`}
              role="switch"
              aria-checked={isActive}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-[2px] bg-white transition-transform ${
                  isActive ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
              Catatan Tambahan / Pantangan (Opsional)
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-4 py-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base leading-relaxed focus:outline-hidden focus:border-[#A86438] resize-none"
            />
          </div>
        </div>
      </FullPageFormShell>
    </div>
  );
};

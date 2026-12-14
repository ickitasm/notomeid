/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Stethoscope } from 'lucide-react';
import { PetMedicalRecord, PetProfile, MedicalRecordType } from '../../types';
import { FullPageFormShell } from '../Common/FullPageFormShell';

interface MedicalRecordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (record: Omit<PetMedicalRecord, 'id'>) => void;
  petId: string;
  petName: string;
  pets?: PetProfile[];
  initialRecord?: PetMedicalRecord | null;
}

const RECORD_TYPES: { type: MedicalRecordType; label: string }[] = [
  { type: 'vaccine', label: 'Vaksinasi' },
  { type: 'checkup', label: 'Pemeriksaan Dokter' },
  { type: 'deworming', label: 'Obat Cacing & Parasit' },
  { type: 'medication', label: 'Resep Obat' },
  { type: 'surgery', label: 'Tindakan / Operasi' },
  { type: 'lab', label: 'Cek Darah Lab' },
  { type: 'observation', label: 'Observasi' },
];

export const MedicalRecordModal: React.FC<MedicalRecordModalProps> = ({
  isOpen,
  onClose,
  onSave,
  petId,
  petName,
  pets = [],
  initialRecord,
}) => {
  const [selectedPetId, setSelectedPetId] = useState(
    initialRecord?.petId || petId || pets[0]?.id || ''
  );
  const [type, setType] = useState<MedicalRecordType>(initialRecord?.type || 'vaccine');
  const [title, setTitle] = useState(initialRecord?.title || '');
  const [date, setDate] = useState(initialRecord?.date || new Date().toISOString().slice(0, 10));
  const [nextDueDate, setNextDueDate] = useState(initialRecord?.nextDueDate || '');
  const [clinicName, setClinicName] = useState(initialRecord?.clinicName || 'Harmony Animal Hospital');
  const [veterinarian, setVeterinarian] = useState(initialRecord?.veterinarian || '');
  const [cost, setCost] = useState<number | undefined>(initialRecord?.cost);
  const [completed, setCompleted] = useState<boolean>(initialRecord ? initialRecord.completed : true);
  const [notes, setNotes] = useState(initialRecord?.notes || '');

  // Synchronize state when initialRecord or isOpen changes
  useEffect(() => {
    if (initialRecord) {
      setSelectedPetId(initialRecord.petId || petId || pets[0]?.id || '');
      setType(initialRecord.type || 'vaccine');
      setTitle(initialRecord.title || '');
      setDate(initialRecord.date || new Date().toISOString().slice(0, 10));
      setNextDueDate(initialRecord.nextDueDate || '');
      setClinicName(initialRecord.clinicName || 'Harmony Animal Hospital');
      setVeterinarian(initialRecord.veterinarian || '');
      setCost(initialRecord.cost);
      setCompleted(typeof initialRecord.completed === 'boolean' ? initialRecord.completed : true);
      setNotes(initialRecord.notes || '');
    } else {
      setSelectedPetId(petId || pets[0]?.id || '');
      setType('vaccine');
      setTitle('');
      setDate(new Date().toISOString().slice(0, 10));
      setNextDueDate('');
      setClinicName('Harmony Animal Hospital');
      setVeterinarian('');
      setCost(undefined);
      setCompleted(true);
      setNotes('');
    }
  }, [initialRecord, isOpen, petId, pets]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPetId || !title.trim()) return;

    onSave({
      petId: selectedPetId,
      type,
      title: title.trim(),
      date,
      nextDueDate: nextDueDate || undefined,
      clinicName: clinicName.trim() || undefined,
      veterinarian: veterinarian.trim() || undefined,
      cost: cost ? Number(cost) : undefined,
      completed,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  const selectedPet = pets.find((p) => p.id === selectedPetId);
  const displayPetName = selectedPet?.name || petName || 'Hewan Peliharaan';

  if (!isOpen) return null;

  return (
    <div className="pet-module font-sans">
      <FullPageFormShell
        title={initialRecord ? 'Edit Rekam Medis' : `Catat Kesehatan ${displayPetName}`}
        icon={
          <div className="w-9 h-9 rounded-[2px] bg-[#A86438]/15 text-[#A86438] flex items-center justify-center">
            <Stethoscope className="w-4.5 h-4.5" />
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
              className="min-h-[48px] px-6 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-base font-semibold hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[48px] px-6 py-2.5 rounded-[2px] bg-[#A86438] text-white text-base font-semibold hover:bg-[#92542B] transition-colors shadow-xs active:scale-95 cursor-pointer"
            >
              Simpan Catatan
            </button>
          </>
        }
      >
        <div className="space-y-5 sm:space-y-6">
          {/* Target Pet Selector */}
          <div>
            <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
              Hewan <span className="text-[#C85A32]">*</span>
            </label>
            {pets.length > 0 ? (
              <select
                value={selectedPetId}
                onChange={(e) => setSelectedPetId(e.target.value)}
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
                Belum ada profil hewan terdaftar. Daftarkan profil hewan terlebih dahulu sebelum mencatat rekam medis.
              </div>
            )}
          </div>

          {/* Record Category */}
          <div>
            <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
              Kategori Rekam Medis
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {RECORD_TYPES.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  onClick={() => setType(t.type)}
                  className={`min-h-[48px] px-3.5 py-2.5 rounded-[2px] border text-sm sm:text-base font-semibold flex items-center justify-center text-center transition-colors cursor-pointer ${
                    type === t.type
                      ? 'border-[#A86438] bg-[#A86438]/10 text-[#A86438]'
                      : 'border-[#E4DCDB] dark:border-[#352F2B] text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                  }`}
                >
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
              Nama Tindakan / Vaksin <span className="text-[#C85A32]">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base sm:text-lg focus:outline-hidden focus:border-[#A86438]"
            />
          </div>

          {/* Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                Tanggal Pelaksanaan
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-sans tabular-nums text-base focus:outline-hidden focus:border-[#A86438]"
              />
            </div>
            <div>
              <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                Jadwal Berikutnya
              </label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-sans tabular-nums text-base focus:outline-hidden focus:border-[#A86438]"
              />
            </div>
          </div>

          {/* Clinic & Veterinarian */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                Klinik / Rumah Sakit Hewan
              </label>
              <input
                type="text"
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base focus:outline-hidden focus:border-[#A86438]"
              />
            </div>
            <div>
              <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                Nama Dokter Hewan
              </label>
              <input
                type="text"
                value={veterinarian}
                onChange={(e) => setVeterinarian(e.target.value)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base focus:outline-hidden focus:border-[#A86438]"
              />
            </div>
          </div>

          {/* Cost & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                Biaya (Rp)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={cost !== undefined ? cost : ''}
                onChange={(e) => setCost(e.target.value ? parseFloat(e.target.value) : undefined)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-sans tabular-nums text-base focus:outline-hidden focus:border-[#A86438]"
              />
            </div>
            <div>
              <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                Status Catatan
              </label>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setCompleted(true)}
                  className={`flex-1 min-h-[48px] px-4 py-2.5 rounded-[2px] border text-base font-semibold transition-colors cursor-pointer ${
                    completed
                      ? 'border-[#5B7A58] bg-[#5B7A58]/10 text-[#5B7A58]'
                      : 'border-[#E0D7CB] dark:border-[#38312B] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                  }`}
                >
                  Selesai
                </button>
                <button
                  type="button"
                  onClick={() => setCompleted(false)}
                  className={`flex-1 min-h-[48px] px-4 py-2.5 rounded-[2px] border text-base font-semibold transition-colors cursor-pointer ${
                    !completed
                      ? 'border-[#D9822B] bg-[#D9822B]/10 text-[#D9822B]'
                      : 'border-[#E0D7CB] dark:border-[#38312B] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                  }`}
                >
                  Jadwal Mendatang
                </button>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
              Observasi Klinis & Detail Resep
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-4 py-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base leading-relaxed focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
        </div>
      </FullPageFormShell>
    </div>
  );
};

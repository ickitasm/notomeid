/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Stethoscope } from 'lucide-react';
import { PetMedicalRecord, MedicalRecordType } from '../../types';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';

interface MedicalRecordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (record: Omit<PetMedicalRecord, 'id'>) => void;
  petId: string;
  petName: string;
  initialRecord?: PetMedicalRecord | null;
}

const RECORD_TYPES: { type: MedicalRecordType; label: string; icon: string }[] = [
  { type: 'vaccine', label: 'Vaksinasi', icon: '💉' },
  { type: 'checkup', label: 'Pemeriksaan Dokter', icon: '🩺' },
  { type: 'deworming', label: 'Obat Cacing & Parasit', icon: '🛡️' },
  { type: 'medication', label: 'Resep Obat', icon: '💊' },
  { type: 'surgery', label: 'Tindakan / Operasi', icon: '✂️' },
  { type: 'lab', label: 'Cek Darah Lab', icon: '🔬' },
];

export const MedicalRecordModal: React.FC<MedicalRecordModalProps> = ({
  isOpen,
  onClose,
  onSave,
  petId,
  petName,
  initialRecord,
}) => {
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
  }, [initialRecord, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    onSave({
      petId,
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

  return (
    <AdaptiveModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={initialRecord ? 'Edit Rekam Medis' : `Catat Kesehatan ${petName}`}
      subtitle="Pantau vaksinasi, pemeriksaan dokter hewan, dan jadwal booster rutin."
      icon={
        <div className="w-9 h-9 rounded-[2px] bg-[#A86438]/15 text-[#A86438] flex items-center justify-center">
          <Stethoscope className="w-4.5 h-4.5" />
        </div>
      }
      maxWidthClass="md:max-w-2xl"
      onSubmit={handleSubmit}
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
            className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#A86438] text-white text-xs sm:text-sm font-semibold hover:bg-[#92542B] transition-colors shadow-xs active:scale-95 cursor-pointer"
          >
            Simpan Catatan
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs sm:text-sm">
        {/* Record Category */}
        <div>
          <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Kategori Rekam Medis
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {RECORD_TYPES.map((t) => (
              <button
                key={t.type}
                type="button"
                onClick={() => setType(t.type)}
                className={`min-h-[42px] flex items-center gap-1.5 px-3 py-2 rounded-[2px] border text-xs font-medium transition-colors cursor-pointer ${
                  type === t.type
                    ? 'border-[#A86438] bg-[#A86438]/10 text-[#A86438] font-semibold'
                    : 'border-[#E4DCDB] dark:border-[#352F2B] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                }`}
              >
                <span>{t.icon}</span>
                <span className="truncate">{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Title */}
        <div>
          <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Nama Tindakan / Vaksin <span className="text-[#C85A32]">*</span>
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="cth. Booster Rabies Tahunan, Vaksin Inti FVRCP"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#A86438]"
          />
        </div>

        {/* Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Tanggal Pelaksanaan
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Jadwal Berikutnya (Booster)
            </label>
            <input
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
        </div>

        {/* Clinic & Veterinarian */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Klinik / Rumah Sakit Hewan
            </label>
            <input
              type="text"
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
              placeholder="cth. Klinik Hewan Harmoni"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Nama Dokter Hewan
            </label>
            <input
              type="text"
              value={veterinarian}
              onChange={(e) => setVeterinarian(e.target.value)}
              placeholder="drh. Sarah Wijaya"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
        </div>

        {/* Cost & Status */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Biaya (Rp)
            </label>
            <input
              type="number"
              min="0"
              step="1000"
              value={cost !== undefined ? cost : ''}
              onChange={(e) => setCost(e.target.value ? parseFloat(e.target.value) : undefined)}
              placeholder="cth. 250000"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono tabular-nums text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Status Catatan
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCompleted(true)}
                className={`flex-1 min-h-[44px] py-2 rounded-[2px] border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  completed
                    ? 'border-[#5B7A58] bg-[#5B7A58]/10 text-[#5B7A58] font-semibold'
                    : 'border-[#E0D7CB] dark:border-[#38312B] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                }`}
              >
                Selesai
              </button>
              <button
                type="button"
                onClick={() => setCompleted(false)}
                className={`flex-1 min-h-[44px] py-2 rounded-[2px] border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  !completed
                    ? 'border-[#D9822B] bg-[#D9822B]/10 text-[#D9822B] font-semibold'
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
          <label className="block text-xs font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Observasi Klinis & Detail Resep
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Instruksi dosis, berat saat pemeriksaan, saran dokter..."
            className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-xs sm:text-sm focus:outline-hidden focus:border-[#A86438]"
          />
        </div>
      </div>
    </AdaptiveModalShell>
  );
};

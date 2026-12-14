/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  HeartPulse,
  Plus,
  Syringe,
  Stethoscope,
  Calendar as CalendarIcon,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Edit2,
  Trash2,
  ShieldAlert,
  Pill,
  BarChart3,
} from 'lucide-react';
import { PetProfile, PetMedicalRecord, PetMedication, MedicalRecordType } from '../../types';
import { MiniCalendar, CalendarHighlight } from '../MiniCalendar';
import { PetModal } from './PetModal';
import { MedicalRecordModal } from './MedicalRecordModal';
import { MedicationModal } from './MedicationModal';
import { ConfirmDeleteModal } from '../Common/ConfirmDeleteModal';
import { FloatingActionCluster } from '../Common/FloatingActionCluster';
import { KpiSummaryDialog } from '../Common/KpiSummaryDialog';
import { translations, Language } from '../../lib/translations';

interface PetViewProps {
  pets: PetProfile[];
  medicalRecords: PetMedicalRecord[];
  medications: PetMedication[];
  onAddPet: (pet: Omit<PetProfile, 'id'>) => PetProfile;
  onUpdatePet: (id: string, updates: Partial<PetProfile>) => void;
  onDeletePet: (id: string) => void;
  onAddMedicalRecord: (record: Omit<PetMedicalRecord, 'id'>) => PetMedicalRecord;
  onUpdateMedicalRecord: (id: string, updates: Partial<PetMedicalRecord>) => void;
  onDeleteMedicalRecord: (id: string) => void;
  onAddMedication: (med: Omit<PetMedication, 'id'>) => PetMedication;
  onUpdateMedication: (id: string, updates: Partial<PetMedication>) => void;
  onDeleteMedication: (id: string) => void;
  language?: Language;
}

export const PetView: React.FC<PetViewProps> = ({
  pets,
  medicalRecords,
  medications,
  onAddPet,
  onUpdatePet,
  onDeletePet,
  onAddMedicalRecord,
  onUpdateMedicalRecord,
  onDeleteMedicalRecord,
  onAddMedication,
  onUpdateMedication,
  onDeleteMedication,
  language = 'id',
}) => {
  const t = translations[language].pets;
  const [activePetId, setActivePetId] = useState<string>(() => pets[0]?.id || '');
  const [selectedRecordType, setSelectedRecordType] = useState<MedicalRecordType | 'all'>('all');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mobileTab, setMobileTab] = useState<'records' | 'schedule'>('records');

  // Unified full-page form state (guarantees mutually exclusive routing)
  const [activeForm, setActiveForm] = useState<
    | { kind: 'pet'; editing: boolean }
    | { kind: 'record'; record: PetMedicalRecord | null }
    | { kind: 'medication'; medication: PetMedication | null }
    | null
  >(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'pet' | 'record' | 'medication';
    id: string;
    name: string;
  } | null>(null);
  const [isKpiOpen, setIsKpiOpen] = useState(false);

  const formatPetWeight = (weightKg: number) => {
    if (weightKg > 0 && weightKg < 1) {
      return `${Math.round(weightKg * 1000)} g`;
    }
    return `${Number(weightKg.toFixed(2))} kg`;
  };

  // Fallback to first pet if active was deleted
  const currentPet = useMemo(() => {
    return pets.find((p) => p.id === activePetId) || pets[0] || null;
  }, [pets, activePetId]);

  // Records for current pet
  const currentRecords = useMemo(() => {
    if (!currentPet) return [];
    return medicalRecords.filter((r) => r.petId === currentPet.id);
  }, [medicalRecords, currentPet]);

  // Meds for current pet
  const currentMeds = useMemo(() => {
    if (!currentPet) return [];
    return medications.filter((m) => m.petId === currentPet.id);
  }, [medications, currentPet]);

  // Calendar highlights: upcoming due dates and appointment days
  const calendarHighlights = useMemo(() => {
    const map: Record<string, CalendarHighlight> = {};
    currentRecords.forEach((r) => {
      if (r.nextDueDate) {
        map[r.nextDueDate] = {
          color: '#A86438',
          label: `Jatuh Tempo: ${r.title}`,
        };
      }
      if (!r.completed && r.date) {
        map[r.date] = {
          color: '#D9822B',
          label: `Jadwal Dokter: ${r.title}`,
        };
      }
    });
    return map;
  }, [currentRecords]);

  // Upcoming items across all records
  const upcomingAlerts = useMemo(() => {
    const today = new Date('2026-11-03');
    return currentRecords.filter((r) => {
      if (!r.completed) return true;
      if (r.nextDueDate) {
        const dueDate = new Date(r.nextDueDate);
        const diffDays = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        return diffDays >= 0 && diffDays <= 45;
      }
      return false;
    });
  }, [currentRecords]);

  // Calculate age string
  const calculateAge = (birthDateStr: string) => {
    try {
      const birth = new Date(birthDateStr);
      const now = new Date('2026-11-03');
      let years = now.getFullYear() - birth.getFullYear();
      let months = now.getMonth() - birth.getMonth();
      if (months < 0) {
        years--;
        months += 12;
      }
      if (years <= 0) return `${months} bln`;
      return `${years} thn ${months} bln`;
    } catch {
      return '';
    }
  };

  const filteredRecords = useMemo(() => {
    if (selectedRecordType === 'all') return currentRecords;
    return currentRecords.filter((r) => r.type === selectedRecordType);
  }, [currentRecords, selectedRecordType]);

  const handleEditRecord = (record: PetMedicalRecord) => {
    setActiveForm({ kind: 'record', record });
  };

  const handleSaveRecord = (data: Omit<PetMedicalRecord, 'id'>) => {
    const editingRecord = activeForm?.kind === 'record' ? activeForm.record : null;
    if (editingRecord) {
      onUpdateMedicalRecord(editingRecord.id, data);
    } else {
      onAddMedicalRecord(data);
    }
    if (data.petId && data.petId !== activePetId) {
      setActivePetId(data.petId);
    }
    setActiveForm(null);
  };

  const handleOpenAddMedication = () => {
    setActiveForm({ kind: 'medication', medication: null });
  };

  const handleEditMedication = (med: PetMedication) => {
    setActiveForm({ kind: 'medication', medication: med });
  };

  const handleSaveMedication = (data: Omit<PetMedication, 'id'>) => {
    const editingMedication = activeForm?.kind === 'medication' ? activeForm.medication : null;
    if (editingMedication) {
      onUpdateMedication(editingMedication.id, data);
    } else {
      onAddMedication(data);
    }
    if (data.petId && data.petId !== activePetId) {
      setActivePetId(data.petId);
    }
    setActiveForm(null);
  };

  const activeMedsCount = useMemo(
    () => currentMeds.filter((m) => m.isActive).length,
    [currentMeds]
  );

  const recordTypeLabels: Record<MedicalRecordType, string> = {
    vaccine: t.vaccine,
    checkup: t.checkup,
    deworming: t.deworming,
    medication: t.medication,
    surgery: t.surgery,
    grooming: t.grooming,
    lab: t.lab,
    observation: t.observation,
  };

  return (
    <div className="pet-module font-sans space-y-3 lg:space-y-6 pb-36 md:pb-24 w-full min-w-0">
      {activeForm?.kind === 'pet' ? (
        <PetModal
          key={activeForm.editing && currentPet ? currentPet.id : 'new-pet'}
          isOpen={true}
          onClose={() => setActiveForm(null)}
          onSave={(data) => {
            if (activeForm.editing && currentPet) {
              onUpdatePet(currentPet.id, data);
            } else {
              const newPet = onAddPet(data);
              setActivePetId(newPet.id);
            }
            setActiveForm(null);
          }}
          initialPet={activeForm.editing ? currentPet : null}
        />
      ) : activeForm?.kind === 'record' ? (
        <MedicalRecordModal
          key={activeForm.record ? activeForm.record.id : 'new-record'}
          isOpen={true}
          onClose={() => setActiveForm(null)}
          onSave={handleSaveRecord}
          petId={currentPet?.id || ''}
          petName={currentPet?.name || 'Hewan Peliharaan'}
          pets={pets}
          initialRecord={activeForm.record}
        />
      ) : activeForm?.kind === 'medication' ? (
        <MedicationModal
          key={activeForm.medication ? activeForm.medication.id : 'new-medication'}
          isOpen={true}
          onClose={() => setActiveForm(null)}
          onSave={handleSaveMedication}
          petId={currentPet?.id || ''}
          petName={currentPet?.name || 'Hewan Peliharaan'}
          pets={pets}
          initialMedication={activeForm.medication}
          language={language}
        />
      ) : (
        <>
          {!currentPet ? (
            <div className="py-14 sm:py-16 px-6 text-center rounded-[2px] border border-dashed border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815]">
              <HeartPulse className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#A86438] mb-4" />
              <h3 className="text-xl sm:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                Belum Ada Profil Hewan Peliharaan
              </h3>
              <p className="text-base text-[#7B6F63] dark:text-[#9F9184] mt-2 max-w-md mx-auto leading-relaxed">
                Daftarkan anjing, kucing, kelinci, atau hewan peliharaan lainnya untuk mencatat riwayat vaksin, booster, dan rekam medis.
              </p>
              <button
                type="button"
                onClick={() => setActiveForm({ kind: 'pet', editing: false })}
                className="mt-6 min-h-[46px] px-6 py-2.5 rounded-[2px] bg-[#A86438] hover:bg-[#92542B] text-white text-base font-semibold transition-all shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer active:scale-95"
              >
                <Plus className="w-5 h-5 md:hidden" />
                <span>Daftarkan Hewan Pertama</span>
              </button>
            </div>
          ) : (
            <>
              {/* Two Column Proportional Split: Left Profile & Care Schedule (5 cols) | Right Medical Timeline & Prescriptions (7 cols) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 lg:gap-7 items-start w-full min-w-0">
                {/* Left Column (5 cols): Pet Switcher, Flush Profile + Care Mini-Calendar, Tip & Alerts */}
                <div className="lg:col-span-5 lg:sticky lg:top-6 min-w-0">
                  {/* Pet Switcher Bar directly above profile card */}
                  <div className="mb-1.5 sm:mb-2 flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 scrollbar-none w-full min-w-0 max-w-full touch-pan-x">
                    {pets.map((pet) => {
                      const isActive = pet.id === currentPet.id;
                      const speciesIcon = pet.species === 'dog' ? '🐕' : pet.species === 'cat' ? '🐈' : pet.species === 'bird' ? '🦜' : '🐇';
                      return (
                        <button
                          key={pet.id}
                          type="button"
                          onClick={() => setActivePetId(pet.id)}
                          className={`min-h-[38px] sm:min-h-[44px] flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-[2px] border text-xs sm:text-sm lg:text-base font-semibold transition-all whitespace-nowrap cursor-pointer shrink-0 touch-manipulation ${
                            isActive
                              ? 'border-[#A86438] bg-[#A86438]/10 text-[#A86438] shadow-xs'
                              : 'border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#6F645A] dark:text-[#A89C90] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C]'
                          }`}
                        >
                          <span className="text-sm sm:text-base">{speciesIcon}</span>
                          <span>{pet.name}</span>
                          <span className="text-xs sm:text-sm font-normal text-[#8F8275]">· {pet.breed}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Combined Profile + Calendar Unit (flush on desktop lg:) */}
                  <div className="space-y-2.5 lg:space-y-0">
                    {/* Pet Biography Showcase Card */}
                    <div className="rounded-[2px] lg:rounded-b-none lg:border-b-0 border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-3 sm:p-5 lg:p-6 shadow-xs">
                      <div className="flex items-start justify-between gap-2 sm:gap-3">
                        <div className="flex items-start gap-2.5 sm:gap-3.5 min-w-0">
                          {/* Pet Avatar with styled fallback */}
                          <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-[2px] overflow-hidden shrink-0 border border-[#E0D7CB] dark:border-[#38312B] bg-[#F7F2EB] dark:bg-[#25201C] flex items-center justify-center shadow-xs">
                            {currentPet.avatarUrl ? (
                              <img
                                src={currentPet.avatarUrl}
                                alt={currentPet.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-2xl sm:text-4xl">
                                {currentPet.species === 'dog' ? '🐕' : currentPet.species === 'cat' ? '🐈' : '🐾'}
                              </span>
                            )}
                          </div>

                          {/* Core Identity */}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
                              <h2 className="text-lg sm:text-2xl lg:text-3xl font-bold leading-tight text-[#2B241E] dark:text-[#EFE9E2] truncate">
                                {currentPet.name}
                              </h2>
                              <span className="text-xs sm:text-sm lg:text-base font-medium text-[#7B6F63]">
                                ({currentPet.gender === 'male' ? 'Jantan' : 'Betina'})
                              </span>
                            </div>

                            {/* Unboxed metadata row */}
                            <div className="flex items-center flex-wrap gap-x-1.5 sm:gap-x-2 gap-y-0.5 sm:gap-y-1 text-xs sm:text-sm lg:text-base text-[#7B6F63] dark:text-[#9F9184] mt-0.5 sm:mt-1 font-sans tabular-nums">
                              <span>{currentPet.breed}</span>
                              <span>·</span>
                              <span>{calculateAge(currentPet.birthDate)}</span>
                              <span>·</span>
                              <span className="text-[#2B241E] dark:text-[#EFE9E2] font-semibold">
                                {formatPetWeight(currentPet.weightKg)}
                              </span>
                            </div>
                            {currentPet.microchipId && (
                              <div className="text-xs sm:text-sm font-sans text-[#8F8275] mt-0.5 sm:mt-1 truncate">
                                Microchip #{currentPet.microchipId}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Quick Pet Management Actions */}
                        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveForm({ kind: 'pet', editing: true })}
                            className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] lg:min-h-[40px] lg:min-w-[40px] flex items-center justify-center rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] text-[#7B6F63] hover:text-[#2B241E] transition-colors cursor-pointer"
                            title="Edit profil hewan"
                          >
                            <Edit2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          </button>
                          {pets.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: 'pet', id: currentPet.id, name: currentPet.name })}
                              className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] lg:min-h-[40px] lg:min-w-[40px] flex items-center justify-center rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[#7B6F63] hover:text-rose-600 transition-colors cursor-pointer"
                              title="Hapus profil hewan"
                            >
                              <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Allergies & Clinic Warning */}
                      <div className="mt-2 sm:mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm lg:text-base">
                        {currentPet.allergies.length > 0 ? (
                          <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-2 py-1 sm:px-3 sm:py-1.5 rounded-[2px] border border-amber-200 dark:border-amber-900/40">
                            <ShieldAlert className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                            <span>Alergi: {currentPet.allergies.join(', ')}</span>
                          </div>
                        ) : (
                          <span className="text-[#8F8275] text-xs sm:text-sm lg:text-base">{t.noAllergies}</span>
                        )}

                        {currentPet.vetClinicName && (
                          <div className="flex items-center gap-1.5 text-[#7B6F63] text-xs sm:text-sm lg:text-base">
                            <Stethoscope className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#A86438] shrink-0" />
                            <span>{currentPet.vetClinicName}</span>
                          </div>
                        )}
                      </div>

                      {/* Dietary note if present */}
                      {currentPet.dietaryNotes && (
                        <div className="mt-2.5 sm:mt-4 pt-2.5 sm:pt-3.5 border-t border-[#EAE2D8] dark:border-[#2E2823] text-xs sm:text-sm lg:text-base text-[#6F645A] dark:text-[#A89C90] italic leading-relaxed">
                          "{currentPet.dietaryNotes}"
                        </div>
                      )}
                    </div>

                    {/* Mobile Segmented Switcher (Visible on mobile/tablet, hidden on desktop lg:) */}
                    <div className="lg:hidden flex items-center p-1 bg-[#EAE2D7] dark:bg-[#25201C] rounded-[2px] text-xs sm:text-sm font-semibold">
                      <button
                        type="button"
                        onClick={() => setMobileTab('records')}
                        className={`flex-1 py-2 rounded-[2px] transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer touch-manipulation ${
                          mobileTab === 'records'
                            ? 'bg-white dark:bg-[#161311] text-[#2B241E] dark:text-[#EFE9E2] shadow-xs'
                            : 'text-[#7B6F63] dark:text-[#9F9184]'
                        }`}
                      >
                        <HeartPulse className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#A86438]" />
                        <span>Rekam Medis & Obat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileTab('schedule')}
                        className={`flex-1 py-2 rounded-[2px] transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer touch-manipulation ${
                          mobileTab === 'schedule'
                            ? 'bg-white dark:bg-[#161311] text-[#2B241E] dark:text-[#EFE9E2] shadow-xs'
                            : 'text-[#7B6F63] dark:text-[#9F9184]'
                        }`}
                      >
                        <CalendarIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#A86438]" />
                        <span>Jadwal & Vaksin</span>
                      </button>
                    </div>

                    {/* Embedded Pet Care Mini-Calendar */}
                    <div className={mobileTab === 'schedule' ? 'block' : 'hidden lg:block'}>
                      <div className="rounded-[2px] lg:rounded-t-none border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-5 sm:p-6 shadow-xs">
                        <div className="mb-4">
                          <h3 className="text-lg sm:text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                            {t.careSchedule}
                          </h3>
                          <p className="text-sm text-[#7B6F63] dark:text-[#9F9184] mt-1">
                            {t.careScheduleSub}
                          </p>
                        </div>

                        <MiniCalendar
                          selectedDate={selectedCalendarDate}
                          onSelectDate={setSelectedCalendarDate}
                          highlights={calendarHighlights}
                          variant="pet"
                          className="border-0 p-0 bg-transparent"
                        />

                        {/* Selected Date Context in Pet Care */}
                        <div className="mt-4 pt-3.5 border-t border-[#E4DCDB] dark:border-[#352F2B]">
                          <div className="text-sm sm:text-base font-semibold text-[#2B241E] dark:text-[#EFE9E2] mb-2">
                            {t.careItemsOn} {selectedCalendarDate}
                          </div>

                          {(() => {
                            const dayRecords = currentRecords.filter(
                              (r) => r.nextDueDate === selectedCalendarDate || (!r.completed && r.date === selectedCalendarDate)
                            );

                            if (dayRecords.length === 0) {
                              return (
                                <div className="text-sm text-[#7B6F63] italic py-1">
                                  {t.noAppointments}
                                </div>
                              );
                            }

                            return (
                              <div className="space-y-2">
                                {dayRecords.map((r) => (
                                  <div
                                    key={r.id}
                                    className="p-3 rounded-[2px] bg-[#FAF7F2] dark:bg-[#25201C] border border-[#E9E1D6] dark:border-[#38302A] text-sm"
                                  >
                                    <div className="font-semibold text-[#A86438]">{r.title}</div>
                                    <div className="text-xs sm:text-sm text-[#7B6F63] mt-0.5">
                                      {r.nextDueDate === selectedCalendarDate ? 'Jadwal Booster' : 'Jadwal Pemeriksaan Dokter'}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Quick Pet Health Tip Card (below combined profile + calendar unit) */}
                  <div className={`mt-5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#F7F2EB] dark:bg-[#221C18] p-4 sm:p-5 text-sm sm:text-base text-[#594E44] dark:text-[#C5B8AA] space-y-1.5 ${mobileTab === 'schedule' ? 'block' : 'hidden lg:block'}`}>
                    <div className="font-bold text-base sm:text-lg text-[#2B241E] dark:text-[#EFE9E2]">
                      {t.preventiveTip}
                    </div>
                    <p className="leading-relaxed text-sm sm:text-base">
                      {t.preventiveTipDesc}
                    </p>
                  </div>

                  {/* Upcoming Reminders Alert Bar (below combined profile + calendar + tip unit) */}
                  {upcomingAlerts.length > 0 && (
                    <div className="mt-2.5 lg:mt-5 p-3.5 sm:p-5 rounded-[2px] border border-[#D9822B]/40 bg-[#FAF4ED] dark:bg-[#251F19] text-sm space-y-2.5 sm:space-y-3 shadow-xs">
                      <div className="flex items-center gap-2 font-bold text-[#D9822B] text-sm sm:text-base">
                        <AlertTriangle className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />
                        <span>{t.upcomingReminders}</span>
                      </div>
                      <div className="space-y-2">
                        {upcomingAlerts.map((rec) => (
                          <div
                            key={rec.id}
                            className="flex items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-[2px] bg-white/70 dark:bg-[#1C1815]/70 border border-[#EAE2D8] dark:border-[#38312B]"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2] truncate">
                                {rec.title}
                              </div>
                              <div className="text-xs sm:text-sm font-sans tabular-nums text-[#7B6F63] mt-0.5">
                                Jatuh Tempo: {rec.nextDueDate || rec.date}
                              </div>
                            </div>
                            {!rec.completed && (
                              <button
                                type="button"
                                onClick={() => onUpdateMedicalRecord(rec.id, { completed: true })}
                                className="min-h-[34px] sm:min-h-[38px] px-3 py-1.5 rounded-[2px] bg-[#5B7A58] text-white text-xs sm:text-sm font-semibold hover:bg-[#4D674A] transition-colors shrink-0 whitespace-nowrap cursor-pointer"
                              >
                                Selesai
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column (7 cols): Medical Records & Medications */}
                <div className={`lg:col-span-7 space-y-3.5 lg:space-y-6 w-full min-w-0 ${mobileTab === 'records' ? 'block' : 'hidden lg:block'}`}>
                  {/* Medical History Section (Solid Card Container matching Obat / Suplemen) */}
                  <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-3.5 sm:p-6 shadow-xs min-w-0">
                    <div className="pb-3 sm:pb-4 border-b border-[#EAE2D8] dark:border-[#2E2823] space-y-3 sm:space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <HeartPulse className="w-5 h-5 text-[#A86438] shrink-0" />
                          <h3 className="text-xl sm:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                            {t.medicalTimeline} ({currentRecords.length})
                          </h3>
                        </div>

                        <button
                          type="button"
                          onClick={() => setActiveForm({ kind: 'record', record: null })}
                          className="hidden md:inline-flex items-center justify-center min-h-[42px] px-4 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-sm sm:text-base font-semibold text-[#2B241E] dark:text-[#EFE9E2] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-95 shadow-xs"
                        >
                          Tambah Rekam Medis
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveForm({ kind: 'record', record: null })}
                          aria-label="Tambah Rekam Medis"
                          title="Tambah Rekam Medis"
                          className="md:hidden min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#A86438] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] transition-all shrink-0 cursor-pointer active:scale-95 shadow-xs"
                        >
                          <Plus className="w-5 h-5" />
                        </button>
                      </div>

                      {/* Full-width category filter bar */}
                      <div className="w-full min-w-0">
                        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none w-full min-w-0 touch-pan-x">
                          {([
                            { id: 'all', label: t.allRecords },
                            { id: 'vaccine', label: t.vaccine },
                            { id: 'checkup', label: t.checkup },
                            { id: 'deworming', label: t.deworming },
                            { id: 'medication', label: t.medication },
                            { id: 'observation', label: t.observation },
                          ] as const).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setSelectedRecordType(tab.id as MedicalRecordType | 'all')}
                              className={`min-h-[40px] sm:min-h-[44px] px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-[2px] text-sm sm:text-base font-semibold transition-colors whitespace-nowrap cursor-pointer shrink-0 touch-manipulation active:scale-95 ${
                                selectedRecordType === tab.id
                                  ? 'bg-[#A86438] text-white shadow-xs'
                                  : 'border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#6F645A] dark:text-[#A89C90] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {filteredRecords.length === 0 ? (
                      <div className="py-7 sm:py-12 px-4 text-center">
                        <HeartPulse className="w-12 h-12 mx-auto text-[#A86438] mb-3.5" />
                        <h4 className="text-xl sm:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                          Belum Ada Rekam Medis
                        </h4>
                        <p className="text-base text-[#7B6F63] dark:text-[#9F9184] mt-2 max-w-md mx-auto leading-relaxed">
                          Belum ada catatan medis untuk kategori ini. Tambahkan riwayat vaksin, pemeriksaan dokter, atau perawatan terbaru.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveForm({ kind: 'record', record: null })}
                          className="mt-5 min-h-[46px] px-6 py-2.5 rounded-[2px] bg-[#A86438] hover:bg-[#92542B] text-white text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors active:scale-95"
                        >
                          <Plus className="w-5 h-5 md:hidden" />
                          <span>Tambah Rekam Medis</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3 sm:space-y-4 mt-3.5 sm:mt-5">
                        {filteredRecords.map((record) => (
                          <div
                            key={record.id}
                            className="p-4 sm:p-5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2]/50 dark:bg-[#221D19]/60 space-y-3 hover:border-[#A86438]/40 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-semibold text-[#A86438]">
                                    {recordTypeLabels[record.type] || record.type}
                                  </span>
                                  <span className="text-sm text-[#8F8275]">·</span>
                                  <span className="text-sm font-sans tabular-nums text-[#7B6F63]">
                                    {record.date}
                                  </span>
                                  {record.completed ? (
                                    <span className="inline-flex items-center gap-1.5 text-sm text-[#5B7A58] font-medium">
                                      <CheckCircle2 className="w-4 h-4" /> Selesai
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 text-sm text-[#D9822B] font-medium">
                                      <Clock className="w-4 h-4" /> Dijadwalkan
                                    </span>
                                  )}
                                </div>

                                <h4 className="text-lg sm:text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2] mt-1.5">
                                  {record.title}
                                </h4>
                              </div>

                              {/* Record Actions */}
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleEditRecord(record)}
                                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-[2px] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] text-[#7B6F63] transition-colors cursor-pointer"
                                  title="Edit catatan"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget({ type: 'record', id: record.id, name: record.title })}
                                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-[2px] hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[#7B6F63] hover:text-rose-600 transition-colors cursor-pointer"
                                  title="Hapus catatan"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {/* Metadata strip */}
                            {(record.clinicName || record.veterinarian || record.cost !== undefined) && (
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm sm:text-base leading-relaxed text-[#6F645A] dark:text-[#A89C90]">
                                {record.clinicName && (
                                  <span>Klinik: <strong>{record.clinicName}</strong></span>
                                )}
                                {record.veterinarian && (
                                  <span>Dokter: <strong>{record.veterinarian}</strong></span>
                                )}
                                {record.cost !== undefined && (
                                  <span className="font-sans tabular-nums">Biaya: <strong>Rp {record.cost.toLocaleString('id-ID')}</strong></span>
                                )}
                              </div>
                            )}

                            {/* Next Due Date Booster Banner */}
                            {record.nextDueDate && (
                              <div className="flex items-center gap-2 text-sm sm:text-base font-sans tabular-nums text-[#A86438] bg-[#F7F2EB] dark:bg-[#25201C] px-3.5 py-2 rounded-[2px]">
                                <CalendarIcon className="w-4 h-4 shrink-0" />
                                <span>{t.boosterDue}: <strong>{record.nextDueDate}</strong></span>
                              </div>
                            )}

                            {record.notes && (
                              <p className="text-sm sm:text-base text-[#7B6F63] dark:text-[#9F9184] italic pt-1 leading-relaxed">
                                "{record.notes}"
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Active Medications & Preventive Chews (Unified Solid Card Container) */}
                  <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-3.5 sm:p-6 shadow-xs min-w-0">
                    <div className="flex items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-[#EAE2D8] dark:border-[#2E2823]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Pill className="w-5 h-5 text-[#A86438] shrink-0" />
                        <h3 className="text-xl sm:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                          {t.prescriptions} ({currentMeds.length})
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={handleOpenAddMedication}
                        className="hidden md:inline-flex items-center justify-center min-h-[42px] px-4 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-sm sm:text-base font-semibold text-[#2B241E] dark:text-[#EFE9E2] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-95 shadow-xs"
                      >
                        {t.addMedication}
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenAddMedication}
                        aria-label={t.addMedication}
                        title={t.addMedication}
                        className="md:hidden min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#A86438] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] transition-all shrink-0 cursor-pointer active:scale-95 shadow-xs"
                      >
                        <Plus className="w-5 h-5" />
                      </button>
                    </div>

                    {currentMeds.length === 0 ? (
                      <div className="py-7 sm:py-12 px-4 text-center">
                        <Pill className="w-12 h-12 mx-auto text-[#A86438] mb-3.5" />
                        <h4 className="text-xl sm:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                          Belum Ada Obat / Suplemen
                        </h4>
                        <p className="text-base text-[#7B6F63] dark:text-[#9F9184] mt-2 max-w-md mx-auto leading-relaxed">
                          Belum ada obat atau suplemen yang dicatat untuk {currentPet.name}.
                        </p>
                        <button
                          type="button"
                          onClick={handleOpenAddMedication}
                          className="mt-5 min-h-[46px] px-6 py-2.5 rounded-[2px] bg-[#A86438] hover:bg-[#92542B] text-white text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors active:scale-95"
                        >
                          <Plus className="w-5 h-5 md:hidden" />
                          <span>{t.addMedication}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#EAE2D8] dark:divide-[#2E2823] mt-1.5 sm:mt-2">
                        {currentMeds.map((med) => (
                          <div key={med.id} className="py-4 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-lg sm:text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                                  {med.name}
                                </span>
                                <span className={`text-xs sm:text-sm px-2.5 py-0.5 rounded-[2px] font-semibold ${med.isActive ? 'bg-[#5B7A58]/15 text-[#5B7A58]' : 'bg-[#E0D7CB] text-[#7B6F63]'}`}>
                                  {med.isActive ? 'Aktif' : 'Selesai'}
                                </span>
                              </div>
                              <div className="text-sm sm:text-base leading-relaxed text-[#6F645A] dark:text-[#A89C90] font-sans mt-1">
                                {med.dosage} · {med.frequency}
                              </div>
                              {med.notes && (
                                <div className="text-sm sm:text-base leading-relaxed text-[#7B6F63] dark:text-[#9F9184] italic mt-1">
                                  {med.notes}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleEditMedication(med)}
                                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-[2px] text-[#8F8275] hover:text-[#A86438] hover:bg-[#A86438]/10 transition-colors cursor-pointer"
                                title="Edit pengobatan"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateMedication(med.id, { isActive: !med.isActive })}
                                className={`min-h-[38px] px-3 py-1.5 rounded-[2px] text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                                  med.isActive
                                    ? 'border-[#E0D7CB] dark:border-[#38312B] text-[#7B6F63] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                                    : 'border-[#5B7A58]/30 bg-[#5B7A58]/10 text-[#5B7A58] hover:bg-[#5B7A58]/20'
                                }`}
                              >
                                {med.isActive ? 'Jeda' : 'Aktifkan'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget({ type: 'medication', id: med.id, name: med.name })}
                                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-[2px] text-[#8F8275] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                                title="Hapus pengobatan"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
          {/* Bottom-Right Dual FAB Stack with 3-Option Speed Dial */}
          <FloatingActionCluster
            primaryLabel={t.speedDialTitle}
            primaryIcon={<Plus className="w-6 h-6" />}
            primaryAccentClass="bg-[#A86438] hover:bg-[#92542B]"
            kpiLabel={t.kpiBtnLabel}
            onKpiClick={() => setIsKpiOpen(true)}
            speedDialOptions={[
              {
                id: 'medical-record',
                label: t.speedDialRecord,
                icon: <Syringe className="w-4.5 h-4.5" />,
                accentClass: 'bg-[#A86438] hover:bg-[#92542B]',
                onClick: () => setActiveForm({ kind: 'record', record: null }),
              },
              {
                id: 'medication',
                label: t.speedDialMed,
                icon: <Pill className="w-4.5 h-4.5" />,
                accentClass: 'bg-[#5B7A58] hover:bg-[#4D674A]',
                onClick: () => setActiveForm({ kind: 'medication', medication: null }),
              },
              {
                id: 'new-pet',
                label: t.speedDialPet,
                icon: <HeartPulse className="w-4.5 h-4.5" />,
                accentClass: 'bg-[#C4933F] hover:bg-[#AE7F30]',
                onClick: () => setActiveForm({ kind: 'pet', editing: false }),
              },
            ]}
          />
        </>
      )}

      {/* Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          if (deleteTarget.type === 'pet') {
            onDeletePet(deleteTarget.id);
          } else if (deleteTarget.type === 'record') {
            onDeleteMedicalRecord(deleteTarget.id);
          } else if (deleteTarget.type === 'medication') {
            onDeleteMedication(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
        title={
          deleteTarget?.type === 'pet'
            ? 'Hapus Profil Peliharaan?'
            : deleteTarget?.type === 'record'
            ? 'Hapus Rekam Medis?'
            : 'Hapus Pengobatan?'
        }
        itemName={deleteTarget?.name}
        description={
          deleteTarget?.type === 'pet'
            ? 'Profil peliharaan beserta riwayat medis dan pengobatannya akan dihapus permanen.'
            : deleteTarget?.type === 'record'
            ? 'Catatan medis ini akan dihapus dari riwayat kesehatan peliharaan.'
            : 'Pengobatan ini akan dihapus dari daftar resep peliharaan.'
        }
        confirmText="Hapus"
        cancelText="Batal"
      />

      {/* Minimalist KPI Summary Dialog (Pet Health Status & Upcoming Reminders) */}
      <KpiSummaryDialog
        isOpen={isKpiOpen}
        onClose={() => setIsKpiOpen(false)}
        title={t.kpiTitle}
        subtitle={
          currentPet
            ? `${currentPet.name} · ${formatPetWeight(currentPet.weightKg)}`
            : undefined
        }
        icon={<BarChart3 className="w-4.5 h-4.5 text-[#A86438]" />}
        maxWidthClass="max-w-xl"
        closeLabel="Tutup"
      >
        <div className="pet-module font-sans space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
              <div className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                {t.kpiTotalPets}
              </div>
              <div className="mt-1 text-2xl font-bold font-sans tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                {pets.length}
              </div>
            </div>
            <div className="p-3.5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
              <div className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                {t.kpiActiveMeds}
              </div>
              <div className="mt-1 text-2xl font-bold font-sans tabular-nums text-[#5B7A58]">
                {activeMedsCount}
              </div>
            </div>
            <div className="p-3.5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
              <div className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                {t.kpiTotalRecords}
              </div>
              <div className="mt-1 text-2xl font-bold font-sans tabular-nums text-[#A86438]">
                {currentRecords.length}
              </div>
            </div>
            <div className="p-3.5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
              <div className="text-xs sm:text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                {t.kpiUpcomingDue}
              </div>
              <div className="mt-1 text-2xl font-bold font-sans tabular-nums text-[#D9822B]">
                {upcomingAlerts.length}
              </div>
            </div>
          </div>

          {currentPet && (currentPet.vetClinicName || currentPet.microchipId) && (
            <div className="p-3.5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19] flex flex-wrap items-center justify-between gap-2 text-sm">
              {currentPet.vetClinicName && (
                <div className="flex items-center gap-1.5 text-[#594E44] dark:text-[#C5B8AA]">
                  <Stethoscope className="w-4 h-4 text-[#A86438]" />
                  <span>{t.primaryClinic}: <strong>{currentPet.vetClinicName}</strong></span>
                </div>
              )}
              {currentPet.microchipId && (
                <span className="font-sans text-sm text-[#7B6F63] dark:text-[#9F9184]">
                  Chip #{currentPet.microchipId}
                </span>
              )}
            </div>
          )}

          <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19] p-4 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-base text-[#D9822B]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{t.upcomingReminders}</span>
            </div>
            {upcomingAlerts.length === 0 ? (
              <p className="text-sm text-[#7B6F63] dark:text-[#9F9184] italic py-1">
                {t.noRemindersText}
              </p>
            ) : (
              <div className="space-y-2">
                {upcomingAlerts.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-[2px] bg-white/80 dark:bg-[#1C1815] border border-[#EAE2D8] dark:border-[#38312B] text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                        {rec.title}
                      </div>
                      <div className="text-xs sm:text-sm font-sans tabular-nums text-[#7B6F63] mt-0.5">
                        Jatuh Tempo: {rec.nextDueDate || rec.date}
                      </div>
                    </div>
                    {!rec.completed && (
                      <button
                        type="button"
                        onClick={() => onUpdateMedicalRecord(rec.id, { completed: true })}
                        className="min-h-[36px] px-3 py-1 rounded-[2px] bg-[#5B7A58] text-white text-xs sm:text-sm font-semibold hover:bg-[#4D674A] transition-colors shrink-0 whitespace-nowrap cursor-pointer"
                      >
                        Selesai
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </KpiSummaryDialog>

    </div>
  );
};

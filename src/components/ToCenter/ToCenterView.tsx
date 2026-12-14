/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  HelpCircle,
  BookOpen,
  ShieldCheck,
  Sparkles,
  MessageSquarePlus,
  Plus,
  Edit2,
  Trash2,
  Calendar,
  Rocket,
  Wrench,
  Palette,
  Lock,
  Send,
  CheckCircle2,
  Database,
  Copy,
  Check,
  Sun,
  Coffee,
  Trees,
  ArrowRight,
  RefreshCw,
  Clock,
  X,
} from 'lucide-react';
import {
  AppFeedback,
  AppFeedbackCategory,
  AppFeedbackStatus,
  AppLog,
  AppLogCategory,
  AppLogPortal,
  ThemeMode,
  ToCenterPageId,
} from '../../types';
import { AppUser } from '../../hooks/useAuth';
import { TO_CENTER_SQL_SCRIPT } from '../../hooks/useToCenter';
import { BrandLogo } from '../Brand/BrandLogo';
import { InfoHint } from '../Common/InfoHint';
import { ProfileMenu } from '../Navigation';
import {
  PRIVACY_POLICY_DATA,
  QNA_DATA,
  TO_CENTER_PAGES,
  USER_GUIDE_DATA,
} from './toCenterContent';

interface ToCenterViewProps {
  user: AppUser | null;
  isPrimaryAdmin: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToNotomee: () => void;
  onOpenSettings: () => void;
  onOpenAdminPanel?: () => void;
  onOpenEventInbox?: () => void;
  unreadEventCount?: number;
  onSignOut?: () => void;
  appLogs: AppLog[];
  logsLoading: boolean;
  onRefreshLogs: () => Promise<void>;
  onAddLog: (
    entry: Omit<AppLog, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>
  ) => Promise<{ success: boolean; error?: string }>;
  onUpdateLog: (
    id: string,
    updates: Partial<Omit<AppLog, 'id' | 'createdAt' | 'createdBy'>>
  ) => Promise<{ success: boolean; error?: string }>;
  onDeleteLog: (id: string) => Promise<{ success: boolean; error?: string }>;
  feedbackItems: AppFeedback[];
  onRefreshFeedback: () => Promise<void>;
  onSubmitFeedback: (entry: {
    portal: AppLogPortal;
    category: AppFeedbackCategory;
    subject: string;
    message: string;
  }) => Promise<{ success: boolean; error?: string }>;
}

const PAGE_ICONS: Record<ToCenterPageId, React.ComponentType<{ className?: string }>> = {
  qna: HelpCircle,
  guide: BookOpen,
  privacy: ShieldCheck,
  log: Sparkles,
  feedback: MessageSquarePlus,
};

const LOG_CATEGORY_OPTIONS: AppLogCategory[] = [
  'Fitur Baru',
  'Perbaikan',
  'Tampilan',
  'Keamanan',
];

const FEEDBACK_CATEGORY_OPTIONS: AppFeedbackCategory[] = [
  'Laporan Bug',
  'Saran Fitur',
  'Pertanyaan',
  'Lainnya',
];

export const ToCenterView: React.FC<ToCenterViewProps> = ({
  user,
  isPrimaryAdmin,
  theme,
  onToggleTheme,
  onBackToNotomee,
  onOpenSettings,
  onOpenAdminPanel,
  onOpenEventInbox,
  unreadEventCount = 0,
  onSignOut,
  appLogs,
  logsLoading,
  onRefreshLogs,
  onAddLog,
  onUpdateLog,
  onDeleteLog,
  feedbackItems,
  onRefreshFeedback,
  onSubmitFeedback,
}) => {
  const [activePage, setActivePage] = useState<ToCenterPageId>('qna');
  const [slideDir, setSlideDir] = useState<'left' | 'right'>('right');
  const [animSeq, setAnimSeq] = useState(0);
  const [portalSwitch, setPortalSwitch] = useState<AppLogPortal>('notomee');

  // QnA & User Guide Accordion state
  const [openQnaIds, setOpenQnaIds] = useState<Record<string, boolean>>({
    'qna-notomee-1': true,
    'qna-notomedia-1': true,
  });
  const [openGuideIds, setOpenGuideIds] = useState<Record<string, boolean>>({
    'guide-notes': true,
    'guide-nm-profile': true,
  });
  const [privacySectionFilter, setPrivacySectionFilter] = useState<string>('all');

  // Log state
  const [logCategoryFilter, setLogCategoryFilter] = useState<'all' | AppLogCategory>('all');
  const [isLogFormOpen, setIsLogFormOpen] = useState(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [logPortal, setLogPortal] = useState<AppLogPortal>('notomee');
  const [logVersion, setLogVersion] = useState('v2.5.0');
  const [logCategory, setLogCategory] = useState<AppLogCategory>('Fitur Baru');
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [logTitle, setLogTitle] = useState('');
  const [logDescription, setLogDescription] = useState('');
  const [logSubmitting, setLogSubmitting] = useState(false);
  const [logFormError, setLogFormError] = useState<string | null>(null);
  const [deleteLogCandidate, setDeleteLogCandidate] = useState<AppLog | null>(null);
  const [showSql, setShowSql] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  // Feedback form state
  const [fbCategory, setFbCategory] = useState<AppFeedbackCategory>('Saran Fitur');
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbSuccessBanner, setFbSuccessBanner] = useState<string | null>(null);

  const currentIndex = TO_CENTER_PAGES.findIndex((p) => p.id === activePage);
  const currentPageMeta = TO_CENTER_PAGES[currentIndex] || TO_CENTER_PAGES[0];
  const CurrentPageIcon = PAGE_ICONS[currentPageMeta.id];

  const isFirstPage = currentIndex === 0;
  const isLastPage = currentIndex === TO_CENTER_PAGES.length - 1;

  const navigateToPage = (targetId: ToCenterPageId, direction: 'left' | 'right') => {
    if (targetId === activePage) return;
    setSlideDir(direction);
    setAnimSeq((prev) => prev + 1);
    setActivePage(targetId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrevPage = () => {
    if (isFirstPage) {
      navigateToPage('feedback', 'left');
    } else {
      navigateToPage(TO_CENTER_PAGES[currentIndex - 1].id, 'left');
    }
  };

  const handleNextPage = () => {
    if (isLastPage) {
      navigateToPage('qna', 'right');
    } else {
      navigateToPage(TO_CENTER_PAGES[currentIndex + 1].id, 'right');
    }
  };

  const swipeTouchRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const shouldIgnoreSwipeTarget = (
    target: EventTarget | null,
    boundaryEl: HTMLElement
  ): boolean => {
    const el =
      target instanceof Element
        ? target
        : target instanceof Node
        ? target.parentElement
        : null;
    if (!el) return true;

    if (el.closest('input, textarea, select, button, a, pre, code')) {
      return true;
    }

    let curr: Element | null = el;
    while (curr && curr !== boundaryEl) {
      if (curr instanceof HTMLElement) {
        const overflowX = window.getComputedStyle(curr).overflowX;
        if (
          (overflowX === 'auto' || overflowX === 'scroll') &&
          curr.scrollWidth > curr.clientWidth
        ) {
          return true;
        }
      }
      curr = curr.parentElement;
    }

    return false;
  };

  const handleMainTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (deleteLogCandidate || e.touches.length !== 1) {
      swipeTouchRef.current = null;
      return;
    }

    if (shouldIgnoreSwipeTarget(e.target, e.currentTarget)) {
      swipeTouchRef.current = null;
      return;
    }

    const touch = e.touches[0];
    swipeTouchRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
    };
  };

  const handleMainTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) {
      swipeTouchRef.current = null;
    }
  };

  const handleMainTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = swipeTouchRef.current;
    swipeTouchRef.current = null;

    if (!start || deleteLogCandidate) return;
    if (e.touches.length > 0 || e.changedTouches.length !== 1) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const dt = Date.now() - start.time;

    if (
      dt <= 650 &&
      Math.abs(dx) >= 85 &&
      Math.abs(dy) < 55 &&
      Math.abs(dx) > Math.abs(dy) * 1.8
    ) {
      if (dx < 0) {
        handleNextPage();
      } else if (dx > 0) {
        handlePrevPage();
      }
    }
  };

  const renderThemeIcon = () => {
    if (theme === 'christmas') return <Trees className="w-5 h-5 text-[#6EE7B7]" />;
    if (theme === 'dark-coffee') return <Coffee className="w-5 h-5 text-[#B88352]" />;
    return <Sun className="w-5 h-5 text-[#C85A32]" />;
  };

  const themeLabel =
    theme === 'christmas'
      ? 'Christmas Eve'
      : theme === 'dark-coffee'
      ? 'Dark Coffee'
      : 'Warm Paper';

  const toggleQna = (id: string) => {
    setOpenQnaIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleGuide = (id: string) => {
    setOpenGuideIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectPortal = (nextPortal: AppLogPortal) => {
    setPortalSwitch(nextPortal);
    setPrivacySectionFilter('all');
  };

  // Log Helpers
  const handleOpenAddLog = () => {
    setEditingLogId(null);
    setLogPortal(portalSwitch);
    setLogVersion(portalSwitch === 'notomedia' ? 'v1.5.0' : 'v2.5.0');
    setLogCategory('Fitur Baru');
    setLogDate(new Date().toISOString().slice(0, 10));
    setLogTitle('');
    setLogDescription('');
    setLogFormError(null);
    setIsLogFormOpen(true);
  };

  const handleOpenEditLog = (item: AppLog) => {
    setEditingLogId(item.id);
    setLogPortal(item.portal);
    setLogVersion(item.version);
    setLogCategory(item.category);
    setLogDate(item.releaseDate);
    setLogTitle(item.title);
    setLogDescription(item.description);
    setLogFormError(null);
    setIsLogFormOpen(true);
  };

  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logTitle.trim()) {
      setLogFormError('Judul pembaruan wajib diisi.');
      return;
    }
    if (!logDescription.trim()) {
      setLogFormError('Rincian perubahan wajib diisi.');
      return;
    }

    setLogSubmitting(true);
    setLogFormError(null);

    const payload = {
      portal: logPortal,
      version: logVersion.trim() || 'v1.0.0',
      category: logCategory,
      releaseDate: logDate || new Date().toISOString().slice(0, 10),
      title: logTitle.trim(),
      description: logDescription.trim(),
    };

    const res = editingLogId
      ? await onUpdateLog(editingLogId, payload)
      : await onAddLog(payload);

    setLogSubmitting(false);
    if (!res.success) {
      setLogFormError(res.error || 'Gagal menyimpan log pembaruan.');
      return;
    }

    setPortalSwitch(logPortal);
    setIsLogFormOpen(false);
    setEditingLogId(null);
  };

  const handleConfirmDeleteLog = async () => {
    if (!deleteLogCandidate) return;
    await onDeleteLog(deleteLogCandidate.id);
    setDeleteLogCandidate(null);
  };

  const handleCopySql = () => {
    navigator.clipboard.writeText(TO_CENTER_SQL_SCRIPT);
    setCopiedSql(true);
    window.setTimeout(() => setCopiedSql(false), 2200);
  };

  const getLogCategoryBadge = (cat: AppLogCategory) => {
    switch (cat) {
      case 'Fitur Baru':
        return {
          icon: Rocket,
          className:
            'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
        };
      case 'Perbaikan':
        return {
          icon: Wrench,
          className:
            'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
        };
      case 'Tampilan':
        return {
          icon: Palette,
          className:
            'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
        };
      case 'Keamanan':
        return {
          icon: Lock,
          className:
            'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
        };
    }
  };

  const getFeedbackStatusBadge = (status: AppFeedbackStatus) => {
    switch (status) {
      case 'resolved':
        return {
          label: 'Selesai',
          className:
            'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
        };
      case 'read':
        return {
          label: 'Sudah Dibaca',
          className:
            'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
        };
      default:
        return {
          label: 'Belum Dibaca',
          className:
            'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
        };
    }
  };

  const handleSubmitFeedbackForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbSubject.trim()) {
      setFbError('Tuliskan subjek singkat terlebih dahulu.');
      return;
    }
    if (!fbMessage.trim()) {
      setFbError('Tuliskan pesan detail masukan Anda.');
      return;
    }

    setFbSubmitting(true);
    setFbError(null);
    setFbSuccessBanner(null);

    const res = await onSubmitFeedback({
      portal: portalSwitch,
      category: fbCategory,
      subject: fbSubject.trim(),
      message: fbMessage.trim(),
    });

    setFbSubmitting(false);

    if (!res.success) {
      setFbError(res.error || 'Gagal mengirim masukan. Silakan coba lagi.');
      return;
    }

    setFbSubject('');
    setFbMessage('');
    setFbSuccessBanner(
      `Terima kasih! Masukan Anda untuk ${
        portalSwitch === 'notomedia' ? 'Notomedia' : 'Notomee'
      } sudah masuk secara privat ke Inbox Admin Notomee.`
    );
  };

  const filteredLogs = appLogs.filter((item) => {
    if (item.portal !== portalSwitch) return false;
    if (logCategoryFilter !== 'all' && item.category !== logCategoryFilter) return false;
    return true;
  });

  const myFeedbackHistory = feedbackItems.filter((item) =>
    user?.id ? item.userId === user.id : true
  );

  const qnaList = QNA_DATA[portalSwitch];
  const guideSections = USER_GUIDE_DATA[portalSwitch];
  const privacyDoc = PRIVACY_POLICY_DATA[portalSwitch];
  const visiblePrivacySections =
    privacySectionFilter === 'all'
      ? privacyDoc.sections
      : privacyDoc.sections.filter((sec) => sec.id === privacySectionFilter);
  const qnaNumberClass =
    theme === 'dark-coffee' || theme === 'christmas' ? 'text-[#F97316]' : 'text-[#1C1917]';

  return (
    <div className="min-h-screen flex flex-col tocenter-dot-grid text-[#2B241E] dark:text-[#EDE3D8]">
      {/* Standard Application Header */}
      <header className="notomee-nav-surface sticky top-0 z-30 h-16 border-b border-[#D9CEBF] dark:border-[#352E28] bg-[#FAF7F2]/95 dark:bg-[#161311]/95 backdrop-blur-md shrink-0 transition-colors">
        <div className="w-full px-4 sm:px-6 h-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToNotomee}
              title="Kembali ke beranda Notomee"
              aria-label="Kembali ke Notomee"
              className="flex items-center text-left group focus-visible:outline-hidden touch-manipulation cursor-pointer active:scale-95 transition-transform shrink-0"
            >
              <BrandLogo size="sm" />
            </button>
            <span className="text-xs sm:text-sm text-[#C9BEB0] dark:text-[#4A4038] select-none shrink-0">
              /
            </span>
            <span className="text-xs sm:text-sm font-bold tracking-tight text-[#594E44] dark:text-[#C5B8AA] truncate">
              to Centre
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Ganti tema"
              title={`Tema saat ini: ${themeLabel}. Klik untuk beralih.`}
              className="w-10 h-10 flex items-center justify-center rounded-md border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] active:scale-95 transition-all touch-manipulation cursor-pointer shrink-0"
            >
              {renderThemeIcon()}
            </button>

            <ProfileMenu
              user={user}
              theme={theme}
              isPrimaryAdmin={isPrimaryAdmin}
              onOpenAdminPanel={onOpenAdminPanel}
              onOpenEventInbox={onOpenEventInbox}
              unreadEventCount={unreadEventCount}
              onOpenSettings={onOpenSettings}
              isInToCenter
              onBackToNotomee={onBackToNotomee}
              onSignOut={onSignOut}
            />
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main
        onTouchStart={handleMainTouchStart}
        onTouchMove={handleMainTouchMove}
        onTouchEnd={handleMainTouchEnd}
        onTouchCancel={() => {
          swipeTouchRef.current = null;
        }}
        className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-20 space-y-5 touch-pan-y"
      >
        {/* Flush Colored Active Page Bar with Attached Left & Right Arrows */}
        <section aria-label="Navigasi Halaman to Centre" className="space-y-3">
          <div className="flex items-stretch gap-0">
            {/* Left Arrow Button (Double « on QnA teleports to Feedback) */}
            <button
              type="button"
              onClick={handlePrevPage}
              aria-label={
                isFirstPage
                  ? 'Lompat ke halaman terakhir (Feedback)'
                  : `Sebelumnya: ${TO_CENTER_PAGES[currentIndex - 1].label}`
              }
              title={
                isFirstPage
                  ? 'Lompat ke Feedback («)'
                  : `Ke ${TO_CENTER_PAGES[currentIndex - 1].label}`
              }
              className="w-11 sm:w-12 min-h-[48px] shrink-0 rounded-l-[2px] rounded-r-none border border-r-0 border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] hover:bg-[#EFE8DD] dark:hover:bg-[#261A13] text-[#2B241E] dark:text-[#EDE3D8] flex items-center justify-center transition-colors active:scale-95 cursor-pointer touch-manipulation"
            >
              {isFirstPage ? (
                <ChevronsLeft className="w-5 h-5" style={{ color: currentPageMeta.accent }} />
              ) : (
                <ChevronLeft className="w-5 h-5" style={{ color: currentPageMeta.accent }} />
              )}
            </button>

            {/* Colored Active Page Label Bar (Clean Page Title Only) */}
            <div
              className="flex-1 min-w-0 rounded-none border px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-center gap-2.5 transition-colors duration-200"
              style={{
                backgroundColor: currentPageMeta.accent,
                borderColor: currentPageMeta.border,
                color: '#FFFFFF',
              }}
            >
              <div
                className="w-8 h-8 rounded-[2px] flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.18)',
                  color: '#FFFFFF',
                }}
              >
                <CurrentPageIcon className="w-4.5 h-4.5" />
              </div>
              <h1
                className="text-lg sm:text-xl font-bold tracking-tight leading-tight truncate"
                style={{ color: '#FFFFFF' }}
              >
                {currentPageMeta.label}
              </h1>
            </div>

            {/* Right Arrow Button (Double » on Feedback teleports to QnA) */}
            <button
              type="button"
              onClick={handleNextPage}
              aria-label={
                isLastPage
                  ? 'Lompat kembali ke halaman pertama (QnA)'
                  : `Berikutnya: ${TO_CENTER_PAGES[currentIndex + 1].label}`
              }
              title={
                isLastPage
                  ? 'Kembali ke QnA (»)'
                  : `Ke ${TO_CENTER_PAGES[currentIndex + 1].label}`
              }
              className="w-11 sm:w-12 min-h-[48px] shrink-0 rounded-r-[2px] rounded-l-none border border-l-0 border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] hover:bg-[#EFE8DD] dark:hover:bg-[#261A13] text-[#2B241E] dark:text-[#EDE3D8] flex items-center justify-center transition-colors active:scale-95 cursor-pointer touch-manipulation"
            >
              {isLastPage ? (
                <ChevronsRight className="w-5 h-5" style={{ color: currentPageMeta.accent }} />
              ) : (
                <ChevronRight className="w-5 h-5" style={{ color: currentPageMeta.accent }} />
              )}
            </button>
          </div>

          {/* Segmented Portal Switch: Notomee | Notomedia (Available on ALL 5 pages) */}
          <div className="p-1 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => handleSelectPortal('notomee')}
              className="py-2.5 px-3 rounded-[2px] text-sm font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
              style={
                portalSwitch === 'notomee'
                  ? {
                      backgroundColor: currentPageMeta.accent,
                      color: '#FFFFFF',
                    }
                  : undefined
              }
            >
              <span>Notomee</span>
              <span
                className="hidden sm:inline text-xs font-normal"
                style={{
                  opacity: portalSwitch === 'notomee' ? 0.9 : 0.7,
                }}
              >
                · Ruang Pribadi
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectPortal('notomedia')}
              className="py-2.5 px-3 rounded-[2px] text-sm font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
              style={
                portalSwitch === 'notomedia'
                  ? {
                      backgroundColor: currentPageMeta.accent,
                      color: '#FFFFFF',
                    }
                  : undefined
              }
            >
              <span>Notomedia</span>
              <span
                className="hidden sm:inline text-xs font-normal"
                style={{
                  opacity: portalSwitch === 'notomedia' ? 0.9 : 0.7,
                }}
              >
                · Portal Sosial
              </span>
            </button>
          </div>
        </section>

        {/* Animated Active Page Body (GPU Transform + Opacity 200ms) */}
        <div
          key={`${activePage}-${animSeq}`}
          className={
            slideDir === 'right' ? 'tocenter-enter-right space-y-4' : 'tocenter-enter-left space-y-4'
          }
        >
          {/* PAGE 1: QnA (Accordion Cards with Unboxed Larger Tabular Numbers) */}
          {activePage === 'qna' && (
            <div className="space-y-3">
              {qnaList.map((item, idx) => {
                const isExpanded = Boolean(openQnaIds[item.id]);
                return (
                  <div
                    key={item.id}
                    className="rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] overflow-hidden transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => toggleQna(item.id)}
                      aria-expanded={isExpanded}
                      className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F4ECE3]/60 dark:hover:bg-[#261A13] transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`text-lg md:text-xl font-bold tabular-nums leading-snug shrink-0 min-w-[1.5rem] ${qnaNumberClass}`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-bold text-sm sm:text-base text-[#2B241E] dark:text-[#EDE3D8] leading-snug">
                          {item.question}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-5 h-5 text-[#7B6F63] dark:text-[#A89582] shrink-0 transition-transform duration-200 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isExpanded && (
                      <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-[#EFE8DD] dark:border-[#38261C] space-y-2.5 text-sm text-[#4E4339] dark:text-[#D2BFA9] leading-relaxed">
                        {item.answer.map((paragraph, pIdx) => (
                          <p key={pIdx} className="pl-9">
                            {paragraph}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* PAGE 2: USER GUIDE (Collapsible Accordion Cards like QnA) */}
          {activePage === 'guide' && (
            <div className="space-y-3">
              {guideSections.map((section) => {
                const isExpanded = Boolean(openGuideIds[section.id]);
                return (
                  <section
                    key={section.id}
                    className="rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] overflow-hidden transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => toggleGuide(section.id)}
                      aria-expanded={isExpanded}
                      className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F4ECE3]/60 dark:hover:bg-[#261A13] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <span className="block text-sm sm:text-base font-bold tracking-tight text-[#426140] dark:text-[#88B884] leading-snug">
                          {section.badge}
                        </span>
                        <h2 className="text-base sm:text-lg font-bold text-[#2B241E] dark:text-[#EDE3D8] leading-snug">
                          {section.title}
                        </h2>
                        <p className="text-xs sm:text-sm text-[#6F645A] dark:text-[#A89582] leading-relaxed">
                          {section.summary}
                        </p>
                      </div>
                      <ChevronDown
                        className={`w-5 h-5 text-[#7B6F63] dark:text-[#A89582] shrink-0 transition-transform duration-200 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isExpanded && (
                      <div className="px-4 sm:px-5 pb-4 pt-3.5 border-t border-[#EFE8DD] dark:border-[#38261C]">
                        <ol className="space-y-2.5">
                          {section.steps.map((stepText, stepIdx) => (
                            <li key={stepIdx} className="flex items-start gap-3 text-sm leading-relaxed">
                              <span
                                className="w-6 h-6 rounded-[2px] text-xs font-mono font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5"
                                style={{
                                  backgroundColor: '#5B7A58',
                                  color: '#FFFFFF',
                                }}
                              >
                                {stepIdx + 1}
                              </span>
                              <span className="text-[#3D342C] dark:text-[#D2BFA9]">{stepText}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}

          {/* PAGE 3: PRIVACY POLICY (Single-line Horizontal Scroll Filters, Zero Refresh Button) */}
          {activePage === 'privacy' && (
            <div className="space-y-4">
              <div className="p-4 sm:p-5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="text-xs font-mono font-bold px-2.5 py-1 rounded-[2px]"
                    style={{
                      backgroundColor: 'rgba(217, 119, 6, 0.16)',
                      color: '#D97706',
                    }}
                  >
                    {portalSwitch === 'notomee'
                      ? 'Kebijakan Privasi · Notomee'
                      : 'Kebijakan Privasi · Notomedia'}
                  </span>
                  <span className="text-xs font-mono text-[#7B6F63] dark:text-[#A89582]">
                    Diperbarui: {privacyDoc.lastUpdated}
                  </span>
                </div>
                <p className="text-sm text-[#4E4339] dark:text-[#D2BFA9] leading-relaxed">
                  {privacyDoc.intro}
                </p>
              </div>

              {/* Single-line Horizontal Scroll Section Filter */}
              <div
                role="tablist"
                aria-label="Filter bagian Kebijakan Privasi"
                className="flex items-center gap-1.5 overflow-x-auto flex-nowrap whitespace-nowrap scrollbar-none pb-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={privacySectionFilter === 'all'}
                  onClick={() => setPrivacySectionFilter('all')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs sm:text-sm font-semibold shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                    privacySectionFilter === 'all'
                      ? 'border-[#B45309]'
                      : 'border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] text-[#594E44] dark:text-[#A89582] hover:bg-[#EFE8DD] dark:hover:bg-[#261A13]'
                  }`}
                  style={
                    privacySectionFilter === 'all'
                      ? { backgroundColor: '#D97706', color: '#FFFFFF' }
                      : undefined
                  }
                >
                  Semua
                </button>
                {privacyDoc.sections.map((sec) => {
                  const isActive = privacySectionFilter === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setPrivacySectionFilter(sec.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs sm:text-sm font-semibold shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#B45309]'
                          : 'border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] text-[#594E44] dark:text-[#A89582] hover:bg-[#EFE8DD] dark:hover:bg-[#261A13]'
                      }`}
                      style={
                        isActive
                          ? { backgroundColor: '#D97706', color: '#FFFFFF' }
                          : undefined
                      }
                    >
                      {sec.title}
                    </button>
                  );
                })}
              </div>

              {visiblePrivacySections.map((sec) => (
                <section
                  key={sec.id}
                  className="p-4 sm:p-5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] space-y-2.5"
                >
                  <h2 className="text-base sm:text-lg font-bold text-[#2B241E] dark:text-[#EDE3D8]">
                    {sec.title}
                  </h2>
                  <ul className="space-y-2">
                    {sec.points.map((pt, pIdx) => (
                      <li
                        key={pIdx}
                        className="flex items-start gap-2.5 text-sm text-[#4E4339] dark:text-[#D2BFA9] leading-relaxed"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-none shrink-0 mt-2"
                          style={{ backgroundColor: '#D97706' }}
                        />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {/* PAGE 4: LOG (app_logs + Primary Admin Add/Edit/Delete) */}
          {activePage === 'log' && (
            <div className="space-y-4">
              {/* Filter & Admin Toolbar */}
              <div className="p-3.5 sm:p-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap whitespace-nowrap scrollbar-none min-w-0 pb-0.5 sm:pb-0">
                  {(['all', ...LOG_CATEGORY_OPTIONS] as const).map((cat) => {
                    const isActive = logCategoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setLogCategoryFilter(cat)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs sm:text-sm font-semibold shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                          isActive
                            ? 'border-[#A84824]'
                            : 'border-transparent text-[#6F645A] dark:text-[#A89582] hover:bg-[#EFE8DD] dark:hover:bg-[#261A13]'
                        }`}
                        style={
                          isActive
                            ? { backgroundColor: '#C85A32', color: '#FFFFFF' }
                            : undefined
                        }
                      >
                        {cat === 'all' ? 'Semua Kategori' : cat}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onRefreshLogs()}
                    disabled={logsLoading}
                    title="Segarkan Log dari Cloud"
                    className="min-h-[38px] px-3 py-1.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FAF7F2] dark:bg-[#261A13] hover:bg-[#EFE8DD] dark:hover:bg-[#302118] text-xs font-semibold text-[#594E44] dark:text-[#D2BFA9] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">Segarkan</span>
                  </button>

                  {isPrimaryAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowSql((v) => !v)}
                        title="Lihat skrip SQL Supabase app_logs & app_feedback"
                        className="min-h-[38px] px-3 py-1.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FAF7F2] dark:bg-[#261A13] hover:bg-[#EFE8DD] dark:hover:bg-[#302118] text-xs font-semibold text-[#594E44] dark:text-[#D2BFA9] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Database className="w-3.5 h-3.5 text-[#C85A32]" />
                        <span className="hidden sm:inline">SQL</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenAddLog}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-[2px] border border-[#A84824] text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                        style={{ backgroundColor: '#C85A32', color: '#FFFFFF' }}
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah Log</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Optional SQL Helper for Primary Admin */}
              {showSql && isPrimaryAdmin && (
                <div className="p-4 rounded-[2px] border border-[#38261C] bg-[#1C130E] text-[#EDE3D8] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold flex items-center gap-2">
                      <Database className="w-4 h-4 text-[#C85A32]" />
                      <span>Skrip SQL Supabase (app_logs & app_feedback)</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySql}
                      className="px-3 py-1 rounded-[2px] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      style={{ backgroundColor: '#C85A32', color: '#FFFFFF' }}
                    >
                      {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSql ? 'Tersalin!' : 'Salin SQL'}</span>
                    </button>
                  </div>
                  <pre className="p-3 rounded-[2px] bg-[#120C09] text-xs font-mono overflow-x-auto max-h-56 text-[#D2BFA9] leading-relaxed">
                    {TO_CENTER_SQL_SCRIPT}
                  </pre>
                </div>
              )}

              {/* Primary Admin Add / Edit Log Form */}
              {isLogFormOpen && isPrimaryAdmin && (
                <form
                  onSubmit={handleSaveLog}
                  className="p-4 sm:p-5 rounded-[2px] border border-[#C85A32] bg-[#FFFDF9] dark:bg-[#1C130E] space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFE8DD] dark:border-[#38261C]">
                    <h2 className="text-base sm:text-lg font-bold text-[#2B241E] dark:text-[#EDE3D8]">
                      {editingLogId ? 'Edit Catatan Log Pembaruan' : 'Tambah Log Pembaruan Baru'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setIsLogFormOpen(false)}
                      aria-label="Tutup form log"
                      className="p-1.5 rounded-[2px] text-[#7B6F63] hover:bg-[#EFE8DD] dark:hover:bg-[#261A13] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {logFormError && (
                    <div className="p-3 rounded-[2px] bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-900/50 text-rose-800 dark:text-rose-200 text-sm">
                      {logFormError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#D2BFA9]">
                        Portal Target
                      </label>
                      <select
                        value={logPortal}
                        onChange={(e) => setLogPortal(e.target.value as AppLogPortal)}
                        className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#C85A32]"
                      >
                        <option value="notomee">Notomee (Ruang Pribadi)</option>
                        <option value="notomedia">Notomedia (Portal Sosial)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#D2BFA9]">
                        Kategori Perubahan
                      </label>
                      <select
                        value={logCategory}
                        onChange={(e) => setLogCategory(e.target.value as AppLogCategory)}
                        className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#C85A32]"
                      >
                        {LOG_CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#D2BFA9]">
                        Versi Rilis
                      </label>
                      <input
                        type="text"
                        required
                        value={logVersion}
                        onChange={(e) => setLogVersion(e.target.value)}
                        placeholder="v2.5.0"
                        className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#25201C] text-sm font-mono focus:outline-hidden focus:border-[#C85A32]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#D2BFA9]">
                        Tanggal Rilis
                      </label>
                      <input
                        type="date"
                        required
                        value={logDate}
                        onChange={(e) => setLogDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#C85A32]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#D2BFA9]">
                      Judul Pembaruan
                    </label>
                    <input
                      type="text"
                      required
                      value={logTitle}
                      onChange={(e) => setLogTitle(e.target.value)}
                      placeholder="Contoh: Penambahan Halaman to Centre & Sinkronisasi Feedback"
                      className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#C85A32]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#D2BFA9]">
                      Rincian Perubahan (Mendukung Multi-Baris)
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={logDescription}
                      onChange={(e) => setLogDescription(e.target.value)}
                      placeholder={'• Poin perubahan pertama...\n• Poin perbaikan kedua...'}
                      className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#25201C] text-sm leading-relaxed focus:outline-hidden focus:border-[#C85A32]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsLogFormOpen(false)}
                      className="min-h-[42px] px-4 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] text-sm font-semibold hover:bg-[#EFE8DD] dark:hover:bg-[#261A13] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={logSubmitting}
                      className="min-h-[42px] px-5 py-2 rounded-[2px] border border-[#A84824] text-sm font-bold cursor-pointer disabled:opacity-50"
                      style={{ backgroundColor: '#C85A32', color: '#FFFFFF' }}
                    >
                      {logSubmitting ? 'Menyimpan...' : editingLogId ? 'Simpan Perubahan' : 'Terbitkan Log'}
                    </button>
                  </div>
                </form>
              )}

              {/* Chronological Log List */}
              {filteredLogs.length === 0 ? (
                <div className="p-10 text-center rounded-[2px] border border-dashed border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] text-sm text-[#7B6F63] dark:text-[#A89582]">
                  Belum ada catatan rilis untuk{' '}
                  {portalSwitch === 'notomedia' ? 'Notomedia' : 'Notomee'} pada kategori ini.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {filteredLogs.map((item) => {
                    const catMeta = getLogCategoryBadge(item.category);
                    const CatIcon = catMeta.icon;
                    return (
                      <article
                        key={item.id}
                        className="p-4 sm:p-5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className="font-mono text-xs font-bold px-2 py-0.5 rounded-[2px] border"
                              style={{
                                backgroundColor: 'rgba(200, 90, 50, 0.14)',
                                borderColor: 'rgba(200, 90, 50, 0.35)',
                                color: '#C85A32',
                              }}
                            >
                              {item.version}
                            </span>
                            <span
                              className={`text-xs px-2 py-0.5 rounded-[2px] border font-semibold inline-flex items-center gap-1 ${catMeta.className}`}
                            >
                              <CatIcon className="w-3.5 h-3.5" />
                              <span>{item.category}</span>
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#7B6F63] dark:text-[#A89582]">
                              <Calendar className="w-3.5 h-3.5" />
                              <span>
                                {new Date(item.releaseDate).toLocaleDateString('id-ID', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </span>
                            </span>

                            {isPrimaryAdmin && (
                              <div className="flex items-center gap-1.5 ml-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditLog(item)}
                                  aria-label={`Edit log ${item.title}`}
                                  title="Edit Log"
                                  className="w-8 h-8 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FAF7F2] dark:bg-[#261A13] hover:bg-[#EFE8DD] dark:hover:bg-[#302118] flex items-center justify-center text-[#594E44] dark:text-[#D2BFA9] cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteLogCandidate(item)}
                                  aria-label={`Hapus log ${item.title}`}
                                  title="Hapus Log"
                                  className="w-8 h-8 rounded-[2px] border border-rose-300 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 hover:bg-rose-100 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <h2 className="text-base sm:text-lg font-bold text-[#2B241E] dark:text-[#EDE3D8] leading-snug">
                          {item.title}
                        </h2>

                        <div
                          className="text-sm text-[#4E4339] dark:text-[#D2BFA9] leading-relaxed whitespace-pre-line pl-3 py-0.5 border-l-2"
                          style={{ borderColor: 'rgba(200, 90, 50, 0.45)' }}
                        >
                          {item.description}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* PAGE 5: FEEDBACK (app_feedback Form & Sender Status History) */}
          {activePage === 'feedback' && (
            <div className="space-y-5">
              {fbSuccessBanner && (
                <div className="p-4 rounded-[2px] border border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 text-sm flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span className="font-medium leading-relaxed">{fbSuccessBanner}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFbSuccessBanner(null)}
                    aria-label="Tutup konfirmasi"
                    className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Feedback Submission Form */}
              <form
                onSubmit={handleSubmitFeedbackForm}
                className="p-4 sm:p-6 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] space-y-4"
              >
                <div className="relative flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EFE8DD] dark:border-[#38261C]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-[#2B241E] dark:text-[#EDE3D8]">
                      Formulir Masukan Pengguna
                    </h2>
                    <InfoHint
                      title="Masukan Privat ke Inbox Admin"
                      text="Masukan dikirim secara privat ke Inbox Admin Notomee dan tidak tampil di linimasa Notomedia."
                      ariaLabel="Informasi privasi formulir masukan"
                      accentColor="#9333EA"
                      fullWidthMobile
                    />
                  </div>
                  <span
                    className="text-xs font-mono font-bold px-2.5 py-1 rounded-[2px]"
                    style={{
                      backgroundColor: 'rgba(147, 51, 234, 0.14)',
                      color: '#9333EA',
                    }}
                  >
                    Target: {portalSwitch === 'notomedia' ? 'Notomedia' : 'Notomee'}
                  </span>
                </div>

                {fbError && (
                  <div className="p-3 rounded-[2px] bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-900/50 text-rose-800 dark:text-rose-200 text-sm">
                    {fbError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#D2BFA9]">
                      Kategori Masukan
                    </label>
                    <select
                      value={fbCategory}
                      onChange={(e) => setFbCategory(e.target.value as AppFeedbackCategory)}
                      className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#9333EA]"
                    >
                      {FEEDBACK_CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#D2BFA9]">
                      Subjek Singkat
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={fbSubject}
                      onChange={(e) => setFbSubject(e.target.value)}
                      placeholder="Contoh: Tombol simpan di modul Film atau ide fitur baru"
                      className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#25201C] text-sm focus:outline-hidden focus:border-[#9333EA]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-semibold text-[#594E44] dark:text-[#D2BFA9]">
                    Pesan Detail
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={fbMessage}
                    onChange={(e) => setFbMessage(e.target.value)}
                    placeholder="Ceritakan kendala yang dialami, halaman tempat kejadiannya, atau saran fitur yang kamu inginkan..."
                    className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#25201C] text-sm leading-relaxed focus:outline-hidden focus:border-[#9333EA]"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-[#7B6F63] dark:text-[#A89582]">
                    Mengirim sebagai: <strong className="font-mono">{user?.email || 'Anggota'}</strong>
                  </span>
                  <button
                    type="submit"
                    disabled={fbSubmitting}
                    className="min-h-[44px] px-6 py-2.5 rounded-[2px] border border-[#7E22CE] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform disabled:opacity-50"
                    style={{ backgroundColor: '#9333EA', color: '#FFFFFF' }}
                  >
                    <Send className="w-4 h-4" />
                    <span>{fbSubmitting ? 'Mengirim...' : 'Kirim ke Inbox Admin'}</span>
                  </button>
                </div>
              </form>

              {/* Sender's Own Feedback Status History */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-[#2B241E] dark:text-[#EDE3D8]">
                    Riwayat Masukan Saya ({myFeedbackHistory.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => void onRefreshFeedback()}
                    className="px-3 py-1.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] hover:bg-[#EFE8DD] dark:hover:bg-[#261A13] text-xs font-semibold text-[#594E44] dark:text-[#D2BFA9] flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Perbarui Status</span>
                  </button>
                </div>

                {myFeedbackHistory.length === 0 ? (
                  <div className="p-6 text-center rounded-[2px] border border-dashed border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] text-xs sm:text-sm text-[#7B6F63] dark:text-[#A89582]">
                    Belum ada masukan yang Anda kirimkan.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {myFeedbackHistory.map((item) => {
                      const statusMeta = getFeedbackStatusBadge(item.status);
                      return (
                        <div
                          key={item.id}
                          className="p-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className="text-xs font-mono font-bold px-2 py-0.5 rounded-[2px]"
                                style={{
                                  backgroundColor: 'rgba(147, 51, 234, 0.14)',
                                  color: '#9333EA',
                                }}
                              >
                                {item.portal === 'notomedia' ? 'Notomedia' : 'Notomee'}
                              </span>
                              <span className="text-xs px-2 py-0.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] text-[#594E44] dark:text-[#D2BFA9] font-medium">
                                {item.category}
                              </span>
                            </div>
                            <span
                              className={`text-xs px-2 py-0.5 rounded-[2px] border font-semibold ${statusMeta.className}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>

                          <div className="font-bold text-sm text-[#2B241E] dark:text-[#EDE3D8]">
                            {item.subject}
                          </div>
                          <p className="text-xs sm:text-sm text-[#4E4339] dark:text-[#D2BFA9] whitespace-pre-line leading-relaxed">
                            {item.message}
                          </p>
                          <div className="text-xs font-mono text-[#7B6F63] dark:text-[#A89582] flex items-center gap-1.5 pt-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span>
                              {new Date(item.createdAt).toLocaleString('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Subtle Non-Promotional Bottom Feedback Invite (Shown on QnA, User Guide, Privacy Policy, Log) */}
          {activePage !== 'feedback' && (
            <div className="pt-3">
              <button
                type="button"
                onClick={() => navigateToPage('feedback', 'right')}
                className="w-full p-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9]/90 dark:bg-[#1C130E]/90 hover:bg-[#EFE8DD] dark:hover:bg-[#261A13] transition-colors text-left flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MessageSquarePlus
                    className="w-5 h-5 shrink-0"
                    style={{ color: '#9333EA' }}
                  />
                  <span className="text-sm font-medium text-[#594E44] dark:text-[#D2BFA9]">
                    Punya pertanyaan lain, menemukan kendala, atau ada saran?{' '}
                    <strong className="text-[#2B241E] dark:text-[#EDE3D8] underline decoration-[#9333EA]/60 underline-offset-2">
                      Sampaikan masukan kamu melalui halaman Feedback!
                    </strong>
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-[#7B6F63] dark:text-[#A89582] group-hover:translate-x-0.5 transition-transform shrink-0" />
              </button>
            </div>
          )}
        </div>
      </main>

      {/* Centered Delete Confirmation Dialog for Admin Log Deletion */}
      {deleteLogCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-150">
          <div className="bg-[#FAF7F2] dark:bg-[#1C130E] text-[#2B241E] dark:text-[#EDE3D8] rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] shadow-2xl max-w-md w-full p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[2px] bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-600 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-base">Hapus Log Pembaruan?</h3>
                <p className="text-xs text-[#7B6F63] dark:text-[#A89582] truncate">
                  {deleteLogCandidate.version} · {deleteLogCandidate.title}
                </p>
              </div>
            </div>
            <p className="text-sm text-[#594E44] dark:text-[#D2BFA9] leading-relaxed">
              Catatan rilis ini akan dihapus dari tabel log aplikasi secara permanen.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteLogCandidate(null)}
                className="min-h-[42px] px-4 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] text-sm font-semibold hover:bg-[#EFE8DD] dark:hover:bg-[#261A13] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteLog}
                className="min-h-[42px] px-4 py-2 rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
              >
                Hapus Sekarang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

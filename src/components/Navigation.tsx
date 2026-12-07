/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Film,
  Utensils,
  HeartPulse,
  Calendar,
  Sun,
  Moon,
  Sliders,
  LogOut,
  CheckCircle2,
  Globe,
  ShieldCheck,
  BookOpen,
  MoonStar,
  Sparkles,
  Trees,
  Ghost,
  Gamepad2,
  PanelLeftClose,
  PanelLeftOpen,
  Disc3,
} from 'lucide-react';
import { AppUser } from '../hooks/useAuth';
import { UpcomingAlert } from '../lib/notifications';
import { NotificationPanel } from './Notifications/NotificationPanel';
import { translations, Language } from '../lib/translations';
import { ThemeMode } from '../types';
import { BrandLogo } from './Brand/BrandLogo';

export type ActiveTab = 'media' | 'nutrition' | 'pets' | 'calendar' | 'notes' | 'dreams' | 'music';

interface NavigationProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  activeOverlay?: 'settings' | 'admin' | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSetTheme?: (theme: ThemeMode) => void;
  onOpenSettings: () => void;
  onOpenAdminPanel?: () => void;
  onOpenUpdateLogs?: () => void;
  isPrimaryAdmin?: boolean;
  language: Language;
  onSelectLanguage: (lang: Language) => void;
  user?: AppUser | null;
  onSignOut?: () => void;
  alerts?: UpcomingAlert[];
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  children?: React.ReactNode;
}

const THEMES_LIST: {
  id: ThemeMode;
  labelId: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'light', labelId: 'Warm Paper', labelEn: 'Warm Paper', icon: Sun },
  { id: 'dark', labelId: 'Roast Dark', labelEn: 'Roast Dark', icon: Moon },
  { id: 'cinema', labelId: 'Cinema Velvet', labelEn: 'Cinema Velvet', icon: Film },
  { id: 'romantic', labelId: 'Romantic Rose', labelEn: 'Romantic Rose', icon: Sparkles },
  { id: 'christmas', labelId: 'Christmas Eve', labelEn: 'Christmas Eve', icon: Trees },
  { id: 'halloween', labelId: 'Halloween Horror', labelEn: 'Halloween Horror', icon: Ghost },
  { id: 'retro', labelId: 'Arcade 8-Bit', labelEn: 'Arcade 8-Bit', icon: Gamepad2 },
];

interface ProfileMenuProps {
  user?: AppUser | null;
  language: Language;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSetTheme?: (theme: ThemeMode) => void;
  isPrimaryAdmin: boolean;
  onOpenAdminPanel?: () => void;
  onOpenUpdateLogs?: () => void;
  onOpenSettings: () => void;
  onSignOut?: () => void;
}

const ProfileMenu: React.FC<ProfileMenuProps> = ({
  user,
  language,
  theme,
  onToggleTheme,
  onSetTheme,
  isPrimaryAdmin,
  onOpenAdminPanel,
  onOpenUpdateLogs,
  onOpenSettings,
  onSignOut,
}) => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const t = translations[language].nav;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const currentThemeItem = THEMES_LIST.find((item) => item.id === theme) || THEMES_LIST[0];

  return (
    <div ref={profileRef} className="relative">
      <button
        type="button"
        onClick={() => setIsProfileOpen((v) => !v)}
        className="flex items-center gap-2 p-1 pl-1 pr-1.5 rounded-full border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:border-[#C85A32]/40 transition-colors touch-manipulation cursor-pointer"
        title={t.accountDetails}
      >
        <div className="w-8 h-8 rounded-full overflow-hidden bg-[#C85A32] flex items-center justify-center text-white text-xs font-bold shadow-xs">
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="User Avatar" className="w-full h-full object-cover" />
          ) : user?.email ? (
            user.email.charAt(0).toUpperCase()
          ) : (
            'N'
          )}
        </div>
        <span className="text-xs font-medium max-w-[110px] truncate hidden sm:inline">
          {user?.fullName || (user?.email ? user.email.split('@')[0] : 'Menu')}
        </span>
      </button>

      {isProfileOpen && (
        <div className="absolute right-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-[#E4DCDB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] p-3.5 shadow-2xl z-50 text-[13px] space-y-2.5 animate-in fade-in duration-150">
          <div className="pb-2.5 border-b border-[#EAE2D8] dark:border-[#2E2823]">
            <div className="font-semibold text-[15px] sm:text-base text-[#2B241E] dark:text-[#EFE9E2] truncate">
              {user?.fullName || 'Notome User'}
            </div>
            <div className="text-[13px] text-[#7B6F63] dark:text-[#9F9184] font-mono truncate mt-0.5">
              {user?.email || 'Akses Privat'}
            </div>
            {user && (
              <div className="mt-1.5 flex items-center justify-between gap-1 text-xs">
                <div className="flex items-center gap-1.5 text-[#5B7A58] font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t.verifiedGoogle}</span>
                </div>
                {isPrimaryAdmin && (
                  <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-[#C85A32]/15 text-[#C85A32]">
                    Primary Admin
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="py-2.5 px-1 border-b border-[#EAE2D8] dark:border-[#2E2823] space-y-2">
            <div className="flex items-center justify-between text-[13px] font-semibold text-[#6F645A] dark:text-[#A89C90] px-1">
              <span>{language === 'id' ? 'Tema Tampilan' : 'Visual Theme'}</span>
              <span className="font-mono text-[11px] text-[#C85A32] font-medium">
                {language === 'id' ? currentThemeItem.labelId : currentThemeItem.labelEn}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1 p-1 bg-[#FAF7F2] dark:bg-[#161311] rounded-xl border border-[#EAE2D8] dark:border-[#2E2823]">
              {THEMES_LIST.map((tItem) => {
                const Icon = tItem.icon;
                const isSelected = theme === tItem.id;
                const themeName = language === 'id' ? tItem.labelId : tItem.labelEn;
                return (
                  <button
                    key={tItem.id}
                    type="button"
                    onClick={() => {
                      if (onSetTheme) {
                        onSetTheme(tItem.id);
                      } else {
                        onToggleTheme();
                      }
                    }}
                    title={themeName}
                    aria-label={themeName}
                    className={`flex-1 min-w-[34px] h-9 flex items-center justify-center rounded-lg transition-all cursor-pointer touch-manipulation ${
                      isSelected
                        ? 'bg-white dark:bg-[#2A231D] text-[#C85A32] shadow-xs ring-1.5 ring-[#C85A32]'
                        : 'text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD] dark:hover:bg-[#201B17]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          {isPrimaryAdmin && onOpenAdminPanel && (
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(false);
                onOpenAdminPanel();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#C85A32]/10 hover:bg-[#C85A32]/20 text-[#C85A32] font-semibold transition-colors cursor-pointer text-left"
            >
              <ShieldCheck className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
              <div>
                <div className="leading-tight text-[13.5px] font-semibold">
                  {language === 'id' ? 'Buka Panel Admin' : 'Open Admin Panel'}
                </div>
                <div className="text-[11px] text-[#C85A32]/80 font-normal">
                  {language === 'id' ? 'Kelola anggota & whitelist' : 'Manage members & whitelist'}
                </div>
              </div>
            </button>
          )}

          {onOpenUpdateLogs && (
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(false);
                onOpenUpdateLogs();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] text-[#594E44] dark:text-[#C5B8AA] transition-colors cursor-pointer font-medium text-[13.5px]"
            >
              <Sparkles className="w-4.5 h-4.5 text-[#C85A32]" />
              <span>{language === 'id' ? 'Log Pembaruan' : 'Update Logs'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setIsProfileOpen(false);
              onOpenSettings();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] text-[#594E44] dark:text-[#C5B8AA] transition-colors cursor-pointer font-medium text-[13.5px]"
          >
            <Sliders className="w-4.5 h-4.5 text-[#8C6D4F]" />
            <span>{t.syncAndData}</span>
          </button>

          {user && onSignOut && (
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(false);
                onSignOut();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors pt-2 border-t border-[#EAE2D8] dark:border-[#2E2823] cursor-pointer font-medium text-[13.5px]"
            >
              <LogOut className="w-4.5 h-4.5" />
              <span>{t.signOut}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onTabChange,
  activeOverlay = null,
  theme,
  onToggleTheme,
  onSetTheme,
  onOpenSettings,
  onOpenAdminPanel,
  onOpenUpdateLogs,
  isPrimaryAdmin = false,
  language,
  onSelectLanguage,
  user,
  onSignOut,
  alerts = [],
  isSidebarCollapsed = false,
  onToggleSidebar,
  children,
}) => {
  const t = translations[language].nav;

  const navItems: {
    id: ActiveTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'media', label: t.media, shortLabel: t.mediaShort, icon: Film },
    { id: 'nutrition', label: t.nutrition, shortLabel: t.nutritionShort, icon: Utensils },
    { id: 'pets', label: t.pets, shortLabel: t.petsShort, icon: HeartPulse },
    { id: 'calendar', label: t.calendar, shortLabel: t.calendarShort, icon: Calendar },
    { id: 'notes', label: t.notes, shortLabel: t.notesShort, icon: BookOpen },
    { id: 'dreams', label: t.dreams, shortLabel: t.dreamsShort, icon: MoonStar },
    { id: 'music', label: t.music, shortLabel: t.musicShort, icon: Disc3 },
  ];

  const activeNavItem = navItems.find((item) => item.id === activeTab) || navItems[0];
  const ActiveSectionIcon =
    activeOverlay === 'admin'
      ? ShieldCheck
      : activeOverlay === 'settings'
      ? Sliders
      : activeNavItem.icon;

  const activeSectionTitle =
    activeOverlay === 'admin'
      ? t.adminPanel || 'Admin Panel'
      : activeOverlay === 'settings'
      ? t.syncAndData
      : activeNavItem.label;

  const toggleLanguage = () => {
    onSelectLanguage(language === 'id' ? 'en' : 'id');
  };

  const renderThemeIcon = () => {
    if (theme === 'halloween') return <Ghost className="w-4 h-4 text-[#FF7518]" />;
    if (theme === 'retro') return <Gamepad2 className="w-4 h-4 text-[#00F5D4]" />;
    if (theme === 'christmas') return <Trees className="w-4 h-4 text-[#10B981]" />;
    if (theme === 'cinema') return <Film className="w-4 h-4 text-[#FB7185]" />;
    if (theme === 'romantic') return <Sparkles className="w-4 h-4 text-[#DB2777]" />;
    if (theme === 'dark') return <Moon className="w-4 h-4 text-[#D9822B]" />;
    return <Sun className="w-4 h-4 text-[#C85A32]" />;
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row min-w-0">
      {/* Tablet & Desktop Left Collapsible Sidebar (>= 768px) */}
      <aside
        aria-label="Primary Sidebar Navigation"
        className={`hidden md:flex flex-col sticky top-0 h-dvh shrink-0 border-r border-[#E5DDD2] dark:border-[#2D2722] bg-[#FAF7F2]/95 dark:bg-[#161311]/95 backdrop-blur-md transition-[width] duration-200 z-30 ${
          isSidebarCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {/* Sidebar Brand Header */}
        <div
          className={`h-16 flex items-center border-b border-[#E5DDD2] dark:border-[#2D2722] shrink-0 ${
            isSidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => onTabChange('media')}
            aria-label="Notomee Home"
            className="flex items-center text-left group focus-visible:outline-hidden touch-manipulation cursor-pointer active:scale-95 transition-transform"
          >
            <BrandLogo size="sm" compact={isSidebarCollapsed} />
          </button>

          {!isSidebarCollapsed && onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label={t.sidebarCollapse || 'Collapse Sidebar'}
              title={t.sidebarCollapse || 'Collapse Sidebar'}
              className="w-9 h-9 flex items-center justify-center rounded-xl text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] transition-colors cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Primary Module Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = !activeOverlay && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`w-full flex items-center gap-3 min-h-[44px] rounded-xl text-sm transition-all whitespace-nowrap cursor-pointer touch-manipulation ${
                  isSidebarCollapsed ? 'justify-center px-2' : 'px-3.5'
                } ${
                  isActive
                    ? 'bg-[#FFFDF9] dark:bg-[#2A231D] text-[#2B241E] dark:text-[#EFE9E2] font-semibold shadow-xs border border-[#E0D7CB] dark:border-[#38312B]'
                    : 'text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD]/70 dark:hover:bg-[#201B17] border border-transparent'
                }`}
              >
                <Icon className={`w-4.5 h-4.5 shrink-0 ${isActive ? 'text-[#C85A32]' : ''}`} />
                {!isSidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Utility Footer */}
        <div className="px-3 py-3 border-t border-[#E5DDD2] dark:border-[#2D2722] space-y-1.5 shrink-0">
          {isPrimaryAdmin && onOpenAdminPanel && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              title={t.adminPanel || 'Admin Panel'}
              aria-label={t.adminPanel || 'Admin Panel'}
              className={`w-full flex items-center gap-3 min-h-[42px] rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer touch-manipulation ${
                isSidebarCollapsed ? 'justify-center px-2' : 'px-3.5'
              } ${
                activeOverlay === 'admin'
                  ? 'bg-[#C85A32]/15 text-[#C85A32] border border-[#C85A32]/40'
                  : 'text-[#C85A32] hover:bg-[#C85A32]/10 border border-transparent'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span className="truncate">{t.adminPanel || 'Admin Panel'}</span>}
            </button>
          )}

          {onOpenUpdateLogs && (
            <button
              type="button"
              onClick={onOpenUpdateLogs}
              title={t.updates || 'Updates'}
              aria-label={t.updates || 'Updates'}
              className={`w-full flex items-center gap-3 min-h-[42px] rounded-xl text-xs font-medium text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD]/70 dark:hover:bg-[#201B17] transition-all whitespace-nowrap cursor-pointer touch-manipulation ${
                isSidebarCollapsed ? 'justify-center px-2' : 'px-3.5'
              }`}
            >
              <Sparkles className="w-4 h-4 text-[#C85A32] shrink-0" />
              {!isSidebarCollapsed && <span className="truncate">{t.updates || 'Updates'}</span>}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            title={t.syncAndData}
            aria-label={t.syncAndData}
            className={`w-full flex items-center gap-3 min-h-[42px] rounded-xl text-xs font-medium transition-all whitespace-nowrap cursor-pointer touch-manipulation ${
              isSidebarCollapsed ? 'justify-center px-2' : 'px-3.5'
            } ${
              activeOverlay === 'settings'
                ? 'bg-[#FFFDF9] dark:bg-[#2A231D] text-[#2B241E] dark:text-[#EFE9E2] font-semibold shadow-xs border border-[#E0D7CB] dark:border-[#38312B]'
                : 'text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD]/70 dark:hover:bg-[#201B17] border border-transparent'
            }`}
          >
            <Sliders className="w-4 h-4 text-[#8C6D4F] shrink-0" />
            {!isSidebarCollapsed && <span className="truncate">{t.settingsShort || t.syncAndData}</span>}
          </button>

          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              title={
                isSidebarCollapsed
                  ? t.sidebarExpand || 'Expand Sidebar'
                  : t.sidebarCollapse || 'Collapse Sidebar'
              }
              aria-label={
                isSidebarCollapsed
                  ? t.sidebarExpand || 'Expand Sidebar'
                  : t.sidebarCollapse || 'Collapse Sidebar'
              }
              className={`w-full flex items-center gap-3 min-h-[42px] rounded-xl text-xs font-medium text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD]/70 dark:hover:bg-[#201B17] transition-all whitespace-nowrap cursor-pointer touch-manipulation border-t border-[#E5DDD2]/70 dark:border-[#2D2722]/70 pt-2 mt-1 ${
                isSidebarCollapsed ? 'justify-center px-2' : 'px-3.5'
              }`}
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.sidebarCollapse || 'Collapse Sidebar'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </aside>

      {/* Right Main Column (Mobile Top Bar OR Tablet/Desktop Top Utility Bar + Workspace) */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar (< 768px) */}
        <header className="md:hidden sticky top-0 z-30 border-b border-[#E5DDD2] dark:border-[#2D2722] bg-[#FAF7F2]/95 dark:bg-[#161311]/95 backdrop-blur-md transition-colors">
          <div className="px-4 h-16 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onTabChange('media')}
              aria-label="Notomee Home"
              className="flex items-center text-left group focus-visible:outline-hidden touch-manipulation cursor-pointer active:scale-95 transition-transform"
            >
              <BrandLogo size="sm" />
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleLanguage}
                aria-label="Toggle language"
                className="min-h-[38px] px-2.5 flex items-center gap-1.5 text-xs font-semibold rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] active:scale-95 transition-all touch-manipulation cursor-pointer"
                title={language === 'id' ? 'Ganti ke English' : 'Switch to Bahasa Indonesia'}
              >
                <Globe className="w-3.5 h-3.5 text-[#C85A32]" />
                <span className="font-mono text-xs uppercase tracking-wide">
                  {language.toUpperCase()}
                </span>
              </button>

              <NotificationPanel alerts={alerts} userEmail={user?.email} language={language} />

              <ProfileMenu
                user={user}
                language={language}
                theme={theme}
                onToggleTheme={onToggleTheme}
                onSetTheme={onSetTheme}
                isPrimaryAdmin={isPrimaryAdmin}
                onOpenAdminPanel={onOpenAdminPanel}
                onOpenUpdateLogs={onOpenUpdateLogs}
                onOpenSettings={onOpenSettings}
                onSignOut={onSignOut}
              />
            </div>
          </div>
        </header>

        {/* Tablet & Desktop Top Utility Bar (>= 768px) */}
        <header className="hidden md:flex sticky top-0 z-20 h-16 border-b border-[#E5DDD2] dark:border-[#2D2722] bg-[#FAF7F2]/90 dark:bg-[#161311]/90 backdrop-blur-md transition-colors shrink-0">
          <div className="max-w-7xl mx-auto w-full px-6 lg:px-8 flex items-center justify-between gap-4">
            {/* Active Section Breadcrumb */}
            <div className="flex items-center gap-2.5 min-w-0">
              <ActiveSectionIcon className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
              <span className="font-serif text-base font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                {activeSectionTitle}
              </span>
            </div>

            {/* Right Quick Utilities */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleLanguage}
                aria-label="Toggle language"
                className="min-h-[38px] px-3 flex items-center gap-1.5 text-xs font-semibold rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] active:scale-95 transition-all touch-manipulation cursor-pointer whitespace-nowrap shrink-0"
                title={language === 'id' ? 'Ganti ke English' : 'Switch to Bahasa Indonesia'}
              >
                <Globe className="w-3.5 h-3.5 text-[#C85A32]" />
                <span className="font-mono text-xs uppercase tracking-wide">
                  {language.toUpperCase()}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Toggle theme"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] active:scale-95 transition-all touch-manipulation cursor-pointer"
                title={`Tema saat ini: ${theme}. Klik untuk beralih.`}
              >
                {renderThemeIcon()}
              </button>

              <NotificationPanel alerts={alerts} userEmail={user?.email} language={language} />

              <ProfileMenu
                user={user}
                language={language}
                theme={theme}
                onToggleTheme={onToggleTheme}
                onSetTheme={onSetTheme}
                isPrimaryAdmin={isPrimaryAdmin}
                onOpenAdminPanel={onOpenAdminPanel}
                onOpenUpdateLogs={onOpenUpdateLogs}
                onOpenSettings={onOpenSettings}
                onSignOut={onSignOut}
              />
            </div>
          </div>
        </header>

        {/* Main Workspace & Footer */}
        {children}
      </div>

      {/* Mobile Bottom Navigation Bar (< 768px) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAF7F2]/95 dark:bg-[#161311]/95 backdrop-blur-xl border-t border-[#D9CEBF] dark:border-[#382E26] safe-area-pb select-none shadow-lg">
        <nav className="grid grid-cols-7 items-center h-18 max-w-lg mx-auto px-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = !activeOverlay && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onTabChange(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center min-h-[54px] min-w-0 py-1 px-0.5 transition-all duration-200 touch-manipulation cursor-pointer active:scale-95 ${
                  isActive ? 'scale-105 opacity-100' : 'opacity-70 hover:opacity-100'
                }`}
              >
                <div
                  className={`p-1.5 rounded-xl transition-all duration-200 ${
                    isActive
                      ? 'bg-[#C85A32]/15 text-[#C85A32] shadow-2xs ring-1 ring-[#C85A32]/35'
                      : 'text-[#1F1914] dark:text-[#F2EDE8]'
                  }`}
                >
                  <Icon className="w-5 h-5 stroke-[2.25]" />
                </div>
                <span
                  className={`text-[10px] leading-tight tracking-tight mt-0.5 truncate max-w-full transition-colors ${
                    isActive
                      ? 'text-[#C85A32] font-black'
                      : 'text-[#1F1914] dark:text-[#F2EDE8] font-bold'
                  }`}
                >
                  {item.shortLabel}
                </span>

                {isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#C85A32] mt-0.5 shadow-xs" />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};

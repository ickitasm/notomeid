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
  ShieldCheck,
  BookOpen,
  MoonStar,
  Sparkles,
  Trees,
  PanelLeftClose,
  PanelLeftOpen,
  Disc3,
  Inbox,
} from 'lucide-react';
import { AppUser } from '../hooks/useAuth';
import { translations, Language } from '../lib/translations';
import { ThemeMode, ModuleId } from '../types';
import { BrandLogo } from './Brand/BrandLogo';

export type ActiveTab = 'media' | 'nutrition' | 'pets' | 'calendar' | 'notes' | 'dreams' | 'music';

interface NavigationProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  activeOverlay?: 'settings' | 'admin' | null;
  enabledModules: ModuleId[];
  homeTab?: ActiveTab;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSetTheme?: (theme: ThemeMode) => void;
  onOpenSettings: () => void;
  onOpenAdminPanel?: () => void;
  onOpenUpdateLogs?: () => void;
  onOpenEventInbox?: () => void;
  unreadEventCount?: number;
  isPrimaryAdmin?: boolean;
  language?: Language;
  user?: AppUser | null;
  onSignOut?: () => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onBrandClick?: () => void;
  children?: React.ReactNode;
}

// Nonaktifkan sementara tombol Log Pembaruan pada dropdown Profil tanpa menghapus UpdateLogsModal.tsx
const SHOW_UPDATE_LOGS_MENU = false;

const MOBILE_GRID_COLS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
  6: 'grid-cols-6',
  7: 'grid-cols-7',
};

interface ProfileMenuProps {
  user?: AppUser | null;
  isPrimaryAdmin: boolean;
  onOpenAdminPanel?: () => void;
  onOpenUpdateLogs?: () => void;
  onOpenEventInbox?: () => void;
  unreadEventCount?: number;
  onOpenSettings: () => void;
  onSignOut?: () => void;
}

export const ProfileMenu: React.FC<ProfileMenuProps> = ({
  user,
  isPrimaryAdmin,
  onOpenAdminPanel,
  onOpenUpdateLogs,
  onOpenEventInbox,
  unreadEventCount = 0,
  onOpenSettings,
  onSignOut,
}) => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [activeBadgeInfo, setActiveBadgeInfo] = useState<'verified' | 'admin' | null>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const t = translations.id.nav;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
        setActiveBadgeInfo(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={profileRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() =>
          setIsProfileOpen((v) => {
            if (v) setActiveBadgeInfo(null);
            return !v;
          })
        }
        className="flex items-center gap-1.5 h-8 md:h-9 px-2.5 max-w-full min-w-0 rounded-md border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:border-[#C85A32]/50 transition-colors touch-manipulation cursor-pointer"
        title={t.accountDetails}
      >
        <div className="w-5 h-5 md:w-6 md:h-6 rounded-[4px] overflow-hidden bg-[#C85A32] flex items-center justify-center text-white text-xs font-bold shrink-0">
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="Avatar Pengguna" className="w-full h-full object-cover" />
          ) : user?.email ? (
            user.email.charAt(0).toUpperCase()
          ) : (
            'N'
          )}
        </div>
        <span className="text-xs md:text-sm font-medium max-w-[96px] truncate text-[#2B241E] dark:text-[#EFE9E2]">
          {user?.fullName || (user?.email ? user.email.split('@')[0] : 'Menu')}
        </span>
      </button>

      {isProfileOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] rounded-[2px] border border-[#D8CEC1] dark:border-[#3D352E] bg-[#FFFDF9] dark:bg-[#1C1815] p-3.5 shadow-2xl z-50 text-sm space-y-2.5 animate-in fade-in duration-150"
        >
          <div className="pb-2.5 border-b border-[#EAE2D8] dark:border-[#2E2823]">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-base text-[#2B241E] dark:text-[#EFE9E2] truncate min-w-0">
                {user?.fullName || 'Pengguna Notome'}
              </div>
              {user && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveBadgeInfo((prev) => (prev === 'verified' ? null : 'verified'));
                    }}
                    aria-label="Status verifikasi Google"
                    aria-expanded={activeBadgeInfo === 'verified'}
                    title={t.verifiedGoogle}
                    className={`w-7 h-7 flex items-center justify-center rounded-md transition-colors cursor-pointer touch-manipulation ${
                      activeBadgeInfo === 'verified'
                        ? 'bg-[#10B981]/20 text-[#10B981] ring-1 ring-[#10B981]/50'
                        : 'text-[#10B981] hover:bg-[#10B981]/15'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                  {isPrimaryAdmin && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveBadgeInfo((prev) => (prev === 'admin' ? null : 'admin'));
                      }}
                      aria-label="Status Primary Admin"
                      aria-expanded={activeBadgeInfo === 'admin'}
                      title="Primary Admin"
                      className={`w-7 h-7 flex items-center justify-center rounded-md transition-colors cursor-pointer touch-manipulation ${
                        activeBadgeInfo === 'admin'
                          ? 'bg-[#C85A32]/20 text-[#C85A32] ring-1 ring-[#C85A32]/50'
                          : 'text-[#C85A32] hover:bg-[#C85A32]/15'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="text-sm text-[#7B6F63] dark:text-[#9F9184] font-mono truncate mt-0.5">
              {user?.email || 'Akses Privat'}
            </div>

            {user && activeBadgeInfo && (
              <div
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                role="status"
                className={`w-full mt-2.5 p-2.5 rounded-[2px] border text-xs leading-relaxed animate-in fade-in duration-150 ${
                  activeBadgeInfo === 'verified'
                    ? 'border-[#5B7A58]/35 bg-[#5B7A58]/10 text-[#2B241E] dark:text-[#EFE9E2]'
                    : 'border-[#C85A32]/35 bg-[#C85A32]/10 text-[#2B241E] dark:text-[#EFE9E2]'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5">
                  {activeBadgeInfo === 'verified' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                      <span>Akun Google Terverifikasi</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-[#C85A32] shrink-0" />
                      <span>Primary Admin</span>
                    </>
                  )}
                </div>
                <p className="mt-0.5 text-[#594E44] dark:text-[#C5B8AA]">
                  {activeBadgeInfo === 'verified'
                    ? 'Pengguna resmi terdaftar dengan autentikasi Google Identity.'
                    : 'Memiliki akses penuh pengelolaan anggota, whitelist, dan pengaturan sistem.'}
                </p>
              </div>
            )}
          </div>

          {isPrimaryAdmin && onOpenAdminPanel && (
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(false);
                setActiveBadgeInfo(null);
                onOpenAdminPanel();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[2px] border border-[#C85A32]/30 bg-[#C85A32]/10 hover:bg-[#C85A32]/20 text-[#C85A32] font-semibold transition-colors cursor-pointer text-left"
            >
              <ShieldCheck className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
              <div>
                <div className="leading-tight text-sm font-semibold">Buka Panel Admin</div>
                <div className="text-xs text-[#C85A32]/85 font-normal">
                  Kelola anggota & whitelist
                </div>
              </div>
            </button>
          )}

          {onOpenEventInbox && (
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(false);
                setActiveBadgeInfo(null);
                onOpenEventInbox();
              }}
              className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[2px] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] text-[#594E44] dark:text-[#C5B8AA] transition-colors cursor-pointer font-medium text-sm"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Inbox className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
                <span className="truncate">Kotak Masuk</span>
              </span>
              {unreadEventCount > 0 && (
                <span className="px-1.5 py-0.5 min-w-[20px] text-center rounded-[2px] bg-[#C85A32] text-white text-xs font-mono font-bold tabular-nums shrink-0">
                  {unreadEventCount > 99 ? '99+' : unreadEventCount}
                </span>
              )}
            </button>
          )}

          {SHOW_UPDATE_LOGS_MENU && onOpenUpdateLogs && (
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(false);
                setActiveBadgeInfo(null);
                onOpenUpdateLogs();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[2px] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] text-[#594E44] dark:text-[#C5B8AA] transition-colors cursor-pointer font-medium text-sm"
            >
              <Sparkles className="w-4.5 h-4.5 text-[#C85A32]" />
              <span>Log Pembaruan</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setIsProfileOpen(false);
              setActiveBadgeInfo(null);
              onOpenSettings();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[2px] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] text-[#594E44] dark:text-[#C5B8AA] transition-colors cursor-pointer font-medium text-sm"
          >
            <Sliders className="w-4.5 h-4.5 text-[#8C6D4F]" />
            <span>{t.syncAndData}</span>
          </button>

          {user && onSignOut && (
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(false);
                setActiveBadgeInfo(null);
                onSignOut();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[2px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors pt-2 border-t border-[#EAE2D8] dark:border-[#2E2823] cursor-pointer font-medium text-sm"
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
  enabledModules,
  homeTab,
  theme,
  onToggleTheme,
  onOpenSettings,
  onOpenAdminPanel,
  onOpenUpdateLogs,
  onOpenEventInbox,
  unreadEventCount = 0,
  isPrimaryAdmin = false,
  user,
  onSignOut,
  isSidebarCollapsed = false,
  onToggleSidebar,
  onBrandClick,
  children,
}) => {
  const t = translations.id.nav;

  const allNavItems: {
    id: ActiveTab;
    moduleId: ModuleId;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'notes', moduleId: 'notes', label: t.notes, shortLabel: t.notesShort, icon: BookOpen },
    { id: 'calendar', moduleId: 'calendar', label: t.calendar, shortLabel: t.calendarShort, icon: Calendar },
    { id: 'media', moduleId: 'media', label: t.media, shortLabel: t.mediaShort, icon: Film },
    { id: 'nutrition', moduleId: 'nutrition', label: t.nutrition, shortLabel: t.nutritionShort, icon: Utensils },
    { id: 'pets', moduleId: 'pet', label: t.pets, shortLabel: t.petsShort, icon: HeartPulse },
    { id: 'dreams', moduleId: 'dream', label: t.dreams, shortLabel: t.dreamsShort, icon: MoonStar },
    { id: 'music', moduleId: 'music', label: t.music, shortLabel: t.musicShort, icon: Disc3 },
  ];

  const navItems = allNavItems.filter((item) => enabledModules.includes(item.moduleId));
  const safeHomeTab = homeTab || (navItems[0]?.id ?? 'notes');

  const activeNavItem = navItems.find((item) => item.id === activeTab) || navItems[0] || allNavItems[0];
  const ActiveSectionIcon =
    activeOverlay === 'admin'
      ? ShieldCheck
      : activeOverlay === 'settings'
      ? Sliders
      : activeNavItem.icon;

  const activeSectionTitle =
    activeOverlay === 'admin'
      ? t.adminPanel || 'Panel Admin'
      : activeOverlay === 'settings'
      ? t.syncAndData
      : activeNavItem.label;

  const renderThemeIcon = () => {
    if (theme === 'christmas') return <Trees className="w-4 h-4 text-[#6EE7B7]" />;
    if (theme === 'dark') return <Moon className="w-4 h-4 text-[#D9822B]" />;
    return <Sun className="w-4 h-4 text-[#C85A32]" />;
  };

  const mobileGridClass = MOBILE_GRID_COLS[navItems.length] || 'grid-cols-7';

  return (
    <div className="flex-1 flex flex-col md:flex-row min-w-0">
      {/* Tablet & Desktop Left Collapsible Sidebar (>= 768px) */}
      <aside
        aria-label="Navigasi Sidebar Utama"
        className={`hidden md:flex flex-col sticky top-0 h-dvh shrink-0 border-r border-[#D9CEBF] dark:border-[#352E28] bg-[#FAF7F2]/95 dark:bg-[#161311]/95 backdrop-blur-md transition-[width] duration-200 z-30 ${
          isSidebarCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {/* Sidebar Brand Header */}
        <div
          className={`h-16 flex items-center border-b border-[#D9CEBF] dark:border-[#352E28] shrink-0 ${
            isSidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => (onBrandClick ? onBrandClick() : onTabChange(safeHomeTab))}
            title={onBrandClick ? 'Buka portal sosial Notomedia' : 'Beranda Notomee'}
            aria-label={onBrandClick ? 'Buka portal Notomedia' : 'Beranda Notomee'}
            className="flex items-center text-left group focus-visible:outline-hidden touch-manipulation cursor-pointer active:scale-95 transition-transform"
          >
            <BrandLogo size="sm" compact={isSidebarCollapsed} />
          </button>

          {!isSidebarCollapsed && onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label={t.sidebarCollapse}
              title={t.sidebarCollapse}
              className="w-9 h-9 flex items-center justify-center rounded-[2px] border border-transparent hover:border-[#D9CEBF] dark:hover:border-[#38312B] text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] transition-colors cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Primary Module Links (Only Enabled Modules) */}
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
                className={`w-full flex items-center gap-3 min-h-[44px] rounded-[2px] text-[15px] transition-all whitespace-nowrap cursor-pointer touch-manipulation ${
                  isSidebarCollapsed ? 'justify-center px-2' : 'px-3.5'
                } ${
                  isActive
                    ? 'bg-[#FFFDF9] dark:bg-[#2A231D] text-[#2B241E] dark:text-[#EFE9E2] font-bold border border-[#C85A32]/50 dark:border-[#D9822B]/50'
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
        <div className="px-3 py-3 border-t border-[#D9CEBF] dark:border-[#352E28] space-y-1.5 shrink-0">
          {isPrimaryAdmin && onOpenAdminPanel && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              title={t.adminPanel}
              aria-label={t.adminPanel}
              className={`w-full flex items-center gap-3 min-h-[42px] rounded-[2px] text-sm font-semibold transition-all whitespace-nowrap cursor-pointer touch-manipulation ${
                isSidebarCollapsed ? 'justify-center px-2' : 'px-3.5'
              } ${
                activeOverlay === 'admin'
                  ? 'bg-[#C85A32]/15 text-[#C85A32] border border-[#C85A32]/40'
                  : 'text-[#C85A32] hover:bg-[#C85A32]/10 border border-transparent'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span className="truncate">{t.adminPanel}</span>}
            </button>
          )}

          {onOpenUpdateLogs && (
            <button
              type="button"
              onClick={onOpenUpdateLogs}
              title={t.updates}
              aria-label={t.updates}
              className={`w-full flex items-center gap-3 min-h-[42px] rounded-[2px] text-sm font-medium text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD]/70 dark:hover:bg-[#201B17] transition-all whitespace-nowrap cursor-pointer touch-manipulation ${
                isSidebarCollapsed ? 'justify-center px-2' : 'px-3.5'
              }`}
            >
              <Sparkles className="w-4 h-4 text-[#C85A32] shrink-0" />
              {!isSidebarCollapsed && <span className="truncate">{t.updates}</span>}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            title={t.syncAndData}
            aria-label={t.syncAndData}
            className={`w-full flex items-center gap-3 min-h-[42px] rounded-[2px] text-sm font-medium transition-all whitespace-nowrap cursor-pointer touch-manipulation ${
              isSidebarCollapsed ? 'justify-center px-2' : 'px-3.5'
            } ${
              activeOverlay === 'settings'
                ? 'bg-[#FFFDF9] dark:bg-[#2A231D] text-[#2B241E] dark:text-[#EFE9E2] font-bold border border-[#C85A32]/50 dark:border-[#D9822B]/50'
                : 'text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD]/70 dark:hover:bg-[#201B17] border border-transparent'
            }`}
          >
            <Sliders className="w-4 h-4 text-[#8C6D4F] shrink-0" />
            {!isSidebarCollapsed && <span className="truncate">{t.settingsShort}</span>}
          </button>

          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              title={isSidebarCollapsed ? t.sidebarExpand : t.sidebarCollapse}
              aria-label={isSidebarCollapsed ? t.sidebarExpand : t.sidebarCollapse}
              className={`w-full flex items-center gap-3 min-h-[42px] rounded-[2px] text-sm font-medium text-[#7B6F63] dark:text-[#9F9184] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD]/70 dark:hover:bg-[#201B17] transition-all whitespace-nowrap cursor-pointer touch-manipulation border-t border-[#E5DDD2]/70 dark:border-[#2D2722]/70 pt-2 mt-1 ${
                isSidebarCollapsed ? 'justify-center px-2' : 'px-3.5'
              }`}
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.sidebarCollapse}</span>
                </>
              )}
            </button>
          )}
        </div>
      </aside>

      {/* Right Main Column (Mobile Top Bar OR Tablet/Desktop Top Utility Bar + Workspace) */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar (< 768px) */}
        <header className="md:hidden sticky top-0 z-30 border-b border-[#D9CEBF] dark:border-[#352E28] bg-[#FAF7F2]/95 dark:bg-[#161311]/95 backdrop-blur-md transition-colors">
          <div className="px-4 h-16 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => (onBrandClick ? onBrandClick() : onTabChange(safeHomeTab))}
              title={onBrandClick ? 'Buka portal sosial Notomedia' : 'Beranda Notomee'}
              aria-label={onBrandClick ? 'Buka portal Notomedia' : 'Beranda Notomee'}
              className="flex items-center text-left group focus-visible:outline-hidden touch-manipulation cursor-pointer active:scale-95 transition-transform shrink-0"
            >
              <BrandLogo size="sm" />
            </button>

            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Ganti tema"
                className="w-8 h-8 md:w-9 md:h-9 flex items-center justify-center rounded-md border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] active:scale-95 transition-all touch-manipulation cursor-pointer shrink-0"
                title={`Tema saat ini: ${theme}. Klik untuk beralih.`}
              >
                {renderThemeIcon()}
              </button>

              <ProfileMenu
                user={user}
                isPrimaryAdmin={isPrimaryAdmin}
                onOpenAdminPanel={onOpenAdminPanel}
                onOpenUpdateLogs={onOpenUpdateLogs}
                onOpenEventInbox={onOpenEventInbox}
                unreadEventCount={unreadEventCount}
                onOpenSettings={onOpenSettings}
                onSignOut={onSignOut}
              />
            </div>
          </div>
        </header>

        {/* Tablet & Desktop Top Utility Bar (>= 768px) */}
        <header className="hidden md:flex sticky top-0 z-20 h-16 border-b border-[#D9CEBF] dark:border-[#352E28] bg-[#FAF7F2]/90 dark:bg-[#161311]/90 backdrop-blur-md transition-colors shrink-0">
          <div className="max-w-7xl mx-auto w-full px-6 lg:px-8 flex items-center justify-between gap-4">
            {/* Active Section Breadcrumb */}
            <div className="flex items-center gap-2.5 min-w-0">
              <ActiveSectionIcon className="w-5 h-5 text-[#C85A32] shrink-0" />
              <span className="text-lg font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                {activeSectionTitle}
              </span>
            </div>

            {/* Right Quick Utilities */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Ganti tema"
                className="w-8 h-8 md:w-9 md:h-9 flex items-center justify-center rounded-md border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] active:scale-95 transition-all touch-manipulation cursor-pointer shrink-0"
                title={`Tema saat ini: ${theme}. Klik untuk beralih.`}
              >
                {renderThemeIcon()}
              </button>

              <ProfileMenu
                user={user}
                isPrimaryAdmin={isPrimaryAdmin}
                onOpenAdminPanel={onOpenAdminPanel}
                onOpenUpdateLogs={onOpenUpdateLogs}
                onOpenEventInbox={onOpenEventInbox}
                unreadEventCount={unreadEventCount}
                onOpenSettings={onOpenSettings}
                onSignOut={onSignOut}
              />
            </div>
          </div>
        </header>

        {/* Main Workspace & Footer */}
        {children}
      </div>

      {/* Mobile Bottom Navigation Bar (< 768px) — Dynamic grid-cols matching active modules */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAF7F2]/95 dark:bg-[#161311]/95 backdrop-blur-xl border-t border-[#D9CEBF] dark:border-[#382E26] safe-area-pb select-none shadow-lg">
        <nav className={`grid ${mobileGridClass} items-center h-18 max-w-lg mx-auto px-0.5`}>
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
                  isActive ? 'opacity-100' : 'opacity-70 hover:opacity-100'
                }`}
              >
                <div
                  className={`p-1.5 rounded-[2px] border transition-all duration-200 ${
                    isActive
                      ? 'bg-[#C85A32]/15 text-[#C85A32] border-[#C85A32]/45'
                      : 'border-transparent text-[#1F1914] dark:text-[#F2EDE8]'
                  }`}
                >
                  <Icon className="w-5 h-5 stroke-[2.25]" />
                </div>
                <span
                  className={`text-[11px] leading-tight tracking-tight mt-0.5 px-0.5 truncate max-w-full transition-colors ${
                    isActive
                      ? 'text-[#C85A32] font-bold'
                      : 'text-[#1F1914] dark:text-[#F2EDE8] font-semibold'
                  }`}
                >
                  {item.shortLabel}
                </span>

                {isActive && (
                  <span className="w-4 h-0.5 rounded-none bg-[#C85A32] mt-0.5" />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};

import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Bell,
  ChevronDown,
  Menu,
  Store,
  LogOut,
  Command,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenMobileMenu }) => {
  const {
    currentUser,
    setCommandPaletteOpen,
    setNotificationDrawerOpen,
    notifications,
    businessProfile,
    navigate,
    logout,
  } = useApp();

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const isAdmin = currentUser.role === 'admin' || (currentUser.role as any) === 'owner';
  const unreadCount = notifications.filter((n) => n.unread).length;
  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="h-16 shrink-0 bg-white/90 backdrop-blur-md border-b border-x border-[#E5EAF2] rounded-b-2xl sm:rounded-b-3xl px-4 md:px-6 flex items-center justify-between sticky top-0 z-30 shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
      {/* Left: Mobile Toggle & Global Search */}
      <div className="flex items-center gap-2.5 sm:gap-3 flex-1 max-w-xl min-w-0 mr-2 md:mr-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#4C5564] hover:text-[#0B0F1A] hover:bg-[#EFF6FF] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          aria-label="Open sidebar"
        >
          <Menu size={20} />
        </button>

        {/* Global Search Input (Owner / Admin only) */}
        {isAdmin && (
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label="Search products, suppliers, orders"
            className="w-full max-w-md min-h-[44px] lg:min-h-[40px] bg-[#F8FAFC] border border-[#E5EAF2] hover:border-[#BFDBFE] hover:bg-white rounded-full px-3.5 sm:px-4 py-2 flex items-center gap-2 sm:gap-2.5 text-xs text-[#64748B] text-left cursor-pointer transition-colors shadow-2xs group min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          >
            <Search size={16} className="text-[#64748B] group-hover:text-[#3B82F6] transition-colors shrink-0" aria-hidden="true" />
            <span className="truncate flex-1">Search products, suppliers, orders...</span>
            <kbd className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 font-sans text-[11px] font-medium leading-none text-[#64748B] bg-white rounded-md border border-[#E5EAF2] shrink-0">
              {isMac ? (
                <>
                  <Command size={11} aria-hidden="true" />
                  <span>K</span>
                </>
              ) : (
                <span>Ctrl K</span>
              )}
            </kbd>
          </button>
        )}
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 shrink-0">
        {/* Notification Bell */}
        <button
          type="button"
          onClick={() => setNotificationDrawerOpen(true)}
          className="relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#4C5564] hover:text-[#3B82F6] hover:bg-[#EFF6FF] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          aria-label="Notifications"
        >
          <Bell size={18} strokeWidth={1.8} />
          {unreadCount > 0 && (
            <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#3B82F6] ring-2 ring-white" />
          )}
        </button>

        {/* Vertical Divider - Hidden on mobile view */}
        <div className="hidden md:block h-5 w-px bg-[#E5EAF2]" />

        {/* User Chip - Hidden on mobile view (moved to bottom tabs) */}
        <div className="hidden md:block relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className="flex items-center gap-2.5 p-1.5 -mr-1.5 rounded-full hover:bg-[#F3F6FB] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          >
            <div className="w-8 h-8 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#3B82F6] flex items-center justify-center font-bold text-xs shrink-0 tracking-wider">
              {currentUser.avatarInitials}
            </div>
            <div className="text-left hidden md:block">
              <div className="text-[13px] font-semibold text-[#0B0F1A] leading-tight">
                {currentUser.name.split(' ')[0]}
              </div>
              <div className="text-[11px] text-[#6B7686] leading-tight capitalize">
                {currentUser.role === 'admin' ? 'Owner' : 'Salesperson'}
              </div>
            </div>
            <ChevronDown size={14} className="text-[#6B7686]" />
          </button>

          {/* User Menu Dropdown */}
          {isUserMenuOpen && (
            <div className="absolute right-0 mt-2 w-60 bg-white border border-[#E5EAF2] rounded-2xl shadow-[0_16px_38px_rgba(11,15,26,0.12)] p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-3 py-2 border-b border-[#E5EAF2] mb-1">
                <div className="font-semibold text-xs text-[#0B0F1A]">
                  {currentUser.name}
                </div>
                <div className="text-[11px] text-[#6B7686] truncate">
                  {currentUser.email}
                </div>
              </div>

              <div className="space-y-0.5 pt-0.5">
                {/* Business Profile (Owner / Admin only) */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      navigate('/settings');
                      setIsUserMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-[#4C5564] hover:text-[#3B82F6] hover:bg-[#EFF6FF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Store size={14} />
                    <span>Business Profile</span>
                  </button>
                )}

                {/* Sign Out */}
                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    logout();
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-[#4C5564] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Bell,
  ChevronDown,
  Menu,
  Store,
  LogOut,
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
    <header className="h-16 shrink-0 bg-white border-b border-x border-[#EEE6DA] rounded-b-2xl sm:rounded-b-3xl px-4 md:px-6 flex items-center justify-between sticky top-0 z-30 shadow-xs">
      {/* Left: Mobile Toggle & Global Search */}
      <div className="flex items-center gap-2.5 sm:gap-3 flex-1 max-w-xl min-w-0 mr-2 md:mr-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-xl text-[#6B665E] hover:bg-[#FAF6EF] transition-colors cursor-pointer shrink-0"
          aria-label="Open sidebar"
        >
          <Menu size={20} />
        </button>

        {/* Global Search Input (Owner / Admin only) */}
        {isAdmin && (
          <div
            onClick={() => setCommandPaletteOpen(true)}
            className="w-full max-w-md bg-white border border-[#EEE6DA] hover:border-[#DDD3C4] rounded-full px-3.5 sm:px-4 py-2 flex items-center gap-2 sm:gap-2.5 text-xs text-[#9A948A] cursor-pointer transition-colors shadow-2xs group min-w-0"
          >
            <Search size={16} className="text-[#9A948A] group-hover:text-[#6B665E] transition-colors shrink-0" />
            <span className="truncate flex-1">Search products, suppliers, orders...</span>
            <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium text-[#9A948A] bg-[#FAF6EF] rounded border border-[#EEE6DA] shrink-0">
              ⌘K
            </kbd>
          </div>
        )}
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 shrink-0">
        {/* Notification Bell */}
        <button
          type="button"
          onClick={() => setNotificationDrawerOpen(true)}
          className="relative p-2 rounded-xl text-[#6B665E] hover:text-[#1C1B18] hover:bg-[#FAF6EF] transition-colors cursor-pointer"
          aria-label="Notifications"
        >
          <Bell size={18} strokeWidth={1.8} />
          {unreadCount > 0 && (
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#E8772E] ring-2 ring-white" />
          )}
        </button>

        {/* Vertical Divider - Hidden on mobile view */}
        <div className="hidden md:block h-5 w-px bg-[#EEE6DA]" />

        {/* User Chip - Hidden on mobile view (moved to bottom tabs) */}
        <div className="hidden md:block relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className="flex items-center gap-2.5 p-1.5 -mr-1.5 rounded-xl hover:bg-[#FAF6EF] transition-colors cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-[#1C1B18] text-white flex items-center justify-center font-bold text-xs shrink-0 tracking-wider">
              {currentUser.avatarInitials}
            </div>
            <div className="text-left hidden md:block">
              <div className="text-[13px] font-semibold text-[#1C1B18] leading-tight">
                {currentUser.name.split(' ')[0]}
              </div>
              <div className="text-[11px] text-[#6B665E] leading-tight capitalize">
                {currentUser.role === 'admin' ? 'Owner' : 'Salesperson'}
              </div>
            </div>
            <ChevronDown size={14} className="text-[#6B665E]" />
          </button>

          {/* User Menu Dropdown */}
          {isUserMenuOpen && (
            <div className="absolute right-0 mt-2 w-60 bg-white border border-[#EEE6DA] rounded-2xl shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-3 py-2 border-b border-[#EEE6DA] mb-1">
                <div className="font-semibold text-xs text-[#1C1B18]">
                  {currentUser.name}
                </div>
                <div className="text-[11px] text-[#6B665E] truncate">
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
                    className="w-full text-left px-3 py-2 text-xs text-[#6B665E] hover:text-[#1C1B18] hover:bg-[#FAF6EF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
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
                  className="w-full text-left px-3 py-2 text-xs text-[#6B665E] hover:text-[#D64545] hover:bg-[#FDECEC] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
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

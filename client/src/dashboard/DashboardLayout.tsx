import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Sidebar } from './layout/Sidebar';
import { Header } from './layout/Header';
import { BottomNav } from './layout/BottomNav';
import { CommandPalette } from './layout/CommandPalette';
import { NotificationDrawer } from './layout/NotificationDrawer';
import { useApp } from './context/AppContext';

interface DashboardLayoutProps {
  onLogout?: () => void;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const { hasSyncWarning, syncWarningMessage, refreshBackendData, isLoadingBackend } = useApp();

  // Scroll container to top smoothly on page transition
  useEffect(() => {
    const container = document.getElementById('main-scroll-container');
    if (container) {
      container.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [location.pathname]);

  return (
    <div
      className="stockroom-landing-theme h-screen w-full flex flex-row overflow-hidden bg-white text-[#11131E] antialiased selection:bg-[#EAE4FC] selection:text-[#5329D6]"
      style={{ fontFamily: 'acumin-pro, "Acumin Pro", "Plus Jakarta Sans", "DM Sans", -apple-system, BlinkMacSystemFont, sans-serif' }}
    >
      {/* Left Sidebar */}
      <Sidebar
        isOpenMobile={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Right Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white">
        <Header onOpenMobileMenu={() => setIsMobileMenuOpen(true)} />

        <main
          id="main-scroll-container"
          className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8 bg-white smooth-scroll"
        >
          {hasSyncWarning && (
            <div
              role="alert"
              className="mb-4 max-w-[1440px] mx-auto bg-[#FFF8E6] border border-[#FDE68A] rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#92400E] shadow-2xs animate-in fade-in"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                  <AlertTriangle size={15} />
                </div>
                <span className="font-medium">
                  {syncWarningMessage || 'Network sync warning: showing cached records from this session.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => refreshBackendData()}
                disabled={isLoadingBackend}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#FDE68A] hover:bg-[#FEF3C7] text-[#92400E] text-xs font-semibold transition-all cursor-pointer shadow-2xs shrink-0 disabled:opacity-50"
              >
                <RefreshCw size={13} className={isLoadingBackend ? 'animate-spin' : ''} />
                <span>{isLoadingBackend ? 'Syncing…' : 'Retry Sync'}</span>
              </button>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{
                duration: 0.18,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="w-full max-w-[1440px] mx-auto"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <BottomNav />

      {/* Global Overlays */}
      <CommandPalette />
      <NotificationDrawer />
    </div>
  );
};

export default DashboardLayout;

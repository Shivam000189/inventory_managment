import React, { useState } from 'react';
import { X, CheckCheck, AlertTriangle, PackageCheck, Receipt, CreditCard } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const NotificationDrawer: React.FC = () => {
  const {
    isNotificationDrawerOpen,
    setNotificationDrawerOpen,
    notifications,
    markAllNotificationsAsRead,
    markNotificationAsRead,
    navigate,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'all' | 'alerts'>('all');

  if (!isNotificationDrawerOpen) return null;

  const filteredNotifs =
    activeTab === 'alerts'
      ? notifications.filter((n) => n.type === 'low_stock' || n.type === 'po_due')
      : notifications;

  const todayNotifs = filteredNotifs.filter((n) => n.dateGroup === 'Today');
  const earlierNotifs = filteredNotifs.filter((n) => n.dateGroup === 'Earlier');

  const getNotifIcon = (type: string) => {
    switch (type) {
      case 'low_stock':
        return (
          <div className="w-8 h-8 rounded-xl bg-[#FDEEE3] text-[#E8772E] flex items-center justify-center shrink-0">
            <AlertTriangle size={15} />
          </div>
        );
      case 'po_due':
        return (
          <div className="w-8 h-8 rounded-xl bg-[#FFF4DC] text-[#D98E0B] flex items-center justify-center shrink-0">
            <PackageCheck size={15} />
          </div>
        );
      case 'sale':
        return (
          <div className="w-8 h-8 rounded-xl bg-[#E8F5EC] text-[#2E8B57] flex items-center justify-center shrink-0">
            <Receipt size={15} />
          </div>
        );
      default:
        return (
          <div className="w-8 h-8 rounded-xl bg-[#FAF9FF] text-[#666B7F] flex items-center justify-center shrink-0">
            <CreditCard size={15} />
          </div>
        );
    }
  };

  const handleItemClick = (n: any) => {
    markNotificationAsRead(n.id);
    if (n.link) {
      navigate(n.link);
      setNotificationDrawerOpen(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/25 backdrop-blur-xs transition-opacity"
        onClick={() => setNotificationDrawerOpen(false)}
      />

      {/* Drawer */}
      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white border-l border-[#E5EAF2] shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-200">
          {/* Header */}
          <div className="p-4 border-b border-[#E5EAF2]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-[#0B0F1A]">Notifications</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAllNotificationsAsRead}
                  className="text-xs text-[#4C5564] hover:text-[#3B82F6] inline-flex items-center gap-1 cursor-pointer font-medium px-2 py-1.5 hover:bg-[#EFF6FF] rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  <CheckCheck size={14} />
                  <span>Mark all read</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNotificationDrawerOpen(false)}
                  aria-label="Close notifications"
                  className="p-2 text-[#4C5564] hover:text-[#0B0F1A] hover:bg-[#F3F6FB] rounded-lg cursor-pointer min-h-[40px] min-w-[40px] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Tabs: All | Alerts */}
            <div className="flex bg-[#F3F6FB] p-1 rounded-full border border-[#E5EAF2]">
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                  activeTab === 'all'
                    ? 'bg-[#3B82F6] text-white shadow-2xs'
                    : 'text-[#4C5564] hover:text-[#0B0F1A]'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('alerts')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                  activeTab === 'alerts'
                    ? 'bg-[#3B82F6] text-white shadow-2xs'
                    : 'text-[#4C5564] hover:text-[#0B0F1A]'
                }`}
              >
                Alerts
              </button>
            </div>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {filteredNotifs.length === 0 ? (
              <div className="text-center py-12 text-[#64748B] text-xs">
                No notifications to display
              </div>
            ) : (
              <>
                {todayNotifs.length > 0 && (
                  <div>
                    <div className="text-xs font-bold text-[#64748B] uppercase tracking-wider mb-2">
                      Today
                    </div>
                    <div className="space-y-2">
                      {todayNotifs.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => handleItemClick(n)}
                          className={`p-3 rounded-2xl border transition-colors cursor-pointer flex items-start gap-3 relative ${
                            n.unread
                              ? 'bg-[#EFF6FF]/60 border-[#BFDBFE]'
                              : 'bg-white border-[#E5EAF2] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {getNotifIcon(n.type)}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between">
                              <h4 className="text-xs font-semibold text-[#0B0F1A]">
                                {n.title}
                              </h4>
                              <span className="text-xs text-[#64748B]">
                                {n.time}
                              </span>
                            </div>
                            <p className="text-xs text-[#4C5564] mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                          </div>
                          {n.unread && (
                            <span className="w-2 h-2 rounded-full bg-[#3B82F6] shrink-0 mt-1" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {earlierNotifs.length > 0 && (
                  <div>
                    <div className="text-xs font-bold text-[#64748B] uppercase tracking-wider mb-2">
                      Earlier
                    </div>
                    <div className="space-y-2">
                      {earlierNotifs.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => handleItemClick(n)}
                          className={`p-3 rounded-2xl border transition-colors cursor-pointer flex items-start gap-3 relative ${
                            n.unread
                              ? 'bg-[#EFF6FF]/60 border-[#BFDBFE]'
                              : 'bg-white border-[#E5EAF2] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {getNotifIcon(n.type)}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between">
                              <h4 className="text-xs font-semibold text-[#0B0F1A]">
                                {n.title}
                              </h4>
                              <span className="text-xs text-[#64748B]">
                                {n.time}
                              </span>
                            </div>
                            <p className="text-xs text-[#4C5564] mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                          </div>
                          {n.unread && (
                            <span className="w-2 h-2 rounded-full bg-[#3B82F6] shrink-0 mt-1" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

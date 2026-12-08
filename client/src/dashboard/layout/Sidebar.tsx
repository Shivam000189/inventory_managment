import { motion, AnimatePresence } from 'framer-motion';
import React, { useState, useMemo, useEffect } from 'react';
import {
  LayoutGrid,
  Layers,
  ShoppingBag,
  Receipt,
  TrendingUp,
  Zap,
  CircleDot,
  Settings2,
  ChevronDown,
  ChevronUp,
  X,
  LogOut,
  ShoppingCart,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isPharmacyBusiness } from '../../shared/industryConfig';
import { PaylanceLogoMark } from '../../features/landing/components/Icons';

interface SidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

interface NavSubItem {
  label: string;
  path: string;
  matchPaths?: string[];
  tabKey?: string;
  tabSetter?: 'pos' | 'customers';
}

interface NavSection {
  id: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
  items: NavSubItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpenMobile, onCloseMobile }) => {
  const {
    activeRoute,
    navigate,
    currentUser,
    businessProfile,
    posActiveTab,
    setPosActiveTab,
    logout,
  } = useApp();

  const isAdmin = currentUser?.role === 'admin' || (currentUser?.role as any) === 'owner';
  const userPermissions = useMemo(
    () => (Array.isArray((currentUser as any)?.permissions) ? (currentUser as any).permissions as string[] : []),
    [currentUser],
  );
  const isCashierOnly =
    !isAdmin &&
    userPermissions.includes('process_pos_sale') &&
    !userPermissions.some((p) =>
      [
        'view_inventory',
        'create_product',
        'edit_product',
        'stock_in',
        'stock_out',
        'manage_purchase_orders',
        'view_batches',
        'manage_batches',
        'view_prescriptions',
        'manage_prescriptions',
        'view_reports',
      ].includes(p),
    );
  const defaultLandingPath = isAdmin
    ? '/overview'
    : userPermissions.includes('process_pos_sale')
      ? '/pos'
      : userPermissions.includes('view_inventory')
        ? '/inventory'
        : userPermissions.includes('view_batches')
          ? '/batches'
          : '/prescriptions';

  const isOverviewActive =
    activeRoute === '/' ||
    activeRoute === '/app' ||
    activeRoute === '/' ||
    activeRoute === '/overview' ||
    activeRoute === '/overview' ||
    activeRoute === '/dashboard';

  const handleNavClick = (path: string) => {
    navigate(path);
    onCloseMobile();
  };

  const isPharmacy = isPharmacyBusiness(businessProfile);
  const productLabel = isPharmacy ? 'Medicines' : 'Products';

  const industrySectionData = useMemo(
    () => ({
      label: 'PHARMACY',
      items: [
        {
          label: 'Batch Management',
          path: '/batches',
          matchPaths: ['/batches'],
        },
        {
          label: 'Expiry Tracking',
          path: '/expiry',
          matchPaths: ['/expiry'],
        },
        {
          label: 'Prescription Management',
          path: '/prescriptions',
          matchPaths: ['/prescriptions'],
        },
      ],
    }),
    []
  );

  const sections: NavSection[] = useMemo(
    () => [
      {
        id: 'inventory',
        label: 'INVENTORY',
        icon: Layers,
        items: [
          {
            label: productLabel,
            path: '/products',
            matchPaths: ['/products', '/products', '/medicines', '/medicines'],
          },
          {
            label: 'Stock Ledger',
            path: '/inventory',
            matchPaths: ['/inventory', '/inventory', '/stock', '/stock'],
          },
          {
            label: 'Stock Inward',
            path: '/stock-in',
            matchPaths: ['/stock-in', '/stock-in'],
          },
          {
            label: 'Stock Outward',
            path: '/stock-out',
            matchPaths: ['/stock-out', '/stock-out'],
          },
          {
            label: 'Inventory Adjustments',
            path: '/adjustments',
            matchPaths: ['/adjustments', '/adjustments'],
          },
          {
            label: 'Stock Movement Audit',
            path: '/stock-history',
            matchPaths: ['/stock-history', '/stock-history'],
          },
        ],
      },
      {
        id: 'purchases',
        label: 'PURCHASES',
        icon: ShoppingBag,
        items: [
          {
            label: 'Purchase Orders',
            path: '/purchase-orders',
            matchPaths: ['/purchase-orders', '/purchase-orders', '/purchases', '/purchases'],
          },
          {
            label: 'Suppliers',
            path: '/suppliers',
            matchPaths: ['/suppliers', '/suppliers'],
          },
        ],
      },
      {
        id: 'sales',
        label: 'ORDERS / SALES',
        icon: Receipt,
        items: [
          {
            label: 'Orders',
            path: '/orders',
            matchPaths: ['/orders', '/orders', '/bulk-orders', '/bulk-orders', '/credit-sales', '/credit-sales'],
          },
          {
            label: 'Returns',
            path: '/returns',
            matchPaths: ['/returns', '/returns', '/purchase-returns', '/purchase-returns'],
          },
          {
            label: 'Customers',
            path: '/customers',
            matchPaths: ['/customers', '/customers'],
          },
          {
            label: 'Payments',
            path: '/payments',
            matchPaths: ['/payments', '/payments'],
          },
          {
            label: 'POS Terminal',
            path: '/pos',
            matchPaths: ['/pos', '/pos', '/sales', '/sales', '/bills', '/bills'],
          },
        ],
      },
      ...(isPharmacy
        ? [
            {
              id: 'industry',
              label: industrySectionData.label,
              icon: Settings2,
              items: industrySectionData.items,
            },
          ]
        : []),
      {
        id: 'reports',
        label: 'REPORTS',
        icon: TrendingUp,
        items: [
          {
            label: 'Reports',
            path: '/reports',
            matchPaths: ['/reports'],
          },
        ],
      },
      {
        id: 'users',
        label: 'USERS',
        icon: Zap,
        items: [
          {
            label: 'Users',
            path: '/team',
            matchPaths: ['/team', '/team', '/users', '/users'],
          },
          {
            label: 'Roles',
            path: '/roles',
            matchPaths: ['/roles', '/roles'],
          },
        ],
      },
      {
        id: 'business',
        label: 'BUSINESS',
        icon: CircleDot,
        items: [
          {
            label: 'Settings',
            path: '/settings',
            matchPaths: ['/settings'],
          },
        ],
      },
    ],
    [productLabel, industrySectionData, isPharmacy]
  );

  // When coming in the first time, all 7 expandable sections are closed
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    inventory: false,
    purchases: false,
    sales: false,
    industry: false,
    reports: false,
    users: false,
    business: false,
  });

  const isItemActive = (item: NavSubItem) => {
    if (activeRoute === item.path) return true;
    if (item.matchPaths?.some((p) => activeRoute === p || activeRoute.startsWith(`${p}/`))) {
      return true;
    }
    return false;
  };

  const toggleSection = (sectionId: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  };

  // Automatically expand the sidebar section when visiting any of its pages
  useEffect(() => {
    const activeSection = sections.find((section) =>
      section.items.some((item) => isItemActive(item))
    );

    if (activeSection) {
      setExpandedSections((prev) => {
        if (prev[activeSection.id]) return prev;
        return {
          ...prev,
          [activeSection.id]: true,
        };
      });
    }
  }, [activeRoute, sections]);

  return (
    <>
      {/* Mobile backdrop */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 bg-black/30 backdrop-blur-xs z-40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed lg:static top-0 bottom-0 left-0 z-50 w-64 min-w-64 max-w-64 h-screen lg:h-full bg-white border-r border-[#E5EAF2] flex flex-col justify-between transition-transform duration-200 ease-out lg:translate-x-0 ${isOpenMobile ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          } shrink-0`}
      >
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Logo Mark + Wordmark (StockRoom Brand) */}
          <div className="h-16 shrink-0 flex items-center justify-between px-5 border-b border-[#E5EAF2]">
            <div
              role="button"
              tabIndex={0}
              onClick={() => handleNavClick(defaultLandingPath)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleNavClick(defaultLandingPath);
                }
              }}
              className="flex items-center gap-2.5 cursor-pointer hover:opacity-90 transition-opacity min-w-0 focus:outline-none"
              title={businessProfile?.name || 'StockRoom'}
            >
              <PaylanceLogoMark className="w-8 h-8 shrink-0" />
              <span className="text-[18px] font-semibold tracking-[-0.025em] text-[#0B0F1A] truncate">
                StockRoom
              </span>
            </div>

            {/* Mobile close button */}
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#4C5564] hover:bg-[#F3F6FB] hover:text-[#0B0F1A] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
          </div>

          {/* Navigation Links Scrollable Area */}
          <nav className="flex-1 min-h-0 px-3 py-3 space-y-1.5 overflow-y-auto">
            {isCashierOnly ? (
              /* Cashier-only Salesperson Mode */
              <div className="space-y-1">
                <div className="px-3 py-1 text-[11px] font-semibold text-[#6B7686] uppercase tracking-wider">
                  Sales Terminal
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleNavClick('/pos');
                    setPosActiveTab('new_bill');
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13px] font-medium transition-all cursor-pointer ${activeRoute.startsWith('/pos') && posActiveTab === 'new_bill'
                      ? 'bg-[#EFF6FF] text-[#3B82F6] font-semibold shadow-2xs'
                      : 'text-[#4C5564] hover:bg-[#F3F6FB] hover:text-[#0B0F1A]'
                    }`}
                >
                  <ShoppingCart size={17} strokeWidth={1.8} className={activeRoute.startsWith('/pos') && posActiveTab === 'new_bill' ? 'text-[#3B82F6]' : 'text-[#6B7686]'} />
                  <span>New Bill</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleNavClick('/pos');
                    setPosActiveTab('bills');
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13px] font-medium transition-all cursor-pointer ${activeRoute.startsWith('/pos') && posActiveTab === 'bills'
                      ? 'bg-[#EFF6FF] text-[#3B82F6] font-semibold shadow-2xs'
                      : 'text-[#4C5564] hover:bg-[#F3F6FB] hover:text-[#0B0F1A]'
                    }`}
                >
                  <Receipt size={17} strokeWidth={1.8} className={activeRoute.startsWith('/pos') && posActiveTab === 'bills' ? 'text-[#3B82F6]' : 'text-[#6B7686]'} />
                  <span>My Bills</span>
                </button>
              </div>
            ) : (
              /* Enterprise Admin / Permission-Filtered Accordion Menu */
              <>
                {/* 1. Dashboard Overview (Admin only) */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleNavClick('/overview')}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13px] transition-all cursor-pointer ${isOverviewActive
                        ? 'bg-[#EFF6FF] text-[#3B82F6] font-semibold shadow-2xs'
                        : 'text-[#4C5564] hover:bg-[#F3F6FB] hover:text-[#0B0F1A] font-medium'
                      }`}
                  >
                    <LayoutGrid size={17} strokeWidth={2} className={`shrink-0 ${isOverviewActive ? 'text-[#3B82F6]' : 'text-[#6B7686]'}`} />
                    <span>Dashboard Overview</span>
                  </button>
                )}

                {/* 2-8. Accordion Groups */}
                {sections
                  .map((section) => {
                    if (isAdmin) return section;
                    const pathPerms: Record<string, string[]> = {
                      '/products': ['create_product', 'edit_product', 'delete_product'],
                      '/inventory': ['view_inventory'],
                      '/stock-in': ['stock_in'],
                      '/stock-out': ['stock_out'],
                      '/adjustments': ['stock_in', 'stock_out'],
                      '/stock-history': ['view_inventory'],
                      '/purchase-orders': ['manage_purchase_orders', 'manage_replenishment'],
                      '/suppliers': ['view_inventory', 'manage_suppliers', 'edit_product'],
                      '/orders': ['create_order'],
                      '/returns': ['view_returns', 'create_returns', 'complete_returns'],
                      '/customers': ['manage_customers', 'create_order', 'process_pos_sale'],
                      '/payments': ['manage_payments', 'create_order', 'process_pos_sale'],
                      '/pos': ['process_pos_sale'],
                      '/batches': ['view_batches', 'manage_batches', 'dispose_batches'],
                      '/expiry': ['view_batches', 'manage_batches', 'dispose_batches'],
                      '/prescriptions': ['view_prescriptions', 'manage_prescriptions'],
                      '/reports': ['view_reports'],
                      '/team': ['manage_users'],
                      '/roles': ['manage_users'],
                      '/settings': ['manage_users'],
                    };
                    const allowedItems = section.items.filter((it) => {
                      const req = pathPerms[it.path];
                      return req && req.some((p) => userPermissions.includes(p));
                    });
                    return allowedItems.length > 0 ? { ...section, items: allowedItems } : null;
                  })
                  .filter((s): s is NavSection => s !== null)
                  .map((section) => {
                  const Icon = section.icon;
                  const isExpanded = Boolean(expandedSections[section.id]);
                  const hasActiveChild = section.items.some((it) => isItemActive(it));

                  return (
                    <div key={section.id} className="pt-0.5">
                      {/* Section Accordion Header */}
                      <button
                        type="button"
                        onClick={() => toggleSection(section.id)}
                        className={`w-full flex items-center justify-between px-3.5 min-h-[44px] lg:min-h-0 py-2 rounded-xl text-[11.5px] font-bold tracking-wider uppercase transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${hasActiveChild
                            ? 'text-[#3B82F6] bg-[#EFF6FF]/60'
                            : 'text-[#4C5564] hover:text-[#0B0F1A] hover:bg-[#F3F6FB]'
                          }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon size={16} strokeWidth={2} className={`shrink-0 ${hasActiveChild ? 'text-[#3B82F6]' : 'text-[#6B7686]'}`} />
                          <span className="truncate">{section.label}</span>
                        </div>
                        <span className="text-[#6B7686] shrink-0">
                          {isExpanded ? (
                            <ChevronUp size={14} strokeWidth={2.5} />
                          ) : (
                            <ChevronDown size={14} strokeWidth={2.5} />
                          )}
                        </span>
                      </button>

                      {/* Section Sub-items with Smooth UI Motion */}
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                            className="overflow-hidden space-y-0.5 pt-0.5 pb-1 will-change-transform"
                          >
                            {section.items.map((subItem) => {
                              const isSubActive = isItemActive(subItem);

                              return (
                                <button
                                  key={subItem.label}
                                  type="button"
                                  onClick={() => handleNavClick(subItem.path)}
                                  className={`w-full text-left pl-9 pr-3 min-h-[44px] lg:min-h-0 py-2 rounded-full text-[13px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${isSubActive
                                      ? 'bg-[#EFF6FF] text-[#3B82F6] font-semibold shadow-2xs'
                                      : 'text-[#4C5564] hover:text-[#0B0F1A] hover:bg-[#F3F6FB] font-medium'
                                    }`}
                                >
                                  {subItem.label}
                                </button>
                              );
                            })}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </>
            )}
          </nav>
        </div>

        {/* Bottom Business Switcher Chip & User Info */}
        <div className="shrink-0 p-3.5 border-t border-[#E5EAF2] space-y-2.5">
          <div
            role={isAdmin ? 'button' : undefined}
            tabIndex={isAdmin ? 0 : undefined}
            onClick={() => isAdmin && handleNavClick('/settings')}
            onKeyDown={(e) => {
              if (isAdmin && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                handleNavClick('/settings');
              }
            }}
            className={`bg-[#F8FAFC] ${isAdmin ? 'hover:bg-[#EFF6FF] hover:border-[#BFDBFE] cursor-pointer' : 'cursor-default'
              } transition-colors rounded-xl p-2.5 flex items-center justify-between border border-[#E5EAF2] focus:outline-none`}
            title={isAdmin ? 'Business Settings' : businessProfile?.name || 'My Business'}
          >
            <div className="min-w-0 pr-2">
              <div className="text-xs font-semibold text-[#0B0F1A] truncate">
                {businessProfile?.name || 'My Business'}
              </div>
              <div className="text-[11px] text-[#6B7686] truncate capitalize">
                {businessProfile?.businessType || (isAdmin ? 'Admin Portal' : 'Staff Portal')}
              </div>
            </div>
            <div className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" title="Active" />
          </div>

          {/* User Row with Direct Sign Out */}
          <div className="flex items-center justify-between px-1 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#3B82F6] text-[10px] font-bold flex items-center justify-center shrink-0">
                {currentUser?.avatarInitials || 'US'}
              </div>
              <span className="text-[#0B0F1A] font-medium truncate text-[12px]">
                {currentUser?.name || (isAdmin ? 'Admin' : 'Team Member')}
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                onCloseMobile();
                await logout();
              }}
              className="min-h-[44px] min-w-[44px] lg:min-h-[34px] lg:min-w-[34px] inline-flex items-center justify-center rounded-lg text-[#6B7686] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};

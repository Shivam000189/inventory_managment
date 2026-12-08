import React from 'react';
import {
  Pos3DIcon,
  Box3DIcon,
  StockIn3DIcon,
  PurchaseOrder3DIcon,
  Customers3DIcon,
  Suppliers3DIcon,
  PaymentCoin3DIcon,
  Returns3DIcon,
  Layers3DIcon,
  Clock3DIcon,
  Prescription3DIcon,
} from '../common/Icons3D';

export interface QuickActionsRibbonProps {
  isPharmacy?: boolean;
  navigate: (route: string) => void;
}

interface ActionItem {
  id: string;
  label: string;
  path: string;
  icon: React.ReactNode;
}

export const QuickActionsRibbon: React.FC<QuickActionsRibbonProps> = ({
  isPharmacy = false,
  navigate,
}) => {
  const actions: ActionItem[] = isPharmacy
    ? [
        { id: 'pos', label: 'POS Billing', path: '/pos', icon: <Pos3DIcon size={20} /> },
        { id: 'medicine', label: 'Add Medicine', path: '/products', icon: <Box3DIcon size={20} /> },
        { id: 'batches', label: 'Batch Lots', path: '/batches', icon: <Layers3DIcon size={20} /> },
        { id: 'expiry', label: 'Expiry Radar', path: '/expiry', icon: <Clock3DIcon size={20} /> },
        { id: 'prescriptions', label: 'Doctor Rx', path: '/prescriptions', icon: <Prescription3DIcon size={20} /> },
        { id: 'patients', label: 'Patients', path: '/customers', icon: <Customers3DIcon size={20} /> },
        { id: 'suppliers', label: 'Distributors', path: '/suppliers', icon: <Suppliers3DIcon size={20} /> },
        { id: 'returns', label: 'Returns', path: '/returns', icon: <Returns3DIcon size={20} /> },
      ]
    : [
        { id: 'pos', label: 'POS Sale', path: '/pos', icon: <Pos3DIcon size={20} /> },
        { id: 'product', label: 'Add Product', path: '/products', icon: <Box3DIcon size={20} /> },
        { id: 'stock-in', label: 'Stock In', path: '/stock-in', icon: <StockIn3DIcon size={20} /> },
        { id: 'purchase-order', label: 'Purchases', path: '/purchase-orders', icon: <PurchaseOrder3DIcon size={20} /> },
        { id: 'customers', label: 'Customers', path: '/customers', icon: <Customers3DIcon size={20} /> },
        { id: 'suppliers', label: 'Suppliers', path: '/suppliers', icon: <Suppliers3DIcon size={20} /> },
        { id: 'payments', label: 'Payments', path: '/payments', icon: <PaymentCoin3DIcon size={20} /> },
        { id: 'returns', label: 'Returns', path: '/returns', icon: <Returns3DIcon size={20} /> },
      ];

  return (
    <section
      aria-label="Quick actions"
      className="flex items-center gap-2 md:flex-wrap overflow-x-auto overflow-y-hidden no-scrollbar pb-1"
    >
      {actions.map((action) => (
        <button
          key={action.id}
          type="button"
          onClick={() => navigate(action.path)}
          className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-[#EAE8F3] hover:border-[#C9BFF2] hover:bg-[#FAF9FF] rounded-[11px] text-[13px] font-medium text-[#181A25] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
        >
          {action.icon}
          <span>{action.label}</span>
        </button>
      ))}
    </section>
  );
};

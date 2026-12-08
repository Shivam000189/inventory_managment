import React, { useId } from 'react';

export interface Icon3DProps {
  size?: number;
  className?: string;
}

/**
 * Isometric 3D purple box (used for Total Stock Value, Add Product, Products)
 */
export const Box3DIcon: React.FC<Icon3DProps> = ({ size = 20, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-box-top`} x1="16" y1="4" x2="16" y2="15" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A98DFB" />
          <stop offset="1" stopColor="#6D44EE" />
        </linearGradient>
        <linearGradient id={`${uid}-box-l`} x1="5" y1="10" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5329D6" />
          <stop offset="1" stopColor="#3B19A3" />
        </linearGradient>
        <linearGradient id={`${uid}-box-r`} x1="27" y1="10" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C8B9FA" />
          <stop offset="1" stopColor="#8662F5" />
        </linearGradient>
      </defs>
      <path d="M16 4L27 10L16 16L5 10L16 4Z" fill={`url(#${uid}-box-top)`} />
      <path d="M5 10L16 16V28L5 22V10Z" fill={`url(#${uid}-box-l)`} />
      <path d="M27 10L16 16V28L27 22V10Z" fill={`url(#${uid}-box-r)`} />
      <path d="M11 7L22 13" stroke="white" strokeOpacity="0.55" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
};

/**
 * 3D POS terminal / calculator (used for New POS Bill / POS Sale)
 */
export const Pos3DIcon: React.FC<Icon3DProps> = ({ size = 20, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-pos-body`} x1="5" y1="5" x2="27" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7A52F5" />
          <stop offset="1" stopColor="#431DB3" />
        </linearGradient>
        <linearGradient id={`${uid}-pos-scr`} x1="8" y1="8" x2="24" y2="16" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E9E2FF" />
          <stop offset="1" stopColor="#C2B1FA" />
        </linearGradient>
      </defs>
      <rect x="5" y="4" width="22" height="24" rx="5" fill={`url(#${uid}-pos-body)`} />
      <rect x="8" y="7" width="16" height="8" rx="2.5" fill={`url(#${uid}-pos-scr)`} />
      <circle cx="10.5" cy="19.5" r="1.7" fill="#FFFFFF" fillOpacity="0.9" />
      <circle cx="16" cy="19.5" r="1.7" fill="#FFFFFF" fillOpacity="0.9" />
      <circle cx="21.5" cy="19.5" r="1.7" fill="#6EE7B7" />
      <rect x="9" y="23" width="14" height="2.4" rx="1.2" fill="#D4C7FD" />
    </svg>
  );
};

/**
 * 3D Stock Inward bin with downward arrow
 */
export const StockIn3DIcon: React.FC<Icon3DProps> = ({ size = 20, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-in-bg`} x1="4" y1="14" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#15803D" />
        </linearGradient>
        <linearGradient id={`${uid}-in-arr`} x1="16" y1="4" x2="16" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A7F3D0" />
          <stop offset="1" stopColor="#10B981" />
        </linearGradient>
      </defs>
      <rect x="4" y="16" width="24" height="12" rx="4" fill={`url(#${uid}-in-bg)`} />
      <rect x="5" y="17" width="22" height="4" rx="2" fill="white" fillOpacity="0.22" />
      <path
        d="M16 4V18M16 18L11 13M16 18L21 13"
        stroke={`url(#${uid}-in-arr)`}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/**
 * 3D Purchase Order clipboard (used for Purchase Orders & Open Purchase Orders KPI)
 */
export const PurchaseOrder3DIcon: React.FC<Icon3DProps> = ({ size = 20, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-po-g`} x1="6" y1="5" x2="26" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="20" height="23" rx="4.5" fill={`url(#${uid}-po-g)`} />
      <rect x="11" y="3.5" width="10" height="5" rx="2" fill="#D1FAE5" />
      <path d="M11 15L14.5 18.5L21 12" stroke="white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="11" y="22.5" width="10" height="2.2" rx="1.1" fill="white" fillOpacity="0.6" />
    </svg>
  );
};

/**
 * 3D Gold Rupee Coin (used for Today's Sales KPI & Record Payment)
 */
export const PaymentCoin3DIcon: React.FC<Icon3DProps> = ({ size = 20, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-pay-g`} x1="4" y1="5" x2="28" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBBF24" />
          <stop offset="1" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="12" fill={`url(#${uid}-pay-g)`} />
      <circle cx="16" cy="16" r="9" fill="#FEF3C7" fillOpacity="0.22" />
      <path
        d="M12 10.5H20M12 14.5H20M15 10.5C17 10.5 18 11.7 18 13.5C18 15.3 16.5 16.5 13.5 16.5H12L18 22.5"
        stroke="white"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/**
 * 3D Bar Chart (used for Reports / Analytics)
 */
export const Reports3DIcon: React.FC<Icon3DProps> = ({ size = 20, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-rep-1`} x1="6" y1="16" x2="11" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C4B5FD" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
        <linearGradient id={`${uid}-rep-2`} x1="13" y1="10" x2="19" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7C53F6" />
          <stop offset="1" stopColor="#451EB8" />
        </linearGradient>
        <linearGradient id={`${uid}-rep-3`} x1="21" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect x="5" y="16" width="6" height="11" rx="2.5" fill={`url(#${uid}-rep-1)`} />
      <rect x="13" y="10" width="6" height="17" rx="2.5" fill={`url(#${uid}-rep-2)`} />
      <rect x="21" y="5" width="6" height="22" rx="2.5" fill={`url(#${uid}-rep-3)`} />
    </svg>
  );
};

/**
 * 3D Alert Triangle (used for Low Stock Items & Expired Stock KPIs)
 */
export const Alert3DIcon: React.FC<Icon3DProps> = ({ size = 24, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-al-g`} x1="16" y1="4" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FCA5A5" />
          <stop offset="1" stopColor="#DC2626" />
        </linearGradient>
      </defs>
      <path
        d="M14.2 5.4C15 4 17 4 17.8 5.4L28 23.2C28.8 24.6 27.8 26.4 26.2 26.4H5.8C4.2 26.4 3.2 24.6 4 23.2L14.2 5.4Z"
        fill={`url(#${uid}-al-g)`}
      />
      <rect x="14.8" y="11" width="2.4" height="7.5" rx="1.2" fill="white" />
      <circle cx="16" cy="22" r="1.5" fill="white" />
    </svg>
  );
};

/**
 * 3D Return / Undo Badge
 */
export const Returns3DIcon: React.FC<Icon3DProps> = ({ size = 20, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-ret-g`} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FB923C" />
          <stop offset="1" stopColor="#C2410C" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="12" fill={`url(#${uid}-ret-g)`} />
      <path
        d="M12 13H20.5C22.4 13 24 14.6 24 16.5C24 18.4 22.4 20 20.5 20H14M12 13L15 10M12 13L15 16"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/**
 * 3D Customers / Users Badge
 */
export const Customers3DIcon: React.FC<Icon3DProps> = ({ size = 20, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-cust-g`} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#818CF8" />
          <stop offset="1" stopColor="#4338CA" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="12" fill={`url(#${uid}-cust-g)`} />
      <circle cx="16" cy="16" r="9.5" fill="white" fillOpacity="0.1" />
      <circle cx="16" cy="12" r="3.4" fill="white" />
      <path d="M9.8 23.2C10.8 19.8 13.1 18.2 16 18.2C18.9 18.2 21.2 19.8 22.2 23.2" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
};

/**
 * 3D Suppliers / Truck Badge
 */
export const Suppliers3DIcon: React.FC<Icon3DProps> = ({ size = 20, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-trk-g`} x1="3" y1="8" x2="22" y2="23" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <rect x="3" y="9" width="16" height="13" rx="3" fill={`url(#${uid}-trk-g)`} />
      <path d="M19 13H24.6C25.5 13 26.3 13.5 26.7 14.3L28.6 18C28.8 18.5 29 19 29 19.5V22H19V13Z" fill="#93C5FD" />
      <circle cx="9.5" cy="23.5" r="2.6" fill="#1E3A8A" />
      <circle cx="9.5" cy="23.5" r="1" fill="white" />
      <circle cx="23.5" cy="23.5" r="2.6" fill="#1E3A8A" />
      <circle cx="23.5" cy="23.5" r="1" fill="white" />
    </svg>
  );
};

/**
 * 3D Clock / Expiry Badge (used for Expiring 30-60d KPI & Expiry Radar)
 */
export const Clock3DIcon: React.FC<Icon3DProps> = ({ size = 24, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-clk-g`} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FCD34D" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="12" fill={`url(#${uid}-clk-g)`} />
      <circle cx="16" cy="16" r="9" fill="white" fillOpacity="0.16" />
      <path d="M16 10.5V16.5L20 18.8" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/**
 * 3D Stacked Layers / Batches Badge (used for Batch Alerts KPI & Batch Lots)
 */
export const Layers3DIcon: React.FC<Icon3DProps> = ({ size = 24, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-lay-top`} x1="16" y1="5" x2="16" y2="15" gradientUnits="userSpaceOnUse">
          <stop stopColor="#93C5FD" />
          <stop offset="1" stopColor="#3B82F6" />
        </linearGradient>
        <linearGradient id={`${uid}-lay-bot`} x1="16" y1="14" x2="16" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <path d="M5 20.5L16 26L27 20.5" stroke={`url(#${uid}-lay-bot)`} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 15.5L16 21L27 15.5" stroke="#3B82F6" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 5L27 10.5L16 16L5 10.5L16 5Z" fill={`url(#${uid}-lay-top)`} />
    </svg>
  );
};

/**
 * 3D Health Check Badge (used for Fulfillment Rate / Pharmacy Health)
 */
export const Check3DIcon: React.FC<Icon3DProps> = ({ size = 22, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-chk-g`} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4ADE80" />
          <stop offset="1" stopColor="#15803D" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="12" fill={`url(#${uid}-chk-g)`} />
      <path d="M11 16.5L14.5 20L21.5 12.5" stroke="white" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/**
 * 3D Prescription / Document Badge
 */
export const Prescription3DIcon: React.FC<Icon3DProps> = ({ size = 20, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-rx-g`} x1="6" y1="4" x2="26" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F472B6" />
          <stop offset="1" stopColor="#BE185D" />
        </linearGradient>
      </defs>
      <rect x="6" y="4" width="20" height="24" rx="5" fill={`url(#${uid}-rx-g)`} />
      <rect x="7" y="5" width="18" height="7" rx="3.5" fill="white" fillOpacity="0.18" />
      <path d="M11 13H16.5C18.2 13 19.2 14 19.2 15.4C19.2 16.8 18.2 17.8 16.5 17.8H11V13ZM11 17.8V23M15.5 17.8L21 23M21 17.8L15.5 23" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/**
 * 3D Stock Outward bin with upward orange arrow
 */
export const StockOut3DIcon: React.FC<Icon3DProps> = ({ size = 24, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-out-bg`} x1="4" y1="14" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FB923C" />
          <stop offset="1" stopColor="#C2410C" />
        </linearGradient>
        <linearGradient id={`${uid}-out-arr`} x1="16" y1="4" x2="16" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FED7AA" />
          <stop offset="1" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <rect x="4" y="16" width="24" height="12" rx="4" fill={`url(#${uid}-out-bg)`} />
      <rect x="5" y="17" width="22" height="4" rx="2" fill="white" fillOpacity="0.22" />
      <path
        d="M16 18V4M16 4L11 9M16 4L21 9"
        stroke={`url(#${uid}-out-arr)`}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/**
 * 3D Adjustments / Sliders Badge
 */
export const Sliders3DIcon: React.FC<Icon3DProps> = ({ size = 24, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-sld-g`} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#818CF8" />
          <stop offset="1" stopColor="#4338CA" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="24" height="24" rx="7" fill={`url(#${uid}-sld-g)`} />
      <rect x="5" y="5" width="22" height="9" rx="5" fill="white" fillOpacity="0.16" />
      <path d="M9 12H23M9 20H23" stroke="white" strokeOpacity="0.55" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="13" cy="12" r="2.6" fill="white" />
      <circle cx="19" cy="20" r="2.6" fill="white" />
    </svg>
  );
};

/**
 * 3D Movement Audit / History Ledger Badge
 */
export const Audit3DIcon: React.FC<Icon3DProps> = ({ size = 24, className = 'shrink-0' }) => {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-aud-g`} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A78BFA" />
          <stop offset="1" stopColor="#5B21B6" />
        </linearGradient>
      </defs>
      <rect x="5" y="5" width="22" height="22" rx="6" fill={`url(#${uid}-aud-g)`} />
      <rect x="6" y="6" width="20" height="8" rx="4" fill="white" fillOpacity="0.16" />
      <path d="M10.5 13H21.5M10.5 17.5H18.5M10.5 22H16" stroke="white" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  );
};

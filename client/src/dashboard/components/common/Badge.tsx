import React from 'react';

export type BadgeVariant =
  | 'success'
  | 'danger'
  | 'warning'
  | 'neutral'
  | 'primary'
  | 'info';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
  size?: 'sm' | 'md';
  dot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  className = '',
  size = 'md',
  dot = true,
}) => {
  const variantStyles: Record<BadgeVariant, { pill: string; dot: string }> = {
    success: {
      pill: 'bg-[#ECFDF5] text-[#15803D] border border-[#BBF7D0]',
      dot: 'bg-[#15803D]',
    },
    danger: {
      pill: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
      dot: 'bg-[#DC2626]',
    },
    warning: {
      pill: 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]',
      dot: 'bg-[#B45309]',
    },
    neutral: {
      pill: 'bg-[#F8FAFC] text-[#4C5564] border border-[#E5EAF2]',
      dot: 'bg-[#64748B]',
    },
    primary: {
      pill: 'bg-[#EFF6FF] text-[#3B82F6] border border-[#BFDBFE]',
      dot: 'bg-[#3B82F6]',
    },
    info: {
      pill: 'bg-[#EFF6FF] text-[#3B82F6] border border-[#BFDBFE]',
      dot: 'bg-[#3B82F6]',
    },
  };

  const style = variantStyles[variant] || variantStyles.neutral;

  const sizeStyles = {
    sm: 'text-[10px] px-2 py-0.5 rounded-full',
    md: 'text-[11px] px-2.5 py-0.5 rounded-full font-semibold',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 leading-none transition-colors whitespace-nowrap ${sizeStyles[size]} ${style.pill} ${className}`}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
};

export default Badge;

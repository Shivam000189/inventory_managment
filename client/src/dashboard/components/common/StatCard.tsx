import React from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';

export type StatCardTone = 'lavender' | 'cream' | 'blue' | 'mint' | 'neutral';

interface StatCardProps {
  icon: React.ReactNode;
  iconBgColor?: string;
  label: string;
  value: string | number;
  trend?: string;
  subtext?: string;
  isPositive?: boolean;
  featured?: boolean;
  tone?: StatCardTone;
  onClick?: () => void;
  className?: string;
}

const TONE_CLASSES: Record<StatCardTone, string> = {
  lavender: 'bg-[#F6F4FF] border-[#EAE4FA]',
  cream: 'bg-[#FFF8F0] border-[#F7E8D6]',
  blue: 'bg-[#F2F7FF] border-[#E0ECFD]',
  mint: 'bg-[#F2FBF5] border-[#DDF2E4]',
  neutral: 'bg-white border-[#EAE9F2]',
};

export const StatCard: React.FC<StatCardProps> = ({
  icon,
  label,
  value,
  trend,
  subtext,
  isPositive = true,
  featured = false,
  tone,
  onClick,
  className = '',
}) => {
  const resolvedTone: StatCardTone = tone ?? (featured ? 'lavender' : 'neutral');

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`h-full rounded-[15px] p-3.5 sm:p-5 border transition-all duration-150 ${TONE_CLASSES[resolvedTone]} ${
        onClick
          ? 'cursor-pointer hover:border-[#CFC4F6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]'
          : ''
      } ${className}`}
    >
      {/* Header Row: 3D Icon + Label */}
      <div className="flex items-center gap-2 sm:gap-2.5 mb-2 sm:mb-3 min-w-0">
        <span className="shrink-0 flex items-center">{icon}</span>
        <span className="text-[12px] sm:text-[13.5px] font-semibold text-[#181A25] leading-snug" title={label}>
          {label}
        </span>
      </div>

      {/* Metric Row: Value + Delta Pill */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap mb-1 sm:mb-1.5 min-w-0">
        <span className="text-[20px] min-[380px]:text-[22px] sm:text-[27px] xl:text-[30px] leading-tight font-bold tracking-tight text-[#0F111A] tabular-nums truncate">
          {value}
        </span>

        {trend && (
          <span
            className={`inline-flex items-center gap-0.5 text-[11px] sm:text-[12px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
              isPositive ? 'bg-[#DCF5E6] text-[#15803D]' : 'bg-[#FDE8E8] text-[#C53030]'
            }`}
            title={trend}
          >
            {isPositive ? (
              <ArrowUp className="w-3 h-3 shrink-0" strokeWidth={2.4} />
            ) : (
              <ArrowDown className="w-3 h-3 shrink-0" strokeWidth={2.4} />
            )}
            <span>{trend}</span>
          </span>
        )}
      </div>

      {/* Subtext */}
      {subtext && (
        <p className="text-[11px] sm:text-[12.5px] text-[#666B7F] leading-snug" title={subtext}>
          {subtext}
        </p>
      )}
    </div>
  );
};

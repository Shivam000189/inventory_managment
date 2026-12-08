import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Calendar } from 'lucide-react';

interface DateRangePickerProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  value,
  onChange,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const now = new Date();
  const todayStr = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const yesterday = new Date(Date.now() - 86400000);
  const yesterdayStr = yesterday.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const monthStr = now.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  const currentYear = now.getFullYear();
  const nextYearShort = (currentYear + 1).toString().slice(-2);

  const options = [
    `Today, ${todayStr}`,
    `Yesterday, ${yesterdayStr}`,
    'Last 7 days',
    'Last 30 days',
    `This month (${monthStr})`,
    'Last Quarter',
    `Financial Year ${currentYear}-${nextYearShort}`,
  ];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className={`relative inline-block ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] lg:min-h-[38px] rounded-[10px] bg-white border border-[#E2E1EC] hover:border-[#C7C2DC] hover:bg-[#F8F7FC] text-[13px] font-medium text-[#181A25] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]/20 focus-visible:border-[#5329D6]"
      >
        <Calendar size={14} className="text-[#4B4F63]" aria-hidden="true" />
        <span>{value}</span>
        <ChevronDown size={14} className="text-[#666B7F]" aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute right-0 mt-2 w-56 bg-white border border-[#EAE9F2] rounded-[14px] shadow-lg p-1.5 z-40"
        >
          {options.map((opt) => (
            <button
              key={opt}
              type="button"
              role="option"
              aria-selected={value === opt}
              onClick={() => {
                onChange(opt);
                setIsOpen(false);
              }}
              className={`w-full text-left px-3 py-2 text-xs rounded-[10px] transition-colors cursor-pointer flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]/20 ${
                value === opt
                  ? 'bg-[#F3F0FF] text-[#5329D6] font-semibold'
                  : 'text-[#4E5266] hover:bg-[#FAF9FE] hover:text-[#11131E]'
              }`}
            >
              <span>{opt}</span>
              {value === opt && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#5329D6]" aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

import React from 'react';
import { Search, X } from 'lucide-react';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel = 'Search',
  className = '',
  inputClassName = '',
}) => {
  return (
    <div
      className={`group flex items-center gap-2 px-3.5 min-h-[44px] md:min-h-[38px] rounded-[10px] bg-white border border-[#E2E1EC] hover:border-[#C7C2DC] focus-within:border-[#5329D6] focus-within:ring-2 focus-within:ring-[#5329D6]/20 transition-all ${className}`}
    >
      <Search
        size={15}
        className="text-[#8A8FA6] group-focus-within:text-[#5329D6] transition-colors shrink-0 pointer-events-none"
        aria-hidden="true"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`w-full py-1.5 !bg-transparent !border-0 !rounded-none !shadow-none !outline-none !ring-0 !min-h-0 text-[13.5px] !text-[#11131E] placeholder:!text-[#969BB0] ${inputClassName}`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="p-1 rounded-full text-[#666B7F] hover:text-[#11131E] hover:bg-[#F3F0FF] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]/20"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

export default SearchInput;

import React from 'react';
import {
  Shirt,
  Pill,
  ShoppingBasket,
  Cpu,
  Sparkles,
  Wrench,
  Footprints,
  Armchair,
  Car,
  BookOpen,
  Gem,
  PawPrint,
} from 'lucide-react';

const BUSINESS_TYPES = [
  { name: 'Clothing', icon: Shirt },
  { name: 'Pharmacy', icon: Pill },
  { name: 'Grocery', icon: ShoppingBasket },
  { name: 'Electronics', icon: Cpu },
  { name: 'Cosmetics', icon: Sparkles },
  { name: 'Hardware', icon: Wrench },
  { name: 'Footwear', icon: Footprints },
  { name: 'Furniture', icon: Armchair },
  { name: 'Automotive', icon: Car },
  { name: 'Bookstore', icon: BookOpen },
  { name: 'Jewelry', icon: Gem },
  { name: 'Pet Supplies', icon: PawPrint },
];

export function TrustedLogos() {
  return (
    <section aria-label="Supported business types" className="bg-white py-14 sm:py-16 px-4 sm:px-6">
      <div className="max-w-[1020px] mx-auto">
        <p className="text-center text-[15px] sm:text-[16px] font-semibold tracking-[-0.01em] text-[#111827] mb-9">
          Built for 5,000+ warehouses &amp; retail businesses across every industry
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-x-8 gap-y-7 items-center justify-items-center">
          {BUSINESS_TYPES.map(({ name, icon: Icon }) => (
            <div
              key={name}
              className="group inline-flex items-center justify-center gap-2 h-8 cursor-pointer text-[#6B7280] hover:text-[#0B0F1A] transition-colors [perspective:600px]"
            >
              <Icon className="w-4 h-4 text-[#7C8594] group-hover:text-[#0057ff] transition-colors shrink-0" />
              <span className="text-[14.5px] font-semibold tracking-[-0.01em] whitespace-nowrap inline-flex">
                {name.split('').map((char, idx) => (
                  <span
                    key={idx}
                    style={{ transitionDelay: `${idx * 35}ms` }}
                    className="inline-block transition-transform duration-500 ease-out group-hover:[transform:rotateX(360deg)]"
                  >
                    {char === ' ' ? '\u00A0' : char}
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

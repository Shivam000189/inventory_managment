import React from 'react';

interface AvatarProps {
  variant: 'jane' | 'robert' | 'cody' | 'anika' | 'marcus' | 'elena';
  className?: string;
}

export function PortraitAvatar({ variant, className = 'w-10 h-10' }: AvatarProps) {
  switch (variant) {
    case 'jane':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="24" cy="24" r="24" fill="#D5D8DC" />
          {/* Warm editorial bearded/short-hair portrait matching mockup */}
          <path d="M10 46C10.8 36.5 16.5 32.5 24 32.5C31.5 32.5 37.2 36.5 38 46H10Z" fill="#5D4A3A" />
          <path d="M18.5 33L24 38.5L29.5 33" fill="#E6D8C8" />
          <rect x="20" y="27" width="8" height="7" rx="3" fill="#D9A782" />
          <ellipse cx="24" cy="21" rx="7.5" ry="9" fill="#E3B38E" />
          <path d="M16.2 19.5C16.2 13.8 19.5 10.5 24.2 10.5C29 10.5 31.8 13.5 31.8 19.5C30.2 15.8 27.6 14.5 24 14.5C20.4 14.5 17.8 15.8 16.2 19.5Z" fill="#3B2B22" />
          <path d="M17 22.5C17.5 27.2 20.5 29.5 24 29.5C27.5 29.5 30.5 27.2 31 22.5C29.4 25.2 27.2 26.2 24 26.2C20.8 26.2 18.6 25.2 17 22.5Z" fill="#4A3529" />
          <circle cx="21.3" cy="20.2" r="1.1" fill="#2A1D17" />
          <circle cx="26.7" cy="20.2" r="1.1" fill="#2A1D17" />
          <path d="M22.2 24.4C23.2 25.1 24.8 25.1 25.8 24.4" stroke="#EED0BA" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );

    case 'robert':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="24" cy="24" r="24" fill="#CBE4D8" />
          <path d="M10 46C11 36.2 16.5 32.5 24 32.5C31.5 32.5 37 36.2 38 46H10Z" fill="#E87A70" />
          <rect x="20.2" y="27.5" width="7.6" height="6.5" rx="3" fill="#E5B293" />
          <ellipse cx="24" cy="21" rx="7.2" ry="8.8" fill="#F0C2A4" />
          <path d="M16.5 20.5C16.4 14 19.6 10.5 24 10.5C28.5 10.5 31.6 14 31.5 20.5C30 16.5 27.3 14.8 24 14.8C20.7 14.8 18 16.5 16.5 20.5Z" fill="#A65E3B" />
          <circle cx="21.4" cy="20.8" r="1.1" fill="#2C1F1A" />
          <circle cx="26.6" cy="20.8" r="1.1" fill="#2C1F1A" />
          <path d="M22 25C23.2 25.9 24.8 25.9 26 25" stroke="#B66B54" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case 'cody':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="24" cy="24" r="24" fill="#EAECEF" />
          {/* Crisp dark blazer + white dress shirt + tie */}
          <path d="M8.5 47C9.5 36.5 15.8 32 24 32C32.2 32 38.5 36.5 39.5 47H8.5Z" fill="#22252C" />
          <path d="M19 32.2L24 41.5L29 32.2H19Z" fill="#FFFFFF" />
          <path d="M22.8 35.5L24 41.5L25.2 35.5L24 34L22.8 35.5Z" fill="#1F2937" />
          <rect x="20.5" y="26.5" width="7" height="6.5" rx="3" fill="#D49E7A" />
          <ellipse cx="24" cy="20.2" rx="7" ry="8.5" fill="#DEA883" />
          <path d="M16.8 19.2C16.8 13.5 19.6 10.2 24.2 10.2C28.8 10.2 31.2 13.3 31.2 19.2C29.8 15.5 27.3 14.2 24 14.2C20.7 14.2 18.2 15.5 16.8 19.2Z" fill="#1F1B1A" />
          <path d="M17.5 22.8C18.2 26.8 20.8 28.8 24 28.8C27.2 28.8 29.8 26.8 30.5 22.8C28.8 25.2 26.8 26 24 26C21.2 26 19.2 25.2 17.5 22.8Z" fill="#2C2420" />
          <circle cx="21.5" cy="19.8" r="1.05" fill="#18181B" />
          <circle cx="26.5" cy="19.8" r="1.05" fill="#18181B" />
          <path d="M21.8 24C23 25 25 25 26.2 24" stroke="#FFF4EB" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case 'anika':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="24" cy="24" r="24" fill="#E3E6EC" />
          <path d="M9.5 47C10.5 36.8 16.2 32.5 24 32.5C31.8 32.5 37.5 36.8 38.5 47H9.5Z" fill="#16181F" />
          <path d="M14.5 26C14.5 16 17.5 10.5 24 10.5C30.5 10.5 33.5 16 33.5 26C33.5 30 32.2 33 30.5 34.5H17.5C15.8 33 14.5 30 14.5 26Z" fill="#2C2320" />
          <rect x="20.6" y="27" width="6.8" height="6.5" rx="3" fill="#E2B295" />
          <ellipse cx="24" cy="20.5" rx="6.6" ry="8.2" fill="#ECC0A4" />
          <path d="M17.2 19C17.8 14.2 20.5 12 24 12C27.5 12 30.2 14.2 30.8 19C28.8 16.2 26.6 15.2 24 15.2C21.4 15.2 19.2 16.2 17.2 19Z" fill="#2C2320" />
          <circle cx="21.6" cy="20.4" r="1" fill="#1E1B1A" />
          <circle cx="26.4" cy="20.4" r="1" fill="#1E1B1A" />
          <path d="M22.2 24.4C23.2 25.1 24.8 25.1 25.8 24.4" stroke="#B66F5D" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case 'marcus':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="24" cy="24" r="24" fill="#DCE6F5" />
          <path d="M9 47C10 36.5 16 32.5 24 32.5C32 32.5 38 36.5 39 47H9Z" fill="#1E3A8A" />
          <rect x="20.5" y="27" width="7" height="6" rx="3" fill="#A46B48" />
          <ellipse cx="24" cy="20.5" rx="7.2" ry="8.5" fill="#B57954" />
          <path d="M17 18.5C17 13 20 10.2 24 10.2C28 10.2 31 13 31 18.5C29.5 15.2 27 14 24 14C21 14 18.5 15.2 17 18.5Z" fill="#1C1917" />
          <circle cx="21.4" cy="20.2" r="1.05" fill="#18181B" />
          <circle cx="26.6" cy="20.2" r="1.05" fill="#18181B" />
          <path d="M21.8 24.6C23 25.5 25 25.5 26.2 24.6" stroke="#FDF2E9" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case 'elena':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${className} rounded-full shrink-0`} aria-hidden="true">
          <circle cx="24" cy="24" r="24" fill="#E6E1F2" />
          <path d="M9.5 47C10.5 36.8 16.2 32.5 24 32.5C31.8 32.5 37.5 36.8 38.5 47H9.5Z" fill="#334155" />
          <path d="M14 25C14 15.5 17.5 10.5 24 10.5C30.5 10.5 34 15.5 34 25C34 29.5 32.8 33 31 34.5H17C15.2 33 14 29.5 14 25Z" fill="#7C4D33" />
          <rect x="20.6" y="27" width="6.8" height="6.5" rx="3" fill="#E9BBA0" />
          <ellipse cx="24" cy="20.5" rx="6.6" ry="8.2" fill="#F2C8AF" />
          <path d="M17.2 19C17.8 14.2 20.5 12 24 12C27.5 12 30.2 14.2 30.8 19C28.8 16.2 26.6 15.2 24 15.2C21.4 15.2 19.2 16.2 17.2 19Z" fill="#7C4D33" />
          <circle cx="21.6" cy="20.4" r="1" fill="#1E1B1A" />
          <circle cx="26.4" cy="20.4" r="1" fill="#1E1B1A" />
          <path d="M22.2 24.4C23.2 25.1 24.8 25.1 25.8 24.4" stroke="#B66F5D" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
  }
}

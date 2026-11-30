import React from 'react';

export type LeadPilotLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface LeadPilotLogoProps {
  size?: LeadPilotLogoSize;
  showWordmark?: boolean;
  wordmarkText?: string;
  wordmarkClassName?: string;
  className?: string;
  src?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<LeadPilotLogoSize, string> = {
  xs: 'w-4 h-4 rounded',
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-9 h-9 rounded-lg',
  lg: 'w-12 h-12 rounded-xl',
  xl: 'w-14 h-14 rounded-2xl',
};

export const LeadPilotLogo: React.FC<LeadPilotLogoProps> = ({
  size = 'md',
  showWordmark = false,
  wordmarkText = 'LeadPilot',
  wordmarkClassName = 'text-base font-extrabold text-white tracking-tight',
  className = '',
  src = '/icon.svg',
  alt = 'LeadPilot',
}) => {
  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <img
        src={src}
        alt={alt}
        className={`${SIZE_CLASSES[size]} object-contain shrink-0 select-none`}
      />
      {showWordmark && <span className={wordmarkClassName}>{wordmarkText}</span>}
    </span>
  );
};

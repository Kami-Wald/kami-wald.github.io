import type { LogoVariant } from '../core/types';

interface SkouarLogoProps {
  variant?: LogoVariant;
  className?: string;
}

export function SkouarLogo({ variant = 'square-s', className = 'w-8 h-8' }: SkouarLogoProps) {
  if (variant === 'place-allees') {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
        <path
          d="M6 12C6 8.686 8.686 6 12 6H20V16C20 18.209 18.209 20 16 20H6V12Z"
          fill="currentColor"
        />
        <path
          d="M28 6H36C39.314 6 42 8.686 42 12V20H32C29.791 20 28 18.209 28 16V6Z"
          fill="currentColor"
        />
        <path
          d="M6 28H16C18.209 28 20 29.791 20 32V42H12C8.686 42 6 39.314 6 36V28Z"
          fill="currentColor"
        />
        <path
          d="M28 32C28 29.791 29.791 28 32 28H42V36C42 39.314 39.314 42 36 42H28V32Z"
          fill="currentColor"
        />
        <circle cx="24" cy="24" r="4.5" fill="var(--sk-accent)" />
      </svg>
    );
  }

  if (variant === 'jardin') {
    return (
      <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
        <path
          d="M7 15C7 10.582 10.582 7 15 7H27V21C27 24.314 24.314 27 21 27H7V15Z"
          fill="currentColor"
        />
        <path
          d="M31 7H33C37.418 7 41 10.582 41 15V33C41 37.418 37.418 41 33 41H31V7Z"
          fill="var(--sk-accent)"
        />
        <path
          d="M7 31H27V41H15C10.582 41 7 37.418 7 33V31Z"
          fill="currentColor"
          opacity="0.28"
        />
      </svg>
    );
  }

  // Default: 'square-s' — architectural square with clean interlocking geometric S pathway
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
      <path
        d="M14 6H36C39.314 6 42 8.686 42 12V16H19C16.791 16 15 17.791 15 20V21H34C38.418 21 42 24.582 42 29V36C42 39.314 39.314 42 36 42H28V31H32V29.5C32 28.119 30.881 27 29.5 27H14C9.582 27 6 23.418 6 19V14C6 9.582 9.582 6 14 6Z"
        fill="currentColor"
      />
      <rect x="6" y="31" width="18" height="11" rx="4.5" fill="var(--sk-accent)" />
    </svg>
  );
}

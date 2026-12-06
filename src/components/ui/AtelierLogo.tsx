import React from 'react';

export const AtelierLogo: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect
      x="2.5"
      y="2.5"
      width="23"
      height="23"
      rx="6"
      className="stroke-neutral-900 dark:stroke-neutral-100"
      strokeWidth="2"
    />
    <path
      d="M8.5 20L14 7.5L19.5 20"
      className="stroke-blue-600 dark:stroke-blue-400"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M10.5 16H17.5"
      className="stroke-neutral-900 dark:stroke-neutral-100"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

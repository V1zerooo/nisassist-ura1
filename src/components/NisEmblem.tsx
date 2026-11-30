import type { SVGProps } from 'react';

export function NisEmblem({ className = 'h-8 w-8', ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="1.5"
        y="1.5"
        width="33"
        height="33"
        rx="2"
        fill="#164E33"
      />
      <path
        d="M18 8.5C13.8 8.5 11 11.3 11 15.6V26H15V15.9C15 14.1 16.2 12.8 18 12.8C19.8 12.8 21 14.1 21 15.9V26H25V15.6C25 11.3 22.2 8.5 18 8.5Z"
        fill="#FAF9F6"
      />
      <path
        d="M11 22.2L18 25L25 22.2"
        stroke="#B9D9C6"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="18" y1="25" x2="18" y2="28.5" stroke="#B9D9C6" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

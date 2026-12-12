interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = 'w-8 h-8' }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="8" fill="#0F172A" />
      <path
        d="M6 25.5C11.5 22.5 19.5 21 30 21"
        stroke="#EA580C"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M6 29.5C12.5 26.8 20.5 25.5 30 25.5"
        stroke="#F8FAFC"
        strokeWidth="1.6"
        strokeOpacity="0.65"
        strokeLinecap="round"
      />
      <circle cx="21.5" cy="10.5" r="2.6" fill="#EA580C" />
      <path
        d="M12.5 18.8L17.2 14.4L21.2 16.4L25.4 12.6"
        stroke="#F8FAFC"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

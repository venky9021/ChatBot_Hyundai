export default function HyundaiEmblem({ className = 'w-9 h-9' }) {
  return (
    <svg
      viewBox="0 0 64 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Hyundai Inspired Emblem"
    >
      <ellipse
        cx="32"
        cy="18"
        rx="29"
        ry="15"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path
        d="M17 27C21 18 24 10 27 9C29 8.5 29.5 14 32 16C34.5 18 35.5 23 37 27"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M27 27C29 21 31 15 35 12C39 9 43 9 47 9"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M17 27C22 25 28 21 33 17C38 13 43 11 47 9"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

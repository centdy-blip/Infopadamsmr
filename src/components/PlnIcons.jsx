/**
 * Kumpulan ikon vektor bergaya PLN Mobile & ikon tanda padam PLN.
 */

export function PlnEmblemIcon({ className = "h-6 w-6" }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id="plnEmblemBg"
          x1="2"
          y1="2"
          x2="38"
          y2="38"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#005B70" />
          <stop offset="55%" stopColor="#0089A1" />
          <stop offset="100%" stopColor="#00B4D8" />
        </linearGradient>
        <linearGradient
          id="plnBoltGold"
          x1="14"
          y1="7"
          x2="27"
          y2="33"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#plnEmblemBg)" />
      <circle
        cx="20"
        cy="20"
        r="14"
        stroke="#BAE6FD"
        strokeOpacity="0.28"
        strokeWidth="1.5"
        strokeDasharray="4 3"
      />
      <path
        d="M22.2 7.5L11.8 21.3H19.4L17.6 32.5L28.4 18.4H20.6L22.2 7.5Z"
        fill="url(#plnBoltGold)"
        stroke="#FFFFFF"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Ikon logo tanda PLN padam (perisai kuning PLN dengan petir terputus garis merah padam).
 */
export function PlnPadamIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="28"
        height="28"
        rx="8"
        fill="#FACC15"
        stroke="#DC2626"
        strokeWidth="2"
      />
      {/* Tiga garis gelombang listrik khas PLN */}
      <path
        d="M7 9.5H12.5M7 22.5H11"
        stroke="#0284C7"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Petir listrik */}
      <path
        d="M17.8 6.5L11.4 16.3H16.2L14.8 25.5L21.6 15.2H16.7L17.8 6.5Z"
        fill="#DC2626"
        stroke="#7F1D1D"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* Garis diagonal penanda padam */}
      <path
        d="M6.5 25.5L25.5 6.5"
        stroke="#991B1B"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PlnScheduleTileIcon({ className = "h-5 w-5" }) {
  return <PlnPadamIcon className={className} />;
}

export function PlnAreaTileIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 2.5C7.86 2.5 4.5 5.82 4.5 9.9C4.5 14.95 10.65 20.65 11.42 21.35C11.75 21.65 12.25 21.65 12.58 21.35C13.35 20.65 19.5 14.95 19.5 9.9C19.5 5.82 16.14 2.5 12 2.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="9.8" r="2.6" fill="currentColor" />
    </svg>
  );
}

export function PlnMapTileIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M3.5 6.2L9 3.8L15 6.2L20.5 3.8V17.8L15 20.2L9 17.8L3.5 20.2V6.2Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M9 3.8V17.8" stroke="currentColor" strokeWidth="1.6" />
      <path d="M15 6.2V20.2" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function PlnRestoredTileIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <path
        d="M8.2 12.3L10.8 14.9L16 9.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

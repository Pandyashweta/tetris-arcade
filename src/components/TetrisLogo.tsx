export function TetrisLogo({ className = 'w-44 h-auto' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 232 92"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Tetris"
    >
      {/* Crisp 3-cell corner tetromino emblem above the wordmark */}
      <g stroke="#FFFFFF" strokeWidth="2.2">
        <rect x="116" y="4" width="16" height="16" rx="1.5" fill="#141414" />
        <rect x="100" y="20" width="16" height="16" rx="1.5" fill="#141414" />
        <rect x="116" y="20" width="16" height="16" rx="1.5" fill="#FFFFFF" />
      </g>

      {/* Crisp pixel-geometric white TETRIS wordmark */}
      <g fill="#FFFFFF">
        {/* T */}
        <path d="M8 50H38V57H27V84H19V57H8V50Z" />
        {/* E */}
        <path d="M46 50H74V57H54V63.5H70V70.5H54V77H74V84H46V50Z" />
        {/* T */}
        <path d="M82 50H112V57H101V84H93V57H82V50Z" />
        {/* R */}
        <path d="M120 50H144L149 55V64L144 69H141L150 84H141L133 70H128V84H120V50ZM128 57V63H140L141 62V58L140 57H128Z" />
        {/* I */}
        <path d="M158 50H184V57H175V77H184V84H158V77H167V57H158V50Z" />
        {/* S */}
        <path d="M198 50H222V57H201V63H219L224 68V79L219 84H193V77H216V70H198L193 65V55L198 50Z" />
      </g>
    </svg>
  );
}

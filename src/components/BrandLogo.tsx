interface BrandLogoProps {
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Emblème vectoriel PDF & Comics Studio :
 * silhouette de page pliée (PDF) découpée en cases de bande dessinée dynamiques.
 * S'adapte automatiquement aux 4 styles d'interface et aux modes clair / sombre.
 */
export function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  const sizeClass = size === 'sm' ? 'w-7 h-7 rounded-lg' : 'w-9 h-9 rounded-xl';

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} bg-ui-accent text-ui-accent-fg ui-card relative flex items-center justify-center shrink-0 ring-1 ring-inset ring-black/10 dark:ring-white/15 ${className}`}
    >
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        {/* Case supérieure gauche */}
        <rect x="7.5" y="6" width="9.8" height="13.2" rx="1.8" fill="currentColor" />

        {/* Case supérieure droite avec encoche de coin plié (PDF) */}
        <path
          d="M19.3 7.8A1.8 1.8 0 0 1 21.1 6H22.4V10.6A1.5 1.5 0 0 0 23.9 12.1H28.5V17.4A1.8 1.8 0 0 1 26.7 19.2H21.1A1.8 1.8 0 0 1 19.3 17.4Z"
          fill="currentColor"
        />

        {/* Coin plié PDF (dog-ear 45°) */}
        <path
          d="M24 6L28.5 10.5H24.9A0.9 0.9 0 0 1 24 9.6Z"
          fill="currentColor"
          opacity="0.52"
        />

        {/* Case panoramique inférieure gauche (coupe oblique BD) */}
        <path
          d="M7.5 23A1.8 1.8 0 0 1 9.3 21.2H20.8L18.6 30H9.3A1.8 1.8 0 0 1 7.5 28.2Z"
          fill="currentColor"
        />

        {/* Case inférieure droite (coupe oblique parallèle) */}
        <path
          d="M22.9 21.2H26.7A1.8 1.8 0 0 1 28.5 23V28.2A1.8 1.8 0 0 1 26.7 30H20.7Z"
          fill="currentColor"
          opacity="0.82"
        />
      </svg>
    </div>
  );
}

// The ApplyTrail mark as SVG. Used for icons and the promo tile.
export const markSvg = (size, { trail = true } = {}) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="28" fill="#1d5c47"/>
  ${trail ? '<path d="M26 98 H102" stroke="#9fe0c4" stroke-width="8" stroke-linecap="round" stroke-dasharray="0.1 17" fill="none"/>' : ''}
  <path d="M32 64 L55 87 L97 35" stroke="#ffffff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>`;

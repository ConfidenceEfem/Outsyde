import type { CSSProperties } from 'react';
import type { Category } from '../types';

/** Small stable number from a string, so each event keeps its own look */
export function seedOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

const C = {
  danfo: '#FFC61A',
  pepper: '#FF4B2B',
  lagoon: '#19B5C8',
  palm: '#17B26A',
  ink: '#1E0A1A',
  magenta: '#E0287A',
  tangerine: '#FF7A1A',
  lilac: '#B98CFF',
  white: '#FFFFFF',
  gold: '#FFD84D',
  pink: '#FF9EC7',
};

/** Generated poster art, used when an organizer has no flyer */
export function posterBackground(category: Category, id: string): CSSProperties {
  const s = seedOf(id);
  const x = 20 + (s % 60);
  const y = 55 + ((s >> 3) % 25);

  switch (category) {
    case 'concert':
      return {
        background: `repeating-conic-gradient(from ${s % 20}deg at ${x}% ${y}%, ${C.pepper} 0deg 9deg, ${C.danfo} 9deg 18deg)`,
      };
    case 'party':
      return {
        background: `radial-gradient(circle at ${x}% 22%, ${C.danfo} 0 17%, transparent 17.5%), radial-gradient(circle at ${100 - x}% 58%, ${C.pepper} 0 26%, transparent 26.5%), ${C.lagoon}`,
      };
    case 'owambe':
      return {
        background: `repeating-linear-gradient(45deg, rgba(255,198,26,0.9) 0 9px, transparent 9px 22px), repeating-linear-gradient(-45deg, rgba(30,10,26,0.35) 0 9px, transparent 9px 22px), ${C.magenta}`,
      };
    case 'festival':
      return {
        background: `repeating-radial-gradient(circle at ${x}% 115%, ${C.danfo} 0 16px, ${C.palm} 16px 32px)`,
      };
    case 'food':
      return {
        background: `radial-gradient(${C.danfo} 22%, transparent 23%) 0 0 / 26px 26px, ${C.tangerine}`,
      };
    case 'comedy':
      return {
        background: `conic-gradient(${C.lagoon} 25%, ${C.white} 0 50%, ${C.lagoon} 0 75%, ${C.white} 0) 0 0 / 56px 56px`,
      };
    case 'gospel':
      return {
        background: `repeating-radial-gradient(circle at 50% ${y}%, ${C.gold} 0 14px, ${C.pink} 14px 28px)`,
      };
  }
}

/** Slight tilt for the name plate, between -3 and +2 degrees */
export function plateTilt(id: string): number {
  return (seedOf(id) % 6) - 3;
}
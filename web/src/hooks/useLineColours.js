import { useEffect, useState } from 'react';
import { fetchLines } from '../api.js';

const NONE = new Map();
const COLOUR = /^#[0-9a-f]{3,8}$/i;

/**
 * Each line's colours by line code, for the line badges in stop lists (HomePanel).
 * They are decoration: if the request fails the badges are drawn plain, so there
 * is no retry. Always asked in Greek, since the colours are the same in both
 * languages and one cached answer then serves both. ~2.5 KB gzipped for Heraklion.
 */
export function useLineColours(city) {
  const [state, setState] = useState({ city: null, colours: NONE });

  useEffect(() => {
    const controller = new AbortController();
    fetchLines(city, 'el', controller.signal)
      .then((lines) => {
        const colours = new Map();
        for (const line of Array.isArray(lines) ? lines : []) {
          if (typeof line?.code !== 'string' || !COLOUR.test(line.color ?? '')) continue;
          colours.set(line.code, {
            background: line.color,
            color: COLOUR.test(line.textColor ?? '') ? line.textColor : '#ffffff',
            borderColor: COLOUR.test(line.borderColor ?? '') ? line.borderColor : line.color,
          });
        }
        setState({ city, colours });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [city]);

  // A previous city's colours must not paint this one's badges: line codes repeat
  // across cities (decision 3 in AGENTS.md is the same bug for stops).
  return state.city === city ? state.colours : NONE;
}

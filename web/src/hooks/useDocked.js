import { useEffect, useState } from 'react';

// Wide enough for the panel to sit beside the map instead of over its lower half.
// The one definition of the breakpoint: App sets `.app.docked`, which styles.css
// lays out, so CSS and the map's insets cannot disagree about it.
export const DOCKED_QUERY = '(min-width: 900px)';

const isDocked = () => window.matchMedia?.(DOCKED_QUERY).matches ?? false;

/**
 * Whether the sheet is docked as a side panel, kept up to date as the window is
 * resized or a tablet rotated.
 */
export function useDocked() {
  const [docked, setDocked] = useState(isDocked);
  useEffect(() => {
    const query = window.matchMedia?.(DOCKED_QUERY);
    if (!query) return undefined;
    const update = () => setDocked(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return docked;
}

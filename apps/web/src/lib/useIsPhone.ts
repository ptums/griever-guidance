import { useEffect, useState } from 'react';

const DESKTOP_QUERY = '(min-width: 48rem)';

function read(): boolean {
  return typeof window.matchMedia === 'function' && !window.matchMedia(DESKTOP_QUERY).matches;
}

/** True below 48rem (768px, Tailwind `md:`); follows window resizes. False where matchMedia is missing. */
export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(read);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return;
    }
    const query = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setPhone(!query.matches);
    onChange();
    // Old Safari (before 14) only has the deprecated addListener.
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    }
    query.addListener(onChange);
    return () => query.removeListener(onChange);
  }, []);
  return phone;
}

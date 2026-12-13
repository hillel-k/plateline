import { useEffect, useState } from 'react';

let dark = true;
const subs = new Set<(d: boolean) => void>();
const apply = () => {
  document.documentElement.classList.toggle('dark', dark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0a0a0a' : '#ffffff');
};

export function useTheme(): [boolean, () => void] {
  const [d, setD] = useState(dark);
  useEffect(() => {
    subs.add(setD);
    apply();
    return () => void subs.delete(setD);
  }, []);
  return [d, () => { dark = !dark; apply(); subs.forEach((f) => f(dark)); }];
}

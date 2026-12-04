import { useCallback, useEffect, useState } from 'react';

type Scheme = 'light' | 'dark';
const STORAGE_KEY = 'color-scheme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

function readStored(): Scheme | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function apply(stored: Scheme | null) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) meta.content = stored ?? 'light dark';
}

/**
 * Tema de dos estados: "sistema" o la opción contraria a la del sistema.
 * Volver a la opción del sistema elimina la preferencia guardada.
 */
export function useTheme() {
  const [stored, setStored] = useState<Scheme | null>(readStored);
  const [systemDark, setSystemDark] = useState(() => media().matches);

  useEffect(() => {
    const mq = media();
    const onChange = () => setSystemDark(mq.matches);
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        const next = readStored();
        setStored(next);
        apply(next);
      }
    };
    mq.addEventListener('change', onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener('change', onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const system: Scheme = systemDark ? 'dark' : 'light';
  const resolved: Scheme = stored ?? system;

  const toggle = useCallback(() => {
    const target: Scheme = resolved === 'dark' ? 'light' : 'dark';
    const next = target === system ? null : target;
    try {
      if (next) localStorage.setItem(STORAGE_KEY, next);
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* sin persistencia: el tema se aplica igualmente */
    }
    setStored(next);
    apply(next);
  }, [resolved, system]);

  return { resolved, toggle };
}

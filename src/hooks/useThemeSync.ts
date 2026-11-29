import { useEffect } from 'react';
import type { ThemePreference } from '@/types/domain';

export function useThemeSync(theme: ThemePreference) {
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const isDark = theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', isDark);
      root.classList.toggle('light', !isDark);
      try {
        localStorage.setItem('discipline-os-theme', theme);
      } catch {
        // Ignore storage errors in restricted browsing modes
      }
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', isDark ? '#09090b' : '#f5f5f7');
      }
    };

    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}

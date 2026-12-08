import { useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
    return 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('rezeptbuch-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  return { theme, setTheme, toggleTheme };
}

export function getCategoryPillClass(cat: string): string {
  switch (cat) {
    case 'Kuchen':
      return 'bg-[#E9F1E8] text-[#355A38] dark:bg-[#233325] dark:text-[#A4CFA6]';
    case 'Frühstück':
      return 'bg-[#FBF1DC] text-[#845916] dark:bg-[#382C18] dark:text-[#ECC77D]';
    case 'Abendessen':
      return 'bg-[#FAE9E2] text-[#9A4228] dark:bg-[#3A231C] dark:text-[#F0A48C]';
    case 'Snack':
      return 'bg-[#FCE6E8] text-[#9B2F3B] dark:bg-[#3B1F23] dark:text-[#F29BA3]';
    case 'Nachtisch':
      return 'bg-[#F0E9FA] text-[#5B3B8C] dark:bg-[#2D223D] dark:text-[#C8B2EE]';
    case 'Beilage':
      return 'bg-[#EFE8DF] text-[#664C36] dark:bg-[#332A22] dark:text-[#D5BC9F]';
    case 'Getränk':
      return 'bg-[#E4F0FA] text-[#285B84] dark:bg-[#1E2E3D] dark:text-[#98C8EE]';
    default:
      return 'bg-[var(--surface-soft)] text-[var(--text-muted)]';
  }
}

export function getDietaryPillClass(tag: string): string {
  switch (tag) {
    case 'Vegan':
      return 'bg-[#E4F2E5] text-[#2B5A30] border-[#C5E2C8] dark:bg-[#1E3321] dark:text-[#9BD3A0] dark:border-[#2E4D32]';
    case 'Vegetarisch':
      return 'bg-[#ECF4E6] text-[#3B6229] border-[#CFE3C3] dark:bg-[#22331D] dark:text-[#AED597] dark:border-[#334C2C]';
    case 'Milchfrei':
      return 'bg-[#E6F1FA] text-[#265A83] border-[#C6DFF3] dark:bg-[#1C2D3C] dark:text-[#98C8EE] dark:border-[#2B4358]';
    case 'Scharf':
      return 'bg-[#FCE8E6] text-[#A23328] border-[#F5C6C1] dark:bg-[#3B1F1D] dark:text-[#F39E96] dark:border-[#592E2B]';
    case 'Alkoholhaltig':
      return 'bg-[#F2EAF9] text-[#613A8A] border-[#DECBEF] dark:bg-[#2D213B] dark:text-[#CCAFF0] dark:border-[#433157]';
    default:
      return 'bg-[var(--surface-soft)] text-[var(--text-muted)] border-[var(--border)]';
  }
}

export function getDifficultyBadgeClass(diff: string | null): string {
  switch (diff) {
    case 'Einfach':
      return 'bg-[#E7F2E8] text-[#2F5E34] dark:bg-[#1F3322] dark:text-[#99CE9E]';
    case 'Mittel':
      return 'bg-[#FBF1DC] text-[#8A5D15] dark:bg-[#382C18] dark:text-[#ECC77D]';
    case 'Schwer':
      return 'bg-[#FCE8E6] text-[#A23328] dark:bg-[#3B1F1D] dark:text-[#F39E96]';
    default:
      return 'bg-[var(--surface-soft)] text-[var(--text-muted)]';
  }
}

export function formatMinutes(mins: number | null): string {
  if (mins === null || mins === undefined) return '–';
  if (mins < 60) return `${mins} Min.`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h} Std. ${m} Min.` : `${h} Std.`;
}

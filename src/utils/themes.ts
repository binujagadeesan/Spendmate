export type AppThemeId =
  | 'ocean'
  | 'emerald'
  | 'indigo'
  | 'violet'
  | 'amber'
  | 'rose';

export interface AppThemeOption {
  id: AppThemeId;
  label: string;
  description: string;
  accent: string;
  lightGradient: string;
  darkGradient: string;
}

export const APP_THEMES: AppThemeOption[] = [
  {
    id: 'ocean',
    label: 'Ocean Blue',
    description: 'Soft blue gradient & sky accents',
    accent: '#0284C7',
    lightGradient: 'linear-gradient(145deg, #F4F9FF 0%, #E8F3FF 50%, #DCEBFF 100%)',
    darkGradient: 'linear-gradient(145deg, #061224 0%, #0B1F3D 52%, #07162D 100%)',
  },
  {
    id: 'emerald',
    label: 'Forest Emerald',
    description: 'Fresh mint gradient & emerald accents',
    accent: '#059669',
    lightGradient: 'linear-gradient(145deg, #F2FCF8 0%, #E6F9F0 50%, #D6F5E7 100%)',
    darkGradient: 'linear-gradient(145deg, #051B14 0%, #08291E 52%, #041510 100%)',
  },
  {
    id: 'indigo',
    label: 'Royal Indigo',
    description: 'Clean indigo wash & slate accents',
    accent: '#4F46E5',
    lightGradient: 'linear-gradient(145deg, #F5F6FF 0%, #EBEEFF 50%, #E0E5FF 100%)',
    darkGradient: 'linear-gradient(145deg, #0B0F26 0%, #141A3D 52%, #090C1F 100%)',
  },
  {
    id: 'violet',
    label: 'Soft Lavender',
    description: 'Calm violet gradient & lilac accents',
    accent: '#7C3AED',
    lightGradient: 'linear-gradient(145deg, #F9F5FF 0%, #F1EBFF 50%, #E9DFFE 100%)',
    darkGradient: 'linear-gradient(145deg, #160A29 0%, #20103B 52%, #120822 100%)',
  },
  {
    id: 'amber',
    label: 'Warm Sunset',
    description: 'Soft peach gradient & amber accents',
    accent: '#D97706',
    lightGradient: 'linear-gradient(145deg, #FFFBF5 0%, #FFF3E0 50%, #FDE8CC 100%)',
    darkGradient: 'linear-gradient(145deg, #1E1308 0%, #2C1C0B 52%, #170F06 100%)',
  },
  {
    id: 'rose',
    label: 'Coral Rose',
    description: 'Subtle blush wash & rose accents',
    accent: '#E11D48',
    lightGradient: 'linear-gradient(145deg, #FFF5F7 0%, #FFEAEE 50%, #FDDAE2 100%)',
    darkGradient: 'linear-gradient(145deg, #210912 0%, #300D1B 52%, #19070E 100%)',
  },
];

const STORAGE_KEY = 'spendmate_app_theme';

export function readStoredAppTheme(): AppThemeId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw && APP_THEMES.some((t) => t.id === raw)) {
      return raw as AppThemeId;
    }
  } catch {
    // ignore storage errors
  }
  return 'ocean';
}

export function writeStoredAppTheme(themeId: AppThemeId): void {
  try {
    localStorage.setItem(STORAGE_KEY, themeId);
  } catch {
    // ignore storage errors
  }
}

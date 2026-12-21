export type BackgroundThemeId =
  | 'default'
  | 'emerald'
  | 'ocean'
  | 'sunset'
  | 'lavender'
  | 'dots';

export interface BackgroundThemeOption {
  id: BackgroundThemeId;
  label: string;
  description: string;
  lightPreview: string;
  darkPreview: string;
}

export const BACKGROUND_THEMES: BackgroundThemeOption[] = [
  {
    id: 'default',
    label: 'Clean',
    description: 'Classic neutral canvas',
    lightPreview: '#F8FAFC',
    darkPreview: '#020617',
  },
  {
    id: 'emerald',
    label: 'Mint Fresh',
    description: 'Soft emerald & teal glow',
    lightPreview: 'linear-gradient(135deg, #ECFDF5 0%, #F0FDFA 55%, #F8FAFC 100%)',
    darkPreview: 'linear-gradient(135deg, #022C22 0%, #042F2E 50%, #020617 100%)',
  },
  {
    id: 'ocean',
    label: 'Ocean Breeze',
    description: 'Cool sky & blue tint',
    lightPreview: 'linear-gradient(135deg, #EFF6FF 0%, #F0F9FF 55%, #EEF2FF 100%)',
    darkPreview: 'linear-gradient(135deg, #0C1A33 0%, #082F49 55%, #020617 100%)',
  },
  {
    id: 'sunset',
    label: 'Warm Sunset',
    description: 'Gentle amber & rose wash',
    lightPreview: 'linear-gradient(135deg, #FFF7ED 0%, #FFFBEB 50%, #FFF1F2 100%)',
    darkPreview: 'linear-gradient(135deg, #27120A 0%, #1C1917 55%, #1F0A14 100%)',
  },
  {
    id: 'lavender',
    label: 'Soft Lavender',
    description: 'Calm violet & indigo tint',
    lightPreview: 'linear-gradient(135deg, #F5F3FF 0%, #EEF2FF 55%, #FAF5FF 100%)',
    darkPreview: 'linear-gradient(135deg, #1E1136 0%, #0F172A 60%, #1A0B2E 100%)',
  },
  {
    id: 'dots',
    label: 'Dot Grid',
    description: 'Subtle patterned workspace',
    lightPreview: 'radial-gradient(#CBD5E1 1px, #F8FAFC 1px)',
    darkPreview: 'radial-gradient(#1E293B 1px, #020617 1px)',
  },
];

const STORAGE_KEY = 'spendmate_bg_theme';

export function readStoredBgTheme(): BackgroundThemeId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw && BACKGROUND_THEMES.some((t) => t.id === raw)) {
      return raw as BackgroundThemeId;
    }
  } catch {
    // ignore storage errors
  }
  return 'default';
}

export function writeStoredBgTheme(themeId: BackgroundThemeId): void {
  try {
    localStorage.setItem(STORAGE_KEY, themeId);
  } catch {
    // ignore storage errors
  }
}

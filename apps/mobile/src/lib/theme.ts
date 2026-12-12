import { DarkTheme, DefaultTheme } from 'expo-router';
import { useColorScheme } from 'react-native';

export const fonts = {
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  strong: 'Inter_600SemiBold',
  display: 'Inter_700Bold',
} as const;

const navigationFonts = {
  regular: { fontFamily: fonts.body, fontWeight: 'normal' },
  medium: { fontFamily: fonts.medium, fontWeight: 'normal' },
  bold: { fontFamily: fonts.display, fontWeight: 'normal' },
  heavy: { fontFamily: fonts.display, fontWeight: 'normal' },
} as const;

// Colours follow design/tokens.json. `primary` is for links, `cta` for the main button.
const light = {
  ...DefaultTheme,
  fonts: navigationFonts,
  colors: {
    ...DefaultTheme.colors,
    primary: '#047857',
    background: '#f8f9fa',
    card: '#ffffff',
    text: '#111827',
    border: '#e5e7eb',
  },
  extra: {
    muted: '#6b7280',
    fieldBorder: '#d1d5db',
    cta: '#1e293b',
    ctaText: '#ffffff',
    accent: '#10b981',
    goodText: '#047857',
    goodFill: '#ecfdf5',
    warnText: '#b45309',
    warnFill: '#fffbeb',
    badText: '#dc2626',
    badFill: '#fef2f2',
    infoText: '#3730a3',
    infoFill: '#e0e7ff',
  },
};

const dark: typeof light = {
  ...DarkTheme,
  fonts: navigationFonts,
  colors: {
    ...DarkTheme.colors,
    primary: '#34d399',
    background: '#0a0a0b',
    card: '#141416',
    text: '#f9fafb',
    border: '#26262a',
  },
  extra: {
    muted: '#9ca3af',
    fieldBorder: '#3f3f46',
    cta: '#f9fafb',
    ctaText: '#0a0a0b',
    accent: '#10b981',
    goodText: '#34d399',
    goodFill: '#0f2a20',
    warnText: '#fbbf24',
    warnFill: '#2a200c',
    badText: '#f87171',
    badFill: '#2c1416',
    infoText: '#a5b4fc',
    infoFill: '#1c1d3a',
  },
};

/** The navy card, the same in light and dark. */
export const navy = { fill: '#1e293b', text: '#ffffff', muted: '#cbd5e1' } as const;

export const useAppTheme = () => (useColorScheme() === 'dark' ? dark : light);

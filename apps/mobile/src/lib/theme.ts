import { DarkTheme, DefaultTheme } from 'expo-router';
import { useColorScheme } from 'react-native';

export const fonts = {
  body: 'Inter_400Regular',
  strong: 'Inter_600SemiBold',
  display: 'Montserrat_700Bold',
} as const;

const navigationFonts = {
  regular: { fontFamily: fonts.body, fontWeight: 'normal' },
  medium: { fontFamily: fonts.strong, fontWeight: 'normal' },
  bold: { fontFamily: fonts.display, fontWeight: 'normal' },
  heavy: { fontFamily: fonts.display, fontWeight: 'normal' },
} as const;

// Light colours follow design/tokens.json.
const light = {
  ...DefaultTheme,
  fonts: navigationFonts,
  colors: {
    ...DefaultTheme.colors,
    primary: '#0b6b3a',
    background: '#f6f7f2',
    card: '#ffffff',
    text: '#13221a',
    border: '#dde3dc',
  },
  extra: {
    muted: '#5b6b61',
    fieldBorder: '#c9d2c9',
    warnText: '#8a4d05',
    warnFill: '#fdf0dc',
    badText: '#b42318',
    badFill: '#fbe7e5',
  },
};

const dark: typeof light = {
  ...DarkTheme,
  fonts: navigationFonts,
  colors: {
    ...DarkTheme.colors,
    primary: '#4cc463',
    background: '#0e1410',
    card: '#161e18',
    text: '#e8eee9',
    border: '#2c3830',
  },
  extra: {
    muted: '#a3b0a7',
    fieldBorder: '#45544a',
    warnText: '#ffc978',
    warnFill: '#3b2a10',
    badText: '#ff9d94',
    badFill: '#421a16',
  },
};

/** The same in light and dark: white text on these is always readable. */
export const brand = { fill: '#0b6b3a', deep: '#0b3d24', onDeep: '#cfe3d5' } as const;

export const useAppTheme = () => (useColorScheme() === 'dark' ? dark : light);

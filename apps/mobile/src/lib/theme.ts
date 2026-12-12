import { DarkTheme, DefaultTheme } from 'expo-router';
import { useColorScheme } from 'react-native';

// Light colours follow design/tokens.json.
const light = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: '#0b6b3a',
    background: '#f6f7f2',
    card: '#ffffff',
    text: '#13221a',
    border: '#dde3dc',
  },
};

const dark = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: '#4cc463',
    background: '#0e1410',
    card: '#161e18',
    text: '#e8eee9',
    border: '#2c3830',
  },
};

export function useAppTheme() {
  return useColorScheme() === 'dark' ? dark : light;
}

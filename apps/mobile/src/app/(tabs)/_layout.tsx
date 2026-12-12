import { Icon, type IconName } from '@/components/icon';
import { TAB_BAR_HEIGHT } from '@/components/ui';
import { fonts, useAppTheme } from '@/lib/theme';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'discover', title: 'Discover', icon: 'discover' },
  { name: 'activity', title: 'Activity', icon: 'activity' },
  { name: 'profile', title: 'Profile', icon: 'profile' },
];

export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();
  const { colors, extra } = useAppTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: extra.muted,
        tabBarLabelStyle: { fontFamily: fonts.strong, fontSize: 11, lineHeight: 15 },
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          position: 'absolute',
          bottom: bottom + 12,
          height: TAB_BAR_HEIGHT,
          marginHorizontal: 20,
          paddingTop: 6,
          paddingBottom: 6,
          borderWidth: 1,
          borderTopWidth: 1,
          borderColor: colors.border,
          borderRadius: 22,
          backgroundColor: colors.card,
          boxShadow: '0 8px 24px rgba(17, 24, 39, 0.08)',
        },
      }}
    >
      {TABS.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{ title, tabBarIcon: ({ color }) => <Icon name={icon} color={String(color)} /> }}
        />
      ))}
    </Tabs>
  );
}

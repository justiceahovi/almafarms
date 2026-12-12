import { Tabs } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

const TABS: { name: string; title: string; icon: SymbolViewProps['name'] }[] = [
  { name: 'index', title: 'Home', icon: { ios: 'house.fill', android: 'home', web: 'home' } },
  { name: 'invest', title: 'Invest', icon: { ios: 'leaf.fill', android: 'eco', web: 'eco' } },
  {
    name: 'portfolio',
    title: 'Portfolio',
    icon: { ios: 'chart.pie.fill', android: 'pie_chart', web: 'pie_chart' },
  },
  {
    name: 'reports',
    title: 'Reports',
    icon: { ios: 'doc.text.fill', android: 'description', web: 'description' },
  },
  {
    name: 'profile',
    title: 'Profile',
    icon: { ios: 'person.fill', android: 'person', web: 'person' },
  },
];

export default function TabLayout() {
  return (
    <Tabs>
      {TABS.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color, size }) => (
              <SymbolView name={icon} tintColor={color} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

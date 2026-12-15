import { Icon } from '@/components/icon';
import { fonts } from '@/lib/theme';
import logo from '@assets/images/almafarms.png';
import farm from '@assets/images/welcome-farm.png';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function WelcomeScreen() {
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height - top - bottom < 760;
  const pageWidth = Math.min(width, compact ? 380 : 440);
  const headingSize = Math.round(pageWidth * 0.108);
  const buttonSize = { minHeight: compact ? 52 : 58 };

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={[styles.scroll, { paddingTop: top, paddingBottom: bottom }]}
    >
      <StatusBar style="dark" />
      <View style={[styles.page, { width: pageWidth }]}>
        <View style={[styles.brand, { minHeight: compact ? 68 : 80 }]}>
          <Image
            source={logo}
            accessibilityLabel="Almafarms"
            resizeMode="contain"
            style={{ width: pageWidth * 0.54, height: pageWidth * 0.136 }}
          />
        </View>
        <Image
          source={farm}
          accessible={false}
          resizeMode="contain"
          style={{ width: pageWidth, height: (pageWidth * 618) / 852 }}
        />
        <Text
          accessibilityRole="header"
          style={[
            styles.heading,
            { fontSize: headingSize, lineHeight: headingSize + 3, marginTop: compact ? 6 : 14 },
          ]}
        >
          Invest in Ghana’s{'\n'}farms.
        </Text>
        <Text style={[styles.description, compact && styles.compactDescription]}>
          Choose a plan, follow the harvest{'\n'}and track your earnings.
        </Text>
        <View style={[styles.actions, compact && { gap: 12, paddingTop: 16 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create account"
            onPress={() => router.push('/sign-up')}
            style={({ pressed }) => [
              styles.button,
              buttonSize,
              styles.primary,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.label, styles.primaryLabel]}>Create account</Text>
            <Icon name="arrowRight" color="#fff" size={24} stroke={2} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/sign-in')}
            style={({ pressed }) => [
              styles.button,
              buttonSize,
              styles.secondary,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.label}>Sign in</Text>
          </Pressable>
        </View>
        <View style={styles.footer}>
          <Text style={styles.attribution}>A service of AlmaCarmen</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fcf6ee' },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  page: { flexGrow: 1, maxHeight: 980 },
  brand: {
    flexGrow: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 12,
  },
  heading: {
    color: '#073620',
    textAlign: 'center',
    fontFamily: 'BodoniModa_600SemiBold',
    letterSpacing: -1.4,
  },
  description: {
    marginTop: 16,
    paddingHorizontal: 12,
    textAlign: 'center',
    color: '#395841',
    fontFamily: fonts.body,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.3,
  },
  compactDescription: { marginTop: 10, fontSize: 16, lineHeight: 20 },
  actions: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    paddingTop: 24,
    paddingHorizontal: 17,
    gap: 20,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 40,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  primary: { backgroundColor: '#05552e' },
  secondary: { backgroundColor: '#d1e2bf' },
  pressed: { opacity: 0.75 },
  label: {
    fontFamily: fonts.strong,
    fontSize: 20,
    color: '#063c26',
    flexShrink: 1,
    textAlign: 'center',
  },
  primaryLabel: { color: '#fff' },
  footer: { flexGrow: 1.6, justifyContent: 'center', paddingVertical: 14 },
  attribution: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 18,
    color: '#395841',
    textAlign: 'center',
  },
});

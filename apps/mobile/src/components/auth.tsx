import { Icon } from '@/components/icon';
import { fonts } from '@/lib/theme';
import logo from '@assets/images/almafarms.png';
import farm from '@assets/images/sign-in-farm.png';
import type { CodeSent } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const ink = '#063c26';
const paper = '#fcf6ee';

const titles = {
  'sign-in': 'Welcome back',
  'sign-up': 'Create your account',
  verify: 'Enter your code',
  forgot: 'Forgot password?',
  reset: 'Reset password',
  changed: 'Password changed',
};

export function useCompactAuthLayout(mode: keyof typeof titles = 'sign-in') {
  const { top, bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return height - top - bottom < (mode === 'sign-up' ? 920 : 760);
}

interface AuthScreenProps {
  mode: keyof typeof titles;
  onBack?: () => void;
  children: ReactNode;
}

export function AuthScreen({ mode, onBack, children }: AuthScreenProps) {
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = useCompactAuthLayout(mode);
  const isAccountForm = mode === 'sign-in' || mode === 'sign-up';
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    if (!isAccountForm) return;
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [isAccountForm]);
  const showNotice = isAccountForm && !keyboardOpen;
  const showBranding = showNotice || mode === 'verify';
  const keyboardForm = isAccountForm && keyboardOpen;
  const bottomSpace = showNotice && !compact ? Math.max(bottom + 14, 44) : bottom + 14;
  const pageWidth = Math.min(width, compact ? 390 : 440);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/welcome'));
  const backButton = (
    <Pressable
      accessibilityLabel="Back"
      accessibilityRole="button"
      onPress={onBack ?? goBack}
      style={({ pressed }) => [authStyles.back, pressed && authStyles.pressed]}
    >
      <Icon name="chevron" color={ink} size={28} stroke={1.8} />
    </Pressable>
  );
  return (
    <KeyboardAvoidingView
      style={authStyles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style="dark" />
      {!showBranding && (
        <View style={[authStyles.header, authStyles.appBar, { width: pageWidth, marginTop: top }]}>
          {backButton}
          <Text
            accessibilityRole="header"
            style={[
              authStyles.heading,
              authStyles.appBarTitle,
              { fontSize: Math.min(26, (pageWidth - 112) / 9) },
            ]}
          >
            {titles[mode]}
          </Text>
        </View>
      )}
      <ScrollView
        ref={scroll}
        onContentSizeChange={() => {
          if (isAccountForm) scroll.current?.scrollTo({ y: 0, animated: false });
        }}
        contentContainerStyle={[
          authStyles.scroll,
          {
            paddingTop: showBranding ? top : mode === 'sign-up' ? 6 : 20,
            paddingBottom: keyboardForm ? 0 : bottomSpace,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never"
      >
        <View style={[authStyles.page, { width: pageWidth }]}>
          {showBranding && (
            <>
              <View style={[authStyles.header, { height: compact ? 68 : 80 }]}>
                {backButton}
                <Image
                  source={logo}
                  accessibilityLabel="Almafarms"
                  resizeMode="contain"
                  style={[authStyles.logo, compact && { width: 162 }]}
                />
              </View>
              <Image
                source={farm}
                accessible={false}
                resizeMode="contain"
                style={{ width: '100%', height: (pageWidth * 394) / 852 }}
              />
              <Text
                accessibilityRole="header"
                style={[
                  authStyles.heading,
                  {
                    marginTop: 6,
                    fontSize:
                      mode === 'sign-up' ? pageWidth * 0.094 : Math.min(pageWidth * 0.115, 46),
                    marginBottom: compact ? 14 : mode === 'sign-up' ? 16 : 25,
                  },
                ]}
              >
                {titles[mode]}
              </Text>
            </>
          )}
          <View style={authStyles.form}>
            {children}
            {showNotice && (
              <Text style={[authStyles.notice, mode === 'sign-up' && compact && { paddingTop: 6 }]}>
                By continuing, you agree to Almafarms{'\n'}
                <Text style={authStyles.policy}>Terms of service</Text> and{' '}
                <Text style={authStyles.policy}>Privacy Policy</Text>.
              </Text>
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

interface AuthSubmitProps {
  label: string;
  busy?: boolean;
  onPress: () => void;
}

export function AuthSubmit({ label, busy = false, onPress }: AuthSubmitProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [authStyles.submit, (pressed || busy) && authStyles.pressed]}
    >
      {busy ? (
        <ActivityIndicator color="white" />
      ) : (
        <Text style={authStyles.submitText}>{label}</Text>
      )}
    </Pressable>
  );
}

export function AuthPrompt({ destination }: { destination: 'sign-in' | 'sign-up' }) {
  const toSignIn = destination === 'sign-in';
  const router = useRouter();
  const compact = useCompactAuthLayout(toSignIn ? 'sign-up' : 'sign-in');
  return (
    <View style={[authStyles.signup, compact && { marginTop: 4 }]}>
      <Text style={authStyles.prompt}>
        {toSignIn ? 'Already have an account? ' : 'Don’t have an account? '}
      </Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => (toSignIn ? router.push('/sign-in') : router.dismissTo('/sign-up'))}
        style={({ pressed }) => [authStyles.signupLink, pressed && authStyles.pressed]}
      >
        <Text style={[authStyles.link, { fontFamily: fonts.display }]}>
          {toSignIn ? 'Sign in' : 'Sign up'}
        </Text>
      </Pressable>
    </View>
  );
}

export function AuthCodeNote({ sent, children }: { sent: CodeSent; children: ReactNode }) {
  return (
    <>
      <Text style={authStyles.description} accessibilityLiveRegion="polite">
        {sent.devCode ? 'Use the test code below. No SMS was sent.' : children} It expires in{' '}
        {Math.floor(sent.expiresInSeconds / 60)} minutes.
      </Text>
      {sent.devCode && (
        <Text selectable style={authStyles.testCode} accessibilityLiveRegion="polite">
          Test code: {sent.devCode}
        </Text>
      )}
    </>
  );
}

export function AuthAction({ label, onPress, busy = false }: AuthSubmitProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [authStyles.action, (pressed || busy) && authStyles.pressed]}
    >
      <Text style={authStyles.link}>{label}</Text>
    </Pressable>
  );
}

export const authStyles = StyleSheet.create({
  verification: { gap: 18, marginBottom: 12 },
  description: {
    alignSelf: 'center',
    maxWidth: 330,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    color: '#395841',
    textAlign: 'center',
  },
  testCode: {
    fontFamily: fonts.strong,
    fontSize: 16,
    color: '#063c26',
    textAlign: 'center',
    backgroundColor: '#e3ecd6',
    padding: 12,
    borderRadius: 12,
  },
  action: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },

  screen: { flex: 1, backgroundColor: paper },
  scroll: { flexGrow: 1, alignItems: 'center' },
  page: { flexGrow: 1 },
  header: { alignItems: 'center', justifyContent: 'center' },
  appBar: { alignSelf: 'center', minHeight: 56, paddingHorizontal: 56 },
  appBarTitle: { letterSpacing: -0.6 },
  back: {
    position: 'absolute',
    left: 6,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '180deg' }],
  },
  logo: { width: 210, height: 54, maxWidth: '60%' },
  heading: {
    fontFamily: 'BodoniModa_600SemiBold',
    textAlign: 'center',
    letterSpacing: -1.4,
    color: ink,
  },
  form: { flexGrow: 1, paddingHorizontal: 20 },
  link: { fontFamily: fonts.medium, fontSize: 16, color: ink, textDecorationLine: 'underline' },
  pressed: { opacity: 0.65 },
  error: { fontFamily: fonts.medium, fontSize: 15, color: '#a22820', paddingVertical: 6 },
  submit: {
    minHeight: 54,
    marginHorizontal: -4,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#05582f',
  },
  submitText: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: fonts.strong,
    fontSize: 19,
    color: '#fff',
  },
  signup: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 12,
  },
  prompt: { fontFamily: fonts.body, fontSize: 16, color: ink },
  notice: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#425e4c',
    textAlign: 'center',
    marginTop: 'auto',
    paddingTop: 12,
  },
  policy: { fontFamily: fonts.strong, color: ink },
  signupLink: { minHeight: 44, justifyContent: 'center' },
});

import { fonts } from '@/lib/theme';
import { useTheme } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export function PlaceholderScreen({ message }: { message: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <Text style={[styles.message, { color: colors.text }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  message: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, textAlign: 'center' },
});

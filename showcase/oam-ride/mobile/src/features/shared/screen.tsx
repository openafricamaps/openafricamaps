import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '@/design/button';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { space } from '@/design/tokens';

export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Un écran sans carte : retour, titre, contenu, et l'action en bas sous le pouce. */
export function Screen({
  title,
  children,
  footer,
  scroll = true,
  aside,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Faux pour une longue liste, qui défile elle-même. */
  scroll?: boolean;
  aside?: ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.fill, { backgroundColor: colors.canvas, paddingTop: insets.top }]}
    >
      <View style={styles.header}>
        <IconButton icon="back" label="Retour" onPress={goBack} />
        <Text as="title" style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {aside}
      </View>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, !footer && { paddingBottom: insets.bottom + space.xl }]}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={styles.fill}>{children}</View>
      )}
      {footer && (
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.canvas, borderColor: colors.line, paddingBottom: insets.bottom + space.lg },
          ]}
        >
          {footer}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  title: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xl, gap: space.lg },
  footer: { padding: space.lg, borderTopWidth: 1, gap: space.sm },
});

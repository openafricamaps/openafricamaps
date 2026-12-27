import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, Platform, Pressable, StyleSheet, View, type HostInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/design/text';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';

/** Une question posée par-dessus la carte, en bas, à portée du pouce. */
export function Ask({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const { colors, still } = useTheme();
  const insets = useSafeAreaInsets();
  const heading = useRef<HostInstance>(null);

  useEffect(() => {
    if (!open || Platform.OS === 'web') return;
    const node = findNodeHandle(heading.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, [open]);

  return (
    <Modal
      visible={open}
      transparent
      statusBarTranslucent
      animationType={still ? 'none' : 'slide'}
      onRequestClose={onClose}
    >
      <Pressable accessibilityLabel="Fermer" accessibilityRole="button" onPress={onClose} style={styles.away} />
      <View
        accessibilityViewIsModal
        style={[
          styles.box,
          {
            backgroundColor: colors.surface,
            borderColor: colors.board,
            paddingBottom: insets.bottom + space.xl,
          },
        ]}
      >
        <View ref={heading} accessible accessibilityRole="header" accessibilityLabel={title}>
          <Text as="title">{title}</Text>
        </View>
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  away: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8, 9, 12, 0.55)' },
  box: {
    marginTop: 'auto',
    borderTopWidth: 3,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: space.xl,
    gap: space.md,
  },
});

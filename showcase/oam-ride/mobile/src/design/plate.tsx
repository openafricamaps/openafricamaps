import { StyleSheet, View } from 'react-native';
import { Text } from './text';
import { useColors } from './theme';

/** La plaque : ce que le client cherche des yeux dans la rue. */
export function Plate({ number }: { number: string }) {
  const colors = useColors();
  return (
    <View
      accessible
      accessibilityLabel={`Plaque ${number.split('').join(' ')}`}
      style={[styles.plate, { borderColor: colors.text, backgroundColor: colors.surface }]}
    >
      <Text as="sign">{number}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  plate: {
    alignSelf: 'flex-start',
    borderWidth: 2,
    borderRadius: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
});

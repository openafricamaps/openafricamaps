import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/design/button';
import { Checker } from '@/design/checker';
import { TaxiRoof } from '@/design/roof';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { space } from '@/design/tokens';

export function Welcome() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ backgroundColor: colors.board }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg }]}
    >
      <StatusBar style="light" />
      <TaxiRoof />
      <Checker onBoard />
      <View style={styles.words}>
        <Text as="hero" tone="onBoard">
          {'Il vient\noù vous êtes'}
        </Text>
        <Text tone="boardMuted">
          Moto ou taxi, partout à Bamako. Le prix est dit avant de partir, et se paie en espèces à l’arrivée.
        </Text>
      </View>
      <View style={styles.actions}>
        <Button label="Créer mon compte" onPress={() => router.push('/inscription')} testID="inscription" />
        <Button kind="board" label="J’ai déjà un compte" onPress={() => router.push('/connexion')} testID="connexion" />
        <Button
          kind="board"
          label="Conduire avec OAM-Ride"
          onPress={() => router.push('/inscription-chauffeur')}
          testID="devenir-chauffeur"
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  words: { padding: space.xl, gap: space.md },
  actions: { marginTop: 'auto', paddingHorizontal: space.xl, gap: space.md, maxWidth: 520, width: '100%', alignSelf: 'center' },
});

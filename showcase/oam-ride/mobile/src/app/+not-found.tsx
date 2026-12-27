import { router } from 'expo-router';
import { Button } from '@/design/button';
import { Empty } from '@/design/feedback';
import { Screen } from '@/features/shared/screen';

export default function NotFound() {
  return (
    <Screen title="Page introuvable">
      <Empty title="Cette rue n’existe pas">Le lien est ancien, ou réservé à un autre compte.</Empty>
      <Button label="Revenir à la carte" onPress={() => router.replace('/')} />
    </Screen>
  );
}

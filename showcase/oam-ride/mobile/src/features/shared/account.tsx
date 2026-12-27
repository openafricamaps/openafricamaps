import type { Me, Session } from '@contract';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Button, Row } from '@/design/button';
import { Notice } from '@/design/feedback';
import { Field } from '@/design/field';
import { Icon, type IconName } from '@/design/icon';
import { Text } from '@/design/text';
import { useTheme, type ThemeChoice } from '@/design/theme';
import { radius, space, touch } from '@/design/tokens';
import { ApiError, messageOf } from '@/lib/api';
import { phone } from '@/lib/format';
import { useActiveRide } from '@/lib/queries';
import { useTrack } from '@/lib/track';
import { api, useSession, useUser } from '@/state/session';
import { Ask } from './confirm';
import { Screen } from './screen';

const LIGHTS: { choice: ThemeChoice; label: string; icon: IconName }[] = [
  { choice: 'auto', label: 'Auto', icon: 'clock' },
  { choice: 'day', label: 'Jour', icon: 'day' },
  { choice: 'night', label: 'Nuit', icon: 'night' },
];

export function AccountScreen() {
  const user = useUser();
  const { colors, choice, choose } = useTheme();
  const [editing, setEditing] = useState<'name' | 'password' | null>(null);
  if (!user) return null;
  return (
    <Screen title="Mon compte">
      <View style={styles.who}>
        <Text as="heading">{user.name}</Text>
        <Text tone="muted">{`${phone(user.phone)} · ${user.role === 'driver' ? 'Chauffeur' : 'Client'}`}</Text>
      </View>

      <View>
        <Row icon="edit" title="Changer mon nom" onPress={() => setEditing('name')} />
        <Row icon="lock" title="Changer mon mot de passe" onPress={() => setEditing('password')} />
        <Row icon="history" title="Mes courses" onPress={() => router.push('/courses')} />
        {user.role === 'driver' && (
          <Row icon="vehicle" title="Mon véhicule" onPress={() => router.push('/vehicule')} />
        )}
        <Row
          icon="download"
          title="Carte hors connexion"
          detail={
            Platform.OS === 'web'
              ? 'Sur un téléphone seulement'
              : 'Bamako dans le téléphone, pour rouler sans réseau'
          }
          onPress={() => router.push('/hors-connexion')}
        />
      </View>

      <View style={styles.block}>
        <Text as="label">Éclairage</Text>
        <View style={styles.lights} accessibilityRole="radiogroup">
          {LIGHTS.map((light) => {
            const chosen = light.choice === choice;
            return (
              <Pressable
                key={light.choice}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen }}
                accessibilityLabel={`Éclairage ${light.label}`}
                onPress={() => choose(light.choice)}
                testID={`theme-${light.choice}`}
                style={[
                  styles.light,
                  {
                    backgroundColor: chosen ? colors.board : colors.surface,
                    borderColor: chosen ? colors.taxi : colors.outline,
                  },
                ]}
              >
                <Icon name={light.icon} size={20} color={chosen ? colors.taxi : colors.text} />
                <Text as="label" tone={chosen ? 'onBoard' : 'text'}>
                  {light.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <SignOut />
      <Text as="small" tone="muted" center>
        OAM-Ride 1.0.0, avec les cartes d’OpenAfricaMaps
      </Text>

      <Rename open={editing === 'name'} user={user} onClose={() => setEditing(null)} />
      <Password open={editing === 'password'} onClose={() => setEditing(null)} />
    </Screen>
  );
}

function SignOut() {
  const { close } = useSession();
  const [asking, setAsking] = useState(false);
  const waiting = useTrack((track) => track.waiting);
  const running = !!useActiveRide().data;
  return (
    <>
      <Button kind="plain" icon="signOut" label="Me déconnecter" onPress={() => setAsking(true)} testID="deconnexion" />
      <Ask open={asking} title="Vous déconnecter ?" onClose={() => setAsking(false)}>
        <Text tone="muted">
          {running
            ? 'Vous avez une course en cours. Elle continue, mais vous ne la verrez plus ici.'
            : waiting > 0
              ? 'Des positions attendent encore le réseau. Elles partiront à votre prochaine connexion.'
              : 'Il faudra votre numéro et votre mot de passe pour revenir.'}
        </Text>
        <Button kind="danger" label="Me déconnecter" onPress={() => void close()} testID="deconnexion-oui" />
        <Button label="Rester" onPress={() => setAsking(false)} />
      </Ask>
    </>
  );
}

function Rename({ open, user, onClose }: { open: boolean; user: Me; onClose: () => void }) {
  const [name, setName] = useState(user.name);
  const { rename } = useSession();
  const save = useMutation({
    mutationFn: () => api.patch<Me>('/me', { name }),
    onSuccess: async (next) => {
      await rename(next);
      onClose();
    },
  });
  return (
    <Ask open={open} title="Votre nom" onClose={onClose}>
      <Field
        label="Nom complet"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        error={save.isError ? messageOf(save.error) : null}
      />
      <Button label="Enregistrer" busy={save.isPending} onPress={() => save.mutate()} />
    </Ask>
  );
}

function Password({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const save = useMutation({
    mutationFn: () => api.post<Session>('/me/password', { current, next }),
    onSuccess: async (session) => {
      // Les anciens jetons ne valent plus rien, le nôtre compris.
      await useSession.getState().open(session);
      setCurrent('');
      setNext('');
    },
  });
  const field = save.error instanceof ApiError ? save.error.field : undefined;
  return (
    <Ask open={open} title="Mot de passe" onClose={onClose}>
      {save.isSuccess ? (
        <>
          <Notice icon="done">Votre mot de passe est changé. Vos autres appareils sont déconnectés.</Notice>
          <Button
            label="Fermer"
            onPress={() => {
              save.reset();
              onClose();
            }}
          />
        </>
      ) : (
        <>
          <Field
            label="Mot de passe actuel"
            value={current}
            onChangeText={setCurrent}
            secureTextEntry
            autoComplete="current-password"
            error={save.isError && field !== 'next' ? messageOf(save.error) : null}
          />
          <Field
            label="Nouveau mot de passe"
            hint="8 caractères au moins"
            value={next}
            onChangeText={setNext}
            secureTextEntry
            autoComplete="new-password"
            error={field === 'next' ? messageOf(save.error) : null}
          />
          <Button label="Changer" busy={save.isPending} disabled={!current || !next} onPress={() => save.mutate()} />
        </>
      )}
    </Ask>
  );
}

const styles = StyleSheet.create({
  who: { gap: 2 },
  block: { gap: space.sm },
  lights: { flexDirection: 'row', gap: space.sm },
  light: {
    flex: 1,
    minHeight: touch.min + 8,
    borderWidth: 1.5,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: space.sm,
  },
});

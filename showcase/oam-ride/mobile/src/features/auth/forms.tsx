import type { Session, Vehicle, VehicleKind } from '@contract';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type TextInputInstance } from 'react-native';
import { Button } from '@/design/button';
import { Checker } from '@/design/checker';
import { Notice } from '@/design/feedback';
import { Field } from '@/design/field';
import { Text } from '@/design/text';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { VehicleArt } from '@/design/vehicle';
import { ApiError, call, messageOf } from '@/lib/api';
import { KIND } from '@/lib/format';
import { useSession } from '@/state/session';
import { Screen } from '../shared/screen';

/** Ouvre la session ; l'écran d'accueil change de lui-même. */
function useSignIn<T>(path: string, body: () => T) {
  const { open } = useSession();
  return useMutation({
    mutationFn: () => call<Session>('POST', path, { body: body() }),
    onSuccess: async (session) => {
      await open(session);
      router.dismissTo('/');
    },
  });
}

/** Le refus du serveur, sous le champ qu'il vise ; sinon en haut du bouton. */
function errorsOf(error: unknown) {
  const field = error instanceof ApiError ? error.field : undefined;
  return {
    under: (name: string) => (error && field === name ? messageOf(error) : null),
    general: error && !field ? messageOf(error) : null,
  };
}

export function LoginScreen() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const next = useRef<TextInputInstance>(null);
  const login = useSignIn('/auth/login', () => ({ phone, password }));
  const errors = errorsOf(login.error);
  return (
    <Screen
      title="Bon retour"
      footer={
        <>
          {errors.general && <Notice tone="danger">{errors.general}</Notice>}
          <Button
            label="Me connecter"
            busy={login.isPending}
            disabled={!phone || !password}
            onPress={() => login.mutate()}
            testID="valider"
          />
          <Button kind="plain" label="Créer un compte" onPress={() => router.replace('/inscription')} />
        </>
      }
    >
      <PhoneField value={phone} onChange={setPhone} error={errors.under('phone')} onNext={() => next.current?.focus()} />
      <Field
        ref={next}
        label="Mot de passe"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => phone && password && login.mutate()}
        error={errors.under('password')}
        testID="mot-de-passe"
      />
      <Text as="small" tone="muted">
        Gardez bien ce mot de passe : cette version n’envoie pas de SMS et ne sait pas le remplacer.
      </Text>
    </Screen>
  );
}

export function RegisterScreen() {
  const person = usePerson();
  const register = useSignIn('/auth/register', () => person.values);
  const errors = errorsOf(register.error);
  return (
    <Screen
      title="Créer mon compte"
      footer={
        <>
          {errors.general && <Notice tone="danger">{errors.general}</Notice>}
          <Button
            label="Créer mon compte"
            busy={register.isPending}
            disabled={!person.ready}
            onPress={() => register.mutate()}
            testID="valider"
          />
        </>
      }
    >
      <PersonFields person={person} under={errors.under} onSubmit={() => person.ready && register.mutate()} />
      <Text as="small" tone="muted">
        Votre numéro sert à vous connecter. Le chauffeur ne le voit que pendant votre course.
      </Text>
    </Screen>
  );
}

export function RegisterDriverScreen() {
  const [step, setStep] = useState<1 | 2>(1);
  const [vehicle, setVehicle] = useState<Vehicle>({ kind: 'moto', model: '', color: '', plate: '' });
  const [licence, setLicence] = useState('');
  const person = usePerson();
  const register = useSignIn('/auth/register-driver', () => ({ ...person.values, licence, vehicle }));
  const errors = errorsOf(register.error);
  const field = register.error instanceof ApiError ? register.error.field : undefined;
  const onVehicle = field === 'licence' || field?.startsWith('vehicle') || false;
  const known = vehicle.model && vehicle.color && vehicle.plate && licence;

  return (
    <Screen
      title={step === 1 ? 'Votre véhicule' : 'Et vous'}
      footer={
        step === 1 ? (
          <Button label="Continuer" disabled={!known} onPress={() => setStep(2)} testID="continuer" />
        ) : (
          <>
            {errors.general && <Notice tone="danger">{errors.general}</Notice>}
            {onVehicle && (
              <Notice tone="danger" action={{ label: 'Corriger le véhicule', onPress: () => setStep(1) }}>
                {messageOf(register.error)}
              </Notice>
            )}
            <Button
              label="Envoyer mon dossier"
              busy={register.isPending}
              disabled={!person.ready}
              onPress={() => register.mutate()}
              testID="valider"
            />
            <Button kind="plain" label="Revenir au véhicule" onPress={() => setStep(1)} />
          </>
        )
      }
    >
      <Checker progress={step / 2} label={`Étape ${step} sur 2`} />
      {step === 1 ? (
        <>
          <VehicleFields value={vehicle} onChange={setVehicle} under={errors.under} />
          <Field
            label="Numéro de permis"
            value={licence}
            onChangeText={setLicence}
            autoCapitalize="characters"
            error={errors.under('licence')}
            testID="permis"
          />
        </>
      ) : (
        <>
          <PersonFields person={person} under={errors.under} onSubmit={() => person.ready && register.mutate()} />
          <Text as="small" tone="muted">
            Le central vérifie votre dossier avant votre première course. Le client voit votre nom, votre
            véhicule et votre note.
          </Text>
        </>
      )}
    </Screen>
  );
}

// ── Champs partagés ─────────────────────────────────────────────────────────

function usePerson() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  return {
    values: { name, phone, password },
    set: { name: setName, phone: setPhone, password: setPassword },
    ready: name.trim().length > 1 && phone.length > 7 && password.length > 7,
  };
}

function PersonFields({
  person,
  under,
  onSubmit,
}: {
  person: ReturnType<typeof usePerson>;
  under: (name: string) => string | null;
  onSubmit: () => void;
}) {
  const phone = useRef<TextInputInstance>(null);
  const password = useRef<TextInputInstance>(null);
  const { values, set } = person;
  return (
    <>
      <Field
        label="Nom complet"
        value={values.name}
        onChangeText={set.name}
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => phone.current?.focus()}
        error={under('name')}
        testID="nom"
      />
      <PhoneField
        ref={phone}
        value={values.phone}
        onChange={set.phone}
        error={under('phone')}
        onNext={() => password.current?.focus()}
      />
      <Field
        ref={password}
        label="Mot de passe"
        hint="8 caractères au moins"
        value={values.password}
        onChangeText={set.password}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={onSubmit}
        error={under('password')}
        testID="mot-de-passe"
      />
    </>
  );
}

function PhoneField({
  value,
  onChange,
  error,
  onNext,
  ref,
}: {
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  onNext: () => void;
  ref?: React.Ref<TextInputInstance>;
}) {
  return (
    <Field
      ref={ref}
      label="Numéro de téléphone"
      placeholder="76 12 34 56"
      hint="Un numéro malien s’écrit sans +223"
      value={value}
      onChangeText={onChange}
      keyboardType="phone-pad"
      autoComplete="tel"
      textContentType="telephoneNumber"
      returnKeyType="next"
      onSubmitEditing={onNext}
      error={error}
      testID="telephone"
    />
  );
}

export function VehicleFields({
  value,
  onChange,
  under,
}: {
  value: Vehicle;
  onChange: (value: Vehicle) => void;
  under: (name: string) => string | null;
}) {
  const set = (part: Partial<Vehicle>) => onChange({ ...value, ...part });
  return (
    <>
      <KindPicker value={value.kind} onChange={(kind) => set({ kind })} />
      <Field
        label="Marque et modèle"
        placeholder={value.kind === 'moto' ? 'Sanili 125' : 'Toyota Corolla'}
        value={value.model}
        onChangeText={(model) => set({ model })}
        error={under('vehicle.model') ?? under('model')}
        testID="modele"
      />
      <Field
        label="Couleur"
        placeholder={value.kind === 'moto' ? 'Rouge' : 'Jaune'}
        value={value.color}
        onChangeText={(color) => set({ color })}
        error={under('vehicle.color') ?? under('color')}
        testID="couleur"
      />
      <Field
        label="Plaque"
        placeholder="BA 1234 MD"
        hint="Le client la cherche des yeux : écrivez-la comme sur le véhicule"
        value={value.plate}
        onChangeText={(plate) => set({ plate })}
        autoCapitalize="characters"
        autoCorrect={false}
        error={under('vehicle.plate') ?? under('plate')}
        testID="plaque"
      />
    </>
  );
}

function KindPicker({ value, onChange }: { value: VehicleKind; onChange: (kind: VehicleKind) => void }) {
  const colors = useColors();
  return (
    <View style={styles.kinds} accessibilityRole="radiogroup" accessibilityLabel="Type de véhicule">
      {(['moto', 'car'] as const).map((kind) => {
        const chosen = kind === value;
        return (
          <Pressable
            key={kind}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            accessibilityLabel={KIND[kind]}
            onPress={() => onChange(kind)}
            testID={`type-${kind}`}
            style={[
              styles.kind,
              {
                borderColor: chosen ? colors.text : colors.line,
                backgroundColor: chosen ? colors.surface : 'transparent',
              },
            ]}
          >
            <VehicleArt kind={kind} width={100} />
            <Text as="strong">{KIND[kind]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  kinds: { flexDirection: 'row', gap: space.md },
  kind: {
    flex: 1,
    alignItems: 'center',
    gap: space.xs,
    borderWidth: 2,
    borderRadius: radius.card,
    paddingVertical: space.md,
  },
});

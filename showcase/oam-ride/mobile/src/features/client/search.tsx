import { useOamSuggestions, type OamSuggestion } from '@openafricamaps/react-native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Row } from '@/design/button';
import { Empty, Notice, SkeletonRows } from '@/design/feedback';
import { Field } from '@/design/field';
import { Text } from '@/design/text';
import { space } from '@/design/tokens';
import { BAMAKO } from '@/lib/config';
import { distance } from '@/lib/format';
import { metersBetween } from '@/lib/geo';
import { useHere } from '@/lib/location';
import { oam } from '@/lib/oam';
import { useOffline } from '@/lib/offline';
import { useTrip, type EndName } from '@/state/trip';
import { goBack, Screen } from '../shared/screen';

/**
 * L'autocomplétion cherche dans tout le pays, et « aéroport » donne Kidal avant
 * Bamako. Nos chauffeurs n'y vont pas : au-delà, on ne montre pas.
 */
const REACH_METERS = 35_000;
const MIN_CHARS = 3;

export function SearchScreen({ end }: { end: EndName }) {
  const { set, place } = useTrip();
  const here = useHere();
  const [text, setText] = useState('');
  /** Le texte dont la recherche a échoué. */
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const area = useOffline((offline) => offline.area);
  const near = here.fix ?? BAMAKO;
  const typed = text.trim();

  const found = useOamSuggestions(oam, text, {
    near,
    lang: 'fr',
    limit: 20,
    minChars: MIN_CHARS,
    // Sans réseau, la ville enregistrée dans le téléphone répond.
    fallback: area ? (asked) => area.suggest(asked) : undefined,
    onError: () => setFailedFor(typed),
  });
  const failed = failedFor === typed && found.length === 0;
  const { shown, waiting } = useAnswer(found, typed);
  const close = shown
    .map((suggestion) => ({ ...suggestion, meters: metersBetween(BAMAKO, suggestion.point) }))
    .filter(({ meters }) => meters <= REACH_METERS);

  const pick = ({ name, point }: OamSuggestion) => {
    set(end, { latitude: point.latitude, longitude: point.longitude, name });
    goBack();
  };
  const onMap = () => {
    place(end);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <Screen title={end === 'pickup' ? 'D’où partez-vous ?' : 'Où allez-vous ?'} scroll={false}>
      <View style={styles.field}>
        <Field
          label={end === 'pickup' ? 'Départ' : 'Destination'}
          placeholder="Quartier, marché, école, repère"
          value={text}
          onChangeText={setText}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          testID="recherche"
        />
      </View>
      <FlatList
        data={typed.length >= MIN_CHARS && !failed ? close : []}
        keyExtractor={({ id, point }, index) => id ?? `${point.latitude},${point.longitude},${index}`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Row
            icon="place"
            title={item.name}
            detail={[item.detail, here.fix ? `à ${distance(metersBetween(here.fix, item.point))}` : null]
              .filter(Boolean)
              .join(' · ')}
            onPress={() => pick(item)}
            testID="resultat"
          />
        )}
        ListEmptyComponent={
          failed ? (
            <Notice tone="danger">
              La recherche ne répond pas. Montrez le lieu sur la carte, ou réessayez dans un instant.
            </Notice>
          ) : typed.length < MIN_CHARS ? (
            <Text tone="muted">
              Écrivez au moins trois lettres. Un repère marche mieux qu’une adresse : « marché de Médine »,
              « pont Fahd ».
            </Text>
          ) : waiting ? (
            <SkeletonRows />
          ) : (
            <Empty title="Rien à ce nom">
              Essayez le quartier, ou le nom d’un lieu connu à côté. Vous pourrez poser le point exact ensuite.
            </Empty>
          )
        }
        ListFooterComponent={
          <View style={styles.other}>
            {here.fix && end === 'pickup' && (
              <Row
                icon="locate"
                title="Partir de ma position"
                detail={here.demo ? 'Position de démonstration' : null}
                onPress={() => {
                  useTrip.setState({
                    pickupChosen: false,
                    pickup: { latitude: near.latitude, longitude: near.longitude },
                  });
                  goBack();
                }}
              />
            )}
            <Row icon="map" title="Montrer sur la carte" detail="Quand le lieu n’a pas de nom" onPress={onMap} />
          </View>
        }
      />
    </Screen>
  );
}

/**
 * Le hook rend une liste vide pendant qu'il cherche comme quand il n'a rien
 * trouvé. Sans attendre un peu, « Rien à ce nom » clignote à chaque lettre.
 */
function useAnswer(found: OamSuggestion[], typed: string) {
  const [settled, setSettled] = useState('');
  useEffect(() => {
    if (typed.length < MIN_CHARS) return undefined;
    const timer = setTimeout(() => setSettled(typed), 1_600);
    return () => clearTimeout(timer);
  }, [typed]);
  return { shown: found, waiting: found.length === 0 && settled !== typed };
}

const styles = StyleSheet.create({
  field: { paddingHorizontal: space.lg, paddingBottom: space.md },
  list: { paddingHorizontal: space.lg, paddingBottom: space.xxl },
  other: { paddingTop: space.sm },
});

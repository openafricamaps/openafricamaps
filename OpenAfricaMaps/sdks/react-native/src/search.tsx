import {
  OamApiError,
  type CoordinateInput,
  type GeocodeResultItem,
  type LatLng,
  type OamClient,
} from '@openafricamaps/sdk';
import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { palette } from './colors';

/** What the user picks in an `OamSearchField`. */
export interface OamSuggestion {
  id: string | null;
  name: string;
  /** Tells apart places of the same name: "Hamdallaye, Bamako". */
  detail: string | null;
  point: LatLng;
}

export interface OamSuggestionsOptions {
  /** Closer results first. */
  near?: CoordinateInput | null;
  country?: string;
  lang?: string;
  /** Also search outside the default country. */
  worldwide?: boolean;
  /** Default 6. */
  limit?: number;
  /** Default 3, the least the API answers to. */
  minChars?: number;
  /** Default 250. */
  debounceMs?: number;
  /** Answers when the API cannot be reached: `area.suggest`. */
  fallback?: (
    text: string,
    near?: CoordinateInput | null,
  ) => OamSuggestion[] | Promise<OamSuggestion[]>;
  /** Called when a search fails and `fallback` does not replace it. */
  onError?: (error: unknown) => void;
}

const NONE: OamSuggestion[] = [];

/**
 * Suggestions for what the user is typing, to build your own search field.
 * Late answers are ignored.
 */
export function useOamSuggestions(
  client: OamClient,
  text: string,
  options: OamSuggestionsOptions = {},
): OamSuggestion[] {
  const [found, setFound] = useState(NONE);
  // Read when a search starts: a new position alone must not start one.
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const query = text.trim();
  const wanted = query.length >= (options.minChars ?? 3);
  const { debounceMs = 250 } = options;

  useEffect(() => {
    if (!wanted) return undefined;
    let current = true;
    const timer = setTimeout(() => {
      findSuggestions(client, query, latest.current).then(
        (suggestions) => {
          if (current) setFound(suggestions);
        },
        (error: unknown) => {
          if (!current) return;
          setFound(NONE);
          latest.current.onError?.(error);
        },
      );
    }, debounceMs);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [client, query, wanted, debounceMs]);

  return wanted ? found : NONE;
}

async function findSuggestions(
  client: OamClient,
  text: string,
  options: OamSuggestionsOptions,
): Promise<OamSuggestion[]> {
  try {
    const { data } = await client.autocomplete({
      q: text,
      country: options.country,
      lang: options.lang,
      at: options.near ?? undefined,
      limit: options.limit ?? 6,
      worldwide: options.worldwide,
    });
    return data.flatMap((item) =>
      // An area without a known centre cannot be shown on a map.
      item.location
        ? [
            {
              id: item.id,
              name: item.name,
              detail: detailOf(item),
              point: item.location,
            },
          ]
        : [],
    );
  } catch (error) {
    // An answer from the API, even a refusal, means there is a network.
    if (error instanceof OamApiError || !options.fallback) throw error;
    return options.fallback(text, options.near);
  }
}

/** "Rue 14, Hamdallaye, Bamako" without its first name. */
function detailOf(item: GeocodeResultItem): string | null {
  const label = item.displayName;
  if (!label?.startsWith(item.name)) return label ?? null;
  return label.slice(item.name.length).replace(/^[,\s]+/, '') || null;
}

export interface OamSearchFieldProps extends OamSuggestionsOptions {
  client: OamClient;
  onSelect: (suggestion: OamSuggestion) => void;
  placeholder?: string;
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  listStyle?: StyleProp<ViewStyle>;
  /** Anything else for the `TextInput`. */
  inputProps?: Omit<TextInputProps, 'value' | 'defaultValue' | 'style'>;
}

/**
 * A text field that suggests addresses and places while the user types.
 *
 * The suggestions push down what follows. Over a map, give the field an
 * absolute position.
 */
export function OamSearchField({
  client,
  onSelect,
  placeholder,
  dark = false,
  style,
  inputStyle,
  listStyle,
  inputProps,
  ...options
}: OamSearchFieldProps) {
  const [text, setText] = useState('');
  // Emptied by a choice, which must not be searched in turn.
  const [query, setQuery] = useState('');
  const suggestions = useOamSuggestions(client, query, options);
  const { ink, muted, surface, line } = palette(dark);
  const box = { backgroundColor: surface, borderColor: line };

  return (
    <View style={style}>
      <TextInput
        accessibilityRole="search"
        autoCorrect={false}
        placeholder={placeholder}
        placeholderTextColor={muted}
        returnKeyType="search"
        {...inputProps}
        onChangeText={(value) => {
          setText(value);
          setQuery(value);
          inputProps?.onChangeText?.(value);
        }}
        style={[styles.input, box, { color: ink }, inputStyle]}
        value={text}
      />
      {suggestions.length > 0 && (
        <ScrollView
          // Without it, the first press only closes the keyboard.
          keyboardShouldPersistTaps="handled"
          style={[styles.list, box, listStyle]}
        >
          {suggestions.map((suggestion, index) => (
            <Pressable
              accessibilityRole="button"
              key={`${suggestion.id ?? suggestion.name}-${index}`}
              onPress={() => {
                setText(
                  suggestion.detail
                    ? `${suggestion.name}, ${suggestion.detail}`
                    : suggestion.name,
                );
                setQuery('');
                onSelect(suggestion);
              }}
              style={[styles.row, index > 0 && [styles.next, box]]}
            >
              <Text style={[styles.name, { color: ink }]}>
                {suggestion.name}
              </Text>
              {suggestion.detail !== null && (
                <Text
                  numberOfLines={1}
                  style={[styles.detail, { color: muted }]}
                >
                  {suggestion.detail}
                </Text>
              )}
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    borderRadius: 12,
    borderWidth: 1,
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  list: {
    borderRadius: 12,
    borderWidth: 1,
    flexGrow: 0,
    marginTop: 4,
    maxHeight: 320,
  },
  row: { minHeight: 48, justifyContent: 'center', padding: 10 },
  next: { borderTopWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 15 },
  detail: { fontSize: 13, marginTop: 2 },
});

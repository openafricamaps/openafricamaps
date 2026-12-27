import { useId, useState, type Ref } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import { Icon } from './icon';
import { Text } from './text';
import { useColors } from './theme';
import { fonts, radius, space, touch } from './tokens';

export interface FieldProps extends TextInputProps {
  label: string;
  error?: string | null;
  hint?: string;
  ref?: Ref<TextInputInstance>;
}

/** Un champ, son nom toujours visible, et son erreur juste dessous. */
export function Field({ label, error, hint, secureTextEntry, style, ref, ...props }: FieldProps) {
  const colors = useColors();
  const id = useId();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);

  return (
    <View style={styles.field}>
      <Text as="label" nativeID={id}>
        {label}
      </Text>
      <View
        style={[
          styles.box,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.danger : focused ? colors.text : colors.outline,
          },
        ]}
      >
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityLabelledBy={id}
          aria-invalid={error ? true : undefined}
          placeholderTextColor={colors.muted}
          maxFontSizeMultiplier={1.8}
          {...props}
          secureTextEntry={secureTextEntry && !shown}
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
          style={[styles.input, { color: colors.text }, style]}
        />
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? 'Cacher le mot de passe' : 'Montrer le mot de passe'}
            onPress={() => setShown((before) => !before)}
            style={styles.eye}
          >
            <Icon name={shown ? 'hide' : 'show'} size={22} color={colors.muted} />
          </Pressable>
        )}
      </View>
      {error ? (
        <Text as="small" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text as="small" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: radius.control,
    minHeight: touch.min + 4,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.text,
    fontSize: 17,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    // Sur le web, le contour du navigateur double le nôtre.
    outlineStyle: 'none' as never,
  },
  eye: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
});

import type { Ref } from 'react';
import { Text as NativeText, type HostInstance, type TextProps } from 'react-native';
import { useColors } from './theme';
import { type, type Palette, type TypeName } from './tokens';

export interface Props extends TextProps {
  as?: TypeName;
  tone?: keyof Palette;
  center?: boolean;
  ref?: Ref<HostInstance>;
}

/** Tout le texte de l'application. Il suit la taille choisie sur le téléphone. */
export function Text({ as = 'body', tone = 'text', center, style, ...props }: Props) {
  const colors = useColors();
  const digits = as === 'meter' || as === 'digits';
  return (
    <NativeText
      // Au-delà, un grand titre ne tient plus sur un petit écran ; il est déjà grand.
      maxFontSizeMultiplier={as === 'hero' || as === 'meter' ? 1.3 : 2}
      accessibilityRole={as === 'title' || as === 'hero' || as === 'heading' ? 'header' : undefined}
      {...props}
      style={[
        type[as],
        { color: colors[tone] },
        digits && { fontVariant: ['tabular-nums'] },
        center && { textAlign: 'center' },
        style,
      ]}
    />
  );
}

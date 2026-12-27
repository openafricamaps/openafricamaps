import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { day, night, type Palette } from './tokens';

export type ThemeChoice = 'auto' | 'day' | 'night';

interface Theme {
  colors: Palette;
  dark: boolean;
  choice: ThemeChoice;
  choose: (choice: ThemeChoice) => void;
  /** Réglage du téléphone : les mouvements deviennent des changements immédiats. */
  still: boolean;
}

const KEY = 'theme';
const ThemeContext = createContext<Theme>({
  colors: day,
  dark: false,
  choice: 'auto',
  choose: () => undefined,
  still: true,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoice] = useState<ThemeChoice>('auto');
  const still = useReducedMotion();

  useEffect(() => {
    AsyncStorage.getItem(KEY).then(
      (saved) => {
        if (saved === 'day' || saved === 'night') setChoice(saved);
      },
      () => undefined,
    );
  }, []);

  const dark = choice === 'auto' ? system === 'dark' : choice === 'night';
  const theme = useMemo<Theme>(
    () => ({
      colors: dark ? night : day,
      dark,
      choice,
      still,
      choose: (next) => {
        setChoice(next);
        void AsyncStorage.setItem(KEY, next);
      },
    }),
    [dark, choice, still],
  );
  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

export const useTheme = () => use(ThemeContext);
export const useColors = () => use(ThemeContext).colors;

function useReducedMotion(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (mounted) setStill(value);
    });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => {
      mounted = false;
      listener.remove();
    };
  }, []);
  return still;
}

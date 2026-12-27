import { QueryClientProvider } from '@tanstack/react-query';
import { Barlow_500Medium } from '@expo-google-fonts/barlow/500Medium';
import { Barlow_600SemiBold } from '@expo-google-fonts/barlow/600SemiBold';
import { Barlow_700Bold } from '@expo-google-fonts/barlow/700Bold';
import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '@/design/theme';
import { startLive } from '@/lib/live';
import { findArea } from '@/lib/offline';
import { queries } from '@/lib/queries';
import { useSession } from '@/state/session';
import { useShown, useTrip } from '@/state/trip';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function Root() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queries}>
        <ThemeProvider>
          <Pages />
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Pages() {
  const { colors, dark, still } = useTheme();
  const { session, restore } = useSession();
  const [fontsLoaded, fontsFailed] = useFonts({
    Barlow_500Medium,
    Barlow_600SemiBold,
    Barlow_700Bold,
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
  });
  const user = session?.user;
  const id = user?.id;

  useEffect(() => {
    void restore();
    void findArea().catch(() => undefined);
    return startLive();
  }, [restore]);

  // Un autre compte ne retrouve ni la course ni le trajet du précédent.
  useEffect(() => {
    useTrip.getState().clear();
    if (id) void useShown.getState().restore(id);
  }, [id]);

  useEffect(() => void SystemUI.setBackgroundColorAsync(colors.canvas), [colors.canvas]);

  const ready = (fontsLoaded || !!fontsFailed) && session !== undefined;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);
  if (!ready) return <View style={[styles.fill, { backgroundColor: colors.board }]} />;

  return (
    <View style={[styles.fill, { backgroundColor: colors.canvas }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.canvas },
          animation: still ? 'none' : 'default',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Protected guard={!user}>
          <Stack.Screen name="connexion" />
          <Stack.Screen name="inscription" />
          <Stack.Screen name="inscription-chauffeur" />
        </Stack.Protected>
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="compte" />
          <Stack.Screen name="courses/index" />
          <Stack.Screen name="courses/[id]" />
          <Stack.Screen name="hors-connexion" />
        </Stack.Protected>
        <Stack.Protected guard={user?.role === 'client'}>
          <Stack.Screen name="recherche" />
        </Stack.Protected>
        <Stack.Protected guard={user?.role === 'driver'}>
          <Stack.Screen name="revenus" />
          <Stack.Screen name="vehicule" />
        </Stack.Protected>
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });

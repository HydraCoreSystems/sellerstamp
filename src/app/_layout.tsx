import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { STUDIO, BATCH, HOME, SETTINGS, STORAGE_PROBLEM } from '../core/copy';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../lib/app';
import { FONT_FILES, colors, face } from '../ui/kit';

/** Shown while the phone refuses to save, so nothing on screen reads as saved when it is not. */
function StorageBanner() {
  const app = useApp();
  const insets = useSafeAreaInsets();
  if (!app.storageProblem) return null;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: colors.danger, paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 16 }}>
      <Text style={{ fontFamily: face.semi, fontSize: 13, lineHeight: 18, color: colors.ground }}>{STORAGE_PROBLEM}</Text>
    </View>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts(FONT_FILES);
  // Nothing is drawn until the two faces are ready, so no screen flashes in the system font.
  // If a face cannot load, the app still opens rather than hanging on a blank screen.
  if (!loaded && !error) return null;
  return (
    <AppProvider>
      <StatusBar style="light" />
      <StorageBanner />
      <Stack
        screenOptions={{
          headerTintColor: colors.foil,
          headerTitleStyle: { fontFamily: face.display, fontSize: 15 },
          headerStyle: { backgroundColor: colors.ground },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.ground },
        }}
      >
        <Stack.Screen name="index" options={{ title: HOME.title, headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="studio" options={{ title: STUDIO.title }} />
        <Stack.Screen name="batch" options={{ title: BATCH.title }} />
        <Stack.Screen name="settings" options={{ title: SETTINGS.title }} />
        <Stack.Screen name="paywall" options={{ presentation: 'modal', title: '' }} />
      </Stack>
    </AppProvider>
  );
}

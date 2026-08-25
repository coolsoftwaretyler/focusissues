/**
 * Minimal reproducer: VoiceOver's element walk is corrupted after a <Text>
 * is updated async. Sync updates seem to be fine. 
 *
 * Each section is a button plus a status <Text>. The only difference between
 * them is what triggers the status text to change. Walk each section with
 * VoiceOver (swipe right from its button) after activating it.
 *
 * Expected in every section: button -> status (current text) -> next header.
 * Observed in the timer-driven sections: an extra stop back on the button, and
 * the status read with its previous text before it is read correctly.
 * @format
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

/** One section: a button, and a status Text the button updates. */
function Section({
  title,
  hint,
  buttonLabel,
  status,
  onPress,
}: {
  title: string;
  hint: string;
  buttonLabel: string;
  status: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      <Text style={styles.hint}>{hint}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={styles.button}
      >
        <Text style={styles.buttonText}>{buttonLabel}</Text>
      </Pressable>
      <Text style={styles.status}>{status}</Text>
    </View>
  );
}

function useUnmountedTimeouts() {
  const timeouts = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      timeouts.current.forEach(clearTimeout);
    },
    [],
  );
  return useCallback((fn: () => void, ms: number) => {
    timeouts.current.push(setTimeout(fn, ms));
  }, []);
}

function Reproducer() {
  const safeAreaInsets = useSafeAreaInsets();
  const later = useUnmountedTimeouts();

  // A. Baseline: synchronous update in the press handler. Walks correctly.
  const [syncStatus, setSyncStatus] = useState('0 items in cart');
  const syncCount = useRef(0);

  // B. The bug: the status changes from a setTimeout, no interaction in flight.
  const [timerStatus, setTimerStatus] = useState('No new messages');
  const timerBusy = useRef(false);

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: safeAreaInsets.top + 16 },
      ]}
    >
      <Text style={styles.title}>VoiceOver element-walk reproducer</Text>
      <Text style={styles.intro}>
        Turn VoiceOver on. In each section: focus the button, double-tap to
        activate, wait for all speech to finish, then swipe right repeatedly and
        note what is read. Section A works. Section B sends you back up to the top of the screen.
      </Text>

      <Section
        title="A. Sync update"
        hint="Status changes synchronously inside the press handler."
        buttonLabel="Add item"
        status={syncStatus}
        onPress={() => {
          syncCount.current += 1;
          const n = syncCount.current;
          setSyncStatus(n === 1 ? '1 item in cart' : `${n} items in cart`);
        }}
      />

      <Section
        title="B. Timer update (bug)"
        hint="Status changes now, then again from a setTimeout."
        buttonLabel="Check messages"
        status={timerStatus}
        onPress={() => {
          if (timerBusy.current) {
            return;
          }
          timerBusy.current = true;
          setTimerStatus('Checking for new messages…');
          later(() => {
            setTimerStatus('2 new messages');
            timerBusy.current = false;
          }, 3000);
        }}
      />

      <Text style={styles.footer}>Text at the bottom. Timer update should jump here as you move along the screen.</Text>
    </ScrollView>
  );
}

function App() {
  const isDarkMode = useColorScheme() === 'dark';
  return (
    <SafeAreaProvider>
      <View style={[styles.root, isDarkMode && styles.rootDark]}>
        <Reproducer />
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  rootDark: { backgroundColor: '#fff' },
  content: { paddingHorizontal: 16, paddingBottom: 48 },
  title: { fontSize: 22, fontWeight: '700', marginBottom: 8 },
  intro: { fontSize: 14, color: '#444', marginBottom: 8, lineHeight: 20 },
  section: { paddingTop: 28, gap: 8 },
  sectionTitle: { fontSize: 17, fontWeight: '600' },
  hint: { fontSize: 13, color: '#666', lineHeight: 18 },
  button: {
    alignSelf: 'flex-start',
    backgroundColor: '#e7f1ff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  buttonText: { fontSize: 16, color: '#0a58ca' },
  status: { fontSize: 16 },
  footer: { fontSize: 13, color: '#666', marginTop: 32, lineHeight: 18 },
});

export default App;

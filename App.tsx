import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/store/AppContext';
import { colors, spacing } from './src/theme/tokens';
import { Icon, IconName } from './src/components/ui/Icons';
import { AppTab } from './src/components/TripSwitcherBar';
import { PrepScreen } from './src/screens/PrepScreen';
import { PlanScreen } from './src/screens/PlanScreen';
import { LiveScreen } from './src/screens/LiveScreen';
import { DoneScreen } from './src/screens/DoneScreen';
import { ChatScreen } from './src/screens/ChatScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

const TABS: Array<{ id: AppTab; label: string; icon: IconName }> = [
  { id: 'prep', label: '준비', icon: 'prep' },
  { id: 'plan', label: '계획', icon: 'plan' },
  { id: 'live', label: '여행', icon: 'live' },
  { id: 'done', label: '완료', icon: 'done' },
  { id: 'chat', label: 'AI', icon: 'chat' },
  { id: 'settings', label: '설정', icon: 'settings' },
];

const AppShell: React.FC = () => {
  const { isHydrated } = useApp();
  const [activeTab, setActiveTab] = useState<AppTab>('prep');

  if (!isHydrated) {
    return (
      <View style={styles.loadingScreen}>
        <Text style={styles.loadingLogo}>TripMemory</Text>
        <ActivityIndicator color={colors.textSecondary} style={{ marginTop: 14 }} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <View style={styles.frame}>
        <View style={styles.screenArea}>
          {activeTab === 'prep' && <PrepScreen onNavigate={setActiveTab} />}
          {activeTab === 'plan' && <PlanScreen onNavigate={setActiveTab} />}
          {activeTab === 'live' && <LiveScreen onNavigate={setActiveTab} />}
          {activeTab === 'done' && <DoneScreen onNavigate={setActiveTab} />}
          {activeTab === 'chat' && <ChatScreen />}
          {activeTab === 'settings' && <SettingsScreen />}
        </View>

        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={styles.tabItem}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Icon
                  name={tab.icon}
                  size={22}
                  color={active ? colors.accent : colors.textMuted}
                  filled={active}
                />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: Platform.OS === 'web' ? 'center' : 'stretch',
  },
  frame: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 480 : undefined,
    backgroundColor: colors.bg,
    ...(Platform.OS === 'web'
      ? {
          borderLeftWidth: StyleSheet.hairlineWidth,
          borderRightWidth: StyleSheet.hairlineWidth,
          borderColor: colors.surfaceBorder,
        }
      : {}),
  },
  screenArea: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
    paddingHorizontal: spacing.xs,
    paddingTop: 7,
    paddingBottom: 5,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 3,
  },
  tabLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '500',
  },
  tabLabelActive: {
    color: colors.accent,
    fontWeight: '600',
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingLogo: {
    color: colors.white,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
});

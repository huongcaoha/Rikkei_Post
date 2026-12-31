import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { History, Navigation, Radio, User, Wallet } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { COLORS } from '../../theme/tokens';
import { getTabBarMetrics } from '../../utils/safeArea';

export default function DriverTabsLayout() {
  const insets = useSafeAreaInsets();
  const { isApprovedDriver, pendingStatus, pendingIdentifier, loading } = useAuth();
  const tabMetrics = getTabBarMetrics(insets.bottom);

  if (!loading && !isApprovedDriver) {
    return (
      <Redirect
        href={pendingStatus || pendingIdentifier ? '/(auth)/pending-approval' : '/(auth)/login'}
      />
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarStyle: {
          height: tabMetrics.height,
          paddingBottom: tabMetrics.paddingBottom,
          paddingTop: tabMetrics.paddingTop,
          backgroundColor: '#FFFFFF',
          borderTopColor: COLORS.border,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
      }}
    >
      <Tabs.Screen
        name="radar"
        options={{
          title: 'Radar',
          tabBarIcon: ({ color, size }) => <Radio size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="active-order"
        options={{
          title: 'Đơn đang giao',
          tabBarIcon: ({ color, size }) => <Navigation size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Lịch sử',
          tabBarIcon: ({ color, size }) => <History size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: 'Ví Tài xế',
          tabBarIcon: ({ color, size }) => <Wallet size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Hồ sơ',
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}

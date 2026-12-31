import React from 'react';
import { Redirect, Tabs, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LayoutDashboard, Navigation, Package, Search, Truck, User, Wallet } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { COLORS } from '../../theme/tokens';
import { shouldRedirectUnauthenticatedTab } from '../../utils/navigation';
import { isPureBackofficeOrderHidden } from '../../utils/roles';
import { getTabBarMetrics } from '../../utils/safeArea';

export default function TabsLayout() {
  const { user, loading, isShipper, isDriver, isManagerOrWarehouse, isMerchantOrCustomer } = useAuth();
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const tabMetrics = getTabBarMetrics(insets.bottom);

  if (shouldRedirectUnauthenticatedTab(loading, user, segments)) {
    return <Redirect href="/(auth)/login" />;
  }
  const showOrdersTab = Boolean(user && !isPureBackofficeOrderHidden(user));
  const showShipperTab = Boolean(user && (isShipper || isManagerOrWarehouse));
  const showDriverTab = Boolean(user && isDriver);
  const showWalletTab = Boolean(user && isMerchantOrCustomer);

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
        name="dashboard"
        options={{
          title: 'Tổng quan',
          href: user ? '/(tabs)/dashboard' : null,
          tabBarIcon: ({ color, size }) => <LayoutDashboard size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Đơn hàng',
          href: showOrdersTab ? '/(tabs)/orders' : null,
          tabBarIcon: ({ color, size }) => <Package size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="shipper"
        options={{
          title: 'Bưu tá',
          href: showShipperTab ? '/(tabs)/shipper' : null,
          tabBarIcon: ({ color, size }) => <Truck size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="driver"
        options={{
          title: 'Tài xế',
          href: showDriverTab ? '/(tabs)/driver' : null,
          tabBarIcon: ({ color, size }) => <Navigation size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: 'Ví Shop',
          href: showWalletTab ? '/(tabs)/wallet' : null,
          tabBarIcon: ({ color, size }) => <Wallet size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="track"
        options={{
          title: 'Tra cứu',
          tabBarIcon: ({ color, size }) => <Search size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Tài khoản',
          href: user ? '/(tabs)/profile' : null,
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}

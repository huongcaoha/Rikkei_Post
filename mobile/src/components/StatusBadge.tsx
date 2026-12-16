import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { STATUS_META, RADIUS } from '../theme/tokens';

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const key = (status || '').toUpperCase();
  const meta = STATUS_META[key] || { label: status || 'N/A', color: '#475569', bg: '#F1F5F9' };

  return (
    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
      <Text style={[styles.text, { color: meta.color }]} numberOfLines={1}>
        {meta.label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});

import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Newspaper, Search } from 'lucide-react-native';
import { postApi } from '../../api/endpoints';
import { PostSummary } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function PublicNewsScreen() {
  const insets = useSafeAreaInsets();
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const res = await postApi.getPublicPosts({ keyword: keyword.trim() || undefined, page: 0, size: 20 });
      setPosts(res?.content || []);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [keyword]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: getScreenTopPadding(insets.top, 6),
          paddingBottom: getScreenBottomPadding(insets.bottom, 28),
        },
      ]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />}
    >
      <ScreenHeader title="Tin Tức & Chính Sách" subtitle="Bản tin dịch vụ & thông báo Rikkei Post" />

      <View style={styles.searchBox}>
        <Search size={16} color={COLORS.textMuted} />
        <TextInput
          style={styles.searchInput}
          value={keyword}
          onChangeText={setKeyword}
          placeholder="Tìm bài viết, chính sách..."
          onSubmitEditing={loadData}
        />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : posts.length === 0 ? (
        <View style={styles.empty}>
          <Newspaper size={28} color={COLORS.textLight} />
          <Text style={styles.emptyText}>Chưa có bài viết nào được xuất bản.</Text>
        </View>
      ) : (
        posts.map((p) => (
          <TouchableOpacity
            key={p.id}
            style={styles.card}
            onPress={() => router.push(`/public/post/${p.slug}`)}
          >
            {p.thumbnailUrl ? <Image source={{ uri: p.thumbnailUrl }} style={styles.thumb} /> : null}
            <View style={{ gap: 4 }}>
              <Text style={styles.cat}>{p.categoryName || p.category}</Text>
              <Text style={styles.title}>{p.title}</Text>
              {p.summary ? <Text style={styles.summary} numberOfLines={2}>{p.summary}</Text> : null}
              <Text style={styles.meta}>
                {new Date(p.publishedAt || p.createdAt).toLocaleDateString('vi-VN')} • {p.viewCount} lượt xem
              </Text>
            </View>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  searchBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13 },
  empty: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  emptyText: { color: COLORS.textMuted, fontSize: 13 },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 10 },
  thumb: { width: '100%', height: 150, borderRadius: RADIUS.md },
  cat: { fontSize: 11, fontWeight: '800', color: COLORS.primary, textTransform: 'uppercase' },
  title: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  summary: { fontSize: 12, color: COLORS.textMuted, lineHeight: 18 },
  meta: { fontSize: 11, color: COLORS.textLight },
});

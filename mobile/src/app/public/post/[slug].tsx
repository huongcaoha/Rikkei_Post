import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { postApi } from '../../../api/endpoints';
import { PostDetail } from '../../../types';
import { COLORS, RADIUS, SPACING } from '../../../theme/tokens';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { getScreenBottomPadding, getScreenTopPadding } from '../../../utils/safeArea';

export function stripHtmlToText(html: string): string {
  return (html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export default function PublicPostDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const [post, setPost] = useState<PostDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    postApi
      .getPublicPostBySlug(slug)
      .then(setPost)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [slug]);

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
    >
      <ScreenHeader title="Chi Tiết Bài Viết" subtitle={post?.categoryName || post?.category} />

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 28 }} />
      ) : !post ? (
        <Text style={styles.empty}>Không tìm thấy bài viết.</Text>
      ) : (
        <View style={styles.card}>
          {post.thumbnailUrl ? <Image source={{ uri: post.thumbnailUrl }} style={styles.cover} /> : null}
          <Text style={styles.title}>{post.title}</Text>
          <Text style={styles.meta}>
            {post.authorName || 'Rikkei Post'} • {new Date(post.publishedAt || post.createdAt).toLocaleDateString('vi-VN')}
          </Text>
          {post.summary ? <Text style={styles.summary}>{post.summary}</Text> : null}
          <Text style={styles.body}>{stripHtmlToText(post.content)}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40 },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.lg, borderWidth: 1, borderColor: COLORS.border, gap: 10 },
  cover: { width: '100%', height: 190, borderRadius: RADIUS.md },
  title: { fontSize: 19, fontWeight: '900', color: COLORS.text },
  meta: { fontSize: 11, color: COLORS.textMuted },
  summary: { fontSize: 13, fontWeight: '700', color: COLORS.secondary, lineHeight: 19 },
  body: { fontSize: 13, color: COLORS.text, lineHeight: 21 },
});

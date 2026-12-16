import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bot, Eye, FileText, Send } from 'lucide-react-native';
import { aiApi } from '../../api/endpoints';
import { AiChatMessage } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { MarkdownPreview } from '../../components/MarkdownPreview';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

const DEFAULT_SUGGESTIONS = [
  'Kiểm tra cước gửi 1kg Hà Nội đi TP.HCM',
  'Đơn hàng quá hạn SLA xử lý thế nào?',
  'Chính sách bồi thường hàng vỡ hỏng?',
];

export default function AiChatScreen() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'preview' | 'text'>('preview');
  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      content: 'Xin chào! Tôi là Trợ lý AI Rikkei Post (RAG Tri thức nội bộ & Tra cứu nghiệp vụ). Bạn cần hỗ trợ gì hôm nay?',
      timestamp: new Date().toISOString(),
      suggestions: DEFAULT_SUGGESTIONS,
    },
  ]);

  const sendMessage = async (textToSend?: string) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || loading) return;

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      content: clean,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textToSend) setInput('');
    setLoading(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const apiHistory = nextHistory.slice(-8).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: m.content,
      }));
      const res = await aiApi.chat(clean, apiHistory);
      const aiMsg: AiChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        content: res.reply,
        detectedIntent: res.detectedIntent,
        suggestions: res.suggestions,
        structuredData: res.structuredData,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'ai',
          content: err?.response?.data?.message || 'Trợ lý AI tạm bận hoặc chưa cấu hình API key. Vui lòng thử lại sau.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View
        style={[
          styles.container,
          {
            paddingTop: getScreenTopPadding(insets.top, 6),
            paddingBottom: Math.max(insets.bottom, 10),
          },
        ]}
      >
        <View style={styles.headerWrap}>
          <ScreenHeader
            title="Trợ Lý AI Rikkei Post"
            subtitle="Hỏi đáp quy định, cước phí & vận đơn"
            rightSlot={
              <TouchableOpacity
                style={styles.modeToggleBtn}
                onPress={() => setViewMode((m) => (m === 'preview' ? 'text' : 'preview'))}
              >
                {viewMode === 'preview' ? (
                  <Eye size={14} color={COLORS.purple} />
                ) : (
                  <FileText size={14} color={COLORS.secondary} />
                )}
                <Text style={styles.modeToggleText}>
                  {viewMode === 'preview' ? 'Preview' : 'Văn bản'}
                </Text>
              </TouchableOpacity>
            }
          />
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.chatArea}
          contentContainerStyle={[styles.chatContent, { paddingBottom: 16 }]}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((m) => (
            <View key={m.id} style={{ gap: 6 }}>
              <View style={[styles.bubble, m.sender === 'user' ? styles.userBubble : styles.aiBubble]}>
                {m.sender === 'ai' && (
                  <View style={styles.botHead}>
                    <Bot size={14} color={COLORS.purple} />
                    <Text style={styles.botTag}>AI Assistant</Text>
                  </View>
                )}
                {m.sender === 'ai' ? (
                  <MarkdownPreview content={m.content} mode={viewMode} />
                ) : (
                  <Text style={[styles.msgText, { color: '#FFFFFF' }]}>{m.content}</Text>
                )}
              </View>

              {m.suggestions && m.suggestions.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.sugRow}>
                    {m.suggestions.map((sg) => (
                      <TouchableOpacity key={sg} style={styles.sugChip} onPress={() => sendMessage(sg)}>
                        <Text style={styles.sugText}>{sg}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              )}
            </View>
          ))}
          {loading && (
            <View style={[styles.bubble, styles.aiBubble, { flexDirection: 'row', gap: 8, alignItems: 'center' }]}>
              <ActivityIndicator size="small" color={COLORS.purple} />
              <Text style={styles.loadingText}>Đang tra cứu tri thức...</Text>
            </View>
          )}
        </ScrollView>

        <View style={[styles.inputBar, { paddingBottom: getScreenBottomPadding(0, 6) }]}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder="Nhập câu hỏi cho AI Rikkei Post..."
            multiline
          />
          <TouchableOpacity style={styles.sendBtn} onPress={() => sendMessage()} disabled={loading}>
            <Send size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, backgroundColor: COLORS.bg },
  headerWrap: { paddingHorizontal: SPACING.lg },
  modeToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.purpleSoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  modeToggleText: { fontSize: 11, fontWeight: '800', color: COLORS.purple },
  chatArea: { flex: 1 },
  chatContent: { padding: SPACING.lg, gap: 12 },
  bubble: { maxWidth: '88%', padding: SPACING.md, borderRadius: RADIUS.lg, gap: 4 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: COLORS.primary },
  aiBubble: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: COLORS.border },
  botHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  botTag: { fontSize: 10, fontWeight: '800', color: COLORS.purple },
  msgText: { fontSize: 13, color: COLORS.text, lineHeight: 19 },
  loadingText: { fontSize: 12, color: COLORS.textMuted, fontWeight: '600' },
  sugRow: { flexDirection: 'row', gap: 6 },
  sugChip: { backgroundColor: COLORS.purpleSoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.pill },
  sugText: { color: COLORS.purple, fontSize: 11, fontWeight: '700' },
  inputBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: SPACING.lg,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'flex-end',
  },
  input: {
    flex: 1,
    maxHeight: 90,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  sendBtn: {
    backgroundColor: COLORS.purple,
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

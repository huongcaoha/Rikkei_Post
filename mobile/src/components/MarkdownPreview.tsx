import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { parseInlineSegments, parseMarkdownBlocks, stripMarkdownToPlainText } from '../utils/formatAiText';

interface MarkdownPreviewProps {
  content: string;
  mode?: 'preview' | 'text';
  textColor?: string;
}

const InlineText: React.FC<{ text: string; baseColor?: string; baseWeight?: '400' | '600' | '800' }> = ({
  text,
  baseColor = COLORS.text,
  baseWeight = '400',
}) => {
  const segments = parseInlineSegments(text);
  return (
    <Text style={[styles.baseText, { color: baseColor, fontWeight: baseWeight }]}>
      {segments.map((seg, i) => {
        if (seg.type === 'bold') {
          return (
            <Text key={i} style={[styles.boldText, { color: baseColor }]}>
              {seg.value}
            </Text>
          );
        }
        if (seg.type === 'italic') {
          return (
            <Text key={i} style={[styles.italicText, { color: baseColor }]}>
              {seg.value}
            </Text>
          );
        }
        if (seg.type === 'code') {
          return (
            <Text key={i} style={styles.codePill}>
              {` ${seg.value} `}
            </Text>
          );
        }
        return <Text key={i}>{seg.value}</Text>;
      })}
    </Text>
  );
};

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({
  content,
  mode = 'preview',
  textColor = COLORS.text,
}) => {
  if (mode === 'text') {
    return (
      <Text selectable style={[styles.baseText, { color: textColor }]}>
        {stripMarkdownToPlainText(content)}
      </Text>
    );
  }

  const blocks = parseMarkdownBlocks(content);
  return (
    <View style={styles.container}>
      {blocks.map((block, idx) => {
        if (block.type === 'divider') {
          return <View key={idx} style={styles.divider} />;
        }
        if (block.type === 'heading') {
          return (
            <View key={idx} style={styles.headingWrap}>
              <InlineText text={block.text} baseColor={COLORS.primaryDark} baseWeight="800" />
            </View>
          );
        }
        if (block.type === 'bullet') {
          return (
            <View key={idx} style={styles.listRow}>
              <Text style={styles.bulletDot}>•</Text>
              <View style={{ flex: 1 }}>
                <InlineText text={block.text} baseColor={textColor} />
              </View>
            </View>
          );
        }
        if (block.type === 'ordered') {
          return (
            <View key={idx} style={styles.listRow}>
              <Text style={styles.orderNum}>{block.index}.</Text>
              <View style={{ flex: 1 }}>
                <InlineText text={block.text} baseColor={textColor} />
              </View>
            </View>
          );
        }
        if (block.type === 'table_row') {
          return (
            <View key={idx} style={styles.tableRow}>
              {block.cells.map((cell, cIdx) => (
                <View key={cIdx} style={{ flex: 1 }}>
                  <InlineText
                    text={cell}
                    baseColor={cIdx === 0 ? COLORS.secondary : textColor}
                    baseWeight={cIdx === 0 ? '600' : '400'}
                  />
                </View>
              ))}
            </View>
          );
        }
        return <InlineText key={idx} text={block.text} baseColor={textColor} />;
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 6 },
  baseText: { fontSize: 13, lineHeight: 20, color: COLORS.text },
  boldText: { fontWeight: '800' },
  italicText: { fontStyle: 'italic' },
  codePill: {
    backgroundColor: COLORS.primarySoft,
    color: COLORS.primaryDark,
    fontWeight: '800',
    fontSize: 12,
  },
  headingWrap: {
    marginTop: 4,
    paddingBottom: 3,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.primarySoft,
  },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingLeft: 2 },
  bulletDot: { color: COLORS.primary, fontWeight: '900', fontSize: 14, lineHeight: 20 },
  orderNum: { color: COLORS.secondary, fontWeight: '800', fontSize: 13, lineHeight: 20, minWidth: 18 },
  tableRow: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 4 },
});

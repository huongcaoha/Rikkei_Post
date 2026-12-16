export type AiFormattedBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'bullet'; text: string }
  | { type: 'ordered'; index: string; text: string }
  | { type: 'table_row'; cells: string[] }
  | { type: 'divider' }
  | { type: 'paragraph'; text: string };

export interface AiInlineSegment {
  type: 'text' | 'bold' | 'italic' | 'code';
  value: string;
}

function normalizeMarkdownLinks(line: string): string {
  return line.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)');
}

function isTableSeparatorLine(trimmed: string): boolean {
  return /^\|?(\s*:?-+:?\s*\|)+\s*$/.test(trimmed);
}

/**
 * Phân tích nội dung Markdown của Trợ lý AI thành các block trực quan (heading, bullet, bảng, đoạn văn)
 * để hiển thị dạng Preview sạch đẹp không lộ ký tự `.md`.
 */
export function parseMarkdownBlocks(raw: string): AiFormattedBlock[] {
  const lines = (raw || '').replace(/```[\w-]*\r?\n?/g, '').split(/\r?\n/);
  const blocks: AiFormattedBlock[] = [];

  for (const rawLine of lines) {
    const line = normalizeMarkdownLinks(rawLine.trimEnd());
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push({ type: 'divider' });
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2].trim() });
      continue;
    }

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      blocks.push({ type: 'bullet', text: bulletMatch[1].trim() });
      continue;
    }

    const orderedMatch = /^(\d+)[.)]\s+(.+)$/.exec(trimmed);
    if (orderedMatch) {
      blocks.push({ type: 'ordered', index: orderedMatch[1], text: orderedMatch[2].trim() });
      continue;
    }

    if (trimmed.startsWith('|')) {
      if (isTableSeparatorLine(trimmed)) continue;
      const cells = trimmed
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim())
        .filter((c) => c.length > 0);
      if (cells.length > 0) {
        blocks.push({ type: 'table_row', cells });
      }
      continue;
    }

    blocks.push({ type: 'paragraph', text: trimmed });
  }

  return blocks;
}

/**
 * Tách phần inline (`code`, **đậm**, *nghiêng*) trong 1 dòng văn bản.
 */
export function parseInlineSegments(text: string): AiInlineSegment[] {
  const cleaned = normalizeMarkdownLinks(text || '');
  const parts = cleaned.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  const segments: AiInlineSegment[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      segments.push({ type: 'code', value: part.slice(1, -1) });
    } else if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      segments.push({ type: 'bold', value: part.slice(2, -2) });
    } else if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
      segments.push({ type: 'italic', value: part.slice(1, -1) });
    } else {
      segments.push({ type: 'text', value: part.replace(/\*\*/g, '') });
    }
  }

  return segments;
}

/**
 * Chuyển toàn bộ Markdown thành văn bản thuần (Plain Text) gọn gàng dễ đọc.
 */
export function stripMarkdownToPlainText(raw: string): string {
  const blocks = parseMarkdownBlocks(raw);
  return blocks
    .map((b) => {
      if (b.type === 'divider') return '────────────────';
      if (b.type === 'table_row') {
        return b.cells.map((c) => parseInlineSegments(c).map((s) => s.value).join('')).join(' • ');
      }
      const plain = parseInlineSegments(b.text).map((s) => s.value).join('');
      if (b.type === 'heading') return `\n${plain.toUpperCase()}`;
      if (b.type === 'bullet') return `• ${plain}`;
      if (b.type === 'ordered') return `${b.index}. ${plain}`;
      return plain;
    })
    .join('\n')
    .trim();
}

import { parseInlineSegments, parseMarkdownBlocks, stripMarkdownToPlainText } from '../utils/formatAiText';

describe('formatAiText AI Markdown Preview & Plain Text', () => {
  const sampleMd = `### 🏢 Hệ thống Bưu cục
Rikkei Post mở cửa **07:30 - 20:30**:
- Chi nhánh \`HCM-01\` tại [Bản đồ](https://maps.google.com/?q=10,106)
| Mã đơn | Trạng thái |
|---|---|
| RKP001 | Đang giao |`;

  it('parses headings, bullets, table rows, and inline styles for Preview mode', () => {
    const blocks = parseMarkdownBlocks(sampleMd);
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'bullet', 'table_row', 'table_row']);

    const inline = parseInlineSegments('Mã `RKP001` đang **giao hàng**');
    expect(inline.some((s) => s.type === 'code' && s.value === 'RKP001')).toBe(true);
    expect(inline.some((s) => s.type === 'bold' && s.value === 'giao hàng')).toBe(true);
  });

  it('strips markdown symbols cleanly into readable plain text', () => {
    const plain = stripMarkdownToPlainText(sampleMd);
    expect(plain).not.toContain('###');
    expect(plain).not.toContain('**');
    expect(plain).not.toContain('`');
    expect(plain).not.toContain('|---|');
    expect(plain).toContain('• Chi nhánh HCM-01 tại Bản đồ (https://maps.google.com/?q=10,106)');
    expect(plain).toContain('RKP001 • Đang giao');
  });
});

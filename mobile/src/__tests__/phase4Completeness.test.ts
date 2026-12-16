import { buildBatchCreatePayload, parseBatchCsvLines } from '../utils/batchCsv';

describe('Phase 4 Batch CSV Parser & Payload Builder', () => {
  it('parses valid CSV lines with defaults for province, weight, and cod', () => {
    const raw = `
      # Comment line
      Nguyễn Thị Lan, 0912345678, 15 Lê Lợi Quận 1, 79, 500, 250000, Áo sơ mi
      Trần Văn Bình, 0988777666, 12 Cầu Giấy
    `;
    const rows = parseBatchCsvLines(raw, 48);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      receiverName: 'Nguyễn Thị Lan',
      receiverPhone: '0912345678',
      receiverAddress: '15 Lê Lợi Quận 1',
      receiverProvinceId: 79,
      actualWeightGram: 500,
      codAmount: 250000,
      itemName: 'Áo sơ mi',
    });
    expect(rows[1]).toEqual({
      receiverName: 'Trần Văn Bình',
      receiverPhone: '0988777666',
      receiverAddress: '12 Cầu Giấy',
      receiverProvinceId: 48,
      actualWeightGram: 500,
      codAmount: 0,
      itemName: 'Hàng hóa đóng gói',
    });
  });

  it('builds valid CreateOrderRequest list for /orders/batch endpoint', () => {
    const rows = parseBatchCsvLines('Lê Hoa, 0901112223, 22 Nguyễn Huệ, 79, 1000, 300000, Mỹ phẩm');
    const payload = buildBatchCreatePayload(rows, {
      senderName: 'Shop ABC',
      senderPhone: '0900000001',
      senderAddress: '10 Hoàng Cầu',
      senderProvinceId: 1,
      paymentParty: 'SENDER',
      serviceType: 'EXPRESS',
    });
    expect(payload).toHaveLength(1);
    expect(payload[0].senderProvinceId).toBe(1);
    expect(payload[0].receiverProvinceId).toBe(79);
    expect(payload[0].codAmount).toBe(300000);
    expect(payload[0].serviceType).toBe('EXPRESS');
  });
});

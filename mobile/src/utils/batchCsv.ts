import { CreateOrderRequest } from '../types';

export interface BatchParsedRow {
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverProvinceId: number;
  actualWeightGram: number;
  codAmount: number;
  itemName: string;
}

/**
 * Parse nhiều dòng CSV đơn giản cho tính năng Tạo đơn hàng loạt trên Mobile:
 * Định dạng mỗi dòng: Tên người nhận, SĐT, Địa chỉ, Mã Tỉnh (mặc định 79), Gram (500), COD (0), Tên hàng
 */
export function parseBatchCsvLines(rawText: string, defaultReceiverProvinceId = 79): BatchParsedRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const rows: BatchParsedRow[] = [];
  for (const line of lines) {
    const cols = line.split(/[,\t;|]/).map((c) => c.trim());
    if (cols.length < 3 || !cols[0] || !cols[1] || !cols[2]) {
      continue;
    }
    const prov = Number(cols[3]);
    const weight = Number(cols[4]);
    const cod = Number(cols[5]);
    rows.push({
      receiverName: cols[0],
      receiverPhone: cols[1],
      receiverAddress: cols[2],
      receiverProvinceId: Number.isFinite(prov) && prov > 0 ? prov : defaultReceiverProvinceId,
      actualWeightGram: Number.isFinite(weight) && weight >= 50 ? weight : 500,
      codAmount: Number.isFinite(cod) && cod >= 0 ? cod : 0,
      itemName: cols[6] || 'Hàng hóa đóng gói',
    });
  }
  return rows;
}

export function buildBatchCreatePayload(
  rows: BatchParsedRow[],
  sender: {
    senderName: string;
    senderPhone: string;
    senderAddress: string;
    senderProvinceId: number;
    senderWardName?: string;
    paymentParty: 'SENDER' | 'RECEIVER';
    serviceType: 'STANDARD' | 'EXPRESS' | 'ROAD_FREIGHT';
  }
): CreateOrderRequest[] {
  return rows.map((r) => ({
    senderName: sender.senderName,
    senderPhone: sender.senderPhone,
    senderAddress: sender.senderAddress,
    senderProvinceId: sender.senderProvinceId,
    senderWardName: sender.senderWardName || 'Phường trung tâm',
    receiverName: r.receiverName,
    receiverPhone: r.receiverPhone,
    receiverAddress: r.receiverAddress,
    receiverProvinceId: r.receiverProvinceId,
    receiverWardName: 'Phường trung tâm',
    itemName: r.itemName,
    itemValue: Math.max(0, r.codAmount),
    actualWeightGram: r.actualWeightGram,
    lengthCm: 15,
    widthCm: 15,
    heightCm: 10,
    codAmount: r.codAmount,
    paymentParty: sender.paymentParty,
    serviceType: sender.serviceType,
    pickupType: 'DOOR_PICKUP',
  }));
}

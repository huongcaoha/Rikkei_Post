import React, { useState } from 'react';
import { Modal, Form, Select, Input, Button, message, Alert } from 'antd';
import { AlertTriangle } from 'lucide-react';
import {
  complaintApi,
  COMPLAINT_CATEGORY_OPTIONS,
  ComplaintCategory,
  OrderComplaintItem,
} from '../api/complaint';

interface OrderComplaintModalProps {
  open: boolean;
  trackingCode: string;
  driverName?: string;
  onClose: () => void;
  onSubmitted?: (created: OrderComplaintItem) => void;
}

export const OrderComplaintModal: React.FC<OrderComplaintModalProps> = ({
  open,
  trackingCode,
  driverName,
  onClose,
  onSubmitted,
}) => {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  const handleFinish = async (values: {
    category: ComplaintCategory;
    title?: string;
    description: string;
    evidenceUrls?: string;
  }) => {
    setSubmitting(true);
    try {
      const created = await complaintApi.createComplaint({
        trackingCode,
        category: values.category,
        title: values.title?.trim() || undefined,
        description: values.description.trim(),
        evidenceUrls: values.evidenceUrls?.trim() || undefined,
      });
      message.success('Đã gửi khiếu nại đơn hàng thành công! Bộ phận CSKH sẽ xử lý sớm nhất.');
      form.resetFields();
      onSubmitted?.(created);
      onClose();
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể gửi khiếu nại. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      destroyOnClose
      title={
        <div className="flex items-center gap-2 text-red-700 font-bold">
          <AlertTriangle size={18} />
          <span>Khiếu nại đơn hàng #{trackingCode}</span>
        </div>
      }
    >
      <Alert
        type="info"
        showIcon
        className="mb-4 rounded-xl"
        message={`Đơn hàng #${trackingCode}${driverName ? ` • Tài xế: ${driverName}` : ''}`}
        description="Vui lòng chọn đúng chủ đề và mô tả chi tiết sự cố để Rikkei Post xác minh và hỗ trợ xử lý nhanh chóng."
      />

      <Form
        form={form}
        layout="vertical"
        initialValues={{ category: 'NOT_DELIVERED' }}
        onFinish={handleFinish}
      >
        <Form.Item
          name="category"
          label="Chủ đề khiếu nại"
          rules={[{ required: true, message: 'Vui lòng chọn chủ đề khiếu nại' }]}
        >
          <Select options={COMPLAINT_CATEGORY_OPTIONS} />
        </Form.Item>

        <Form.Item name="title" label="Tiêu đề ngắn gọn (tùy chọn)">
          <Input placeholder="VD: Tài xế thu dư 30.000đ tiền ship của khách" maxLength={200} />
        </Form.Item>

        <Form.Item
          name="description"
          label="Nội dung chi tiết"
          rules={[
            { required: true, message: 'Vui lòng mô tả chi tiết sự cố' },
            { min: 10, message: 'Vui lòng nhập tối thiểu 10 ký tự' },
          ]}
        >
          <Input.TextArea
            rows={4}
            placeholder="Mô tả rõ thời gian, số tiền chênh lệch, thái độ tài xế hoặc tình trạng hàng hóa..."
          />
        </Form.Item>

        <Form.Item name="evidenceUrls" label="Link ảnh / bằng chứng (nếu có)">
          <Input placeholder="https://... (cách nhau bằng dấu phẩy nếu có nhiều link)" />
        </Form.Item>

        <div className="flex justify-end gap-2 pt-2 border-t">
          <Button onClick={onClose} disabled={submitting}>
            Đóng
          </Button>
          <Button type="primary" danger htmlType="submit" loading={submitting}>
            Gửi khiếu nại
          </Button>
        </div>
      </Form>
    </Modal>
  );
};

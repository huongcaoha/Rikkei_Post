import React, { useState } from 'react';
import { Tag, Button } from 'antd';
import {
  BrainCircuit,
  User,
  CalendarCheck,
  CheckCircle2,
  DollarSign,
  TrendingUp,
  Award,
  ShieldCheck,
  HelpCircle,
  Eye,
  Code2,
} from 'lucide-react';

interface AiExplanationPreviewProps {
  content?: string;
  className?: string;
}

export const AiExplanationPreview: React.FC<AiExplanationPreviewProps> = ({ content = '', className = '' }) => {
  const [viewMode, setViewMode] = useState<'PREVIEW' | 'RAW'>('PREVIEW');

  if (!content) {
    return (
      <div className="p-4 text-center text-xs text-gray-400 italic bg-gray-50 rounded-xl border border-dashed border-gray-200">
        Chưa có dữ liệu báo cáo giải trình tính lương từ AI.
      </div>
    );
  }

  // Phân tích các khối markdown
  const lines = content.split('\n');

  // Hàm format tiền tệ nổi bật
  const formatMoneyText = (text: string) => {
    // Tìm các chuỗi dạng số tiền: 1,500,000 đ hoặc 11,146,154 đ
    const parts = text.split(/(\d{1,3}(?:,\d{3})+ đ)/g);
    return parts.map((part, idx) => {
      if (/^\d{1,3}(?:,\d{3})+ đ$/.test(part)) {
        return (
          <span key={idx} className="font-bold text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded text-[11px] font-mono">
            {part}
          </span>
        );
      }
      return part;
    });
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Thanh công cụ chuyển đổi chế độ xem */}
      <div className="flex items-center justify-between pb-1">
        <div className="flex items-center space-x-1.5 text-purple-900 font-bold text-xs">
          <BrainCircuit size={16} className="text-purple-600 animate-pulse" />
          <span>BÁO CÁO GIẢI TRÌNH TÍNH LƯƠNG TỰ ĐỘNG BẰNG AI</span>
          <Tag color="purple" className="text-[10px] font-mono m-0 ml-1">
            PREVIEW CHUẨN 3P
          </Tag>
        </div>

        <div className="flex items-center space-x-1">
          <Button
            size="small"
            type={viewMode === 'PREVIEW' ? 'primary' : 'text'}
            icon={<Eye size={12} />}
            onClick={() => setViewMode('PREVIEW')}
            className={`text-[11px] h-6 px-2 rounded-lg font-semibold ${
              viewMode === 'PREVIEW' ? 'bg-purple-600 hover:bg-purple-700 text-white' : 'text-gray-500'
            }`}
          >
            Dạng Preview
          </Button>
          <Button
            size="small"
            type={viewMode === 'RAW' ? 'primary' : 'text'}
            icon={<Code2 size={12} />}
            onClick={() => setViewMode('RAW')}
            className={`text-[11px] h-6 px-2 rounded-lg font-semibold ${
              viewMode === 'RAW' ? 'bg-purple-600 hover:bg-purple-700 text-white' : 'text-gray-500'
            }`}
          >
            Mã Markdown
          </Button>
        </div>
      </div>

      {viewMode === 'RAW' ? (
        <pre className="text-xs text-purple-950 whitespace-pre-wrap leading-relaxed font-mono bg-white p-3.5 rounded-xl border border-purple-200 shadow-inner max-h-96 overflow-y-auto">
          {content}
        </pre>
      ) : (
        <div className="space-y-3 bg-white p-4 rounded-2xl border border-purple-200/80 shadow-xs text-xs">
          {lines.map((line, index) => {
            const trimmed = line.trim();
            if (!trimmed) return null;

            // Header 3: Tiêu đề báo cáo
            if (trimmed.startsWith('### ')) {
              const title = trimmed.replace('### ', '').replace(/[#*]/g, '').trim();
              return (
                <div
                  key={index}
                  className="bg-gradient-to-r from-purple-700 to-indigo-700 text-white p-3 rounded-xl shadow-xs flex items-center justify-between"
                >
                  <div className="font-black text-sm flex items-center gap-2">
                    <BrainCircuit size={18} className="text-purple-200 flex-shrink-0" />
                    <span>{title}</span>
                  </div>
                  <Tag className="bg-white/20 text-white border-none text-[10px] font-bold">
                    AI Logistics 3P
                  </Tag>
                </div>
              );
            }

            // Header 4: Tiêu đề các mục lớn (Cấu trúc lương 3P, Phụ cấp...)
            if (trimmed.startsWith('#### ')) {
              const secTitle = trimmed.replace('#### ', '').replace(/[:*]/g, '').trim();
              return (
                <div
                  key={index}
                  className="font-bold text-gray-900 border-b border-purple-100 pb-1.5 pt-2 flex items-center gap-1.5 text-xs uppercase tracking-wide text-purple-900"
                >
                  <Award size={15} className="text-purple-600" />
                  <span>{secTitle}</span>
                </div>
              );
            }

            // Dòng THỰC LĨNH cuối cùng
            if (trimmed.includes('THỰC LĨNH')) {
              // Lấy con số thực lĩnh
              const amountMatch = trimmed.match(/(\d{1,3}(?:,\d{3})+)/);
              const amount = amountMatch ? amountMatch[1] : '';
              return (
                <div
                  key={index}
                  className="bg-gradient-to-r from-emerald-50 to-teal-50 border-2 border-emerald-400 p-3.5 rounded-xl flex items-center justify-between mt-3 shadow-sm"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
                      <DollarSign size={18} />
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
                        TỔNG LƯƠNG THỰC LĨNH (NET)
                      </div>
                      <div className="text-xs text-gray-500">Đã cộng phụ cấp và trừ các khoản khấu trừ</div>
                    </div>
                  </div>
                  <div className="font-black text-lg text-emerald-700 font-mono">
                    {amount ? `${amount} đ` : trimmed}
                  </div>
                </div>
              );
            }

            // Dòng phụ cấp & khấu trừ
            if (trimmed.startsWith('- **Tổng phụ cấp**:')) {
              return (
                <div key={index} className="bg-amber-50/70 border border-amber-200 p-2.5 rounded-xl space-y-1">
                  <div className="font-bold text-amber-900 flex items-center gap-1.5">
                    <TrendingUp size={14} className="text-amber-700" />
                    <span>{formatMoneyText(trimmed.replace('- ', ''))}</span>
                  </div>
                </div>
              );
            }

            // Dòng khấu trừ
            if (trimmed.startsWith('- **Khấu trừ')) {
              return (
                <div key={index} className="bg-rose-50 border border-rose-200 p-2.5 rounded-xl text-rose-900 font-bold flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-rose-600" />
                  <span>{formatMoneyText(trimmed.replace('- ', ''))}</span>
                </div>
              );
            }

            // Dòng thông tin nhân viên (Họ tên, vị trí)
            if (trimmed.startsWith('- **Họ tên**:')) {
              const cleanText = trimmed.replace('- ', '');
              return (
                <div key={index} className="bg-purple-50/60 border border-purple-100 p-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-gray-800">
                    <User size={14} className="text-purple-600" />
                    <span>{cleanText.replace(/\*\*/g, '').replace(/`/g, '')}</span>
                  </div>
                </div>
              );
            }

            // Dòng ngày công thực tế
            if (trimmed.startsWith('- **Ngày công thực tế**:')) {
              return (
                <div key={index} className="bg-blue-50/70 border border-blue-100 p-2.5 rounded-xl flex items-center gap-2 text-blue-900 font-medium">
                  <CalendarCheck size={14} className="text-blue-600" />
                  <span>{trimmed.replace('- ', '').replace(/\*\*/g, '')}</span>
                </div>
              );
            }

            // Dòng sub-item (Số đơn giao, số đơn lấy, quãng đường...)
            if (trimmed.startsWith('* ')) {
              return (
                <div key={index} className="pl-6 flex items-center gap-2 text-gray-700 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-500 inline-block" />
                  <span>{trimmed.replace('* ', '')}</span>
                </div>
              );
            }

            // Các dòng P1, P2, P3
            if (trimmed.includes('P1 (') || trimmed.includes('P2 (') || trimmed.includes('P3 (')) {
              let badgeColor = 'bg-blue-100 text-blue-800 border-blue-300';
              let pLabel = 'P1';
              if (trimmed.includes('P2 (')) {
                badgeColor = 'bg-purple-100 text-purple-800 border-purple-300';
                pLabel = 'P2';
              } else if (trimmed.includes('P3 (')) {
                badgeColor = 'bg-amber-100 text-amber-800 border-amber-300';
                pLabel = 'P3';
              }

              return (
                <div
                  key={index}
                  className="flex items-center justify-between bg-gray-50/80 hover:bg-gray-50 p-2 rounded-xl border border-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-black border ${badgeColor}`}>
                      {pLabel}
                    </span>
                    <span className="font-semibold text-gray-800">
                      {trimmed
                        .replace('- ', '')
                        .replace(/\*\*/g, '')
                        .split(':')[0]}
                    </span>
                  </div>
                  <div className="font-bold text-gray-900 font-mono">
                    {formatMoneyText(trimmed.split(':')[1] || '')}
                  </div>
                </div>
              );
            }

            // Dòng thông thường
            return (
              <div key={index} className="text-gray-700 leading-relaxed pl-1">
                {formatMoneyText(trimmed.replace(/^[-*]\s*/, ''))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AiExplanationPreview;

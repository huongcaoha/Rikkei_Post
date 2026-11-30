import React, { useEffect, useRef, useState } from 'react';
import { Spin } from 'antd';

interface CkeditorFieldProps {
  value?: string;
  onChange?: (content: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

declare global {
  interface Window {
    ClassicEditor?: any;
  }
}

export const CkeditorField: React.FC<CkeditorFieldProps> = ({
  value,
  onChange,
  placeholder = 'Nhập nội dung chi tiết bài viết tại đây...',
  disabled = false,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const editorInstanceRef = useRef<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const lastValueRef = useRef<string>(value || '');

  useEffect(() => {
    let isMounted = true;

    const initEditor = () => {
      if (!editorRef.current || !window.ClassicEditor || editorInstanceRef.current) return;

      window.ClassicEditor.create(editorRef.current, {
        placeholder,
        toolbar: [
          'heading',
          '|',
          'bold',
          'italic',
          'link',
          'bulletedList',
          'numberedList',
          '|',
          'outdent',
          'indent',
          '|',
          'blockQuote',
          'insertTable',
          '|',
          'undo',
          'redo',
        ],
      })
        .then((editor: any) => {
          if (!isMounted) {
            editor.destroy();
            return;
          }

          editorInstanceRef.current = editor;
          if (value) {
            editor.setData(value);
            lastValueRef.current = value;
          }

          editor.model.document.on('change:data', () => {
            const data = editor.getData();
            lastValueRef.current = data;
            if (onChange) {
              onChange(data);
            }
          });

          if (disabled) {
            editor.enableReadOnlyMode('ckeditor-field');
          }

          setLoading(false);
        })
        .catch((err: any) => {
          console.error('Lỗi khởi tạo CKEditor 5:', err);
          if (isMounted) setLoading(false);
        });
    };

    if (window.ClassicEditor) {
      initEditor();
    } else {
      // Dynamic fallback script loader
      const existingScript = document.querySelector('script[src*="ckeditor5"]');
      if (!existingScript) {
        const script = document.createElement('script');
        script.src = 'https://cdn.ckeditor.com/ckeditor5/41.4.2/classic/ckeditor.js';
        script.onload = () => {
          if (isMounted) initEditor();
        };
        script.onerror = () => {
          if (isMounted) setLoading(false);
        };
        document.head.appendChild(script);
      } else {
        const interval = setInterval(() => {
          if (window.ClassicEditor) {
            clearInterval(interval);
            if (isMounted) initEditor();
          }
        }, 100);
        return () => clearInterval(interval);
      }
    }

    return () => {
      isMounted = false;
      if (editorInstanceRef.current) {
        editorInstanceRef.current.destroy().catch((e: any) => console.warn(e));
        editorInstanceRef.current = null;
      }
    };
  }, []);

  // Đồng bộ giá trị bên ngoài vào editor nếu có thay đổi (ví dụ reset form hoặc edit)
  useEffect(() => {
    if (editorInstanceRef.current && value !== undefined && value !== lastValueRef.current) {
      editorInstanceRef.current.setData(value || '');
      lastValueRef.current = value || '';
    }
  }, [value]);

  useEffect(() => {
    if (editorInstanceRef.current) {
      if (disabled) {
        editorInstanceRef.current.enableReadOnlyMode('ckeditor-field');
      } else {
        editorInstanceRef.current.disableReadOnlyMode('ckeditor-field');
      }
    }
  }, [disabled]);

  return (
    <div className="ckeditor-field-wrapper border border-gray-200 rounded-xl overflow-hidden shadow-xs focus-within:border-purple-500 transition-colors bg-white">
      {loading && (
        <div className="flex items-center justify-center p-6 text-xs text-gray-500 gap-2">
          <Spin size="small" />
          <span>Đang khởi tạo trình soạn thảo CKEditor 5...</span>
        </div>
      )}
      <div ref={editorRef} style={{ minHeight: '260px' }} />
    </div>
  );
};

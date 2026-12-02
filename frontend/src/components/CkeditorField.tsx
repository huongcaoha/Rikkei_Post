import React, { useEffect, useRef, useState } from 'react';
import { Spin, Button, Input, Modal, message, Tabs } from 'antd';
import { ImagePlus, Link2, UploadCloud } from 'lucide-react';
import { postApi } from '../api/post';

interface CkeditorFieldProps {
  value?: string;
  onChange?: (content: string) => void;
  placeholder?: string;
  minHeight?: number;
}

declare global {
  interface Window {
    ClassicEditor?: any;
  }
}

let ckeditorScriptPromise: Promise<any> | null = null;

function loadClassicEditorScript(): Promise<any> {
  if (typeof window !== 'undefined' && window.ClassicEditor) {
    return Promise.resolve(window.ClassicEditor);
  }
  if (ckeditorScriptPromise) {
    return ckeditorScriptPromise;
  }

  ckeditorScriptPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById('ckeditor5-classic-script') as HTMLScriptElement | null;
    if (existing) {
      if (window.ClassicEditor) {
        resolve(window.ClassicEditor);
        return;
      }
      existing.addEventListener('load', () => resolve(window.ClassicEditor), { once: true });
      existing.addEventListener('error', (err) => reject(err), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = 'ckeditor5-classic-script';
    script.src = '/vendor/ckeditor5/ckeditor.js';
    script.async = true;
    script.onload = () => {
      if (window.ClassicEditor) {
        resolve(window.ClassicEditor);
      } else {
        ckeditorScriptPromise = null;
        reject(new Error('ClassicEditor không khả dụng sau khi tải script.'));
      }
    };
    script.onerror = () => {
      // Fallback sang CDN chuẩn 41.4.2 giống mẫu CVHT nếu file local lỗi
      const cdnScript = document.createElement('script');
      cdnScript.id = 'ckeditor5-cdn-fallback-script';
      cdnScript.src = 'https://cdn.ckeditor.com/ckeditor5/41.4.2/classic/ckeditor.js';
      cdnScript.async = true;
      cdnScript.onload = () => {
        if (window.ClassicEditor) {
          resolve(window.ClassicEditor);
        } else {
          ckeditorScriptPromise = null;
          reject(new Error('Không thể tải trình soạn thảo CKEditor 5.'));
        }
      };
      cdnScript.onerror = (err) => {
        ckeditorScriptPromise = null;
        reject(err);
      };
      document.body.appendChild(cdnScript);
    };
    document.body.appendChild(script);
  });

  return ckeditorScriptPromise;
}

export const CkeditorField: React.FC<CkeditorFieldProps> = ({
  value = '',
  onChange,
  placeholder = 'Nhập nội dung chi tiết bài viết tại đây...',
  minHeight = 320,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const editorInstanceRef = useRef<any>(null);
  const onChangeRef = useRef(onChange);
  const latestValueRef = useRef<string>(value || '');
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [isImageModalOpen, setIsImageModalOpen] = useState<boolean>(false);
  const [imageUrl, setImageUrl] = useState<string>('');
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);

  onChangeRef.current = onChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let isMounted = true;
    const mountEl = document.createElement('div');
    host.appendChild(mountEl);

    let createdEditor: any = null;

    const createPromise = loadClassicEditorScript().then((ClassicEditor) => {
      if (!isMounted || !mountEl.parentNode) {
        return null;
      }
      return ClassicEditor.create(mountEl, {
        placeholder,
        toolbar: {
          items: [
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
          shouldNotGroupWhenFull: true,
        },
        heading: {
          options: [
            { model: 'paragraph', title: 'Đoạn văn bản (Paragraph)', class: 'ck-heading_paragraph' },
            { model: 'heading1', view: 'h1', title: 'Tiêu đề 1 (H1)', class: 'ck-heading_heading1' },
            { model: 'heading2', view: 'h2', title: 'Tiêu đề 2 (H2)', class: 'ck-heading_heading2' },
            { model: 'heading3', view: 'h3', title: 'Tiêu đề 3 (H3)', class: 'ck-heading_heading3' },
          ],
        },
        table: {
          contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells'],
        },
      });
    });

    createPromise
      .then((editor) => {
        if (!editor) {
          mountEl.remove();
          return;
        }
        if (!isMounted) {
          editor.destroy().catch(() => {}).finally(() => mountEl.remove());
          return;
        }

        createdEditor = editor;
        editorInstanceRef.current = editor;

        const initial = latestValueRef.current || '';
        if (initial && editor.getData() !== initial) {
          editor.setData(initial);
        }

        editor.model.document.on('change:data', () => {
          const data = editor.getData();
          latestValueRef.current = data;
          if (onChangeRef.current) {
            onChangeRef.current(data);
          }
        });

        setLoading(false);
      })
      .catch((error) => {
        console.error('Lỗi khi khởi tạo CKEditor 5:', error);
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
      if (editorInstanceRef.current === createdEditor) {
        editorInstanceRef.current = null;
      }
      if (createdEditor) {
        const toDestroy = createdEditor;
        createdEditor = null;
        toDestroy.destroy().catch(() => {}).finally(() => mountEl.remove());
      }
    };
  }, [placeholder]);

  useEffect(() => {
    latestValueRef.current = value || '';
    const editor = editorInstanceRef.current;
    if (editor) {
      const currentData = editor.getData();
      if (value !== undefined && value !== currentData) {
        editor.setData(value || '');
      }
    }
  }, [value]);

  const insertImageHtml = (url: string) => {
    const editor = editorInstanceRef.current;
    if (!editor) {
      message.warning('Trình soạn thảo chưa sẵn sàng, vui lòng thử lại!');
      return;
    }
    const currentData = editor.getData();
    const imgTag = `<p><img src="${url}" alt="Ảnh minh họa bài viết" style="max-width: 100%; border-radius: 8px; margin: 8px 0;" /></p>`;
    editor.setData(currentData + imgTag);
    const updated = editor.getData();
    latestValueRef.current = updated;
    if (onChangeRef.current) {
      onChangeRef.current(updated);
    }
  };

  const handleInsertImageUrl = () => {
    if (!imageUrl.trim()) {
      message.warning('Vui lòng nhập đường dẫn hình ảnh hợp lệ');
      return;
    }
    insertImageHtml(imageUrl.trim());
    message.success('Đã chèn hình ảnh vào nội dung bài viết!');
    setImageUrl('');
    setIsImageModalOpen(false);
  };

  const handleUploadInlineImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      message.error('Dung lượng ảnh tối đa 10MB!');
      return;
    }

    setUploadingImage(true);
    try {
      const res = await postApi.uploadPostImage(file);
      const uploadedUrl = res?.data?.url;
      if (!uploadedUrl) {
        throw new Error('Không nhận được URL ảnh từ Cloudinary');
      }
      insertImageHtml(uploadedUrl);
      message.success('Đã tải ảnh lên Cloudinary và chèn vào nội dung!');
      setIsImageModalOpen(false);
    } catch (err: any) {
      message.error(err.response?.data?.message || err.message || 'Tải ảnh lên thất bại');
    } finally {
      setUploadingImage(false);
    }
  };

  return (
    <div className="ckeditor5-wrapper relative rounded-xl overflow-hidden border border-gray-200 bg-white">
      {/* Toolbar phụ trợ bên ngoài giống mẫu CVHT, tránh lồng form/input ẩn vào Form chính */}
      <div className="bg-gray-50 border-b border-gray-200 px-3 py-1.5 flex items-center justify-between text-xs text-gray-600">
        <span className="font-semibold text-purple-700 flex items-center gap-1.5">
          <Link2 size={14} /> Soạn thảo nội dung chuyên nghiệp với CKEditor 5
        </span>
        <Button
          htmlType="button"
          size="small"
          icon={<ImagePlus size={14} className="text-purple-600" />}
          onClick={() => setIsImageModalOpen(true)}
          className="text-xs flex items-center gap-1 bg-white hover:border-purple-500 font-medium"
        >
          Chèn ảnh vào bài viết
        </Button>
      </div>

      {loading && (
        <div className="flex flex-col items-center justify-center p-8 bg-gray-50/50">
          <Spin size="default" />
          <span className="text-xs text-gray-500 mt-2">Đang tải trình soạn thảo CKEditor 5...</span>
        </div>
      )}

      <div style={{ minHeight: `${minHeight}px` }}>
        <div ref={hostRef} />
      </div>

      <Modal
        title={
          <div className="flex items-center gap-2 text-purple-700 font-semibold">
            <ImagePlus size={18} />
            <span>Chèn hình ảnh vào nội dung bài viết</span>
          </div>
        }
        open={isImageModalOpen}
        onCancel={() => setIsImageModalOpen(false)}
        footer={null}
        destroyOnHidden
      >
        <input
          ref={imageFileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={handleUploadInlineImage}
        />

        <Tabs
          items={[
            {
              key: 'upload',
              label: 'Tải ảnh từ máy (Cloudinary)',
              children: (
                <div className="space-y-3 py-2 text-center">
                  <div className="p-6 border-2 border-dashed border-purple-200 rounded-xl bg-purple-50/40 space-y-2">
                    <UploadCloud size={28} className="text-purple-600 mx-auto" />
                    <div className="text-xs text-gray-600">
                      Chọn ảnh từ máy tính để tự động lưu lên Cloudinary và chèn trực tiếp vào nội dung bài viết.
                    </div>
                    <Button
                      type="primary"
                      htmlType="button"
                      loading={uploadingImage}
                      onClick={() => imageFileInputRef.current?.click()}
                      className="bg-purple-600 hover:bg-purple-700 font-semibold"
                    >
                      Chọn ảnh từ máy tính
                    </Button>
                  </div>
                </div>
              ),
            },
            {
              key: 'url',
              label: 'Chèn bằng đường dẫn URL',
              children: (
                <div className="space-y-3 py-2">
                  <div className="text-xs text-gray-500">
                    Dán đường link hình ảnh trực tiếp (Cloudinary, Unsplash, v.v.):
                  </div>
                  <Input
                    placeholder="https://example.com/image.png"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    onPressEnter={(e) => {
                      e.preventDefault();
                      handleInsertImageUrl();
                    }}
                  />
                  {imageUrl && (
                    <div className="p-2 border rounded bg-gray-50 text-center">
                      <span className="text-[11px] text-gray-400 block mb-1">Xem trước ảnh:</span>
                      <img
                        src={imageUrl}
                        alt="Preview"
                        className="max-h-40 max-w-full mx-auto rounded object-contain"
                      />
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <Button htmlType="button" onClick={() => setIsImageModalOpen(false)}>
                      Hủy
                    </Button>
                    <Button
                      type="primary"
                      htmlType="button"
                      onClick={handleInsertImageUrl}
                      className="bg-purple-600 hover:bg-purple-700 font-semibold"
                    >
                      Chèn Ảnh
                    </Button>
                  </div>
                </div>
              ),
            },
          ]}
        />
      </Modal>

      <style>{`
        .ckeditor5-wrapper .ck-editor__editable {
          min-height: ${minHeight}px;
          border-bottom-left-radius: 10px !important;
          border-bottom-right-radius: 10px !important;
          font-family: inherit;
        }
        .ckeditor5-wrapper .ck.ck-toolbar {
          border-top: none !important;
          border-left: none !important;
          border-right: none !important;
          border-bottom: 1px solid #e5e7eb !important;
          background: #fcfcfc !important;
        }
        .ckeditor5-wrapper .ck.ck-content {
          padding: 1rem 1.25rem;
          line-height: 1.65;
        }
      `}</style>
    </div>
  );
};

import React, { useCallback, useId, useState } from 'react';
import { AlertCircle, ArrowUp, Plus } from 'lucide-react';
import './homepageControls.css';

interface DropzoneProps {
  onFileSelect: (file: File) => void;
  disabled?: boolean;
}

export const Dropzone: React.FC<DropzoneProps> = ({ onFileSelect, disabled }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const descriptionId = useId();

  const validateAndSelect = (file: File | undefined) => {
    setError(null);
    if (!file) return;

    if (!file.name.endsWith('.docx')) {
      setError("Vui lòng tải lên định dạng .docx");
      return;
    }

    onFileSelect(file);
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  }, [disabled]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;

    const files = Array.from(e.dataTransfer.files) as File[];
    validateAndSelect(files[0]);
  }, [disabled]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) as File[] : [];
    validateAndSelect(files[0]);
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="df-home-dropzone"
      data-dragging={isDragging || undefined}
      data-disabled={disabled || undefined}
      data-error={Boolean(error) || undefined}
    >
      <input
        type="file"
        accept=".docx"
        onChange={handleFileInput}
        disabled={disabled}
        aria-label="Chọn tệp từ máy tính"
        aria-describedby={descriptionId}
      />

      {error ? (
        <span className="df-home-dropzone-error-icon" aria-hidden="true">
          <AlertCircle />
        </span>
      ) : (
        <span className="df-home-word-icon" aria-hidden="true">
          <span className="df-home-word-page" />
          <span className="df-home-word-letter">W</span>
          <span className="df-home-word-arrow"><ArrowUp /></span>
        </span>
      )}

      <div className="df-home-dropzone-copy">
        <h3>{error ? 'Định dạng không hợp lệ' : 'Kéo thả hoặc chọn tài liệu'}</h3>
        <p id={descriptionId} role={error ? 'alert' : undefined}>
          {error || 'Hỗ trợ định dạng .docx (Microsoft Word)'}
        </p>
      </div>

      {!error && (
        <span className="df-home-file-cta" aria-hidden="true">
          <Plus />
          Chọn tệp từ máy tính
        </span>
      )}
    </div>
  );
};

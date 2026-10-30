import React, { useEffect } from 'react';
import { X, Trash2, Loader2 } from 'lucide-react';

export default function ConfirmationModal({
  isOpen,
  title = 'Delete this file?',
  message = 'Are you sure you want to delete this document? This action cannot be undone.',
  confirmText = 'Delete File',
  cancelText = 'Cancel',
  confirmVariant = 'danger',
  isLoading = false,
  loadingText = 'Deleting...',
  onClose,
  onConfirm
}) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isLoading && onClose) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget && !isLoading && onClose) {
      onClose();
    }
  };

  return (
    <div className="modal-overlay" onClick={handleBackdropClick}>
      <div
        className="modal-container"
        style={{ maxWidth: '420px' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
      >
        <div className="modal-header">
          <div
            className="modal-title"
            id="confirm-modal-title"
            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <Trash2 size={20} color="#ef4444" />
            <span>{title}</span>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={() => {
              if (!isLoading && onClose) onClose();
            }}
            disabled={isLoading}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: '1.5', margin: 0 }}>
            {message}
          </p>
        </div>

        <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            disabled={isLoading}
          >
            {cancelText}
          </button>
          <button
            type="button"
            className={confirmVariant === 'danger' ? 'btn btn-danger btn-sm' : 'btn btn-primary btn-sm'}
            onClick={() => {
              if (!isLoading && onConfirm) {
                onConfirm();
              }
            }}
            disabled={isLoading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            {isLoading ? (
              <>
                <Loader2 size={15} style={{ animation: 'spin 0.8s linear infinite' }} />
                <span>{loadingText}</span>
              </>
            ) : (
              confirmText
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

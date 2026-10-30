import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  FileCode,
  FileArchive,
  File,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  RotateCcw
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useDocs } from '../context/DocContext';
import { detectFileType, formatFileSize, sanitizeUploadError } from '../services/api';

export default function UploadFile({ onUploadSuccess }) {
  const { refreshData } = useDocs();

  const [selectedFile, setSelectedFile] = useState(null);
  const [fileDetails, setFileDetails] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [error, setError] = useState('');

  const fileInputRef = useRef(null);

  const renderTypeIcon = (type) => {
    switch (type) {
      case 'pdf':
        return <FileText size={22} color="#ef4444" />;
      case 'image':
        return <ImageIcon size={22} color="#10b981" />;
      case 'docx':
        return <FileText size={22} color="#3b82f6" />;
      case 'spreadsheet':
        return <FileSpreadsheet size={22} color="#059669" />;
      case 'code':
        return <FileCode size={22} color="#f59e0b" />;
      case 'zip':
        return <FileArchive size={22} color="#8b5cf6" />;
      default:
        return <File size={22} color="#6366f1" />;
    }
  };

  const performUpload = async (file) => {
    if (!file) return;

    if (!supabase) {
      setError('Storage service is temporarily unavailable.');
      return;
    }

    setIsUploading(true);
    setProgress(15);
    setStatusMessage('Uploading document...');
    setError('');
    setUploadSuccess(false);

    try {
      // 1. Verify user has an authenticated session
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (!user || userError) {
        setError('Authentication required. Please sign in before uploading.');
        setIsUploading(false);
        return;
      }

      setProgress(40);
      setStatusMessage('Uploading document...');

      // 2. Storage upload path prefixed with authenticated user ID
      const cleanFileName = file.name.replace(/\s+/g, '_');
      const uniqueFileName = `${Date.now()}_${cleanFileName}`;
      const filePath = `${user.id}/${uniqueFileName}`;

      // 3. Upload the actual file to Storage bucket "documents"
      const { data: storageData, error: storageError } = await supabase.storage
        .from('documents')
        .upload(filePath, file, {
          contentType: file.type || 'application/octet-stream',
          upsert: false
        });

      if (storageError) {
        console.error('Storage Upload Error:', storageError);
        setError(sanitizeUploadError(storageError));
        setIsUploading(false);
        return;
      }

      // 4. Wait for Storage upload to succeed, then show progress
      setProgress(75);
      setStatusMessage('Saving document metadata...');

      // 5. Insert the file metadata into public.documents with user_id, storage_path, and mime_type
      const { error: dbError } = await supabase
        .from('documents')
        .insert({
          user_id: user.id,
          file_name: file.name,
          storage_path: filePath,
          mime_type: file.type || 'application/octet-stream',
          file_size: file.size,
        });

      // 6. Check and display user-friendly error if insert fails
      if (dbError) {
        console.error('Database Insert Error:', dbError);
        setError(sanitizeUploadError(dbError));
        setIsUploading(false);
        return;
      }

      setProgress(100);
      setUploadSuccess(true);
      setIsUploading(false);
      setStatusMessage('File uploaded successfully!');

      if (refreshData) {
        await refreshData();
      }

      if (onUploadSuccess) {
        onUploadSuccess({ filePath, fileName: file.name });
      }

      // Auto-reset after short delay so user can upload another document seamlessly
      setTimeout(() => {
        handleReset();
      }, 3000);
    } catch (err) {
      console.error('Upload error in component:', err);
      setIsUploading(false);
      setError(sanitizeUploadError(err));
    }
  };

  const handleFileSelect = (file) => {
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      setError('File exceeds maximum size limit of 50 MB.');
      return;
    }

    const detectedType = detectFileType(file.name, file.type);
    const formattedSize = formatFileSize(file.size);

    setSelectedFile(file);
    setFileDetails({
      name: file.name,
      size: file.size,
      sizeFormatted: formattedSize,
      type: detectedType
    });
    setError('');

    // Directly upload to backend without intermediate confirmation prompt
    performUpload(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setFileDetails(null);
    setProgress(0);
    setStatusMessage('');
    setIsUploading(false);
    setUploadSuccess(false);
    setError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="upload-file-widget glass-card" style={{ padding: '1.5rem', marginBottom: '2rem', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
      {/* Upload Zone (shown when no file is active or in idle state) */}
      {!selectedFile && (
        <div
          className={`upload-drop-area ${isDragging ? 'drag-active' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: `2px dashed ${isDragging ? '#6366f1' : 'rgba(255, 255, 255, 0.15)'}`,
            borderRadius: '12px',
            padding: '2rem 1.5rem',
            textAlign: 'center',
            cursor: 'pointer',
            backgroundColor: isDragging ? 'rgba(99, 102, 241, 0.08)' : 'rgba(255, 255, 255, 0.02)',
            transition: 'all 0.2s ease'
          }}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => e.target.files && handleFileSelect(e.target.files[0])}
            style={{ display: 'none' }}
          />
          <div style={{ display: 'inline-flex', padding: '12px', borderRadius: '50%', background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8', marginBottom: '0.75rem' }}>
            <UploadCloud size={30} />
          </div>
          <h3 style={{ fontSize: '1.05rem', fontWeight: '600', color: 'var(--text-main)', marginBottom: '0.35rem' }}>
            Click to upload or drag & drop files here
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
            Supports PDF, DOCX, PNG, JPG, XLSX, ZIP (Max 50MB)
          </p>
        </div>
      )}

      {/* Selected File Details & Upload Progress State */}
      {selectedFile && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.85rem 1rem', background: 'rgba(255, 255, 255, 0.04)', borderRadius: '10px', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
              {renderTypeIcon(fileDetails?.type)}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: '600', fontSize: '0.95rem', color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {fileDetails?.name}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {fileDetails?.sizeFormatted} • {fileDetails?.type.toUpperCase()}
                </div>
              </div>
            </div>

            {!isUploading && (
              <button
                type="button"
                onClick={handleReset}
                className="btn-icon"
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                title="Upload another file"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {/* Clean Progress bar while uploading */}
          {isUploading && (
            <div style={{ marginBottom: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.45rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#a5b4fc', fontWeight: '500' }}>
                  <Loader2 size={14} className="spin" />
                  {statusMessage || 'Uploading document...'}
                </span>
                <span style={{ fontWeight: '600', color: 'var(--text-main)' }}>{progress}%</span>
              </div>
              <div style={{ height: '6px', width: '100%', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '999px', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${progress}%`,
                    background: 'linear-gradient(90deg, #6366f1, #38bdf8)',
                    transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                  }}
                />
              </div>
            </div>
          )}

          {/* Success Banner */}
          {uploadSuccess && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.85rem 1.15rem', background: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '8px', color: '#34d399', fontSize: '0.88rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <CheckCircle2 size={18} />
                <span style={{ fontWeight: '500' }}>File uploaded successfully!</span>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.78rem', padding: '0.25rem 0.6rem' }}
              >
                Upload another
              </button>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.75rem 1rem', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '8px', color: '#f87171', fontSize: '0.85rem', marginBottom: '1rem' }}>
                <AlertCircle size={18} flexShrink={0} />
                <span>{error}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleReset}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => performUpload(selectedFile)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <RotateCcw size={14} />
                  <span>Try Again</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

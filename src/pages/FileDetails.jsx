import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Trash2,
  Star,
  Sparkles,
  FileText,
  Calendar,
  User,
  Bot,
  ExternalLink,
  Loader2,
  AlertTriangle,
  Info,
  Maximize2
} from 'lucide-react';
import { docService } from '../services/api';
import { useDocs } from '../context/DocContext';
import { supabase } from '../lib/supabaseClient';
import ConfirmationModal from '../components/ConfirmationModal';
import AIChatPanel from '../components/AIChatPanel';

export default function FileDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const {
    deleteFile,
    isAiChatOpen,
    openAiChat,
    toggleAiChat,
    activeSummaries,
    setDocSummary,
    dismissedPrompts,
    dismissPromptForDoc,
    appendChatMessage,
    showToast
  } = useDocs();

  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pdfUrl, setPdfUrl] = useState('');
  const [urlLoading, setUrlLoading] = useState(true);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSummarizingDoc, setIsSummarizingDoc] = useState(false);

  const docId = file?.id || file?.fileId || file?.filePath || id;
  const isPdf = file?.type === 'pdf' || (file?.fileName && file.fileName.toLowerCase().endsWith('.pdf'));
  const isImage = file?.type === 'image' || (file?.fileName && /\.(png|jpe?g|webp|gif|svg)$/i.test(file.fileName));

  // 1. Fetch file record and establish signed preview URL
  useEffect(() => {
    let isMounted = true;

    const fetchFileAndPreview = async () => {
      setLoading(true);
      setUrlLoading(true);

      try {
        const decodedId = decodeURIComponent(id);
        const res = await docService.getFileById(decodedId);
        const doc = res.data;

        if (!isMounted) return;
        setFile(doc);

        // Open AI chat panel automatically on desktop when opening document
        if (window.innerWidth >= 1024) {
          openAiChat(doc);
        }

        // Generate fresh secure signed URL for private bucket preview
        let preview = doc.signedUrl || doc.publicUrl || '';
        const storagePath = doc.storage_path || doc.filePath;

        if (supabase && storagePath) {
          try {
            const { data: signedData } = await supabase.storage
              .from('documents')
              .createSignedUrl(storagePath, 3600);
            if (signedData?.signedUrl) {
              preview = signedData.signedUrl;
            }
          } catch (signErr) {
            console.warn('Could not generate signed URL:', signErr);
          }
        }

        if (isMounted) {
          setPdfUrl(preview);
          setUrlLoading(false);
        }
      } catch (err) {
        console.error('File load error in FileDetails:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchFileAndPreview();

    return () => {
      isMounted = false;
    };
  }, [id, openAiChat]);

  // 2. Star Toggle
  const handleToggleStar = async () => {
    if (!file) return;
    try {
      const updated = await docService.toggleStar(file.fileId);
      setFile((prev) => ({ ...prev, starred: updated.data.starred }));
      showToast(updated.data.starred ? 'Starred document' : 'Unstarred document', 'info');
    } catch (err) {
      console.error('Failed to star:', err);
    }
  };

  // 3. Real Local File Download
  const handleDownload = async () => {
    if (!file) return;
    showToast(`Downloading ${file.fileName}...`, 'info');
    const ok = await docService.downloadFileLocally(file);
    if (!ok) {
      showToast('Download failed. Please try again.', 'error');
    }
  };

  // 4. Delete File
  const handleConfirmDelete = async () => {
    if (isDeleting || !file) return;
    setIsDeleting(true);
    try {
      await deleteFile(file);
      setDeleteModalOpen(false);
      showToast('Document deleted successfully', 'success');
      navigate('/files');
    } catch (err) {
      console.error('Delete error in FileDetails:', err);
      showToast('Failed to delete document', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // 5. Automatic Summarize / Describe Prompt Actions
  const showSummarizePrompt =
    file &&
    (isPdf || isImage) &&
    !activeSummaries[docId] &&
    !dismissedPrompts[docId];

  const handleTriggerSummarize = async () => {
    if (!docId || isSummarizingDoc) return;

    openAiChat(file);
    setIsSummarizingDoc(true);

    const promptMessage = isImage
      ? 'Please analyze and describe this image.'
      : 'Please provide a structured summary of this document.';

    appendChatMessage(docId, {
      sender: 'user',
      text: promptMessage
    });

    try {
      const res = await docService.summarizeDocument(docId);
      const summaryText = res?.summary || (isImage ? 'No image description could be generated.' : 'No summary could be generated.');

      setDocSummary(docId, summaryText);

      appendChatMessage(docId, {
        sender: 'ai',
        text: summaryText,
        isSummary: true
      });
      showToast(isImage ? 'Image analyzed successfully' : 'AI summary generated successfully', 'success');
    } catch (err) {
      console.error('Auto-summarization failed:', err);
      appendChatMessage(docId, {
        sender: 'ai',
        text: err.message || (isImage ? 'Unable to analyze image at this time.' : 'Unable to generate summary at this time.'),
        isError: true,
        canRetry: true,
        actionType: 'summarize'
      });
      showToast(err.message || 'Analysis failed', 'error');
    } finally {
      setIsSummarizingDoc(false);
    }
  };

  if (loading) {
    return (
      <div className="page-wrapper fade-in" style={{ textAlign: 'center', padding: '6rem 2rem' }}>
        <Loader2 size={36} className="spin-slow" style={{ color: '#818cf8', margin: '0 auto 1.5rem auto' }} />
        <h3 style={{ fontSize: '1.2rem', marginBottom: '0.5rem' }}>Opening Document...</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Retrieving metadata and establishing private storage session.
        </p>
      </div>
    );
  }

  if (!file) {
    return (
      <div className="page-wrapper fade-in">
        <div className="glass-card" style={{ padding: '3.5rem 2rem', textAlign: 'center', maxWidth: '520px', margin: '3rem auto' }}>
          <AlertTriangle size={48} color="#f87171" style={{ marginBottom: '1rem', opacity: 0.8 }} />
          <h2 style={{ fontSize: '1.35rem', marginBottom: '0.5rem' }}>Document Not Found</h2>
          <p style={{ color: 'var(--text-muted)', margin: '0.75rem 0 1.75rem 0', lineHeight: '1.5' }}>
            The requested document could not be located in your cloud storage. It may have been moved or removed.
          </p>
          <Link to="/files" className="btn btn-primary">
            Back to My Files
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-wrapper fade-in file-details-page">
      {/* Top Bar Navigation & Actions */}
      <div className="viewer-top-bar">
        <div className="viewer-top-left">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              if (window.history.state && window.history.state.idx > 0) {
                navigate(-1);
              } else {
                navigate('/files');
              }
            }}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            title="Go back"
          >
            <ArrowLeft size={15} />
            <span>Back</span>
          </button>

          <div className="viewer-file-title-wrap">
            <h1 className="viewer-file-title" title={file.fileName}>
              {file.fileName}
            </h1>
            <div className="viewer-file-meta-row">
              <span className={`badge badge-${file.type}`}>{file.type.toUpperCase()}</span>
              {file.sizeFormatted && <span className="viewer-meta-text">{file.sizeFormatted}</span>}
              {file.category && file.category !== 'General' && (
                <span className="viewer-meta-text category-tag">{file.category}</span>
              )}
            </div>
          </div>
        </div>

        <div className="viewer-top-right">
          {/* AI Assistant Toggle Button */}
          <button
            type="button"
            className={`btn btn-sm ${isAiChatOpen ? 'btn-primary' : 'btn-secondary'} viewer-ai-toggle-btn`}
            onClick={toggleAiChat}
            title={isAiChatOpen ? 'Close DocFlow AI panel' : 'Open DocFlow AI Assistant'}
            aria-label="Toggle DocFlow AI Assistant"
            id="viewer-ai-toggle-btn"
          >
            <Bot size={16} />
            <span>DocFlow AI</span>
            <span className="ai-dot-pulse"></span>
          </button>

          <button
            type="button"
            className={`btn-icon ${file.starred ? 'starred' : ''}`}
            onClick={handleToggleStar}
            title={file.starred ? 'Unstar' : 'Star'}
            aria-label={file.starred ? 'Unstar file' : 'Star file'}
          >
            <Star
              size={17}
              fill={file.starred ? '#f59e0b' : 'none'}
              color={file.starred ? '#f59e0b' : 'var(--text-muted)'}
            />
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleDownload}
            title="Download document to device"
          >
            <Download size={15} />
            <span className="desktop-only-text">Download</span>
          </button>

          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setDeleteModalOpen(true)}
            title="Delete document"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {/* Main Split Layout: Document Viewer + Right-Side AI Chat Card */}
      <div className={`viewer-split-container ${isAiChatOpen ? 'with-ai-open' : 'with-ai-closed'}`}>
        {/* Left / Center Column: Document Viewer Canvas */}
        <div className="viewer-canvas-column">
          {/* Automatic Summarization Prompt Banner */}
          {showSummarizePrompt && (
            <div className="ai-summarize-prompt-banner fade-in" id="summarize-prompt-banner">
              <div className="prompt-banner-left">
                <div className="prompt-banner-icon">
                  <Sparkles size={18} color="#818cf8" />
                </div>
                <div>
                  <div className="prompt-banner-title">
                    {isImage
                      ? 'Would you like me to describe this image?'
                      : 'Would you like me to summarize this document?'}
                  </div>
                  <div className="prompt-banner-subtitle">
                    {isImage
                      ? `DocFlow AI can analyze "${file.fileName}" with Gemini to extract visual details, text, and objects.`
                      : `DocFlow AI can analyze "${file.fileName}" with Gemini to extract key takeaways.`}
                  </div>
                </div>
              </div>
              <div className="prompt-banner-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm prompt-btn-summarize"
                  onClick={handleTriggerSummarize}
                  disabled={isSummarizingDoc}
                >
                  {isSummarizingDoc ? (
                    <>
                      <Loader2 size={14} className="spin-slow" />
                      <span>{isImage ? 'Analyzing image...' : 'Reading document...'}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      <span>{isImage ? 'Describe Image' : 'Summarize'}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm prompt-btn-dismiss"
                  onClick={() => dismissPromptForDoc(docId)}
                  disabled={isSummarizingDoc}
                >
                  Not now
                </button>
              </div>
            </div>
          )}

          {/* Actual Document Content Display */}
          <div className="viewer-frame-card">
            {isPdf ? (
              urlLoading ? (
                <div className="viewer-loading-box">
                  <Loader2 size={32} className="spin-slow" style={{ color: '#818cf8' }} />
                  <span>Loading PDF content...</span>
                </div>
              ) : pdfUrl ? (
                <div className="pdf-iframe-container">
                  <iframe
                    src={`${pdfUrl}#toolbar=1&navpanes=0`}
                    title={file.fileName}
                    className="pdf-viewer-iframe"
                    id="docflow-pdf-viewer"
                  />
                </div>
              ) : (
                <div className="viewer-fallback-card">
                  <FileText size={48} color="#818cf8" style={{ marginBottom: '1rem', opacity: 0.8 }} />
                  <h3>Preview Unavailable</h3>
                  <p style={{ color: 'var(--text-muted)', margin: '0.75rem 0 1.5rem 0' }}>
                    Unable to generate a preview stream for this document. You can download it directly.
                  </p>
                  <button type="button" className="btn btn-primary" onClick={handleDownload}>
                    <Download size={16} />
                    <span>Download PDF</span>
                  </button>
                </div>
              )
            ) : isImage ? (
              <div className="image-viewer-container">
                <img
                  src={pdfUrl}
                  alt={file.fileName}
                  className="doc-image-preview"
                />
              </div>
            ) : (
              /* Non-previewable Format Fallback */
              <div className="viewer-fallback-card">
                <div className="fallback-icon-wrap">
                  <FileText size={52} color="#6366f1" />
                </div>
                <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>
                  Preview Not Supported for {file.type.toUpperCase()}
                </h3>
                <p style={{ color: 'var(--text-muted)', maxWidth: '440px', margin: '0 auto 1.5rem auto', lineHeight: '1.5', fontSize: '0.9rem' }}>
                  This file format cannot be displayed natively inside the browser viewer. You can securely download and open it in your desktop application.
                </p>
                <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary" onClick={handleDownload}>
                    <Download size={16} />
                    <span>Download {file.fileName}</span>
                  </button>
                  {pdfUrl && (
                    <a
                      href={pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary"
                    >
                      <ExternalLink size={15} />
                      <span>Open Externally</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Docked AI Assistant Panel */}
        <div className="viewer-ai-column">
          <AIChatPanel
            activeFile={file}
            isDocked={true}
            onClose={() => toggleAiChat()}
          />
        </div>
      </div>

      {/* Confirmation Modal for File Deletion */}
      <ConfirmationModal
        isOpen={deleteModalOpen}
        title="Delete this document?"
        message={`Are you sure you want to permanently delete "${file.fileName}"? This action cannot be undone.`}
        confirmText="Delete File"
        cancelText="Cancel"
        confirmVariant="danger"
        isLoading={isDeleting}
        loadingText="Deleting..."
        onClose={() => {
          if (!isDeleting) setDeleteModalOpen(false);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

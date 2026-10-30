import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  X,
  Send,
  Sparkles,
  FileText,
  Loader2,
  RefreshCw,
  AlertCircle,
  Copy,
  Check
} from 'lucide-react';
import { useDocs } from '../context/DocContext';
import { docService } from '../services/api';

/**
 * Lightweight, safe parser for Gemini structured responses (headings, bullets, bold)
 */
function FormattedAiResponse({ text }) {
  if (!text) return null;

  const lines = text.split('\n');
  const blocks = [];
  let currentList = [];

  const flushList = () => {
    if (currentList.length > 0) {
      blocks.push({ type: 'list', items: [...currentList] });
      currentList = [];
    }
  };

  const formatInline = (str) => {
    const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
    const splitTokens = str.split(tokenRegex);

    return splitTokens.map((segment, idx) => {
      if (segment.startsWith('**') && segment.endsWith('**')) {
        return <strong key={idx}>{segment.slice(2, -2)}</strong>;
      }
      if (segment.startsWith('`') && segment.endsWith('`')) {
        return <code key={idx} className="ai-inline-code">{segment.slice(1, -1)}</code>;
      }
      if (segment.startsWith('*') && segment.endsWith('*') && segment.length > 2) {
        return <em key={idx}>{segment.slice(1, -1)}</em>;
      }
      return segment;
    });
  };

  lines.forEach((line) => {
    const trimmed = line.trim();

    if (!trimmed) {
      flushList();
      return;
    }

    if (trimmed.startsWith('### ')) {
      flushList();
      blocks.push({ type: 'h3', content: trimmed.replace(/^###\s+/, '') });
    } else if (trimmed.startsWith('## ')) {
      flushList();
      blocks.push({ type: 'h2', content: trimmed.replace(/^##\s+/, '') });
    } else if (trimmed.startsWith('# ')) {
      flushList();
      blocks.push({ type: 'h1', content: trimmed.replace(/^#\s+/, '') });
    } else if (trimmed.startsWith('* ') || trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
      currentList.push(trimmed.replace(/^[*•-]\s+/, ''));
    } else if (/^\d+\.\s+/.test(trimmed)) {
      currentList.push(trimmed.replace(/^\d+\.\s+/, ''));
    } else {
      flushList();
      blocks.push({ type: 'p', content: trimmed });
    }
  });

  flushList();

  return (
    <div className="ai-formatted-content">
      {blocks.map((block, idx) => {
        if (block.type === 'h1' || block.type === 'h2') {
          return (
            <h4 key={idx} className="ai-heading">
              {formatInline(block.content)}
            </h4>
          );
        }
        if (block.type === 'h3') {
          return (
            <h5 key={idx} className="ai-subheading">
              {formatInline(block.content)}
            </h5>
          );
        }
        if (block.type === 'list') {
          return (
            <ul key={idx} className="ai-bullet-list">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{formatInline(item)}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={idx} className="ai-paragraph">
            {formatInline(block.content)}
          </p>
        );
      })}
    </div>
  );
}

export default function AIChatPanel({
  activeFile,
  isDocked = true,
  onClose = null
}) {
  const {
    isAiChatOpen,
    closeAiChat,
    chatHistory,
    appendChatMessage,
    activeSummaries,
    setDocSummary,
    dismissedPrompts,
    dismissPromptForDoc
  } = useDocs();

  const [inputQuestion, setInputQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('Reading document...');
  const [copiedIndex, setCopiedIndex] = useState(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const docId = activeFile?.id || activeFile?.fileId || activeFile?.filePath || '';
  const isImage =
    activeFile?.type === 'image' ||
    (activeFile?.fileName && /\.(png|jpe?g|webp|gif|svg)$/i.test(activeFile.fileName));
  const currentMessages = docId && chatHistory[docId] ? chatHistory[docId] : [];
  const currentSummary = docId ? activeSummaries[docId] : null;

  // Auto-scroll to bottom of messages
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [currentMessages, isLoading]);

  // Focus input when opened
  useEffect(() => {
    if (isAiChatOpen && inputRef.current) {
      const timer = setTimeout(() => inputRef.current?.focus(), 150);
      return () => clearTimeout(timer);
    }
  }, [isAiChatOpen]);

  const handleClose = () => {
    if (onClose) {
      onClose();
    } else {
      closeAiChat();
    }
  };

  // Perform AI Summarization / Description using backend
  const handleRequestSummary = async () => {
    if (!docId || isLoading) return;

    setIsLoading(true);
    setLoadingStep(isImage ? 'Analyzing image with Gemini...' : 'Reading document text...');

    const promptMessage = isImage
      ? 'Please analyze and describe this image.'
      : 'Please provide a structured summary of this document.';

    appendChatMessage(docId, {
      sender: 'user',
      text: promptMessage
    });

    try {
      setLoadingStep(isImage ? 'Formulating visual summary with Gemini...' : 'Generating summary with Gemini...');
      const res = await docService.summarizeDocument(docId);
      const summaryText = res?.summary || (isImage ? 'No image description could be generated.' : 'No summary could be generated.');

      setDocSummary(docId, summaryText);

      appendChatMessage(docId, {
        sender: 'ai',
        text: summaryText,
        isSummary: true
      });
    } catch (err) {
      console.error('AI Analysis failed:', err);
      appendChatMessage(docId, {
        sender: 'ai',
        text: err.message || (isImage ? 'Unable to analyze image at this time.' : 'Unable to summarize this document at this time.'),
        isError: true,
        canRetry: true,
        actionType: 'summarize'
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Ask Question via real backend document-ai
  const handleAskQuestion = async (customQuestion = null) => {
    const questionText = (customQuestion || inputQuestion).trim();
    if (!questionText || !docId || isLoading) return;

    setInputQuestion('');
    setIsLoading(true);
    setLoadingStep(isImage ? 'Inspecting image context...' : 'Analyzing document context...');

    appendChatMessage(docId, {
      sender: 'user',
      text: questionText
    });

    try {
      setLoadingStep(isImage ? 'Formulating visual answer with Gemini...' : 'Formulating answer with Gemini...');
      const res = await docService.askDocumentQuestion(docId, questionText);
      const answerText = res?.answer || (isImage ? 'No visual answer could be retrieved from the image.' : 'No answer could be retrieved from the document.');

      appendChatMessage(docId, {
        sender: 'ai',
        text: answerText
      });
    } catch (err) {
      console.error('AI Q&A failed:', err);
      appendChatMessage(docId, {
        sender: 'ai',
        text: err.message || 'Failed to analyze your question.',
        isError: true,
        canRetry: true,
        failedQuestion: questionText,
        actionType: 'qa'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRetry = (msg) => {
    if (msg.actionType === 'summarize') {
      handleRequestSummary();
    } else if (msg.failedQuestion) {
      handleAskQuestion(msg.failedQuestion);
    }
  };

  const handleCopyText = (text, idx) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const suggestedPrompts = isImage
    ? [
        'Describe this image',
        'Extract all text from this image',
        'List the main visual objects',
        'What is the context of this image?'
      ]
    : [
        'Summarize this document',
        'List the main points',
        'Explain diagrams & charts',
        'Explain this in simple words'
      ];

  const handlePromptClick = (prompt) => {
    if (prompt === 'Summarize this document' || prompt === 'Describe this image') {
      handleRequestSummary();
    } else {
      handleAskQuestion(prompt);
    }
  };

  if (!isAiChatOpen) return null;

  return (
    <aside
      className={`ai-chat-card ${isDocked ? 'docked' : 'floating'} fade-in`}
      aria-label="DocFlow AI Assistant Panel"
    >
      {/* Header */}
      <div className="ai-chat-header">
        <div className="ai-chat-header-title">
          <div className="ai-avatar-badge">
            <Bot size={16} />
            <span className="ai-status-pulse"></span>
          </div>
          <div>
            <div className="ai-title-row">
              <span className="ai-title-text">DocFlow AI</span>
              <span className="badge badge-ai" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>Gemini</span>
            </div>
            {activeFile?.fileName ? (
              <div className="ai-doc-subtitle" title={activeFile.fileName}>
                <FileText size={11} style={{ flexShrink: 0 }} />
                <span>{activeFile.fileName}</span>
              </div>
            ) : (
              <div className="ai-doc-subtitle">Ready to assist</div>
            )}
          </div>
        </div>

        <button
          type="button"
          className="btn-icon ai-chat-close-btn"
          onClick={handleClose}
          title="Close AI Assistant"
          aria-label="Close AI Assistant"
        >
          <X size={16} />
        </button>
      </div>

      {/* Conversation Scrollable Body */}
      <div className="ai-chat-body">
        {/* Welcome / Document Grounding Card */}
        {currentMessages.length === 0 && (
          <div className="ai-chat-welcome">
            <div className="ai-welcome-icon">
              <Sparkles size={24} color="#818cf8" />
            </div>
            <h4 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              {activeFile?.fileName
                ? (isImage ? 'Image Analysis Ready' : 'Document Analysis Ready')
                : 'DocFlow AI Assistant'}
            </h4>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: '1.5', marginBottom: '1rem' }}>
              {activeFile?.fileName
                ? (isImage
                    ? `Ask questions about "${activeFile.fileName}". Answers are visually grounded in this image.`
                    : `Ask questions about "${activeFile.fileName}". Answers are factually grounded in this document's text.`)
                : `Open any document or image to start querying with Gemini AI.`}
            </p>

            {/* Quick Suggestion Chips */}
            {activeFile && (
              <div className="ai-suggestions-wrap">
                <span style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
                  Suggested Queries
                </span>
                <div className="ai-chips-grid">
                  {suggestedPrompts.map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="ai-prompt-chip"
                      onClick={() => handlePromptClick(p)}
                      disabled={isLoading}
                    >
                      <Sparkles size={11} color="#a5b4fc" />
                      <span>{p}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Message Bubble History */}
        {currentMessages.map((msg, idx) => (
          <div
            key={msg.id || idx}
            className={`ai-message-row ${msg.sender === 'user' ? 'user-row' : 'ai-row'}`}
          >
            {msg.sender === 'ai' && (
              <div className="ai-msg-avatar">
                <Bot size={14} />
              </div>
            )}

            <div className={`ai-message-bubble ${msg.sender === 'user' ? 'user-bubble' : 'ai-bubble'} ${msg.isError ? 'error-bubble' : ''}`}>
              {msg.isError ? (
                <div className="ai-error-content">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#f87171', fontWeight: 600, fontSize: '0.82rem', marginBottom: '4px' }}>
                    <AlertCircle size={14} />
                    <span>Analysis Error</span>
                  </div>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-main)', lineHeight: '1.4' }}>{msg.text}</p>
                  {msg.canRetry && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm ai-retry-btn"
                      onClick={() => handleRetry(msg)}
                      style={{ marginTop: '8px', fontSize: '0.75rem', padding: '3px 8px' }}
                    >
                      <RefreshCw size={12} />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              ) : msg.sender === 'ai' ? (
                <div>
                  <FormattedAiResponse text={msg.text} />
                  <div className="ai-bubble-footer">
                    <button
                      type="button"
                      className="ai-copy-btn"
                      onClick={() => handleCopyText(msg.text, idx)}
                      title="Copy response to clipboard"
                    >
                      {copiedIndex === idx ? (
                        <>
                          <Check size={12} color="#10b981" />
                          <span style={{ color: '#10b981' }}>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: '0.86rem', lineHeight: '1.45', wordBreak: 'break-word' }}>
                  {msg.text}
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Loading Indicator */}
        {isLoading && (
          <div className="ai-message-row ai-row">
            <div className="ai-msg-avatar">
              <Bot size={14} />
            </div>
            <div className="ai-message-bubble ai-bubble ai-loading-bubble">
              <div className="ai-loading-dots">
                <span></span>
                <span></span>
                <span></span>
              </div>
              <span className="ai-loading-text">{loadingStep}</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Follow-up Chips when messages exist */}
      {currentMessages.length > 0 && !isLoading && activeFile && (
        <div className="ai-chat-quick-actions">
          {isImage ? (
            <>
              <button
                type="button"
                className="ai-mini-chip"
                onClick={() => handlePromptClick('Extract all text from this image')}
              >
                Extract Text
              </button>
              <button
                type="button"
                className="ai-mini-chip"
                onClick={() => handlePromptClick('List the main visual objects')}
              >
                Visual Elements
              </button>
              {!currentSummary && (
                <button
                  type="button"
                  className="ai-mini-chip"
                  onClick={handleRequestSummary}
                >
                  Describe Image
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                className="ai-mini-chip"
                onClick={() => handlePromptClick('List the main points')}
              >
                Main Points
              </button>
              <button
                type="button"
                className="ai-mini-chip"
                onClick={() => handlePromptClick('Explain diagrams & charts')}
              >
                Diagrams & Charts
              </button>
              <button
                type="button"
                className="ai-mini-chip"
                onClick={() => handlePromptClick('Explain this in simple words')}
              >
                Explain Simply
              </button>
              {!currentSummary && (
                <button
                  type="button"
                  className="ai-mini-chip"
                  onClick={handleRequestSummary}
                >
                  Full Summary
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Input Row */}
      <form
        className="ai-chat-input-box"
        onSubmit={(e) => {
          e.preventDefault();
          handleAskQuestion();
        }}
      >
        <input
          ref={inputRef}
          type="text"
          className="ai-text-input"
          placeholder={
            activeFile?.fileName
              ? `Ask about ${activeFile.fileName}...`
              : 'Select a document to ask questions...'
          }
          value={inputQuestion}
          onChange={(e) => setInputQuestion(e.target.value)}
          disabled={isLoading || !activeFile}
          maxLength={1000}
        />
        <button
          type="submit"
          className="ai-send-btn"
          disabled={!inputQuestion.trim() || isLoading || !activeFile}
          title="Send message (Enter)"
          aria-label="Send message"
        >
          {isLoading ? (
            <Loader2 size={15} className="spin-slow" />
          ) : (
            <Send size={15} />
          )}
        </button>
      </form>
    </aside>
  );
}

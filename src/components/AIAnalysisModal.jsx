import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Bot,
  Send,
  CheckCircle2,
  Cpu,
  FileText,
  Lightbulb,
  MessageSquare,
  AlertTriangle,
  Loader2,
  RefreshCw
} from 'lucide-react';
import { docService } from '../services/api';

export default function AIAnalysisModal({ file, isOpen, onClose }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const [summary, setSummary] = useState(file?.summary || '');
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  const fileDocId = file?.id || file?.fileId;

  // On modal open, generate or display summary
  useEffect(() => {
    if (isOpen && file) {
      setMessages([
        {
          sender: 'ai',
          text: `Hello! I am DocFlow AI (Gemini). I can answer questions about "${file.fileName}" based strictly on its contents.`
        }
      ]);
      setSummaryError('');

      if (file.summary) {
        setSummary(file.summary);
      } else {
        loadSummary();
      }
    }
  }, [isOpen, fileDocId]);

  const loadSummary = async () => {
    if (!fileDocId) return;
    setIsSummarizing(true);
    setSummaryError('');
    try {
      const res = await docService.summarizeDocument(fileDocId);
      if (res?.summary) {
        setSummary(res.summary);
      }
    } catch (err) {
      console.error('Summary error:', err);
      setSummaryError(err.message || 'Failed to generate summary.');
    } finally {
      setIsSummarizing(false);
    }
  };

  if (!isOpen || !file) return null;

  const handleAsk = async (userQuery) => {
    const q = userQuery || question;
    if (!q.trim() || isTyping) return;

    const trimmedQ = q.trim();
    setMessages((prev) => [...prev, { sender: 'user', text: trimmedQ }]);
    setQuestion('');
    setIsTyping(true);

    try {
      const res = await docService.askDocumentQuestion(fileDocId, trimmedQ);
      const answer = res?.answer || 'No answer generated.';
      setMessages((prev) => [...prev, { sender: 'ai', text: answer }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: `Error: ${err.message || 'Unable to process your question at this time.'}`
        }
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const samplePrompts = [
    'What are the key findings?',
    'What are the main numbers and metrics?',
    'What are the action items or next steps?'
  ];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #6366f1, #d946ef)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'white'
              }}
            >
              <Sparkles size={18} />
            </div>
            <div>
              <div style={{ fontSize: '1.05rem', fontWeight: '700' }}>DocFlow AI Insights (Gemini)</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)', fontWeight: '400' }}>
                {file.fileName}
              </div>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Executive Summary Card */}
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.1) 0%, rgba(217, 70, 239, 0.08) 100%)',
              border: '1px solid rgba(168, 85, 247, 0.25)',
              borderRadius: '12px',
              padding: '14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: '700', color: '#c084fc' }}>
                <Lightbulb size={16} />
                <span>Executive Summary</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {isSummarizing ? (
                  <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.2)', color: '#a5b4fc', fontSize: '0.7rem' }}>
                    <Loader2 size={12} className="spin" style={{ marginRight: '4px' }} />
                    Analyzing PDF...
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={loadSummary}
                    title="Regenerate Summary"
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#c084fc', padding: '2px', display: 'flex', alignItems: 'center' }}
                  >
                    <RefreshCw size={13} />
                  </button>
                )}
                <span className="badge badge-ai">Gemini 1.5</span>
              </div>
            </div>

            {isSummarizing ? (
              <div style={{ padding: '1.25rem 0', textAlign: 'center', color: '#a5b4fc', fontSize: '0.85rem' }}>
                <Loader2 size={20} className="spin" style={{ margin: '0 auto 8px auto', display: 'block' }} />
                <span>Extracting document text and synthesizing executive overview...</span>
              </div>
            ) : summaryError ? (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', color: '#f87171', fontSize: '0.82rem', background: 'rgba(239, 68, 68, 0.1)', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontWeight: '600' }}>Analysis Notice</div>
                  <div style={{ marginTop: '2px', lineHeight: '1.4' }}>{summaryError}</div>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '0.84rem', color: 'var(--text-main)', lineHeight: '1.55', whiteSpace: 'pre-line' }}>
                {summary || 'No summary available yet. Click regenerate to synthesize one with Gemini.'}
              </div>
            )}
          </div>

          {/* Quick Prompts */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {samplePrompts.map((p, idx) => (
              <button
                key={idx}
                type="button"
                className="filter-tab"
                style={{ fontSize: '0.75rem', padding: '4px 10px', color: '#ffffff' }}
                onClick={() => handleAsk(p)}
                disabled={isTyping}
              >
                ✦ {p}
              </button>
            ))}
          </div>

          {/* Conversational Q&A Stream */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              maxHeight: '240px',
              minHeight: '120px',
              overflowY: 'auto'
            }}
          >
            {messages.map((m, index) => (
              <div
                key={index}
                style={{
                  alignSelf: m.sender === 'user' ? 'flex-end' : 'flex-start',
                  background: m.sender === 'user' ? 'var(--primary)' : 'var(--bg-secondary)',
                  color: m.sender === 'user' ? '#ffffff' : 'var(--text-main)',
                  padding: '8px 12px',
                  borderRadius: '10px',
                  fontSize: '0.82rem',
                  maxWidth: '85%',
                  lineHeight: '1.45',
                  border: m.sender === 'user' ? 'none' : '1px solid var(--border-color)',
                  whiteSpace: 'pre-wrap'
                }}
              >
                {m.text}
              </div>
            ))}
            {isTyping && (
              <div style={{ fontSize: '0.78rem', color: '#a5b4fc', display: 'flex', alignItems: 'center', gap: '6px', fontStyle: 'italic' }}>
                <Loader2 size={13} className="spin" />
                <span>Gemini is reading document context...</span>
              </div>
            )}
          </div>

          {/* Ask Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk();
            }}
            style={{ display: 'flex', gap: '8px' }}
          >
            <input
              type="text"
              className="form-input"
              style={{ flex: 1, fontSize: '0.85rem' }}
              placeholder={`Ask Gemini about ${file.fileName}...`}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={isTyping}
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={isTyping || !question.trim()}
              title="Send question to Gemini"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

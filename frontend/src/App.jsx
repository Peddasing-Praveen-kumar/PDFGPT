import React, { useEffect, useState } from 'react';
import {
  fetchHealth,
  sendChatQuestion,
  uploadHandoutFile,
  uploadPastedNotes,
} from './api';
import ChatPanel from './components/ChatPanel';
import HeaderBar from './components/HeaderBar';
import PasteNotesModal from './components/PasteNotesModal';
import SourcePanel from './components/SourcePanel';

function makeId(prefix = 'msg') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [activeDoc, setActiveDoc] = useState(null);
  const [messages, setMessages] = useState([]);
  const [selectedCitation, setSelectedCitation] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [defaultModelId, setDefaultModelId] = useState('openai/gpt-oss-20b');
  const [modelId, setModelId] = useState('openai/gpt-oss-20b');
  const [groqKeyConfigured, setGroqKeyConfigured] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchHealth()
      .then((data) => {
        if (cancelled) return;
        if (data.default_groq_model) {
          setDefaultModelId(data.default_groq_model);
          setModelId(data.default_groq_model);
        }
        setGroqKeyConfigured(Boolean(data.groq_key_configured));
        if (data.active_document) {
          setActiveDoc(data.active_document);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGroqKeyConfigured(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDocumentReady = (docMeta) => {
    const wasReplaced = Boolean(activeDoc);
    setActiveDoc(docMeta);
    setUploadError(null);
    setMessages((prev) => [
      ...prev,
      {
        id: makeId('sys'),
        kind: 'system',
        docId: docMeta.doc_id,
        filename: docMeta.filename,
        content: wasReplaced
          ? `Replaced notes with ${docMeta.filename} (${docMeta.passage_count} passages) — Ready for questions.`
          : `Loaded ${docMeta.filename} (${docMeta.passage_count} passages) — Ready for questions.`,
      },
    ]);
  };

  const handleUploadFile = async (file) => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const docMeta = await uploadHandoutFile(file);
      handleDocumentReady(docMeta);
    } catch (err) {
      setUploadError(err.message || 'Could not process the uploaded file.');
    } finally {
      setIsUploading(false);
    }
  };

  const handlePasteSubmit = async ({ filename, text }) => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const docMeta = await uploadPastedNotes({ filename, text });
      setPasteModalOpen(false);
      handleDocumentReady(docMeta);
    } catch (err) {
      setUploadError(err.message || 'Could not process the pasted notes.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleAskQuestion = async (rawQuestion, { skipAppendUser = false } = {}) => {
    if (!activeDoc) return;
    const question = rawQuestion.trim();
    if (!question) return;

    // Only send history from the currently active handout so replaced documents never contaminate context.
    const activeHistory = messages
      .filter(
        (m) =>
          (m.kind === 'user' || m.kind === 'assistant') &&
          m.docId === activeDoc.doc_id
      )
      .map((m) => ({
        role: m.kind,
        content: m.content,
      }));

    if (!skipAppendUser) {
      setMessages((prev) => [
        ...prev,
        {
          id: makeId('usr'),
          kind: 'user',
          docId: activeDoc.doc_id,
          content: question,
        },
      ]);
    }

    setIsAsking(true);
    try {
      const resp = await sendChatQuestion({
        question,
        history: activeHistory,
        docId: activeDoc.doc_id,
        model: modelId,
      });
      const assistantMsgId = makeId('ast');
      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          kind: 'assistant',
          docId: resp.doc_id,
          filename: resp.filename,
          content: resp.answer,
          grounded: resp.grounded,
          citations: resp.citations || [],
          model: resp.model,
        },
      ]);
    } catch (err) {
      if (err.errorType === 'stale_document') {
        try {
          const health = await fetchHealth();
          if (health.active_document) {
            setActiveDoc(health.active_document);
          }
        } catch {
          // Ignore follow-up refresh error
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: makeId('err'),
          kind: 'error',
          docId: activeDoc.doc_id,
          errorType: err.errorType || 'groq_unavailable',
          content:
            err.message ||
            'Could not reach the answer service. Your notes are still loaded; please try again.',
          failedQuestion: question,
        },
      ]);
    } finally {
      setIsAsking(false);
    }
  };

  const handleRetryQuestion = (failedQuestion) => {
    handleAskQuestion(failedQuestion, { skipAppendUser: true });
  };

  const handleSelectCitation = (messageId, citation, messageDocId) => {
    setSelectedCitation((prev) => {
      const isSame =
        prev?.messageId === messageId &&
        prev?.citation?.passage_id === citation.passage_id;
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      if (isSame && isMobile) {
        return null;
      }
      return { messageId, docId: messageDocId, citation };
    });
  };

  return (
    <div className="app-shell">
      <HeaderBar
        activeDoc={activeDoc}
        isUploading={isUploading}
        modelId={modelId}
        defaultModelId={defaultModelId}
        onModelChange={setModelId}
        groqKeyConfigured={groqKeyConfigured}
        onUploadFile={handleUploadFile}
        onOpenPasteModal={() => setPasteModalOpen(true)}
      />

      <main className="workspace-grid">
        <ChatPanel
          activeDoc={activeDoc}
          messages={messages}
          isUploading={isUploading}
          isAsking={isAsking}
          uploadError={uploadError}
          onDismissUploadError={() => setUploadError(null)}
          onUploadFile={handleUploadFile}
          onOpenPasteModal={() => setPasteModalOpen(true)}
          onAskQuestion={(q) => handleAskQuestion(q)}
          onRetryQuestion={handleRetryQuestion}
          selectedCitation={selectedCitation}
          onSelectCitation={handleSelectCitation}
          onCloseMobileSource={() => setSelectedCitation(null)}
        />

        <SourcePanel activeDoc={activeDoc} selectedCitation={selectedCitation} />
      </main>

      <PasteNotesModal
        isOpen={pasteModalOpen}
        isSubmitting={isUploading}
        onClose={() => setPasteModalOpen(false)}
        onSubmit={handlePasteSubmit}
      />
    </div>
  );
}

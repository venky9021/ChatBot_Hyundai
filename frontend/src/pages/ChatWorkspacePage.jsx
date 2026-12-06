import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  Bot,
  FileCheck2,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import RecommendationCard from '../components/RecommendationCard';
import ComparisonTable from '../components/ComparisonTable';
import CitationList from '../components/CitationList';
import BrochurePreviewModal from '../components/BrochurePreviewModal';
import { chatApi, documentsApi } from '../services/api';
import { extractApiError, formatTimestamp } from '../utils/formatters';

const QUICK_PROMPTS = [
  {
    title: 'Alcazar Key Features',
    prompt:
      'Explain the key safety, ADAS, seating, and interior comfort features of the Hyundai Alcazar.',
  },
  {
    title: 'Alcazar vs Creta',
    prompt:
      'Compare the Hyundai Alcazar and Hyundai Creta across powertrain, seating, safety, dimensions, and ex-showroom prices.',
  },
  {
    title: 'Alcazar Variants',
    prompt:
      'Compare the Hyundai Alcazar variants (such as Executive, Prestige, Platinum, and Signature) in detail.',
  },
  {
    title: 'i20 vs Aura Recommendation',
    prompt:
      'Should I choose the Hyundai i20 or Hyundai Aura for city commuting and weekend highway trips? Recommend the best option with price and trade-offs.',
  },
  {
    title: 'Creta Electric vs IONIQ 5',
    prompt:
      'Compare Hyundai Creta Electric and Hyundai IONIQ 5 across range, charging, battery features, and ex-showroom pricing.',
  },
  {
    title: 'SUV Under ₹16 Lakh (Venue / Bayon / Exter)',
    prompt:
      'Compare Hyundai Exter, Venue, and Bayon under ₹16 Lakh ex-showroom and recommend the best fit for city + highway driving.',
  },
];

export default function ChatWorkspacePage() {
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [readyDocs, setReadyDocs] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState('');
  const [previewTarget, setPreviewTarget] = useState(null);

  const bottomRef = useRef(null);

  const loadSidebarData = useCallback(async () => {
    try {
      const [convRes, docRes] = await Promise.all([
        chatApi.listConversations(),
        documentsApi.list(),
      ]);
      setConversations(convRes.conversations || []);
      setReadyDocs(
        (docRes.documents || []).filter((d) => d.processingStatus === 'Ready')
      );
    } catch (err) {
      setError(extractApiError(err, 'Failed to load workspace data.'));
    }
  }, []);

  useEffect(() => {
    loadSidebarData();
  }, [loadSidebarData]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const selectConversation = async (convId) => {
    setActiveConversationId(convId);
    setError('');
    setLoadingMessages(true);
    try {
      const res = await chatApi.getMessages(convId);
      setMessages(res.messages || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load conversation messages.'));
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
    setError('');
  };

  const handleDeleteConversation = async (e, convId) => {
    e.stopPropagation();
    try {
      await chatApi.deleteConversation(convId);
      setConversations((prev) => prev.filter((c) => c._id !== convId));
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to delete conversation.'));
    }
  };

  const toggleDocFilter = (docId) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const submitPrompt = async (promptText) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    setError('');
    setInput('');
    setSending(true);

    const optimisticUserMsg = {
      _id: `temp-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const res = await chatApi.sendMessage({
        conversationId: activeConversationId,
        message: trimmed,
        documentIds: selectedDocIds.length > 0 ? selectedDocIds : null,
      });

      const conv = res.conversation;
      setActiveConversationId(conv._id);

      setMessages((prev) => [
        ...prev.filter((m) => m._id !== optimisticUserMsg._id),
        res.userMessage,
        res.assistantMessage,
      ]);

      setConversations((prev) => {
        const filtered = prev.filter((c) => c._id !== conv._id);
        return [conv, ...filtered];
      });
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m._id !== optimisticUserMsg._id));
      setInput(trimmed);
      setError(extractApiError(err, 'Failed to get AI response.'));
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    submitPrompt(input);
  };

  const handleOpenCitation = (cit) => {
    if (!cit?.documentId) return;
    setPreviewTarget({
      documentId: cit.documentId,
      documentName: cit.documentName,
      initialPage: cit.pageNumber || 1,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-hyundai-canvas">
      <Navbar />

      <div className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Sidebar: Conversations & Brochure Scope */}
        <aside className="lg:col-span-3 flex flex-col gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 flex flex-col max-h-[360px]">
            <button
              type="button"
              onClick={handleNewChat}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-hyundai-navy hover:bg-hyundai-navy-dark text-white text-sm font-semibold transition-colors"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>New Consultation</span>
            </button>

            <div className="mt-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
              Recent Conversations
            </div>

            <div className="mt-2 flex-1 overflow-y-auto space-y-1 pr-1">
              {conversations.length === 0 ? (
                <p className="text-xs text-slate-400 px-2 py-4 text-center">
                  No saved conversations yet.
                </p>
              ) : (
                conversations.map((conv) => {
                  const isActive = conv._id === activeConversationId;
                  return (
                    <div
                      key={conv._id}
                      onClick={() => selectConversation(conv._id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && selectConversation(conv._id)}
                      className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-hyundai-sky-tint text-hyundai-navy font-semibold border border-hyundai-blue/30'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate">{conv.title}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {formatTimestamp(conv.updatedAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteConversation(e, conv._id)}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-100 text-slate-400 hover:text-red-600 transition-opacity"
                        title="Delete conversation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Grounded Brochures Scope */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                <FileCheck2 className="w-3.5 h-3.5 text-hyundai-blue" />
                <span>Brochure Filter</span>
              </div>
              {selectedDocIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedDocIds([])}
                  className="text-[11px] font-semibold text-hyundai-blue hover:underline"
                >
                  All ({readyDocs.length})
                </button>
              )}
            </div>

            {readyDocs.length === 0 ? (
              <p className="text-xs text-amber-700 bg-amber-50 rounded-lg p-2.5">
                No indexed brochures found yet. Upload a PDF in Brochure Library or run{' '}
                <code>npm run seed:brochures</code>.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {readyDocs.map((doc) => {
                  const checked = selectedDocIds.includes(doc._id);
                  return (
                    <label
                      key={doc._id}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDocFilter(doc._id)}
                        className="rounded border-slate-300 text-hyundai-navy focus:ring-hyundai-blue"
                      />
                      <span className="truncate font-medium text-slate-700">
                        {doc.vehicleModel}
                      </span>
                      <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                        {doc.isShared ? 'Shared' : 'Private'}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Main Chat Area */}
        <main className="lg:col-span-9 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col min-h-[75vh] max-h-[calc(100vh-6.5rem)] overflow-hidden">
          {/* Chat Message Stream */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {loadingMessages ? (
              <div className="flex items-center justify-center py-20 text-sm text-slate-500 gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-hyundai-blue" />
                <span>Loading conversation...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="max-w-2xl mx-auto py-8 text-center">
                <div className="w-12 h-12 rounded-2xl bg-hyundai-sky-tint text-hyundai-navy flex items-center justify-center mx-auto mb-4">
                  <Sparkles className="w-6 h-6 text-hyundai-blue" />
                </div>
                <h2 className="font-display font-bold text-2xl text-hyundai-navy">
                  Hyundai Brochure-Grounded AI Advisor
                </h2>
                <p className="text-sm text-slate-500 mt-2">
                  Ask about vehicle features, compare models or variants, and get tailored
                  recommendations backed by MongoDB Atlas Vector Search &amp; official Hyundai PDFs.
                </p>

                <div className="grid sm:grid-cols-2 gap-3 mt-7 text-left">
                  {QUICK_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => submitPrompt(item.prompt)}
                      className="p-3.5 rounded-xl border border-slate-200 hover:border-hyundai-blue hover:bg-hyundai-sky-tint/40 transition-all group"
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-hyundai-blue">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2 group-hover:text-slate-900">
                        {item.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg._id}
                  className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'assistant' && (
                    <div className="w-8 h-8 rounded-xl bg-hyundai-navy text-white flex items-center justify-center shrink-0 mt-1">
                      <Bot className="w-4 h-4 text-hyundai-blue" />
                    </div>
                  )}

                  <div
                    className={`max-w-[92%] sm:max-w-[85%] ${
                      msg.role === 'user'
                        ? 'bg-hyundai-navy text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm shadow-sm'
                        : 'bg-slate-50 border border-slate-200/80 rounded-2xl rounded-tl-sm px-5 py-4 text-sm text-slate-800 w-full'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    ) : (
                      <div>
                        {msg.structuredResponse?.insufficientEvidence && (
                          <div className="mb-3 flex items-center gap-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>
                              Limited brochure evidence: response strictly reflects available PDF
                              pages without inventing specs.
                            </span>
                          </div>
                        )}

                        <div className="markdown-prose text-sm">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.structuredResponse?.answerMarkdown || msg.content}
                          </ReactMarkdown>
                        </div>

                        {msg.structuredResponse?.comparisonTable && (
                          <ComparisonTable
                            comparisonTable={msg.structuredResponse.comparisonTable}
                          />
                        )}

                        {(msg.structuredResponse?.recommendations || []).map((rec, idx) => (
                          <RecommendationCard
                            key={`${rec.vehicleModel}-${idx}`}
                            recommendation={rec}
                            onOpenCitation={handleOpenCitation}
                          />
                        ))}

                        <CitationList
                          citations={msg.sourceReferences}
                          onOpenCitation={handleOpenCitation}
                        />
                      </div>
                    )}
                  </div>

                  {msg.role === 'user' && (
                    <div className="w-8 h-8 rounded-xl bg-hyundai-blue/15 text-hyundai-navy flex items-center justify-center shrink-0 mt-1">
                      <UserIcon className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))
            )}

            {sending && (
              <div className="flex gap-3 items-center text-sm text-slate-500">
                <div className="w-8 h-8 rounded-xl bg-hyundai-navy text-white flex items-center justify-center">
                  <Loader2 className="w-4 h-4 animate-spin text-hyundai-blue" />
                </div>
                <span className="text-xs font-medium">
                  Searching Hyundai brochures via Atlas Vector Search &amp; synthesizing verified
                  specs...
                </span>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Error Banner */}
          {error && (
            <div className="mx-4 mb-2 px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={handleFormSubmit}
            className="border-t border-slate-200 bg-white p-3 sm:p-4 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about Alcazar vs Creta, Prestige vs Signature, i20 vs Aura, exterior colours..."
              disabled={sending}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-hyundai-blue disabled:bg-slate-50"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-hyundai-navy hover:bg-hyundai-navy-dark text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Ask</span>
            </button>
          </form>
        </main>
      </div>

      <BrochurePreviewModal
        isOpen={Boolean(previewTarget)}
        documentId={previewTarget?.documentId}
        documentName={previewTarget?.documentName}
        initialPage={previewTarget?.initialPage || 1}
        onClose={() => setPreviewTarget(null)}
      />
    </div>
  );
}

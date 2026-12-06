import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  FileUp,
  Lock,
  RefreshCw,
  Shield,
  Trash2,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import BrochureUploadModal from '../components/BrochureUploadModal';
import BrochurePreviewModal from '../components/BrochurePreviewModal';
import { documentsApi } from '../services/api';
import { useDocumentPolling } from '../hooks/useDocumentPolling';
import { extractApiError, formatFileSize, formatTimestamp } from '../utils/formatters';

export default function BrochuresPage() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewTarget, setPreviewTarget] = useState(null);

  const loadDocuments = useCallback(async () => {
    try {
      const res = await documentsApi.list();
      setDocuments(res.documents || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load brochures.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleStatusUpdate = useCallback((docId, statusObj) => {
    setDocuments((prev) =>
      prev.map((d) =>
        d._id === docId
          ? {
              ...d,
              processingStatus: statusObj.processingStatus,
              pageCount: statusObj.pageCount,
              chunkCount: statusObj.chunkCount,
              errorMessage: statusObj.errorMessage,
              vehicleModel: statusObj.vehicleModel || d.vehicleModel,
              modelYear: statusObj.modelYear || d.modelYear,
            }
          : d
      )
    );
  }, []);

  useDocumentPolling(documents, handleStatusUpdate);

  const handleRetry = async (docId) => {
    setError('');
    try {
      const res = await documentsApi.retry(docId);
      setDocuments((prev) => prev.map((d) => (d._id === docId ? res.document : d)));
    } catch (err) {
      setError(extractApiError(err, 'Unable to retry brochure processing.'));
    }
  };

  const handleDelete = async (docId) => {
    setError('');
    try {
      await documentsApi.remove(docId);
      setDocuments((prev) => prev.filter((d) => d._id !== docId));
    } catch (err) {
      setError(extractApiError(err, 'Unable to delete brochure.'));
    }
  };

  const sharedDocs = documents.filter((d) => d.isShared);
  const privateDocs = documents.filter((d) => !d.isShared);

  return (
    <div className="min-h-screen flex flex-col bg-hyundai-canvas">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-8">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display font-bold text-2xl text-hyundai-navy">
              Hyundai Brochure Library
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Manage official shared Hyundai brochures and your private PDF uploads stored in
              MongoDB GridFS.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-hyundai-navy hover:bg-hyundai-navy-dark text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <FileUp className="w-4 h-4 text-hyundai-blue" />
            <span>Upload Private Brochure</span>
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-500">Loading brochures...</div>
        ) : (
          <>
            {/* Shared Knowledge Base */}
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-hyundai-blue" />
                <h2 className="font-display font-bold text-base text-slate-800">
                  Official Shared Hyundai Knowledge Base ({sharedDocs.length})
                </h2>
              </div>

              {sharedDocs.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-500">
                  No shared brochures have been seeded yet. Place the 4 official Hyundai PDFs inside{' '}
                  <code>documents/</code> and run <code>npm run seed:brochures</code> in{' '}
                  <code>backend/</code>.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {sharedDocs.map((doc) => (
                    <DocumentCard
                      key={doc._id}
                      doc={doc}
                      onPreview={() =>
                        setPreviewTarget({
                          documentId: doc._id,
                          documentName: doc.documentName,
                          initialPage: 1,
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Private Uploads */}
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-hyundai-navy" />
                <h2 className="font-display font-bold text-base text-slate-800">
                  My Private Uploads ({privateDocs.length})
                </h2>
              </div>

              {privateDocs.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-600">
                    You have not uploaded any private brochures yet.
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Private uploads are isolated to your account and indexed automatically via Gemini
                    Embeddings.
                  </p>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {privateDocs.map((doc) => (
                    <DocumentCard
                      key={doc._id}
                      doc={doc}
                      onPreview={() =>
                        setPreviewTarget({
                          documentId: doc._id,
                          documentName: doc.documentName,
                          initialPage: 1,
                        })
                      }
                      onRetry={() => handleRetry(doc._id)}
                      onDelete={() => handleDelete(doc._id)}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <BrochureUploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={(newDoc) => setDocuments((prev) => [newDoc, ...prev])}
      />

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

function DocumentCard({ doc, onPreview, onRetry, onDelete }) {
  const statusStyles = {
    Ready: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Processing: 'bg-sky-50 text-sky-700 border-sky-200',
    Pending: 'bg-amber-50 text-amber-700 border-amber-200',
    Failed: 'bg-red-50 text-red-700 border-red-200',
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-hyundai-blue">
              {doc.vehicleModel} {doc.modelYear ? `• ${doc.modelYear}` : ''}
            </span>
            <h3 className="font-display font-bold text-sm text-slate-900 truncate mt-0.5">
              {doc.documentName}
            </h3>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold shrink-0 ${
              statusStyles[doc.processingStatus] || statusStyles.Pending
            }`}
          >
            {doc.processingStatus === 'Ready' && <CheckCircle2 className="w-3 h-3" />}
            {(doc.processingStatus === 'Processing' || doc.processingStatus === 'Pending') && (
              <Clock className="w-3 h-3 animate-pulse" />
            )}
            {doc.processingStatus === 'Failed' && <AlertCircle className="w-3 h-3" />}
            {doc.processingStatus}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-slate-500 bg-slate-50 rounded-xl p-2.5">
          <div>
            <span className="block text-[10px] uppercase text-slate-400">Size</span>
            <span className="font-semibold text-slate-700">{formatFileSize(doc.fileSize)}</span>
          </div>
          <div>
            <span className="block text-[10px] uppercase text-slate-400">Pages</span>
            <span className="font-semibold text-slate-700">{doc.pageCount || '—'}</span>
          </div>
          <div>
            <span className="block text-[10px] uppercase text-slate-400">Chunks</span>
            <span className="font-semibold text-slate-700">{doc.chunkCount || '—'}</span>
          </div>
        </div>

        {doc.exShowroomPrice?.priceRange && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-hyundai-sky-tint/70 border border-hyundai-blue/20 px-3 py-2 text-xs">
            <span className="font-semibold text-hyundai-navy">Ex-Showroom</span>
            <span className="font-bold text-hyundai-navy">
              {doc.exShowroomPrice.priceRange}
            </span>
          </div>
        )}

        {doc.errorMessage && (
          <p className="mt-2 text-xs text-red-600 bg-red-50 rounded-lg p-2 break-words">
            {doc.errorMessage}
          </p>
        )}

        <p className="text-[11px] text-slate-400 mt-2">
          {doc.isShared ? 'Shared Read-Only Brochure' : `Uploaded ${formatTimestamp(doc.uploadedAt)}`}
        </p>
      </div>

      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={onPreview}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-hyundai-sky-tint hover:bg-hyundai-blue/15 text-hyundai-navy text-xs font-semibold transition-colors"
        >
          <Eye className="w-3.5 h-3.5" />
          Preview
        </button>

        <a
          href={documentsApi.downloadUrl(doc._id)}
          target="_blank"
          rel="noreferrer"
          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          title="Download PDF"
        >
          <Download className="w-3.5 h-3.5" />
        </a>

        {!doc.isShared && doc.processingStatus === 'Failed' && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="p-2 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
            title="Retry Processing"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        )}

        {!doc.isShared && onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
            title="Delete Brochure"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

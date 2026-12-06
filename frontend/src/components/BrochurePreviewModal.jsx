import { useEffect, useMemo, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { documentsApi } from '../services/api';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export default function BrochurePreviewModal({
  isOpen,
  documentId,
  documentName,
  initialPage = 1,
  onClose,
}) {
  const [numPages, setNumPages] = useState(null);
  const [pageNumber, setPageNumber] = useState(initialPage || 1);
  const [scale, setScale] = useState(1.05);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    setPageNumber(initialPage || 1);
    setLoadError(null);
  }, [documentId, initialPage]);

  const fileSource = useMemo(() => {
    if (!documentId) return null;
    return {
      url: documentsApi.previewUrl(documentId),
      withCredentials: true,
    };
  }, [documentId]);

  if (!isOpen || !documentId) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Toolbar */}
        <div className="bg-hyundai-navy text-white px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-hyundai-blue shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display font-bold text-sm sm:text-base truncate">
                {documentName || 'Brochure Preview'}
              </h3>
              {numPages && (
                <p className="text-xs text-slate-300">
                  Page {pageNumber} of {numPages}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
              title="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-medium w-11 text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
              title="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <a
              href={documentsApi.downloadUrl(documentId)}
              target="_blank"
              rel="noreferrer"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
              title="Download PDF"
            >
              <Download className="w-4 h-4" />
            </a>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-red-500/80 ml-1"
              title="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* PDF Canvas */}
        <div className="flex-1 overflow-auto bg-slate-200/80 flex justify-center p-4">
          {loadError ? (
            <div className="self-center bg-white rounded-xl p-6 text-center max-w-md shadow">
              <p className="text-sm font-semibold text-red-600">Unable to preview PDF</p>
              <p className="text-xs text-slate-500 mt-1">{loadError}</p>
            </div>
          ) : (
            <Document
              file={fileSource}
              onLoadSuccess={({ numPages: total }) => setNumPages(total)}
              onLoadError={(err) => setLoadError(err?.message || 'PDF load error')}
              loading={
                <div className="py-20 text-sm font-medium text-slate-600">
                  Loading brochure from MongoDB GridFS...
                </div>
              }
            >
              <Page
                pageNumber={pageNumber}
                scale={scale}
                className="shadow-lg rounded-md overflow-hidden bg-white"
              />
            </Document>
          )}
        </div>

        {/* Page Navigation Footer */}
        <div className="bg-white border-t border-slate-200 px-4 py-2.5 flex items-center justify-between">
          <button
            type="button"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>Go to page:</span>
            <input
              type="number"
              min={1}
              max={numPages || 1}
              value={pageNumber}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (val >= 1 && (!numPages || val <= numPages)) {
                  setPageNumber(val);
                }
              }}
              className="w-14 px-2 py-1 border border-slate-300 rounded text-center font-semibold"
            />
            {numPages && <span>/ {numPages}</span>}
          </div>

          <button
            type="button"
            disabled={!numPages || pageNumber >= numPages}
            onClick={() => setPageNumber((p) => Math.min(numPages || p, p + 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

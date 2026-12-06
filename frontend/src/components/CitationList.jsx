import { BookOpen, ExternalLink } from 'lucide-react';

export default function CitationList({ citations = [], onOpenCitation }) {
  if (!citations || citations.length === 0) return null;

  return (
    <div className="mt-4 pt-3 border-t border-slate-200/80">
      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
        <BookOpen className="w-3.5 h-3.5 text-hyundai-blue" />
        <span>Verified Brochure Sources</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {citations.map((cit, idx) => (
          <button
            key={`${cit.documentId}-${cit.pageNumber}-${idx}`}
            type="button"
            onClick={() => onOpenCitation?.(cit)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-hyundai-sky-tint hover:bg-hyundai-blue/15 text-hyundai-navy border border-hyundai-blue/25 text-xs font-medium transition-colors text-left"
            title={cit.excerpt || `Open ${cit.documentName} at page ${cit.pageNumber}`}
          >
            <span className="font-semibold">{cit.documentName}</span>
            <span className="text-hyundai-blue font-bold">p. {cit.pageNumber}</span>
            {cit.sectionName && (
              <span className="text-slate-500 hidden sm:inline">• {cit.sectionName}</span>
            )}
            <ExternalLink className="w-3 h-3 text-hyundai-blue shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
}

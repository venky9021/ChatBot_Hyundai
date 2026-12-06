import { Scale } from 'lucide-react';

export default function ComparisonTable({ comparisonTable }) {
  if (!comparisonTable || !comparisonTable.rows?.length) return null;

  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="px-4 py-3 bg-gradient-to-r from-hyundai-navy to-hyundai-navy-dark text-white flex items-center gap-2">
        <Scale className="w-4 h-4 text-hyundai-blue" />
        <h3 className="font-display font-bold text-sm sm:text-base">
          {comparisonTable.title}
        </h3>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Category</th>
              <th className="px-4 py-2.5 font-semibold">Specification / Feature</th>
              {(comparisonTable.columns || []).map((col, idx) => (
                <th key={`${col}-${idx}`} className="px-4 py-2.5 font-bold text-hyundai-navy">
                  {col}
                </th>
              ))}
              <th className="px-4 py-2.5 font-semibold text-right">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {comparisonTable.rows.map((row, idx) => (
              <tr key={`${row.feature}-${idx}`} className="hover:bg-slate-50/70 transition-colors">
                <td className="px-4 py-2.5 text-xs font-semibold text-hyundai-blue uppercase tracking-wide whitespace-nowrap">
                  {row.category}
                </td>
                <td className="px-4 py-2.5 font-medium text-slate-700">{row.feature}</td>
                {(row.values || []).map((val, vIdx) => (
                  <td key={vIdx} className="px-4 py-2.5 text-slate-900">
                    {val}
                  </td>
                ))}
                <td className="px-4 py-2.5 text-right text-xs text-slate-500 whitespace-nowrap">
                  {row.sourceReference || 'Brochure'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

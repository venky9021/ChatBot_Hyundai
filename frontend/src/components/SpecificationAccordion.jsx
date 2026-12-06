import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function SpecificationAccordion({ specificationsTable = [] }) {
  const [openIndices, setOpenIndices] = useState([0]);

  if (!specificationsTable || specificationsTable.length === 0) return null;

  const toggleIndex = (idx) => {
    setOpenIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  return (
    <div className="space-y-2.5">
      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
        Detailed Specifications
      </h4>
      {specificationsTable.map((group, idx) => {
        const isOpen = openIndices.includes(idx);
        return (
          <div
            key={`${group.category}-${idx}`}
            className="border border-slate-200 rounded-xl overflow-hidden bg-white"
          >
            <button
              type="button"
              onClick={() => toggleIndex(idx)}
              className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-50 hover:bg-slate-100/80 text-left transition-colors"
            >
              <span className="text-sm font-semibold text-hyundai-navy">
                {group.category}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">
                  {group.items?.length || 0} specs
                </span>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </div>
            </button>

            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden"
                >
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-slate-100">
                      {(group.items || []).map((item, itemIdx) => (
                        <tr key={`${item.label}-${itemIdx}`} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2 font-medium text-slate-600 w-2/5">
                            {item.label}
                          </td>
                          <td className="px-4 py-2 text-slate-900 font-medium">
                            {item.value}
                          </td>
                          {item.sourcePage && (
                            <td className="px-3 py-2 text-right text-xs text-hyundai-blue font-semibold whitespace-nowrap">
                              p. {item.sourcePage}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

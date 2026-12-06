import { useEffect } from 'react';
import { documentsApi } from '../services/api';

/**
 * Poll document indexing status every 2.5s while any private brochure is Pending or Processing.
 */
export function useDocumentPolling(documents, onStatusUpdate) {
  useEffect(() => {
    const activeDocs = (documents || []).filter(
      (doc) => doc.processingStatus === 'Pending' || doc.processingStatus === 'Processing'
    );

    if (activeDocs.length === 0) return undefined;

    const timer = setInterval(async () => {
      await Promise.all(
        activeDocs.map(async (doc) => {
          try {
            const res = await documentsApi.status(doc._id);
            if (res?.status) {
              onStatusUpdate(doc._id, res.status);
            }
          } catch {
            // Silently skip transient poll errors
          }
        })
      );
    }, 2500);

    return () => clearInterval(timer);
  }, [documents, onStatusUpdate]);
}

import { useState } from 'react';
import { FileUp, UploadCloud, X } from 'lucide-react';
import { documentsApi } from '../services/api';
import { extractApiError, formatFileSize } from '../utils/formatters';

export default function BrochureUploadModal({ isOpen, onClose, onUploaded }) {
  const [file, setFile] = useState(null);
  const [vehicleModel, setVehicleModel] = useState('');
  const [modelYear, setModelYear] = useState('');
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleFilePick = (selected) => {
    setError('');
    if (!selected) return;
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a valid PDF (.pdf) brochure.');
      return;
    }
    setFile(selected);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please choose a Hyundai PDF brochure to upload.');
      return;
    }

    setUploading(true);
    setError('');
    setProgress(0);

    try {
      const formData = new FormData();
      formData.append('file', file);
      if (vehicleModel.trim()) formData.append('vehicleModel', vehicleModel.trim());
      if (modelYear.trim()) formData.append('modelYear', modelYear.trim());

      const res = await documentsApi.upload(formData, (evt) => {
        if (evt.total) {
          setProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      });

      onUploaded?.(res.document);
      setFile(null);
      setVehicleModel('');
      setModelYear('');
      onClose();
    } catch (err) {
      setError(extractApiError(err, 'Failed to upload brochure.'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="bg-hyundai-navy text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileUp className="w-5 h-5 text-hyundai-blue" />
            <h3 className="font-display font-bold text-base">Upload Private Hyundai Brochure</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <label className="block border-2 border-dashed border-slate-300 hover:border-hyundai-blue rounded-xl p-6 text-center cursor-pointer transition-colors bg-slate-50/70">
            <input
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => handleFilePick(e.target.files?.[0])}
            />
            <UploadCloud className="w-9 h-9 text-hyundai-blue mx-auto mb-2" />
            {file ? (
              <div>
                <p className="text-sm font-semibold text-hyundai-navy">{file.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">{formatFileSize(file.size)}</p>
              </div>
            ) : (
              <div>
                <p className="text-sm font-semibold text-slate-700">
                  Click to choose a Hyundai PDF brochure
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  PDF format only • Stored privately in your MongoDB GridFS workspace
                </p>
              </div>
            )}
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Vehicle Model (optional)
              </label>
              <input
                type="text"
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                placeholder="e.g. Verna, Tucson"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-hyundai-blue"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Model Year (optional)
              </label>
              <input
                type="text"
                value={modelYear}
                onChange={(e) => setModelYear(e.target.value)}
                placeholder="e.g. 2025"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-hyundai-blue"
              />
            </div>
          </div>

          {uploading && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-medium text-slate-600">
                <span>Uploading to GridFS...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-hyundai-blue transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || !file}
              className="px-4 py-2 rounded-xl bg-hyundai-navy hover:bg-hyundai-navy-dark text-white text-sm font-semibold disabled:opacity-50"
            >
              {uploading ? 'Uploading...' : 'Upload & Index'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

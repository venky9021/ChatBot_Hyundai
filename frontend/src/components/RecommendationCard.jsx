import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Cpu,
  Fuel,
  Gauge,
  ImageOff,
  Palette,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { assetsApi } from '../services/api';
import SpecificationAccordion from './SpecificationAccordion';
import CitationList from './CitationList';

export default function RecommendationCard({ recommendation, onOpenCitation }) {
  const colours = recommendation?.availableColours || [];
  const [selectedColourIndex, setSelectedColourIndex] = useState(0);
  const [imgError, setImgError] = useState(false);

  if (!recommendation) return null;

  const selectedColour = colours[selectedColourIndex] || null;
  const activeAssetId =
    (selectedColour?.hasVerifiedImage && selectedColour?.assetId) ||
    recommendation.primaryImageAssetId ||
    null;

  const isColourSpecificImage = Boolean(
    selectedColour && selectedColour.hasVerifiedImage && selectedColour.assetId
  );

  const engine = recommendation.engineSpecs || {};
  const features = recommendation.features || {};

  const handleSelectColour = (idx) => {
    setSelectedColourIndex(idx);
    setImgError(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mt-4 rounded-2xl border border-slate-200 bg-white shadow-md overflow-hidden"
    >
      {/* Header */}
      <div className="bg-gradient-to-r from-hyundai-navy via-hyundai-navy to-hyundai-navy-dark text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full bg-hyundai-blue/20 text-hyundai-blue text-[11px] font-bold uppercase tracking-wider">
              Verified Recommendation
            </span>
            {recommendation.modelYear && (
              <span className="text-xs text-slate-300 font-medium">
                Model Year {recommendation.modelYear}
              </span>
            )}
          </div>
          <h3 className="font-display font-bold text-xl sm:text-2xl mt-1">
            Hyundai {recommendation.vehicleModel}
          </h3>
          {recommendation.tagline && (
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">{recommendation.tagline}</p>
          )}
        </div>

        {recommendation.exShowroomPrice?.priceRange && (
          <div className="bg-white/10 border border-white/15 rounded-xl px-3.5 py-2 text-right">
            <span className="block text-[10px] uppercase tracking-wider text-hyundai-blue font-bold">
              {recommendation.exShowroomPrice.priceType || 'Ex-Showroom (India)'}
            </span>
            <span className="font-display font-bold text-sm sm:text-base text-white">
              {recommendation.exShowroomPrice.priceRange}
            </span>
            <span className="block text-[10px] text-slate-300">
              {recommendation.exShowroomPrice.sourceName}
            </span>
          </div>
        )}
      </div>

      {/* Vehicle Image + Interactive Exterior Colour Selector */}
      <div className="bg-gradient-to-b from-slate-100 to-white p-5 border-b border-slate-100">
        <div className="relative rounded-xl bg-white border border-slate-200/80 min-h-[200px] flex items-center justify-center overflow-hidden p-4">
          {activeAssetId && !imgError ? (
            <img
              src={assetsApi.imageUrl(activeAssetId)}
              alt={`Hyundai ${recommendation.vehicleModel}${
                selectedColour ? ` in ${selectedColour.colourName}` : ''
              }`}
              onError={() => setImgError(true)}
              className="max-h-60 w-auto object-contain rounded-lg transition-all duration-300"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-center py-8 px-4 text-slate-400">
              <Car className="w-12 h-12 mb-2 text-hyundai-navy/30" />
              <p className="text-sm font-medium text-slate-600">
                Vehicle preview image not separately extracted from PDF
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Click any brochure citation below to view the original brochure page.
              </p>
            </div>
          )}
        </div>

        {/* Exterior Colour Swatches */}
        {colours.length > 0 && (
          <div className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                <Palette className="w-3.5 h-3.5 text-hyundai-blue" />
                <span>Verified Exterior Colours</span>
              </div>
              {selectedColour && (
                <span className="text-xs font-semibold text-hyundai-navy bg-hyundai-sky-tint px-2.5 py-1 rounded-full">
                  {selectedColour.colourName} (p. {selectedColour.sourcePage})
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2.5">
              {colours.map((colour, idx) => {
                const isSelected = idx === selectedColourIndex;
                return (
                  <button
                    key={`${colour.colourName}-${idx}`}
                    type="button"
                    onClick={() => handleSelectColour(idx)}
                    className={`group flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium transition-all ${
                      isSelected
                        ? 'border-hyundai-navy bg-hyundai-navy text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-hyundai-blue'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: colour.colourHex || '#94A3B8' }}
                    />
                    <span>{colour.colourName}</span>
                  </button>
                );
              })}
            </div>

            {selectedColour && !isColourSpecificImage && (
              <div className="mt-2.5 flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200/80 rounded-lg px-3 py-2">
                <ImageOff className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Verified brochure colour option ({selectedColour.colourName}, p.{' '}
                  {selectedColour.sourcePage}). A separate colour-specific vehicle image was not
                  independently embedded in the PDF brochure.
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Key Powertrain & Spec Snapshot */}
      <div className="p-5 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <SpecTile icon={Settings2} label="Engine" value={engine.engineType} />
          <SpecTile icon={Fuel} label="Fuel Type" value={engine.fuelType} />
          <SpecTile icon={Gauge} label="Max Power" value={engine.power} />
          <SpecTile icon={Gauge} label="Max Torque" value={engine.torque} />
          <SpecTile icon={Car} label="Transmission" value={engine.transmission} />
          <SpecTile icon={Users} label="Seating" value={engine.seatingCapacity} />
        </div>

        {/* Reasoning & Trade-offs */}
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-hyundai-sky-tint/70 border border-hyundai-blue/20 p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-hyundai-navy mb-2">
              <CheckCircle2 className="w-4 h-4 text-hyundai-blue" />
              <span>Why This Fits Your Needs</span>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{recommendation.reasoning}</p>
          </div>

          <div className="rounded-xl bg-amber-50/70 border border-amber-200/70 p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900 mb-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Important Trade-Offs</span>
            </div>
            {recommendation.tradeOffs?.length > 0 ? (
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
                {recommendation.tradeOffs.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-600">
                No specific trade-offs noted in the retrieved brochure excerpts.
              </p>
            )}
          </div>
        </div>

        {/* Categorized Feature Pills */}
        <div className="grid sm:grid-cols-3 gap-3">
          <FeatureBox
            icon={ShieldCheck}
            title="Safety Features"
            items={features.safety}
            accent="text-emerald-700 bg-emerald-50 border-emerald-200"
          />
          <FeatureBox
            icon={Sparkles}
            title="Comfort Features"
            items={features.comfort}
            accent="text-hyundai-navy bg-slate-50 border-slate-200"
          />
          <FeatureBox
            icon={Cpu}
            title="Technology"
            items={features.technology}
            accent="text-sky-800 bg-sky-50 border-sky-200"
          />
        </div>

        {/* Expandable Categorized Specification Tables */}
        <SpecificationAccordion specificationsTable={recommendation.specificationsTable} />

        {/* Citations */}
        <CitationList citations={recommendation.citations} onOpenCitation={onOpenCitation} />
      </div>
    </motion.div>
  );
}

function SpecTile({ icon: Icon, label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        <Icon className="w-3.5 h-3.5 text-hyundai-blue" />
        <span>{label}</span>
      </div>
      <p className="text-sm font-semibold text-slate-900 mt-1 break-words">
        {value || 'Not specified'}
      </p>
    </div>
  );
}

function FeatureBox({ icon: Icon, title, items = [], accent }) {
  return (
    <div className={`rounded-xl border p-3.5 ${accent}`}>
      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider mb-2">
        <Icon className="w-3.5 h-3.5" />
        <span>{title}</span>
      </div>
      {items.length > 0 ? (
        <ul className="space-y-1 text-xs leading-relaxed list-disc pl-4">
          {items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="text-xs opacity-75">Refer to specification table / brochure.</p>
      )}
    </div>
  );
}

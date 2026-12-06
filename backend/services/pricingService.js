/**
 * Verified indicative ex-showroom India prices compiled from official Hyundai India (hyundai.com)
 * and major Indian automotive pricing portals (CarDekho, CarWale, ZigWheels, Cars24) as of 2026-12-06.
 * Explicitly kept separate from PDF brochure specs so brochure citations remain 100% pure.
 */
const HYUNDAI_EX_SHOWROOM_PRICES = {
  alcazar: {
    vehicleModel: 'Alcazar',
    priceRange: '₹14.50 Lakh – ₹27.54 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'Hyundai India / ZigWheels (Online)',
    retrievedDate: '2026-12-06',
    note: 'Varies by powertrain (1.5L Turbo Petrol / 1.5L Diesel), transmission, and 5/6/7-seater trims.',
  },
  creta: {
    vehicleModel: 'Creta',
    priceRange: '₹10.90 Lakh – ₹20.45 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'Hyundai India (Online)',
    retrievedDate: '2026-12-06',
    note: 'Varies across 1.5L MPi Petrol, 1.5L Turbo GDi Petrol, and 1.5L CRDi Diesel trims.',
  },
  'creta electric': {
    vehicleModel: 'Creta Electric',
    priceRange: '₹18.02 Lakh – ₹24.55 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'Hyundai India / CarWale (Online)',
    retrievedDate: '2026-12-06',
    note: 'Covers 42 kWh and 51.4 kWh Long Range battery pack variants.',
  },
  'creta n line': {
    vehicleModel: 'Creta N Line',
    priceRange: '₹16.82 Lakh – ₹20.45 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'Hyundai India / Cars24 (Online)',
    retrievedDate: '2026-12-06',
    note: '1.5L Turbo GDi Petrol with 6-speed MT and 7-speed DCT options.',
  },
  bayon: {
    vehicleModel: 'Bayon',
    priceRange: '₹10.00 Lakh – ₹18.15 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'Hyundai India / CarDekho (Online)',
    retrievedDate: '2026-12-06',
    note: '1.5L MPi Petrol with 6-speed MT and iVT options across HX variants.',
  },
  venue: {
    vehicleModel: 'Venue',
    priceRange: '₹8.00 Lakh – ₹15.91 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'Hyundai India / CarDekho / CarWale (Online)',
    retrievedDate: '2026-12-06',
    note: 'Covers 1.2L Petrol, 1.0L Turbo Petrol, and 1.5L Diesel trims (HX 2 to HX 10).',
  },
  exter: {
    vehicleModel: 'Exter',
    priceRange: '₹5.80 Lakh – ₹9.57 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'Hyundai India / Cars24 (Online)',
    retrievedDate: '2026-12-06',
    note: 'Covers 1.2L Kappa Petrol and Hy-CNG Duo trims.',
  },
  verna: {
    vehicleModel: 'Verna',
    priceRange: '₹10.98 Lakh – ₹18.25 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'CarDekho (Online)',
    retrievedDate: '2026-12-06',
    note: 'Covers 1.5L MPi Petrol and 1.5L Turbo GDi Petrol trims.',
  },
  aura: {
    vehicleModel: 'Aura',
    priceRange: '₹5.99 Lakh – ₹9.79 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'Hyundai India / CarDekho (Online)',
    retrievedDate: '2026-12-06',
    note: 'Covers 1.2L Kappa Petrol (MT/AMT) and Hy-CNG trims.',
  },
  i20: {
    vehicleModel: 'i20',
    priceRange: '₹5.99 Lakh – ₹12.44 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'Hyundai India / CarDekho (Online)',
    retrievedDate: '2026-12-06',
    note: '1.2L Kappa Petrol with 5-speed MT and iVT options.',
  },
  'i20 n line': {
    vehicleModel: 'i20 N Line',
    priceRange: '₹9.21 Lakh – ₹11.84 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'Hyundai India / CarDekho (Online)',
    retrievedDate: '2026-12-06',
    note: '1.0L Turbo GDi Petrol with 6-speed MT and 7-speed DCT (N6 / N8).',
  },
  'grand i10 nios': {
    vehicleModel: 'Grand i10 Nios',
    priceRange: '₹5.55 Lakh – ₹9.15 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'Hyundai India / CarDekho (Online)',
    retrievedDate: '2026-12-06',
    note: '1.2L Kappa Petrol (MT/AMT) and Hy-CNG Duo trims.',
  },
  'ioniq 5': {
    vehicleModel: 'IONIQ 5',
    priceRange: '₹55.70 Lakh',
    currency: 'INR',
    priceType: 'Ex-Showroom (India)',
    sourceName: 'CarDekho (Online)',
    retrievedDate: '2026-12-06',
    note: 'Flagship Long Range RWD electric crossover.',
  },
};

export function getPriceForModel(vehicleModel = '') {
  const key = String(vehicleModel || '').trim().toLowerCase();
  if (!key) return null;
  if (HYUNDAI_EX_SHOWROOM_PRICES[key]) {
    return HYUNDAI_EX_SHOWROOM_PRICES[key];
  }
  const matchKey = Object.keys(HYUNDAI_EX_SHOWROOM_PRICES).find(
    (k) => key.includes(k) || k.includes(key)
  );
  return matchKey ? HYUNDAI_EX_SHOWROOM_PRICES[matchKey] : null;
}

export function getAllPricingContextText(requestedModels = []) {
  const entries =
    requestedModels.length > 0
      ? requestedModels.map((m) => getPriceForModel(m)).filter(Boolean)
      : Object.values(HYUNDAI_EX_SHOWROOM_PRICES);

  if (entries.length === 0) return 'No online pricing reference available.';

  return entries
    .map(
      (p) =>
        `- Hyundai ${p.vehicleModel}: ${p.priceRange} (${p.priceType}, Source: ${p.sourceName}, Checked: ${p.retrievedDate}) — ${p.note}`
    )
    .join('\n');
}

export function getAllVehiclePrices() {
  return Object.values(HYUNDAI_EX_SHOWROOM_PRICES);
}

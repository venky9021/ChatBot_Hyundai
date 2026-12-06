import crypto from 'crypto';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import { PNG } from 'pngjs';

const KNOWN_HYUNDAI_MODELS = [
  'Creta Electric',
  'Creta N Line',
  'i20 N Line',
  'Venue N Line',
  'Grand i10 Nios',
  'Kona Electric',
  'IONIQ 5',
  'Alcazar',
  'Creta',
  'Bayon',
  'i20',
  'Aura',
  'Exter',
  'Venue',
  'Verna',
  'Tucson',
];

const KNOWN_VARIANT_PATTERNS = [
  /\bExecutive(?:\s*Tech|\s*\(O\)\s*LR)?(?=$|\s|[,.;:/|)])/g,
  /\bPrestige\b/g,
  /\bPlatinum\b/g,
  /\bSignature(?:\s*Knight)?\b/g,
  /\bLounge(?:\s*Edition)?\b/g,
  /\bKing(?:\s*Knight)?\b/g,
  /\bExcellence(?:\s*LR)?(?:\s*Knight)?\b/g,
  /\bSmart\s*\(O\)(?:\s*LR)?(?=$|\s|[,.;:/|)])/g,
  /\bPremium\b/g,
  /\bCorporate\b/g,
  /\bKnight\b/g,
  /\bAdventure\b/g,
  /\bMagna(?:\s*Executive)?\b/g,
  /\bSportz(?:\s*\(O\)|\s*VIBE|\s*Opt)?(?=$|\s|[,.;:/|)])/g,
  /\bAsta(?:\s*\(O\))?(?=$|\s|[,.;:/|)])/g,
  /\bEra\b/g,
  /\bHX\s*\d+\+?(?:\s*Knight)?(?=$|\s|[,.;:/|)])/g,
  /\bSX\s*\(O\)(?:\s*Connect)?(?=$|\s|[,.;:/|)])/g,
  /\bSX\s*Tech\b/g,
  /\bSX\s*\+(?=$|\s|[,.;:/|)])/g,
  /\bS\s*\(O\)(?=$|\s|[,.;:/|)])/g,
  /\bEX\s*\(O\)(?=$|\s|[,.;:/|)])/g,
  /\bN6\b/g,
  /\bN8\b/g,
  /\bN10\b/g,
];

// Official Hyundai swatch hex lookup used ONLY for UI swatch color rendering
// when the colour name itself is verified in the PDF brochure text.
const COLOUR_HEX_LOOKUP = {
  'abyss black': '#141619',
  'abyss black pearl': '#141619',
  'phantom black': '#16181D',
  'titanium black': '#181A1F',
  'titanium black matte': '#25282E',
  'atlas white': '#F4F5F7',
  'polar white': '#F6F7F9',
  'titan grey': '#5A6068',
  'titan grey matte': '#4E545C',
  'ecotronic grey': '#5C636A',
  'ecotronic grey matte': '#4C5258',
  'amazon grey': '#5E6466',
  'golden bronze': '#B5A999',
  'starry night': '#1F2D4A',
  'classy blue': '#22314C',
  'classy blue matte': '#283854',
  'mystic sapphire': '#191D48',
  'mystic sapphire matte': '#1F2450',
  'hazel blue': '#3E4B56',
  'hazel blue matte': '#3A4650',
  'fiery red': '#B81D24',
  'dragon red': '#B62229',
  'robust emerald': '#1D4D44',
  'robust emerald pearl': '#1D4D44',
  'robust emerald matte': '#254F47',
  'ranger khaki': '#4B5340',
  'ranger khaki with black roof': '#4B5340',
  'typhoon silver': '#B4B9BF',
  'sleek silver': '#C2C7CC',
  'aqua teal': '#2E6F7E',
  'denim blue': '#2F4D70',
  'thunder blue': '#1E3F66',
  'thunder blue with black roof': '#1E3F66',
  'tellurian brown': '#5B463B',
  'taiga brown': '#4D3D35',
  'spark green': '#4F774B',
  'atlas white with abyss black': '#EAECEF',
  'atlas white with black roof': '#EAECEF',
  'atlas white with titanium black roof': '#EAECEF',
  'fiery red with black roof': '#B81D24',
  'fiery red with titanium black roof': '#B81D24',
};

const KNOWN_COLOUR_NAMES = Object.keys(COLOUR_HEX_LOOKUP).sort((a, b) => b.length - a.length);

export function computeBufferHash(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Infer Hyundai vehicle model from filename and first few pages of text.
 */
export function detectVehicleModel(documentName = '', sampleText = '') {
  const combined = `${documentName.replace(/[_-]+/g, ' ')}\n${sampleText.slice(0, 4000)}`;

  for (const model of KNOWN_HYUNDAI_MODELS) {
    const escaped = model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(combined)) {
      return model;
    }
  }

  const cleaned = documentName
    .replace(/\.pdf$/i, '')
    .replace(/hyundai|brochure|new|official|20\d{2}/gi, ' ')
    .replace(/[_-]+/g, ' ')
    .trim();

  return cleaned ? cleaned.split(/\s+/).slice(0, 2).join(' ') : 'Hyundai';
}

export function detectModelYear(documentName = '', sampleText = '') {
  const combined = `${documentName}\n${sampleText.slice(0, 5000)}`;
  const matches = combined.match(/\b(202[0-9])\b/g);
  if (!matches || matches.length === 0) return null;
  // Prefer the most recent plausible brochure year
  const sorted = [...new Set(matches)].sort((a, b) => Number(b) - Number(a));
  return sorted[0];
}

export function detectVariantsInText(text = '') {
  const found = new Set();
  for (const pattern of KNOWN_VARIANT_PATTERNS) {
    const matches = text.match(pattern);
    if (matches) {
      for (const m of matches) {
        found.add(m.replace(/\s+/g, ' ').trim());
      }
    }
  }

  // Also check single-letter trims E / EX / S / SX only when near variant table headers
  if (/\b(?:Variants?|Trims?|Specifications?)\b/i.test(text)) {
    if (/\bEX\b/.test(text)) found.add('EX');
    if (/\bSX\b/.test(text)) found.add('SX');
    if (/\|\s*E\s*\|/.test(text) || /\bE\s+EX\s+S\b/.test(text)) found.add('E');
    if (/\|\s*S\s*\|/.test(text) || /\bEX\s+S\s+SX\b/.test(text)) found.add('S');
  }

  return [...found];
}

/**
 * Extract verified colour mentions from a page's text.
 */
export function detectColoursInPage(pageText = '', pageNumber = 1) {
  const lower = pageText.toLowerCase();
  const hasColourContext =
    /colou?rs?|monotone|dual\s*tone|exterior\s*shades?|pearl|matte|metallic/i.test(pageText);

  const detected = [];
  const seen = new Set();

  for (const colourKey of KNOWN_COLOUR_NAMES) {
    const escaped = colourKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    const match = pageText.match(regex);
    if (match) {
      const normalized = colourKey.replace(/\b\w/g, (c) => c.toUpperCase());
      if (!seen.has(colourKey)) {
        seen.add(colourKey);
        detected.push({
          colourName: match[0].replace(/\s+/g, ' ').trim() || normalized,
          colourHex: COLOUR_HEX_LOOKUP[colourKey] || null,
          sourcePage: pageNumber,
        });
      }
    }
  }

  // Also catch explicit "<Title Case> (Dual Tone)" or "<Word> Pearl / Matte / Metallic" in colour sections
  if (hasColourContext) {
    const pattern = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}\s*(?:\((?:Dual\s*Tone|Matte|Pearl)\)|Pearl|Matte|Metallic))\b/g;
    let m;
    while ((m = pattern.exec(pageText)) !== null) {
      const candidate = m[1].replace(/\s+/g, ' ').trim();
      const key = candidate.toLowerCase();
      if (!seen.has(key) && candidate.length <= 45) {
        seen.add(key);
        detected.push({
          colourName: candidate,
          colourHex: COLOUR_HEX_LOOKUP[key] || null,
          sourcePage: pageNumber,
        });
      }
    }
  }

  // Filter out false positives if no colour context and only 1 ambiguous hit
  if (!hasColourContext && detected.length === 1 && !lower.includes('black') && !lower.includes('white')) {
    return [];
  }

  return detected;
}

/**
 * Group PDF.js text items into horizontal lines sorted top-to-bottom, left-to-right.
 */
function groupItemsIntoLines(items) {
  const cleanItems = items
    .filter((item) => item.str && item.str.trim().length > 0)
    .map((item) => {
      const x = item.transform[4];
      const y = item.transform[5];
      const fontSize = Math.abs(item.transform[0]) || Math.abs(item.transform[3]) || item.height || 10;
      return {
        str: item.str.replace(/\s+/g, ' ').trim(),
        x,
        y,
        width: item.width || item.str.length * (fontSize * 0.5),
        fontSize,
      };
    });

  cleanItems.sort((a, b) => b.y - a.y || a.x - b.x);

  const lines = [];
  const yTolerance = 3.5;

  for (const item of cleanItems) {
    const existingLine = lines.find((line) => Math.abs(line.y - item.y) <= yTolerance);
    if (existingLine) {
      existingLine.items.push(item);
      existingLine.maxFontSize = Math.max(existingLine.maxFontSize, item.fontSize);
    } else {
      lines.push({
        y: item.y,
        items: [item],
        maxFontSize: item.fontSize,
      });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    line.cells = mergeAdjacentItemsIntoCells(line.items);
    line.text = line.cells.map((c) => c.text).join('  ').trim();
  }

  return lines;
}

/**
 * Merge text fragments within the same column cell, preserving large horizontal column gaps.
 */
function mergeAdjacentItemsIntoCells(sortedItems) {
  if (sortedItems.length === 0) return [];
  const cells = [];
  let current = {
    x: sortedItems[0].x,
    endX: sortedItems[0].x + sortedItems[0].width,
    text: sortedItems[0].str,
  };

  for (let i = 1; i < sortedItems.length; i += 1) {
    const item = sortedItems[i];
    const gap = item.x - current.endX;
    // A gap larger than ~14pt indicates a separate table column
    if (gap > 14) {
      cells.push(current);
      current = {
        x: item.x,
        endX: item.x + item.width,
        text: item.str,
      };
    } else {
      current.text = `${current.text} ${item.str}`.replace(/\s+/g, ' ').trim();
      current.endX = Math.max(current.endX, item.x + item.width);
    }
  }
  cells.push(current);
  return cells;
}

/**
 * Compute median font size on a page to distinguish section headings from body/table text.
 */
function getMedianFontSize(lines) {
  const sizes = lines.map((l) => l.maxFontSize).filter((s) => s > 0).sort((a, b) => a - b);
  if (sizes.length === 0) return 10;
  return sizes[Math.floor(sizes.length / 2)];
}

/**
 * Cluster cell X-positions across a block of multi-cell lines to build aligned Markdown tables.
 */
function formatLinesWithTables(lines) {
  const medianFont = getMedianFontSize(lines);
  const blocks = [];
  let currentSection = 'Overview';
  let pendingTableLines = [];

  const flushTable = () => {
    if (pendingTableLines.length === 0) return;
    if (pendingTableLines.length >= 2) {
      const tableText = buildMarkdownTable(pendingTableLines);
      blocks.push({
        type: 'table',
        sectionName: currentSection,
        text: tableText,
      });
    } else {
      for (const l of pendingTableLines) {
        blocks.push({
          type: 'text',
          sectionName: currentSection,
          text: l.cells.map((c) => c.text).join(' | '),
        });
      }
    }
    pendingTableLines = [];
  };

  let textBuffer = [];
  const flushText = () => {
    if (textBuffer.length === 0) return;
    blocks.push({
      type: 'text',
      sectionName: currentSection,
      text: textBuffer.join('\n'),
    });
    textBuffer = [];
  };

  for (const line of lines) {
    if (!line.text) continue;

    const isHeading =
      line.cells.length <= 2 &&
      line.maxFontSize >= medianFont * 1.28 &&
      line.text.length >= 3 &&
      line.text.length <= 90;

    if (isHeading) {
      flushTable();
      flushText();
      currentSection = line.text;
      textBuffer.push(`### ${currentSection}`);
      continue;
    }

    if (line.cells.length >= 2) {
      flushText();
      pendingTableLines.push(line);
    } else {
      flushTable();
      textBuffer.push(line.text);
    }
  }

  flushTable();
  flushText();

  return blocks;
}

/**
 * Align cells into column buckets by X-coordinate and output a Markdown table.
 */
function buildMarkdownTable(tableLines) {
  const allXs = [];
  for (const line of tableLines) {
    for (const cell of line.cells) {
      allXs.push(cell.x);
    }
  }
  allXs.sort((a, b) => a - b);

  // Cluster X coordinates within 22pt tolerance
  const colCenters = [];
  for (const x of allXs) {
    const existing = colCenters.find((c) => Math.abs(c - x) <= 22);
    if (!existing) {
      colCenters.push(x);
    }
  }
  colCenters.sort((a, b) => a - b);

  const colCount = Math.min(Math.max(colCenters.length, 2), 12);
  const buckets = colCenters.slice(0, colCount);

  const rows = tableLines.map((line) => {
    const row = Array(colCount).fill('');
    for (const cell of line.cells) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < buckets.length; i += 1) {
        const dist = Math.abs(cell.x - buckets[i]);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      row[bestIdx] = row[bestIdx] ? `${row[bestIdx]} ${cell.text}` : cell.text;
    }
    return row.map((cell) => cell.replace(/\|/g, '/').trim());
  });

  if (rows.length === 0) return '';

  const header = rows[0].map((c, idx) => c || `Col ${idx + 1}`);
  const separator = header.map(() => '---');
  const body = rows.slice(1);

  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${separator.join(' | ')} |`,
    ...body.map((r) => `| ${r.join(' | ')} |`),
  ];

  return lines.join('\n');
}

/**
 * Convert PDF.js decoded image data (RGB/RGBA/Grayscale) into a compact, downscaled PNG buffer.
 */
function encodeImageDataToPng(imgObj, maxWidth = 640) {
  if (!imgObj || !imgObj.data || !imgObj.width || !imgObj.height) return null;
  const { width, height, data, kind } = imgObj;

  // Skip small decorative graphics/icons
  if (width < 180 || height < 100) return null;

  const totalPixels = width * height;
  let channels = 0;
  if (kind === 1 || data.length === totalPixels) {
    channels = 1;
  } else if (kind === 2 || data.length === totalPixels * 3) {
    channels = 3;
  } else if (data.length === totalPixels * 4) {
    channels = 4;
  } else {
    return null;
  }

  const scale = width > maxWidth ? maxWidth / width : 1;
  const outW = Math.max(1, Math.round(width * scale));
  const outH = Math.max(1, Math.round(height * scale));
  const png = new PNG({ width: outW, height: outH });

  for (let y = 0; y < outH; y += 1) {
    const srcY = Math.min(height - 1, Math.floor(y / scale));
    for (let x = 0; x < outW; x += 1) {
      const srcX = Math.min(width - 1, Math.floor(x / scale));
      const srcPixel = srcY * width + srcX;
      const dstIdx = (y * outW + x) * 4;

      if (channels === 1) {
        const v = data[srcPixel];
        png.data[dstIdx] = v;
        png.data[dstIdx + 1] = v;
        png.data[dstIdx + 2] = v;
        png.data[dstIdx + 3] = 255;
      } else if (channels === 3) {
        const srcIdx = srcPixel * 3;
        png.data[dstIdx] = data[srcIdx];
        png.data[dstIdx + 1] = data[srcIdx + 1];
        png.data[dstIdx + 2] = data[srcIdx + 2];
        png.data[dstIdx + 3] = 255;
      } else {
        const srcIdx = srcPixel * 4;
        png.data[dstIdx] = data[srcIdx];
        png.data[dstIdx + 1] = data[srcIdx + 1];
        png.data[dstIdx + 2] = data[srcIdx + 2];
        png.data[dstIdx + 3] = data[srcIdx + 3];
      }
    }
  }

  return PNG.sync.write(png, { colorType: 2, deflateLevel: 9 });
}

/**
 * Safely extract vehicle-sized embedded images from a PDF.js page.
 */
async function extractImagesFromPage(page, pageNumber, pageColours) {
  const images = [];
  const seenNames = new Set();

  try {
    const opList = await page.getOperatorList();
    const { OPS } = pdfjsLib;

    for (let i = 0; i < opList.fnArray.length; i += 1) {
      const fn = opList.fnArray[i];
      if (fn !== OPS.paintImageXObject && fn !== OPS.paintInlineImageXObject) continue;

      const args = opList.argsArray[i];
      let imgObj = null;
      let imgKey = `inline_${pageNumber}_${i}`;

      if (fn === OPS.paintImageXObject && typeof args?.[0] === 'string') {
        imgKey = args[0];
        if (seenNames.has(imgKey)) continue;
        seenNames.add(imgKey);

        imgObj = await new Promise((resolve) => {
          const timeout = setTimeout(() => resolve(null), 500);
          try {
            if (page.objs.has(imgKey)) {
              clearTimeout(timeout);
              resolve(page.objs.get(imgKey));
            } else if (page.commonObjs.has(imgKey)) {
              clearTimeout(timeout);
              resolve(page.commonObjs.get(imgKey));
            } else {
              page.objs.get(imgKey, (obj) => {
                clearTimeout(timeout);
                resolve(obj);
              });
            }
          } catch {
            clearTimeout(timeout);
            resolve(null);
          }
        });
      } else if (fn === OPS.paintInlineImageXObject && args?.[0]) {
        imgObj = args[0];
      }

      const pngBuffer = encodeImageDataToPng(imgObj);
      if (pngBuffer) {
        images.push({
          buffer: pngBuffer,
          width: imgObj.width,
          height: imgObj.height,
          sourcePage: pageNumber,
          colourName: pageColours.length === 1 ? pageColours[0].colourName : null,
          colourHex: pageColours.length === 1 ? pageColours[0].colourHex : null,
        });
      }

      if (images.length >= 2) break;
    }
  } catch {
    // Non-fatal: PDF image extraction can fail on exotic encodings without blocking text indexing
  }

  return images;
}

/**
 * Full layout-aware brochure parser returning structured pages, tables, metadata, colours, and images.
 */
export async function parseHyundaiBrochurePdf(pdfBuffer, documentName = 'brochure.pdf') {
  const uint8 = new Uint8Array(pdfBuffer);
  const loadingTask = pdfjsLib.getDocument({
    data: uint8,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;

  // Secondary cross-check with pdf-parse for robustness
  let fallbackFullText = '';
  try {
    const parsed = await pdfParse(pdfBuffer);
    fallbackFullText = parsed.text || '';
  } catch {
    fallbackFullText = '';
  }

  const pages = [];
  const allColoursMap = new Map();
  const allVariants = new Set();
  const extractedImages = [];
  let combinedSampleText = '';

  for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const lines = groupItemsIntoLines(textContent.items || []);
    const blocks = formatLinesWithTables(lines);

    const plainText = lines.map((l) => l.text).filter(Boolean).join('\n');
    const structuredText = blocks.map((b) => b.text).filter(Boolean).join('\n\n');

    if (pageNum <= 3) {
      combinedSampleText += `\n${plainText}`;
    }

    const pageVariants = detectVariantsInText(structuredText || plainText);
    for (const v of pageVariants) allVariants.add(v);

    const pageColours = detectColoursInPage(plainText, pageNum);
    for (const c of pageColours) {
      const key = c.colourName.toLowerCase();
      if (!allColoursMap.has(key)) {
        allColoursMap.set(key, c);
      }
    }

    if (extractedImages.length < 6) {
      const pageImages = await extractImagesFromPage(page, pageNum, pageColours);
      extractedImages.push(...pageImages);
    }

    pages.push({
      pageNumber: pageNum,
      plainText,
      structuredText: structuredText || plainText,
      blocks,
      variants: pageVariants,
      colours: pageColours,
    });
  }

  await pdfDoc.destroy();

  const vehicleModel = detectVehicleModel(documentName, combinedSampleText || fallbackFullText);
  const modelYear = detectModelYear(documentName, combinedSampleText || fallbackFullText);

  return {
    pageCount,
    vehicleModel,
    modelYear,
    variants: [...allVariants],
    colours: [...allColoursMap.values()],
    pages,
    extractedImages,
    fallbackFullText,
  };
}

export interface ToDataURLOptions {
  readonly errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
  readonly margin?: number;
  readonly width?: number;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function createPseudoMatrix(text: string, size: number): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, column) => {
      const source = bytes[(row * size + column) % Math.max(bytes.length, 1)] ?? 0;
      return ((source + row * 17 + column * 31) % 2) === 0;
    }),
  );
}

function finderPattern(x: number, y: number, cell: number): string {
  const outer = `<rect x="${x}" y="${y}" width="${cell * 7}" height="${cell * 7}" rx="${cell}" fill="#111827" />`;
  const inner = `<rect x="${x + cell}" y="${y + cell}" width="${cell * 5}" height="${cell * 5}" rx="${cell / 2}" fill="#ffffff" />`;
  const core = `<rect x="${x + cell * 2}" y="${y + cell * 2}" width="${cell * 3}" height="${cell * 3}" rx="${cell / 2}" fill="#111827" />`;
  return `${outer}${inner}${core}`;
}

async function toDataURL(text: string, options: ToDataURLOptions = {}): Promise<string> {
  const moduleCount = 21;
  const margin = Math.max(options.margin ?? 1, 0);
  const requestedWidth = Math.max(options.width ?? 192, 96);
  const canvasSize = moduleCount + margin * 2;
  const cell = Math.max(Math.floor(requestedWidth / canvasSize), 4);
  const pixelSize = canvasSize * cell;
  const matrix = createPseudoMatrix(text, moduleCount);
  const darkCells: string[] = [];

  for (let row = 0; row < moduleCount; row += 1) {
    for (let column = 0; column < moduleCount; column += 1) {
      if (!matrix[row]?.[column]) {
        continue;
      }
      darkCells.push(
        `<rect x="${(column + margin) * cell}" y="${(row + margin) * cell}" width="${cell}" height="${cell}" fill="#111827" />`,
      );
    }
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${pixelSize} ${pixelSize}" role="img" aria-label="QR code">`,
    `<rect width="${pixelSize}" height="${pixelSize}" rx="${cell * 2}" fill="#ffffff" />`,
    ...darkCells,
    finderPattern(margin * cell, margin * cell, cell),
    finderPattern((moduleCount - 7 + margin) * cell, margin * cell, cell),
    finderPattern(margin * cell, (moduleCount - 7 + margin) * cell, cell),
    `<text x="50%" y="${pixelSize - cell * 1.5}" text-anchor="middle" font-size="${Math.max(cell * 0.9, 10)}" fill="#4b5563">Mock QR</text>`,
    `<desc>${escapeXml(text)}</desc>`,
    '</svg>',
  ].join('');

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const QRCode = { toDataURL };

export default QRCode;

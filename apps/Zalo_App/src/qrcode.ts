import qrcode from 'qrcode';

export interface ToDataURLOptions {
  readonly errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
  readonly margin?: number;
  readonly width?: number;
}

async function toDataURL(text: string, options: ToDataURLOptions = {}): Promise<string> {
  return qrcode.toDataURL(text, {
    errorCorrectionLevel: options.errorCorrectionLevel ?? 'M',
    margin: options.margin ?? 1,
    width: options.width ?? 192,
  });
}

const QRCode = { toDataURL };

export default QRCode;

declare module 'qrcode' {
  export interface QRCodeToDataURLOptions {
    readonly errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
    readonly margin?: number;
    readonly width?: number;
  }

  const qrcode: {
    readonly toDataURL: (text: string, options?: QRCodeToDataURLOptions) => Promise<string>;
  };

  export default qrcode;
}

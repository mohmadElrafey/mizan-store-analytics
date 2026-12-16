export type Encoding = 'utf-8' | 'windows-1256' | 'utf-16le';
export const ENCODINGS: readonly Encoding[] = ['utf-8', 'windows-1256', 'utf-16le'];

/**
 * Text that is not valid UTF-8 in an Arabic shop's export is almost always Windows-1256, the encoding
 * Excel uses for "CSV" on an Arabic Windows. UTF-8 is checked strictly, so a wrong guess is unlikely.
 */
export function detectEncoding(bytes: Uint8Array, isWholeFile: boolean): Encoding {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: !isWholeFile });
    return 'utf-8';
  } catch {
    return 'windows-1256';
  }
}

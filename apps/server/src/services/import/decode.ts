/**
 * Détection de l'encodage d'un fichier texte (même logique que le legacy) :
 * - BOM FF FE, ou plus de 50 octets nuls aux positions impaires des 400 premiers octets → UTF-16LE ;
 * - BOM FE FF → UTF-16BE ;
 * - sinon UTF-8, et Windows-1252 si le décodage UTF-8 produit des caractères invalides.
 */
import iconv from 'iconv-lite';

export type TextEncoding = 'utf-8' | 'windows-1252' | 'utf-16le' | 'utf-16be';

export const ENCODING_LABELS: Record<TextEncoding, string> = {
  'utf-8': 'UTF-8',
  'windows-1252': 'Windows-1252 (ANSI)',
  'utf-16le': 'UTF-16',
  'utf-16be': 'UTF-16 (gros-boutiste)',
};

export function decodeText(buf: Buffer): { text: string; encoding: TextEncoding } {
  let zeros = 0;
  for (let i = 1; i < Math.min(buf.length, 400); i += 2) if (buf[i] === 0) zeros++;

  if ((buf[0] === 0xff && buf[1] === 0xfe) || zeros > 50)
    return { text: strip(iconv.decode(buf, 'utf-16le')), encoding: 'utf-16le' };
  if (buf[0] === 0xfe && buf[1] === 0xff)
    return { text: strip(iconv.decode(buf, 'utf-16be')), encoding: 'utf-16be' };

  const utf8 = iconv.decode(buf, 'utf-8');
  if (utf8.includes('\uFFFD'))
    return { text: strip(iconv.decode(buf, 'windows-1252')), encoding: 'windows-1252' };
  return { text: strip(utf8), encoding: 'utf-8' };
}

const strip = (t: string): string => t.replace(/^\uFEFF/, '');

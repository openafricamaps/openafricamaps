import * as zlib from 'zlib';

/** Lecteur ZIP minimal (répertoire central + deflate), sans dépendance, borné contre les Zip Bombs. */
export interface ZipEntry {
  name: string;
  data: Buffer;
}

const MAX_ZIP_ENTRIES = 1_000;
const MAX_ENTRY_UNCOMPRESSED_BYTES = 128 * 1024 * 1024; // 128 MiB
const MAX_TOTAL_UNCOMPRESSED_BYTES = 256 * 1024 * 1024; // 256 MiB

export function readZip(buf: Buffer): ZipEntry[] {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i > buf.length - 65558; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Archive ZIP illisible : EOCD introuvable');

  const nbEntrees = buf.readUInt16LE(eocd + 10);
  if (nbEntrees > MAX_ZIP_ENTRIES) {
    throw new Error(
      `Archive ZIP refusée : trop d'entrées (${nbEntrees} > ${MAX_ZIP_ENTRIES})`,
    );
  }
  let offset = buf.readUInt32LE(eocd + 16);
  const out: ZipEntry[] = [];
  let totalUncompressed = 0;

  for (let i = 0; i < nbEntrees; i++) {
    if (offset + 46 > buf.length) break;
    if (buf.readUInt32LE(offset) !== 0x02014b50) break;

    const methode = buf.readUInt16LE(offset + 10);
    const tailleCompressee = buf.readUInt32LE(offset + 20);
    const tailleDecompressee = buf.readUInt32LE(offset + 24);
    const longueurNom = buf.readUInt16LE(offset + 28);
    const longueurExtra = buf.readUInt16LE(offset + 30);
    const longueurComm = buf.readUInt16LE(offset + 32);
    const offsetLocal = buf.readUInt32LE(offset + 42);

    if (offset + 46 + longueurNom > buf.length) {
      throw new Error('Archive ZIP tronquée : en-tête central invalide');
    }
    const name = buf
      .subarray(offset + 46, offset + 46 + longueurNom)
      .toString('utf8');

    if (offsetLocal + 30 > buf.length) {
      throw new Error('Archive ZIP tronquée : en-tête local hors limites');
    }
    const nomLocal = buf.readUInt16LE(offsetLocal + 26);
    const extraLocal = buf.readUInt16LE(offsetLocal + 28);
    const debut = offsetLocal + 30 + nomLocal + extraLocal;
    if (debut < 0 || debut + tailleCompressee > buf.length) {
      throw new Error(
        'Archive ZIP corrompue : données compressées hors limites',
      );
    }
    if (tailleDecompressee > MAX_ENTRY_UNCOMPRESSED_BYTES) {
      throw new Error(
        `Entrée ZIP "${name}" dépasse la limite de taille (${MAX_ENTRY_UNCOMPRESSED_BYTES} octets)`,
      );
    }

    const brut = buf.subarray(debut, debut + tailleCompressee);

    if (!name.endsWith('/')) {
      let data: Buffer;
      if (methode === 0) {
        data = brut;
      } else if (methode === 8) {
        data = zlib.inflateRawSync(brut, {
          maxOutputLength: MAX_ENTRY_UNCOMPRESSED_BYTES,
        });
      } else {
        throw new Error(
          `Méthode de compression ZIP non supportée : ${methode}`,
        );
      }
      totalUncompressed += data.length;
      if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
        throw new Error(
          `Archive ZIP refusée : taille décompressée totale supérieure à ${MAX_TOTAL_UNCOMPRESSED_BYTES} octets`,
        );
      }
      out.push({ name, data });
    }

    offset += 46 + longueurNom + longueurExtra + longueurComm;
  }

  return out;
}

import * as zlib from 'zlib';

/** Lecteur ZIP minimal (répertoire central + deflate), sans dépendance. */
export interface ZipEntry {
  name: string;
  data: Buffer;
}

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
  let offset = buf.readUInt32LE(eocd + 16);
  const out: ZipEntry[] = [];

  for (let i = 0; i < nbEntrees; i++) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) break;

    const methode = buf.readUInt16LE(offset + 10);
    const tailleCompressee = buf.readUInt32LE(offset + 20);
    const longueurNom = buf.readUInt16LE(offset + 28);
    const longueurExtra = buf.readUInt16LE(offset + 30);
    const longueurComm = buf.readUInt16LE(offset + 32);
    const offsetLocal = buf.readUInt32LE(offset + 42);
    const name = buf
      .subarray(offset + 46, offset + 46 + longueurNom)
      .toString('utf8');

    const nomLocal = buf.readUInt16LE(offsetLocal + 26);
    const extraLocal = buf.readUInt16LE(offsetLocal + 28);
    const debut = offsetLocal + 30 + nomLocal + extraLocal;
    const brut = buf.subarray(debut, debut + tailleCompressee);

    if (!name.endsWith('/')) {
      out.push({
        name,
        data: methode === 0 ? brut : zlib.inflateRawSync(brut),
      });
    }

    offset += 46 + longueurNom + longueurExtra + longueurComm;
  }

  return out;
}

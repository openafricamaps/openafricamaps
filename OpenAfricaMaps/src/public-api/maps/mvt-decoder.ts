import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';

const gunzipAsync = promisify(gunzip);

export type MvtGeomType = 'UNKNOWN' | 'POINT' | 'LINESTRING' | 'POLYGON';

export type MvtTagValue = string | number | boolean;

export type MvtPoint = readonly [number, number];

export interface MvtFeature {
  readonly id?: number;
  readonly type: MvtGeomType;
  readonly tags: Record<string, MvtTagValue>;
  /** Rings/paths in tile pixel coordinates [0..extent]. */
  readonly geometry: MvtPoint[][];
}

export interface MvtLayer {
  readonly name: string;
  readonly version: number;
  readonly extent: number;
  readonly features: MvtFeature[];
}

export interface DecodedMvtTile {
  readonly layers: MvtLayer[];
}

const GEOM_TYPES: readonly MvtGeomType[] = [
  'UNKNOWN',
  'POINT',
  'LINESTRING',
  'POLYGON',
];

function isGzipped(buf: Uint8Array): boolean {
  return buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b;
}

class ProtoReader {
  pos = 0;

  constructor(
    private readonly buf: Uint8Array,
    readonly end: number = buf.length,
  ) {}

  get hasMore(): boolean {
    return this.pos < this.end;
  }

  readVarint(): number {
    let result = 0;
    let shift = 0;
    while (this.pos < this.end) {
      const byte = this.buf[this.pos++];
      result += (byte & 0x7f) * 2 ** shift;
      if ((byte & 0x80) === 0) return result >>> 0;
      shift += 7;
      if (shift > 56) break;
    }
    return result >>> 0;
  }

  readVarintBig(): bigint {
    let result = 0n;
    let shift = 0n;
    while (this.pos < this.end) {
      const byte = BigInt(this.buf[this.pos++]);
      result |= (byte & 0x7fn) << shift;
      if ((byte & 0x80n) === 0n) return result;
      shift += 7n;
    }
    return result;
  }

  readLengthDelimitedEnd(): number {
    const len = this.readVarint();
    return Math.min(this.pos + len, this.end);
  }

  readString(): string {
    const len = this.readVarint();
    const sliceEnd = Math.min(this.pos + len, this.end);
    const str = Buffer.from(
      this.buf.buffer,
      this.buf.byteOffset + this.pos,
      sliceEnd - this.pos,
    ).toString('utf8');
    this.pos = sliceEnd;
    return str;
  }

  readFloatLE(): number {
    const dv = new DataView(this.buf.buffer, this.buf.byteOffset + this.pos, 4);
    this.pos += 4;
    return dv.getFloat32(0, true);
  }

  readDoubleLE(): number {
    const dv = new DataView(this.buf.buffer, this.buf.byteOffset + this.pos, 8);
    this.pos += 8;
    return dv.getFloat64(0, true);
  }

  skipField(wireType: number): void {
    if (wireType === 0) {
      this.readVarintBig();
    } else if (wireType === 1) {
      this.pos = Math.min(this.pos + 8, this.end);
    } else if (wireType === 2) {
      const len = this.readVarint();
      this.pos = Math.min(this.pos + len, this.end);
    } else if (wireType === 5) {
      this.pos = Math.min(this.pos + 4, this.end);
    } else {
      this.pos = this.end;
    }
  }
}

function unzigzag32(n: number): number {
  return (n >>> 1) ^ -(n & 1);
}

function unzigzag64(n: bigint): number {
  const signed = (n >> 1n) ^ -(n & 1n);
  return Number(signed);
}

/** One by one: a dense tile holds more numbers than a call takes arguments. */
function readPackedVarints(
  reader: ProtoReader,
  limit: number,
  out: number[],
): void {
  while (reader.pos < limit) {
    out.push(reader.readVarint());
  }
}

function decodeGeometryCommands(
  cmds: number[],
  geomType: MvtGeomType,
): MvtPoint[][] {
  const rings: MvtPoint[][] = [];
  let current: MvtPoint[] | null = null;
  let cx = 0;
  let cy = 0;
  let i = 0;

  while (i < cmds.length) {
    const cmdInt = cmds[i++];
    const cmd = cmdInt & 0x7;
    const count = cmdInt >>> 3;

    if (cmd === 1) {
      for (let j = 0; j < count && i + 1 < cmds.length; j++) {
        cx += unzigzag32(cmds[i++]);
        cy += unzigzag32(cmds[i++]);
        if (geomType === 'POINT') {
          rings.push([[cx, cy]]);
        } else {
          if (current && current.length > 0) rings.push(current);
          current = [[cx, cy]];
        }
      }
    } else if (cmd === 2) {
      if (!current) current = [[cx, cy]];
      for (let j = 0; j < count && i + 1 < cmds.length; j++) {
        cx += unzigzag32(cmds[i++]);
        cy += unzigzag32(cmds[i++]);
        current.push([cx, cy]);
      }
    } else if (cmd === 7) {
      if (current && current.length > 0) {
        const first = current[0];
        const last = current[current.length - 1];
        if (first[0] !== last[0] || first[1] !== last[1]) {
          current.push([first[0], first[1]]);
        }
        rings.push(current);
        current = null;
      }
    } else {
      break;
    }
  }

  if (current && current.length > 0) {
    rings.push(current);
  }
  return rings;
}

function parseValue(
  buf: Uint8Array,
  start: number,
  end: number,
): MvtTagValue | undefined {
  const reader = new ProtoReader(buf, end);
  reader.pos = start;
  while (reader.hasMore) {
    const tag = reader.readVarint();
    const field = tag >>> 3;
    const wire = tag & 0x7;
    if (field === 1 && wire === 2) return reader.readString();
    if (field === 2 && wire === 5) return reader.readFloatLE();
    if (field === 3 && wire === 1) return reader.readDoubleLE();
    if (field === 4 && wire === 0) return Number(reader.readVarintBig());
    if (field === 5 && wire === 0) return Number(reader.readVarintBig());
    if (field === 6 && wire === 0) return unzigzag64(reader.readVarintBig());
    if (field === 7 && wire === 0) return reader.readVarint() !== 0;
    reader.skipField(wire);
  }
  return undefined;
}

interface RawFeature {
  id?: number;
  tagIndices: number[];
  type: MvtGeomType;
  geomCmds: number[];
}

function parseRawFeature(
  buf: Uint8Array,
  start: number,
  end: number,
): RawFeature {
  const reader = new ProtoReader(buf, end);
  reader.pos = start;
  const raw: RawFeature = {
    tagIndices: [],
    type: 'UNKNOWN',
    geomCmds: [],
  };
  while (reader.hasMore) {
    const tag = reader.readVarint();
    const field = tag >>> 3;
    const wire = tag & 0x7;
    if (field === 1 && wire === 0) {
      raw.id = Number(reader.readVarintBig());
    } else if (field === 2) {
      if (wire === 2) {
        const limit = reader.readLengthDelimitedEnd();
        readPackedVarints(reader, limit, raw.tagIndices);
      } else {
        raw.tagIndices.push(reader.readVarint());
      }
    } else if (field === 3 && wire === 0) {
      const code = reader.readVarint();
      raw.type = GEOM_TYPES[code] ?? 'UNKNOWN';
    } else if (field === 4) {
      if (wire === 2) {
        const limit = reader.readLengthDelimitedEnd();
        readPackedVarints(reader, limit, raw.geomCmds);
      } else {
        raw.geomCmds.push(reader.readVarint());
      }
    } else {
      reader.skipField(wire);
    }
  }
  return raw;
}

function parseLayer(buf: Uint8Array, start: number, end: number): MvtLayer {
  const reader = new ProtoReader(buf, end);
  reader.pos = start;
  let name = '';
  let version = 1;
  let extent = 4096;
  const keys: string[] = [];
  const values: Array<MvtTagValue | undefined> = [];
  const rawFeatures: RawFeature[] = [];

  while (reader.hasMore) {
    const tag = reader.readVarint();
    const field = tag >>> 3;
    const wire = tag & 0x7;
    if (field === 1 && wire === 2) {
      name = reader.readString();
    } else if (field === 2 && wire === 2) {
      const subEnd = reader.readLengthDelimitedEnd();
      rawFeatures.push(parseRawFeature(buf, reader.pos, subEnd));
      reader.pos = subEnd;
    } else if (field === 3 && wire === 2) {
      keys.push(reader.readString());
    } else if (field === 4 && wire === 2) {
      const subEnd = reader.readLengthDelimitedEnd();
      values.push(parseValue(buf, reader.pos, subEnd));
      reader.pos = subEnd;
    } else if (field === 5 && wire === 0) {
      extent = reader.readVarint() || 4096;
    } else if (field === 15 && wire === 0) {
      version = reader.readVarint();
    } else {
      reader.skipField(wire);
    }
  }

  const features: MvtFeature[] = rawFeatures.map((raw) => {
    const tags: Record<string, MvtTagValue> = {};
    for (let i = 0; i + 1 < raw.tagIndices.length; i += 2) {
      const k = keys[raw.tagIndices[i]];
      const v = values[raw.tagIndices[i + 1]];
      if (k !== undefined && v !== undefined) {
        tags[k] = v;
      }
    }
    return {
      ...(raw.id !== undefined ? { id: raw.id } : {}),
      type: raw.type,
      tags,
      geometry: decodeGeometryCommands(raw.geomCmds, raw.type),
    };
  });

  return { name, version, extent, features };
}

const MAX_MVT_DECOMPRESSED_BYTES = 16 * 1024 * 1024; // 16 MiB

/**
 * Decode a raw or gzip-compressed Mapbox Vector Tile v2 protobuf buffer.
 */
export async function decodeMvt(input: Uint8Array): Promise<DecodedMvtTile> {
  const bytes = isGzipped(input)
    ? new Uint8Array(
        await gunzipAsync(input, {
          maxOutputLength: MAX_MVT_DECOMPRESSED_BYTES,
        }),
      )
    : input;
  const reader = new ProtoReader(bytes);
  const layers: MvtLayer[] = [];

  while (reader.hasMore) {
    const tag = reader.readVarint();
    const field = tag >>> 3;
    const wire = tag & 0x7;
    if (field === 3 && wire === 2) {
      const subEnd = reader.readLengthDelimitedEnd();
      layers.push(parseLayer(bytes, reader.pos, subEnd));
      reader.pos = subEnd;
    } else {
      reader.skipField(wire);
    }
  }

  return { layers };
}

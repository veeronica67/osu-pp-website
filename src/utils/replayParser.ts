import type { OsuMode } from '../types/osu';

export interface ParsedOsrReplay {
  mode: OsuMode;
  modeInt: number;
  osuVersion: number;
  beatmapHash: string;
  playerName: string;
  n300: number;
  n100: number;
  n50: number;
  nGeki: number;
  nKatu: number;
  misses: number;
  score: number;
  combo: number;
  perfect: boolean;
  modsBitmask: number;
  mods: string[];
  hasClassicFlag: boolean;
}

class BinaryReader {
  private view: DataView;
  private bytes: Uint8Array;
  private offset = 0;

  constructor(buffer: ArrayBuffer) {
    this.view = new DataView(buffer);
    this.bytes = new Uint8Array(buffer);
  }

  private ensure(len: number): void {
    if (this.offset + len > this.bytes.length) {
      throw new Error('Unexpected end of .osr file');
    }
  }

  readByte(): number {
    this.ensure(1);
    const v = this.view.getUint8(this.offset);
    this.offset += 1;
    return v;
  }

  readUInt16(): number {
    this.ensure(2);
    const v = this.view.getUint16(this.offset, true);
    this.offset += 2;
    return v;
  }

  readInt32(): number {
    this.ensure(4);
    const v = this.view.getInt32(this.offset, true);
    this.offset += 4;
    return v;
  }

  readUInt32(): number {
    this.ensure(4);
    const v = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return v;
  }

  private readULEB128(): number {
    let result = 0;
    let shift = 0;
    while (true) {
      const byte = this.readByte();
      result |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) break;
      shift += 7;
      if (shift > 35) throw new Error('Invalid ULEB128 length in .osr');
    }
    return result;
  }

  readOsuString(): string {
    const marker = this.readByte();
    if (marker === 0x00) return '';
    if (marker !== 0x0b) {
      throw new Error('Invalid string marker in .osr replay file');
    }
    const len = this.readULEB128();
    this.ensure(len);
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return new TextDecoder('utf-8').decode(slice);
  }
}

function decodeModsBitmask(mask: number): { mods: string[]; hasClassicFlag: boolean } {
  const mods: string[] = [];
  if (mask & (1 << 1)) mods.push('EZ');
  if (mask & (1 << 0)) mods.push('NF');
  if (mask & (1 << 8)) mods.push('HT');
  if (mask & (1 << 4)) mods.push('HR');
  if (mask & (1 << 14)) {
    mods.push('PF');
  } else if (mask & (1 << 5)) {
    mods.push('SD');
  }
  if (mask & (1 << 9)) {
    mods.push('NC');
  } else if (mask & (1 << 6)) {
    mods.push('DT');
  }
  if (mask & (1 << 3)) mods.push('HD');
  if (mask & (1 << 10)) mods.push('FL');
  if (mask & (1 << 12)) mods.push('SO');
  if (mask & (1 << 7)) mods.push('RX');
  if (mask & (1 << 13)) mods.push('AP');
  if (mask & (1 << 2)) mods.push('TD');
  const hasClassicFlag = (mask & (1 << 30)) !== 0;
  return { mods, hasClassicFlag };
}

function modeIntToOsuMode(modeInt: number): OsuMode {
  if (modeInt === 1) return 'taiko';
  if (modeInt === 2) return 'fruits';
  if (modeInt === 3) return 'mania';
  return 'osu';
}

export function parseOsrReplay(buffer: ArrayBuffer): ParsedOsrReplay {
  const r = new BinaryReader(buffer);
  const modeInt = r.readByte();
  if (modeInt > 3) {
    throw new Error('Unsupported game mode in .osr replay');
  }
  const osuVersion = r.readInt32();
  const beatmapHash = r.readOsuString().trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(beatmapHash)) {
    throw new Error('Replay does not contain a valid beatmap MD5 hash');
  }
  const playerName = r.readOsuString() || 'Player';
  r.readOsuString(); // replayHash

  const n300 = r.readUInt16();
  const n100 = r.readUInt16();
  const n50 = r.readUInt16();
  const nGeki = r.readUInt16();
  const nKatu = r.readUInt16();
  const misses = r.readUInt16();
  const score = r.readInt32();
  const combo = r.readUInt16();
  const perfect = r.readByte() === 1;
  const modsBitmask = r.readUInt32();

  const { mods, hasClassicFlag } = decodeModsBitmask(modsBitmask);

  return {
    mode: modeIntToOsuMode(modeInt),
    modeInt,
    osuVersion,
    beatmapHash,
    playerName,
    n300,
    n100,
    n50,
    nGeki,
    nKatu,
    misses,
    score,
    combo,
    perfect,
    modsBitmask,
    mods,
    hasClassicFlag,
  };
}

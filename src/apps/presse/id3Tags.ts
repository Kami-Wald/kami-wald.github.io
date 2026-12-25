/**
 * 100% offline binary ID3v2.3 / ID3v2.4 reader + lossless ID3v2.3 writer & stripper for MP3 files.
 * Never re-encodes audio frames — preserves 100% of original MP3 audio quality.
 */

export interface Mp3Id3Tags {
  title: string;
  artist: string;
  album: string;
  year: string;
  track: string;
  genre: string;
  comment: string;
  coverBytes?: Uint8Array;
  coverMime?: string;
  coverPreviewUrl?: string;
  hasExistingTags: boolean;
}

export const EMPTY_ID3_TAGS: Mp3Id3Tags = {
  title: '',
  artist: '',
  album: '',
  year: '',
  track: '',
  genre: '',
  comment: '',
  hasExistingTags: false,
};

function readSynchsafe32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function writeSynchsafe32(val: number): [number, number, number, number] {
  return [
    (val >> 21) & 0x7f,
    (val >> 14) & 0x7f,
    (val >> 7) & 0x7f,
    val & 0x7f,
  ];
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function ascii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  for (let i = 0; i < len && start + i < bytes.length; i += 1) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

function decodeId3Text(payload: Uint8Array): string {
  if (payload.length === 0) return '';
  const enc = payload[0];
  const data = payload.subarray(1);
  if (enc === 0) {
    return new TextDecoder('iso-8859-1').decode(data).replace(/\0/g, '').trim();
  }
  if (enc === 1 || enc === 2) {
    // UTF-16 with or without BOM
    const isBe = enc === 2 || (data.length >= 2 && data[0] === 0xfe && data[1] === 0xff);
    const start =
      data.length >= 2 &&
      ((data[0] === 0xff && data[1] === 0xfe) || (data[0] === 0xfe && data[1] === 0xff))
        ? 2
        : 0;
    return new TextDecoder(isBe ? 'utf-16be' : 'utf-16le')
      .decode(data.subarray(start))
      .replace(/\0/g, '')
      .trim();
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(data).replace(/\0/g, '').trim();
}

function parseApicFrame(payload: Uint8Array): { mime: string; bytes: Uint8Array } | null {
  if (payload.length < 6) return null;
  const enc = payload[0];
  let idx = 1;
  // MIME string (null-terminated ASCII)
  let mime = '';
  while (idx < payload.length && payload[idx] !== 0) {
    mime += String.fromCharCode(payload[idx]);
    idx += 1;
  }
  idx += 1; // skip null
  if (idx >= payload.length) return null;
  idx += 1; // skip picture type byte
  // Skip description (null-terminated depending on encoding)
  if (enc === 1 || enc === 2) {
    while (idx + 1 < payload.length && !(payload[idx] === 0 && payload[idx + 1] === 0)) {
      idx += 2;
    }
    idx += 2;
  } else {
    while (idx < payload.length && payload[idx] !== 0) {
      idx += 1;
    }
    idx += 1;
  }
  if (idx >= payload.length) return null;
  const imgBytes = payload.slice(idx);
  return {
    mime: mime || 'image/jpeg',
    bytes: imgBytes,
  };
}

function parseCommFrame(payload: Uint8Array): string {
  if (payload.length < 5) return '';
  const enc = payload[0];
  // bytes 1..3 = language code (e.g., 'fra'/'eng')
  let idx = 4;
  if (enc === 1 || enc === 2) {
    while (idx + 1 < payload.length && !(payload[idx] === 0 && payload[idx + 1] === 0)) {
      idx += 2;
    }
    idx += 2;
  } else {
    while (idx < payload.length && payload[idx] !== 0) {
      idx += 1;
    }
    idx += 1;
  }
  if (idx >= payload.length) return '';
  const body = new Uint8Array(1 + (payload.length - idx));
  body[0] = enc;
  body.set(payload.subarray(idx), 1);
  return decodeId3Text(body);
}

export async function readMp3Id3Tags(file: File): Promise<Mp3Id3Tags> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const tags: Mp3Id3Tags = { ...EMPTY_ID3_TAGS };

  // Parse ID3v2 header if present
  if (bytes.length >= 10 && ascii(bytes, 0, 3) === 'ID3') {
    tags.hasExistingTags = true;
    const majorVer = bytes[3];
    const tagSize = readSynchsafe32(bytes, 6);
    const endOffset = Math.min(bytes.length, 10 + tagSize);
    let offset = 10;

    // Skip extended header if flag bit 6 is set
    if ((bytes[5] & 0x40) !== 0 && offset + 4 <= endOffset) {
      const extSize =
        majorVer >= 4 ? readSynchsafe32(bytes, offset) : readUint32BE(bytes, offset);
      offset += extSize + (majorVer >= 4 ? 0 : 4);
    }

    if (majorVer >= 3) {
      while (offset + 10 <= endOffset) {
        const frameId = ascii(bytes, offset, 4);
        if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
        const frameSize =
          majorVer >= 4 ? readSynchsafe32(bytes, offset + 4) : readUint32BE(bytes, offset + 4);
        if (frameSize <= 0 || offset + 10 + frameSize > endOffset) break;

        const payload = bytes.subarray(offset + 10, offset + 10 + frameSize);
        if (frameId === 'TIT2') tags.title = decodeId3Text(payload);
        else if (frameId === 'TPE1') tags.artist = decodeId3Text(payload);
        else if (frameId === 'TALB') tags.album = decodeId3Text(payload);
        else if (frameId === 'TYER' || frameId === 'TDRC') tags.year = decodeId3Text(payload).slice(0, 4);
        else if (frameId === 'TRCK') tags.track = decodeId3Text(payload);
        else if (frameId === 'TCON') tags.genre = decodeId3Text(payload);
        else if (frameId === 'COMM' && !tags.comment) tags.comment = parseCommFrame(payload);
        else if (frameId === 'APIC' && !tags.coverBytes) {
          const apic = parseApicFrame(payload);
          if (apic) {
            tags.coverBytes = apic.bytes;
            tags.coverMime = apic.mime;
            tags.coverPreviewUrl = URL.createObjectURL(
              new Blob([apic.bytes as BlobPart], { type: apic.mime }),
            );
          }
        }

        offset += 10 + frameSize;
      }
    }
  }

  // Fallback to ID3v1 trailer (last 128 bytes) if ID3v2 fields were empty
  if (bytes.length >= 128 && ascii(bytes, bytes.length - 128, 3) === 'TAG') {
    tags.hasExistingTags = true;
    const base = bytes.length - 128;
    const dec = new TextDecoder('iso-8859-1');
    const clean = (s: number, l: number) =>
      dec.decode(bytes.subarray(base + s, base + s + l)).replace(/\0/g, '').trim();
    if (!tags.title) tags.title = clean(3, 30);
    if (!tags.artist) tags.artist = clean(33, 30);
    if (!tags.album) tags.album = clean(63, 30);
    if (!tags.year) tags.year = clean(93, 4);
    if (!tags.comment) tags.comment = clean(97, 28);
  }

  return tags;
}

function stripExistingId3FromAudio(bytes: Uint8Array): Uint8Array {
  let start = 0;
  let end = bytes.length;

  // Strip ID3v2 header
  if (bytes.length >= 10 && ascii(bytes, 0, 3) === 'ID3') {
    const tagSize = readSynchsafe32(bytes, 6);
    const hasFooter = (bytes[5] & 0x10) !== 0 ? 10 : 0;
    start = Math.min(bytes.length, 10 + tagSize + hasFooter);
  }

  // Strip ID3v1 trailer (128 bytes)
  if (end - start >= 128 && ascii(bytes, end - 128, 3) === 'TAG') {
    end -= 128;
  }

  return bytes.subarray(start, end);
}

function encodeUtf16LeWithBom(text: string): Uint8Array {
  const out = new Uint8Array(2 + text.length * 2);
  out[0] = 0xff;
  out[1] = 0xfe;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    out[2 + i * 2] = code & 0xff;
    out[2 + i * 2 + 1] = (code >> 8) & 0xff;
  }
  return out;
}

function buildTextFrame(frameId: string, value: string): Uint8Array | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const encoded = encodeUtf16LeWithBom(trimmed);
  const payloadLen = 1 + encoded.length;
  const frame = new Uint8Array(10 + payloadLen);
  for (let i = 0; i < 4; i += 1) frame[i] = frameId.charCodeAt(i);
  frame[4] = (payloadLen >>> 24) & 0xff;
  frame[5] = (payloadLen >>> 16) & 0xff;
  frame[6] = (payloadLen >>> 8) & 0xff;
  frame[7] = payloadLen & 0xff;
  frame[10] = 0x01; // UTF-16 with BOM (universal ID3v2.3 support in Windows, macOS, Android, iOS)
  frame.set(encoded, 11);
  return frame;
}

function buildCommFrame(comment: string): Uint8Array | null {
  const trimmed = comment.trim();
  if (!trimmed) return null;
  const encoded = encodeUtf16LeWithBom(trimmed);
  // enc(1) + lang(3) + empty UTF16 desc(2 null bytes) + text
  const payloadLen = 1 + 3 + 2 + encoded.length;
  const frame = new Uint8Array(10 + payloadLen);
  'COMM'.split('').forEach((c, i) => (frame[i] = c.charCodeAt(0)));
  frame[4] = (payloadLen >>> 24) & 0xff;
  frame[5] = (payloadLen >>> 16) & 0xff;
  frame[6] = (payloadLen >>> 8) & 0xff;
  frame[7] = payloadLen & 0xff;
  frame[10] = 0x01;
  frame[11] = 'f'.charCodeAt(0);
  frame[12] = 'r'.charCodeAt(0);
  frame[13] = 'a'.charCodeAt(0);
  frame[14] = 0x00;
  frame[15] = 0x00;
  frame.set(encoded, 16);
  return frame;
}

function buildApicFrame(coverBytes: Uint8Array, coverMime: string): Uint8Array {
  const mime = coverMime || 'image/jpeg';
  // enc(1=0x00) + mime + 0x00 + picType(0x03 front cover) + desc(0x00) + bytes
  const payloadLen = 1 + mime.length + 1 + 1 + 1 + coverBytes.length;
  const frame = new Uint8Array(10 + payloadLen);
  'APIC'.split('').forEach((c, i) => (frame[i] = c.charCodeAt(0)));
  frame[4] = (payloadLen >>> 24) & 0xff;
  frame[5] = (payloadLen >>> 16) & 0xff;
  frame[6] = (payloadLen >>> 8) & 0xff;
  frame[7] = payloadLen & 0xff;
  let off = 10;
  frame[off++] = 0x00; // ISO-8859-1 description
  for (let i = 0; i < mime.length; i += 1) frame[off++] = mime.charCodeAt(i);
  frame[off++] = 0x00;
  frame[off++] = 0x03; // Front cover
  frame[off++] = 0x00; // Empty description
  frame.set(coverBytes, off);
  return frame;
}

export async function writeMp3Id3Tags(
  file: File,
  tags: Mp3Id3Tags | null,
): Promise<Blob> {
  const raw = new Uint8Array(await file.arrayBuffer());
  const audioBody = stripExistingId3FromAudio(raw);

  // If null -> strip all ID3 tags completely
  if (!tags) {
    return new Blob([audioBody as BlobPart], { type: 'audio/mpeg' });
  }

  const frames: Uint8Array[] = [];
  const push = (f: Uint8Array | null) => {
    if (f) frames.push(f);
  };

  push(buildTextFrame('TIT2', tags.title));
  push(buildTextFrame('TPE1', tags.artist));
  push(buildTextFrame('TALB', tags.album));
  push(buildTextFrame('TYER', tags.year));
  push(buildTextFrame('TRCK', tags.track));
  push(buildTextFrame('TCON', tags.genre));
  push(buildCommFrame(tags.comment));
  if (tags.coverBytes && tags.coverBytes.length > 0) {
    frames.push(buildApicFrame(tags.coverBytes, tags.coverMime ?? 'image/jpeg'));
  }

  if (frames.length === 0) {
    return new Blob([audioBody as BlobPart], { type: 'audio/mpeg' });
  }

  const framesTotal = frames.reduce((sum, f) => sum + f.length, 0);
  const header = new Uint8Array(10 + framesTotal);
  header[0] = 'I'.charCodeAt(0);
  header[1] = 'D'.charCodeAt(0);
  header[2] = '3'.charCodeAt(0);
  header[3] = 0x03; // ID3v2.3
  header[4] = 0x00;
  header[5] = 0x00;
  const [s0, s1, s2, s3] = writeSynchsafe32(framesTotal);
  header[6] = s0;
  header[7] = s1;
  header[8] = s2;
  header[9] = s3;

  let cursor = 10;
  for (const f of frames) {
    header.set(f, cursor);
    cursor += f.length;
  }

  return new Blob([header as BlobPart, audioBody as BlobPart], { type: 'audio/mpeg' });
}

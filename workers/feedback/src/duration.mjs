// Read the timing metadata of the three containers the page records. Skip encoded payloads.
// A streaming MediaRecorder can omit the duration or report zero until the recording is finalized.
function webm(bytes, view) {
  let scale = 1e6, duration = 0, cluster = 0, last = 0;
  const width = byte => Math.clz32(byte) - 23;
  function uint(at, length) {
    let n = 0;
    for (let i = 0; i < length; i++) n = n * 256 + bytes[at + i];
    return n;
  }
  // EBML ids retain their leading marker bit. Sizes and track numbers omit it.
  for (let at = 0; at < bytes.length;) {
    const idWidth = width(bytes[at]);
    if (idWidth > 4) break;
    const id = uint(at, idWidth);
    at += idWidth;
    const n = width(bytes[at]);
    if (n > 8 || at + n > bytes.length) break;
    let size = bytes[at] & (255 >> n);
    for (let i = 1; i < n; i++) size = size * 256 + bytes[at + i];
    at += n;
    // Descend into Segment, Info, Cluster and BlockGroup, including unknown-size live segments.
    if (id === 0x18538067 || id === 0x1549a966 || id === 0x1f43b675 || id === 0xa0) continue;
    if (at + size > bytes.length) break;
    if (id === 0x2ad7b1 && size <= 8) scale = uint(at, size);
    if (id === 0x4489 && (size === 4 || size === 8)) duration = size === 4 ? view.getFloat32(at) : view.getFloat64(at);
    if (id === 0xe7 && size <= 8) cluster = uint(at, size);
    if (id === 0xa3 || id === 0xa1) {
      const track = width(bytes[at]);
      if (track + 3 <= size) last = Math.max(last, cluster + view.getInt16(at + track));
    }
    at += size;
  }
  return Math.max(duration || 0, last) * scale / 1e9;
}

function ogg(view) {
  let rate = 0, skip = 0, last = 0;
  for (let at = 0; at + 27 <= view.byteLength && view.getUint32(at) === 0x4f676753;) {
    const start = at + 27 + view.getUint8(at + 26);
    if (start > view.byteLength) break;
    let end = start;
    for (let i = at + 27; i < start; i++) end += view.getUint8(i);
    if (end > view.byteLength) break;
    if (!at && end - start >= 16) {
      if (view.getUint32(start) === 0x4f707573) { // OpusHead, always 48 kHz granules
        rate = 48000;
        skip = view.getUint16(start + 10, true);
      } else if (view.getUint32(start) === 0x01766f72) rate = view.getUint32(start + 12, true); // Vorbis
    }
    last = Math.max(last, Number(view.getBigInt64(at + 6, true)));
    at = end;
  }
  return rate ? (last - skip) / rate : 0;
}

// Audio-only MP4. For fragmented recordings with an empty movie header, sum the sample
// durations in each track run, using the track defaults for runs without explicit durations.
function mp4(view) {
  let seconds = 0, rate = 0, ticks = 0, fallback = 0, step = 0;
  const u32 = at => view.getUint32(at);
  const u64 = at => Number(view.getBigUint64(at));
  for (let at = 0; at + 8 <= view.byteLength;) {
    const type = String.fromCharCode(...[4, 5, 6, 7].map(i => view.getUint8(at + i)));
    let size = u32(at) || view.byteLength - at;
    if (size === 1 && at + 16 > view.byteLength) break;
    const header = size === 1 ? 16 : 8;
    if (size === 1) size = u64(at + 8);
    const end = at + size;
    if (size < header || end > view.byteLength) break;
    at += header;
    if (['moov', 'trak', 'mdia', 'mvex', 'moof', 'traf'].includes(type)) continue;
    if (end - at >= 8) {
      const flags = u32(at);
      if (type === 'mvhd' || type === 'mdhd') {
        const wide = view.getUint8(at) === 1;
        const p = at + (wide ? 20 : 12);
        if (p + (wide ? 12 : 8) > end) break;
        const scale = u32(p);
        const duration = wide ? u64(p + 4) : u32(p + 4);
        if (scale && u32(p + 4) !== 0xffffffff) seconds = Math.max(seconds, duration / scale);
        if (type === 'mdhd') rate = scale;
      } else if (type === 'trex' && at + 16 <= end) fallback = u32(at + 12);
      else if (type === 'tfhd') {
        const p = at + 8 + (flags & 1 ? 8 : 0) + (flags & 2 ? 4 : 0);
        step = flags & 8 && p + 4 <= end ? u32(p) : fallback;
      } else if (type === 'trun') {
        const count = u32(at + 4);
        if (!(flags & 0x100)) ticks += count * step;
        else {
          const stride = 4 + (flags & 0x200 ? 4 : 0) + (flags & 0x400 ? 4 : 0) + (flags & 0x800 ? 4 : 0);
          let p = at + 8 + (flags & 1 ? 4 : 0) + (flags & 4 ? 4 : 0);
          for (let i = 0; i < count && p + stride <= end; i++, p += stride) ticks += u32(p);
        }
      }
    }
    at = end;
  }
  return Math.max(seconds, rate ? ticks / rate : 0);
}

// The API also accepts WAV, MP3 and ADTS AAC uploads.
function wav(view) {
  let rate = 0;
  for (let at = 12; at + 8 <= view.byteLength;) {
    const kind = view.getUint32(at), size = view.getUint32(at + 4, true);
    at += 8;
    if (kind === 0x666d7420 && size >= 12 && at + 12 <= view.byteLength) rate = view.getUint32(at + 8, true); // fmt
    if (kind === 0x64617461 && rate) return Math.min(size, view.byteLength - at) / rate; // data
    at += size + size % 2;
  }
  return 0;
}

function frames(bytes, at) {
  let samples = 0, rate = 0;
  while (at + 7 <= bytes.length && bytes[at] === 255 && (bytes[at + 1] & 0xe0) === 0xe0) {
    const b = bytes[at + 1], c = bytes[at + 2];
    let size;
    if ((b & 0xf6) === 0xf0) { // ADTS
      rate = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350][(c >> 2) & 15];
      size = ((bytes[at + 3] & 3) << 11) | (bytes[at + 4] << 3) | (bytes[at + 5] >> 5);
      samples += 1024 * (1 + (bytes[at + 6] & 3));
    } else if ((b & 6) === 2) { // MPEG Layer III
      const version = (b >> 3) & 3;
      const rates = version === 3 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
        : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
      rate = [44100, 48000, 32000][(c >> 2) & 3] / [4, 0, 2, 1][version];
      const count = version === 3 ? 1152 : 576;
      size = Math.floor(count * 125 * rates[c >> 4] / rate) + ((c >> 1) & 1);
      samples += count;
    } else break;
    if (!(size >= 7) || at + size > bytes.length || !rate) return 0;
    at += size;
  }
  return rate ? samples / rate : 0;
}

export function recordingSeconds(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) === 0x1a45dfa3) return webm(bytes, view);
  if (view.getUint32(0) === 0x4f676753) return ogg(view);
  if (view.getUint32(0) === 0x52494646) return wav(view);
  if (view.getUint32(0) >>> 8 === 0x494433) { // ID3 tag with a synchsafe size
    const size = (bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9];
    return frames(bytes, 10 + size);
  }
  if (bytes[0] === 255) return frames(bytes, 0);
  return mp4(view);
}

// Zero-dependency image dimension readers.
// Only the file headers are parsed; no image data is decoded.

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * Read width/height from a PNG buffer (IHDR chunk).
 * Returns { format: "png", width, height } or null when unrecognised.
 */
export function readPngSize(buffer) {
  if (!buffer || buffer.length < 24) return null;
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (buffer[i] !== PNG_SIGNATURE[i]) return null;
  }
  // Bytes 12-15 must be the IHDR chunk type.
  if (buffer.toString("ascii", 12, 16) !== "IHDR") return null;
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width === 0 || height === 0) return null;
  return { format: "png", width, height };
}

// JPEG start-of-frame markers that carry dimensions (baseline, extended,
// progressive, lossless, and their arithmetic-coded variants).
const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7,
  0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

/**
 * Read width/height from a JPEG buffer by scanning segment markers
 * until a start-of-frame segment is found.
 * Returns { format: "jpeg", width, height } or null when unrecognised.
 */
export function readJpegSize(buffer) {
  if (!buffer || buffer.length < 4) return null;
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8) return null; // SOI

  let offset = 2;
  while (offset + 3 < buffer.length) {
    // Markers may be preceded by fill bytes (repeated 0xFF).
    if (buffer[offset] !== 0xff) return null;
    let marker = buffer[offset + 1];
    while (marker === 0xff && offset + 2 < buffer.length) {
      offset += 1;
      marker = buffer[offset + 1];
    }
    // Standalone markers without a length field: RSTn, SOI, EOI, TEM.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      if (marker === 0xd9) return null; // EOI before any frame
      offset += 2;
      continue;
    }
    if (offset + 5 >= buffer.length) return null;
    const segmentLength = buffer.readUInt16BE(offset + 2);
    if (segmentLength < 2) return null;
    if (JPEG_SOF_MARKERS.has(marker)) {
      // Layout: length(2) precision(1) height(2) width(2)
      const height = buffer.readUInt16BE(offset + 5);
      const width = buffer.readUInt16BE(offset + 7);
      if (width === 0 || height === 0) return null;
      return { format: "jpeg", width, height };
    }
    if (marker === 0xda) return null; // SOS: scan data starts, no SOF found
    offset += 2 + segmentLength;
  }
  return null;
}

/**
 * Detect PNG or JPEG and return its dimensions, or null.
 */
export function readImageSize(buffer) {
  return readPngSize(buffer) ?? readJpegSize(buffer);
}

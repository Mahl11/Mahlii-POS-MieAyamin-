/* ==========================================================================
   Mie Ayam Bojoloro POS - Pure-JS Offline QR Code Generator (ISO/IEC 18004)
   Versions 1..9 (Byte mode, EC Level M, Reed-Solomon GF(256), 8-mask scoring)
   Zero dependencies, works 100% offline for Thermal Receipts & Table Stands.
   ========================================================================== */

(function (global) {
  "use strict";

  // ISO/IEC 18004 EC Level M block schedules for Versions 1..9:
  // Each version lists [groupCount, dataCodewordsPerBlock, ecCodewordsPerBlock] pairs
  const EC_M_TABLES = {
    1: [[1, 16, 10]],
    2: [[1, 28, 16]],
    3: [[1, 44, 26]],
    4: [[2, 32, 18]],
    5: [[2, 43, 24]],
    6: [[4, 27, 16]],
    7: [[4, 31, 18]],
    8: [[2, 38, 22], [2, 39, 22]],
    9: [[3, 36, 22], [2, 37, 22]],
  };

  const ALIGN_POS = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
  };

  // Precomputed 15-bit format strings for EC Level M (00) + Masks 0..7
  const FORMAT_M = [
    0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0,
  ];

  // Precomputed 18-bit version strings for Versions 7..9
  const VERSION_INFO = {
    7: 0x07c94,
    8: 0x085bc,
    9: 0x09a99,
  };

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeEc(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const msg = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i++) {
      const coef = msg[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          msg[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return msg.slice(data.length);
  }

  function utf8Bytes(str) {
    const s = String(str ?? "");
    const out = [];
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        const n = s.charCodeAt(++i);
        c = 0x10000 + (((c & 0x3ff) << 10) | (n & 0x3ff));
        out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function pickVersion(byteLen) {
    for (let v = 1; v <= 9; v++) {
      const cap = EC_M_TABLES[v].reduce((s, g) => s + g[0] * g[1], 0);
      // Byte mode takes 4 mode bits + 8 count bits = 1.5 bytes header -> 2 byte overhead safe check
      if (byteLen + 2 <= cap) return v;
    }
    return 9;
  }

  function encodeDataCodewords(bytes, version) {
    const groups = EC_M_TABLES[version];
    const totalData = groups.reduce((s, g) => s + g[0] * g[1], 0);
    const maxBytes = Math.max(0, totalData - 2);
    const clipped = bytes.slice(0, maxBytes);

    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    pushBits(0b0100, 4); // Byte mode
    pushBits(clipped.length, 8); // Char count (v1..v9)
    clipped.forEach((b) => pushBits(b, 8));

    const maxBits = totalData * 8;
    const termLen = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < termLen; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let k = 0; k < 8; k++) byte = (byte << 1) | bits[i + k];
      data.push(byte);
    }

    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (data.length < totalData) {
      data.push(padBytes[padIdx % 2]);
      padIdx++;
    }

    // Split into RS blocks & interleave
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    groups.forEach(([count, dLen, ecLen]) => {
      for (let b = 0; b < count; b++) {
        const slice = data.slice(offset, offset + dLen);
        offset += dLen;
        dataBlocks.push(slice);
        ecBlocks.push(rsComputeEc(slice, ecLen));
      }
    });

    const interleaved = [];
    const maxD = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxD; i++) {
      dataBlocks.forEach((b) => {
        if (i < b.length) interleaved.push(b[i]);
      });
    }
    const maxEc = Math.max(...ecBlocks.map((b) => b.length));
    for (let i = 0; i < maxEc; i++) {
      ecBlocks.forEach((b) => {
        if (i < b.length) interleaved.push(b[i]);
      });
    }
    return interleaved;
  }

  function createMatrix(version) {
    const size = version * 4 + 17;
    const mod = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const fixed = Array.from({ length: size }, () => new Uint8Array(size));

    const setFixed = (r, c, val) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        mod[r][c] = val ? 1 : 0;
        fixed[r][c] = 1;
      }
    };

    const drawFinder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = r0 + r;
          const cc = c0 + c;
          if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
          const inBox = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const onBorder = inBox && (r === 0 || r === 6 || c === 0 || c === 6);
          const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setFixed(rr, cc, onBorder || inCore);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const centers = ALIGN_POS[version] || [];
    for (let i = 0; i < centers.length; i++) {
      for (let j = 0; j < centers.length; j++) {
        const cr = centers[i];
        const cc = centers[j];
        if (fixed[cr][cc]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFixed(cr + dr, cc + dc, dark);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      if (!fixed[6][i]) setFixed(6, i, i % 2 === 0);
      if (!fixed[i][6]) setFixed(i, 6, i % 2 === 0);
    }

    // Dark module
    setFixed(size - 8, 8, true);

    // Reserve format areas (overwrite later per mask)
    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        if (!fixed[8][i]) setFixed(8, i, false);
        if (!fixed[i][8]) setFixed(i, 8, false);
      }
    }
    for (let i = 0; i < 8; i++) {
      if (!fixed[8][size - 1 - i]) setFixed(8, size - 1 - i, false);
      if (!fixed[size - 1 - i][8]) setFixed(size - 1 - i, 8, false);
    }

    // Version info for >= 7
    if (version >= 7 && VERSION_INFO[version] !== undefined) {
      const vBits = VERSION_INFO[version];
      for (let i = 0; i < 18; i++) {
        const bit = ((vBits >> i) & 1) === 1;
        const a = Math.floor(i / 3);
        const b = size - 11 + (i % 3);
        setFixed(a, b, bit);
        setFixed(b, a, bit);
      }
    }

    return { size, mod, fixed };
  }

  function placeData(matrix, codewords) {
    const { size, mod, fixed } = matrix;
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let up = true;

    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = up ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (!fixed[r][c]) {
            let bit = 0;
            if (bitIdx < totalBits) {
              bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            mod[r][c] = bit;
          }
        }
      }
      up = !up;
    }
  }

  function maskBit(maskId, r, c) {
    switch (maskId) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function applyMaskAndFormat(baseMatrix, maskId) {
    const { size, mod, fixed } = baseMatrix;
    const out = Array.from({ length: size }, (_, r) => {
      const row = new Uint8Array(size);
      for (let c = 0; c < size; c++) {
        const bit = mod[r][c] === 1 ? 1 : 0;
        row[c] = !fixed[r][c] && maskBit(maskId, r, c) ? bit ^ 1 : bit;
      }
      return row;
    });

    const fmt = FORMAT_M[maskId];
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> (14 - i)) & 1;
      // Top-left Copy 1: horizontal (row 8, skip col 6) & vertical (col 8, skip row 6)
      if (i < 6) out[8][i] = bit;
      else if (i === 6) out[8][7] = bit;
      else if (i === 7) out[8][8] = bit;
      else if (i === 8) out[7][8] = bit;
      else out[14 - i][8] = bit;

      // Copy 2: bottom-left vertical & top-right horizontal
      if (i < 7) out[size - 1 - i][8] = bit;
      else out[8][size - 15 + i] = bit;
    }

    return out;
  }

  function scoreMatrix(m) {
    const n = m.length;
    let penalty = 0;

    // Rule 1: 5+ consecutive same color in rows/cols
    for (let r = 0; r < n; r++) {
      let runC = 1;
      let runR = 1;
      for (let i = 1; i < n; i++) {
        if (m[r][i] === m[r][i - 1]) runC++;
        else {
          if (runC >= 5) penalty += 3 + (runC - 5);
          runC = 1;
        }
        if (m[i][r] === m[i - 1][r]) runR++;
        else {
          if (runR >= 5) penalty += 3 + (runR - 5);
          runR = 1;
        }
      }
      if (runC >= 5) penalty += 3 + (runC - 5);
      if (runR >= 5) penalty += 3 + (runR - 5);
    }

    // Rule 2: 2x2 same-color blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) penalty += 3;
      }
    }

    // Rule 3: finder-like 1011101 with 4 light modules either side
    const matchFinderPattern = (line) => {
      let hits = 0;
      for (let i = 0; i <= line.length - 11; i++) {
        const a = line[i] === 0 && line[i + 1] === 0 && line[i + 2] === 0 && line[i + 3] === 0 &&
                  line[i + 4] === 1 && line[i + 5] === 0 && line[i + 6] === 1 && line[i + 7] === 1 &&
                  line[i + 8] === 1 && line[i + 9] === 0 && line[i + 10] === 1;
        const b = line[i] === 1 && line[i + 1] === 0 && line[i + 2] === 1 && line[i + 3] === 1 &&
                  line[i + 4] === 1 && line[i + 5] === 0 && line[i + 6] === 1 &&
                  line[i + 7] === 0 && line[i + 8] === 0 && line[i + 9] === 0 && line[i + 10] === 0;
        if (a || b) hits++;
      }
      return hits;
    };

    for (let r = 0; r < n; r++) {
      penalty += 40 * matchFinderPattern(m[r]);
      const col = new Uint8Array(n);
      for (let c = 0; c < n; c++) col[c] = m[c][r];
      penalty += 40 * matchFinderPattern(col);
    }

    // Rule 4: dark ratio deviation
    let darkCount = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) darkCount += m[r][c];
    }
    const pct = (darkCount * 100) / (n * n);
    const prev5 = Math.abs(Math.floor(pct / 5) * 5 - 50) / 5;
    const next5 = Math.abs(Math.ceil(pct / 5) * 5 - 50) / 5;
    penalty += Math.min(prev5, next5) * 10;

    return penalty;
  }

  function encodeMatrix(text) {
    const bytes = utf8Bytes(text);
    const version = pickVersion(bytes.length);
    const codewords = encodeDataCodewords(bytes, version);
    const base = createMatrix(version);
    placeData(base, codewords);

    let bestMatrix = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const candidate = applyMaskAndFormat(base, m);
      const s = scoreMatrix(candidate);
      if (s < bestScore) {
        bestScore = s;
        bestMatrix = candidate;
      }
    }
    return bestMatrix;
  }

  function renderSvg(text, options = {}) {
    const matrix = encodeMatrix(text);
    const n = matrix.length;
    const quiet = Number(options.quietZone ?? 2);
    const sizePx = Number(options.size ?? 136);
    const darkColor = options.darkColor || "#000000";
    const lightColor = options.lightColor || "#FFFFFF";
    const vb = n + quiet * 2;

    let pathD = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) {
          pathD += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }

    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${vb} ${vb}" shape-rendering="crispEdges" role="img" aria-label="QR Code Ulasan Mie Ayam Bojoloro">` +
      `<rect width="${vb}" height="${vb}" fill="${lightColor}"/>` +
      `<path d="${pathD}" fill="${darkColor}"/>` +
      "</svg>"
    );
  }

  global.POSQrCode = {
    encodeMatrix,
    renderSvg,
  };
})(typeof window !== "undefined" ? window : globalThis);

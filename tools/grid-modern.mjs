const regularLetters = {
  ".": [4, [2,2]],
  "c": [5, [7,8,8,8,8,7]],
  "f": [4, [3,4,4,7,4,4,4,4,4]],
  "g": [6, [15,17,17,17,17,15,1,14]],
  "h": [6, [16,16,16,30,17,17,17,17,17]],
  "i": [2, [1,0,1,1,1,1,1,1]],
  "l": [2, [1,1,1,1,1,1,1,1,1]],
  "n": [6, [30,17,17,17,17,17]],
  "r": [4, [5,6,4,4,4,4]],
  "t": [4, [4,4,7,4,4,4,4,3]],
  "u": [6, [17,17,17,17,17,15]],
  "s": [5, [7,8,12,3,1,14]],
  "y": [6, [17,17,10,10,4,4,8,8]],
  "A": [7, [12,12,18,18,18,63,33,33]],
  "F": [6, [31,16,16,31,16,16,16,16]],
  "H": [7, [33,33,33,63,33,33,33,33]],
  "I": [4, [7,2,2,2,2,2,2,7]],
  "T": [6, [31,4,4,4,4,4,4,4]],
  "V": [6, [17,17,17,10,10,10,4,4]],
  "N": [7, [49,49,41,41,37,37,35,35]]
};

const boldLetters = {
  "-": [5, [15,0,0,0]],
  "A": [8, [28,28,54,54,99,127,99,99]],
  "B": [7, [62,51,51,62,51,51,51,62]],
  "C": [7, [31,48,48,48,48,48,48,31]],
  "D": [8, [124,102,99,99,99,99,102,124]],
  "E": [7, [63,48,48,62,48,48,48,63]],
  "F": [6, [31,24,24,30,24,24,24,24]],
  "H": [8, [99,99,99,127,99,99,99,99]],
  "I": [5, [15,6,6,6,6,6,6,15]],
  "L": [6, [24,24,24,24,24,24,24,31]],
  "M": [10, [387,455,495,379,307,259,259,259]],
  "O": [8, [62,99,99,99,99,99,99,62]],
  "P": [7, [62,51,51,51,62,48,48,48]],
  "R": [8, [124,102,102,102,124,108,102,99]],
  "S": [7, [31,48,48,62,31,3,3,62]],
  "T": [7, [63,12,12,12,12,12,12,12]],
  "W": [11, [819,819,819,438,438,438,204,204]],
  "a": [7, [30,3,31,51,51,31]],
  "c": [6, [15,24,24,24,24,15]],
  "e": [7, [30,51,63,48,48,31]],
  "g": [7, [31,51,51,51,51,31,3,30]],
  "h": [7, [48,48,48,62,51,51,51,51,51]],
  "i": [3, [3,0,3,3,3,3,3,3]],
  "l": [3, [3,3,3,3,3,3,3,3,3]],
  "m": [11, [1006,819,819,819,819,819]],
  "n": [7, [62,51,51,51,51,51]],
  "o": [7, [30,51,51,51,51,30]],
  "p": [7, [62,51,51,51,51,62,48,48]],
  "r": [5, [13,15,12,12,12,12]],
  "s": [6, [15,24,30,15,3,30]],
  "t": [5, [12,12,15,12,12,12,12,7]],
  "u": [7, [51,51,51,51,51,31]],
  "v": [7, [51,51,30,30,12,12]],
  "y": [7, [51,51,30,30,12,12,24,24]]
};

// Overrides use the low bit for the rightmost column. The raster uses it for
// the leftmost column, so convert once when reading the override.
export function modernCell({ char, advance, rows }, bold) {
  if (!rows.size) {
    if (char === ' ' || char === '\u00a0') advance = bold ? 3 : 4;
    return { advance, rows };
  }
  const bitmap = (bold ? boldLetters : regularLetters)[char];
  const result = new Map();
  if (bitmap) {
    const [width, lines] = bitmap;
    const base = lines.length - 1 - ('gpqyj'.includes(char) ? 2 : 0);
    lines.forEach((line, i) => {
      let row = 0;
      for (let x = 0; x < width - 1; x++) row = (row << 1) | ((line >> x) & 1);
      if (row) result.set(base - i, row);
    });
    return { advance: width, rows: result };
  }

  // Fit capitals and digits to eight rows while preserving lowercase ascenders.
  const ink = [...rows.values()].reduce((bits, row) => bits | row, 0);
  const left = 31 - Math.clz32(ink & -ink);
  const shorten = /[\p{Lu}\p{Nd}]/u.test(char);
  if (bold) advance++;
  for (const [y, line] of rows) {
    let row = line >>> left;
    if (bold) row |= row << 1;
    const level = shorten && y > 5 ? y - 1 : y;
    result.set(level, (result.get(level) ?? 0) | row);
    advance = Math.max(advance, 33 - Math.clz32(row));
  }
  return { advance, rows: result };
}

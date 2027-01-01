// Element symbols in atomic-number order (PubChem periodic table).
const REACTION_ELEMENTS = new Set((
  'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar ' +
  'K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr ' +
  'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe ' +
  'Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn ' +
  'Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'
).split(' '));

// Recognize only simple, neutral molecules. Unsupported syntax must never
// supply evidence for changing an OCR reading.
function isBalancedReaction(latex) {
  if (typeof latex !== 'string' || !/\\(?:up|down|right)arrow/.test(latex)) return false;
  const sides = latex.replace(/\s/g, '').split(/=|\\rightarrow/);
  if (sides.length !== 2) return false;
  const balance = new Map();
  let subscript = false;
  for (const [side, text] of sides.entries()) {
    for (const term of text.split('+')) {
      const body = term.replace(/\\(?:up|down)arrow$/, '');
      const coefficient = body.match(/^[1-9]\d*/)?.[0] || '';
      if (body.length === coefficient.length) return false;
      const atom = /([A-Z][a-z]?)(?:_\{([1-9]\d*)\}|_([1-9]))?/y;
      atom.lastIndex = coefficient.length;
      while (atom.lastIndex < body.length) {
        const match = atom.exec(body);
        if (!match || !REACTION_ELEMENTS.has(match[1])) return false;
        const [, symbol, digits, digit] = match;
        if (digits || digit) subscript = true;
        const count = Number(coefficient || 1) * Number(digits || digit || 1);
        const total = (balance.get(symbol) || 0) + (side ? -count : count);
        if (!Number.isSafeInteger(count) || !Number.isSafeInteger(total)) return false;
        balance.set(symbol, total);
      }
    }
  }
  return subscript && [...balance.values()].every(n => n === 0);
}

// Compare two complete readings. The same digit before a lone lowercase
// letter must change to the same element at a term boundary on both sides.
function consistentReaction(original, candidate) {
  if (typeof original !== 'string' || !isBalancedReaction(candidate?.latex)) return false;
  const split = text => text.replace(/\s/g, '').split(/(=|\\rightarrow)/);
  const before = split(original), after = split(candidate.latex);
  if (before.length !== 3 || before[1] !== after[1]) return false;
  let change;
  for (const side of [0, 2]) {
    const terms = before[side].split('+'), readings = after[side].split('+');
    if (terms.length !== readings.length) return false;
    let changed = false;
    for (const [i, term] of terms.entries()) {
      const reading = readings[i];
      if (term === reading) continue;
      if (!/^\d[a-z]/.test(term) || term.slice(1) !== reading.slice(1)) return false;
      if (candidate.from !== undefined || candidate.to !== undefined) {
        if (term[0] !== candidate.from || reading[0] !== candidate.to) return false;
      }
      const pair = term[0] + reading.slice(0, 2);
      if (change && change !== pair) return false;
      change = pair;
      changed = true;
    }
    if (!changed) return false;
  }
  return true;
}

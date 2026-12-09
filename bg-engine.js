'use strict';
/* Backgammon engine: rules, move generation, position evaluation, computer player and coach.
   A position is an Int8Array(52) seen from the side to move ("me"):
     p[0]      my checkers borne off      p[1..24] my checkers on points 1..24 (I move 24 → 1)
     p[25]     my checkers on the bar
     p[26 + 0] their checkers on the bar  p[26 + i] their checkers on my point i (they move 1 → 24)
     p[26 + 25] their checkers borne off
   flip() turns the board around so the other side becomes "me". */
const BG = (() => {
  const OP = 26;

  function startPos() {
    const p = new Int8Array(52);
    p[24] = 2; p[13] = 5; p[8] = 3; p[6] = 5;
    p[OP + 1] = 2; p[OP + 12] = 5; p[OP + 17] = 3; p[OP + 19] = 5;
    return p;
  }
  function flip(p) {
    const q = new Int8Array(52);
    for (let i = 0; i < 26; i++) { q[i] = p[OP + 25 - i]; q[OP + i] = p[25 - i]; }
    return q;
  }
  const key = p => p.join(',');
  function allHome(p) {
    if (p[25]) return false;
    for (let i = 7; i <= 24; i++) if (p[i]) return false;
    return true;
  }
  // Where a checker on s lands with die d (0 = borne off), or -1 if that move is illegal.
  function target(p, s, d) {
    if (p[25] > 0 && s !== 25) return -1;
    if (p[s] <= 0) return -1;
    const t = s - d;
    if (t >= 1) return p[OP + t] >= 2 ? -1 : t;
    if (!allHome(p)) return -1;
    if (t === 0) return 0;
    for (let i = s + 1; i <= 6; i++) if (p[i] > 0) return -1;
    return 0;
  }
  function applyMove(p, s, t) {
    const q = p.slice();
    q[s]--;
    let hit = false;
    if (t === 0) q[0]++;
    else {
      if (q[OP + t] === 1) { q[OP + t] = 0; q[OP]++; hit = true; }
      q[t]++;
    }
    return { q, hit };
  }
  const diceFor = (a, b) => a === b ? [a, a, a, a] : [a, b];

  // Every legal way to play the dice, one entry per distinct resulting position.
  // Enforces "use as many dice as possible" and "if only one die can be played, play the larger".
  function genPlays(p, dice) {
    const out = new Map();
    const seen = new Set();
    let maxUsed = 0;
    (function rec(pos, rem, moves) {
      let moved = false;
      const tried = new Set();
      for (let k = 0; k < rem.length; k++) {
        const d = rem[k];
        if (tried.has(d)) continue;
        tried.add(d);
        const rest = rem.slice(0, k).concat(rem.slice(k + 1));
        for (let s = 25; s >= 1; s--) {
          if (!pos[s]) continue;
          const t = target(pos, s, d);
          if (t < 0) continue;
          moved = true;
          const { q, hit } = applyMove(pos, s, t);
          const sk = key(q) + '|' + rest.join('');
          if (seen.has(sk)) continue;
          seen.add(sk);
          rec(q, rest, moves.concat([[s, t, d, hit]]));
        }
      }
      if (!moved) {
        const k = key(pos);
        if (moves.length > maxUsed) maxUsed = moves.length;
        const ex = out.get(k);
        if (!ex || ex.moves.length < moves.length) out.set(k, { moves, pos });
      }
    })(p, dice, []);
    let plays = [...out.values()].filter(x => x.moves.length === maxUsed);
    if (maxUsed === 1 && dice.length === 2 && dice[0] !== dice[1]) {
      const hi = Math.max(dice[0], dice[1]);
      if (plays.some(x => x.moves[0][2] === hi)) plays = plays.filter(x => x.moves[0][2] === hi);
    }
    return plays;
  }
  function maxUsable(p, dice) {
    if (!dice.length) return 0;
    const plays = genPlays(p, dice);
    return plays.length ? plays[0].moves.length : 0;
  }

  /* ---------- Position features ---------- */
  function pips(p) {
    let mine = p[25] * 25, theirs = p[OP] * 25;
    for (let i = 1; i <= 24; i++) { mine += p[i] * i; theirs += p[OP + i] * (25 - i); }
    return [mine, theirs];
  }
  function isContact(p) {
    let myMax = p[25] ? 25 : 0, opMin = p[OP] ? 0 : 25;
    for (let i = 1; i <= 24; i++) {
      if (p[i] && i > myMax) myMax = i;
      if (p[OP + i] && i < opMin) opMin = i;
    }
    return myMax > opMin;
  }
  // How many of their 36 rolls hit one of my blots (they are on roll).
  function shotsOn(p, limit = 24) {
    const blots = [];
    for (let i = 1; i <= limit; i++) if (p[i] === 1) blots.push(i);
    const per = {};
    if (!blots.length) return { any: 0, per };
    const src = [];
    if (p[OP] > 0) src.push(0);
    else for (let j = 1; j <= 24; j++) if (p[OP + j] > 0) src.push(j);
    const blocked = t => t >= 1 && t <= 24 && p[t] >= 2;
    let any = 0;
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) {
      let hitAny = false;
      for (const i of blots) {
        let h = false;
        for (const j of src) {
          if (j >= i) continue;
          const d = i - j;
          if (a === b) {
            for (let k = 1; k <= 4 && !h; k++) if (a * k === d) {
              let ok = true;
              for (let m = 1; m < k; m++) if (blocked(j + a * m)) { ok = false; break; }
              if (ok) h = true;
            }
          } else if (a === d || b === d) h = true;
          else if (a + b === d && (!blocked(j + a) || !blocked(j + b))) h = true;
          if (h) break;
        }
        if (h) { per[i] = (per[i] || 0) + 1; hitAny = true; }
      }
      if (hitAny) any++;
    }
    return { any, per };
  }
  function primeLen(p) {
    let best = 0, run = 0;
    for (let i = 1; i <= 24; i++) {
      if (p[i] >= 2) { run++; if (run > best) best = run; } else run = 0;
    }
    return best;
  }

  // Value of owning a point (my numbering) for blocking, and of anchors in their home board.
  const PV = [0, 1, 2.5, 4.5, 7, 9, 8, 7, 4, 3, 2, 1.5];
  const ANCHOR = { 18: 2, 19: 3, 20: 6.5, 21: 5.5, 22: 3, 23: 2, 24: 1 };

  function positional(p) {
    let opMin = p[OP] ? 0 : 25;
    for (let i = 1; i <= 24; i++) if (p[OP + i] && i < opMin) opMin = i;
    let v = 0;
    for (let i = 1; i <= 11; i++) if (p[i] >= 2 && opMin < i) v += PV[i];
    for (let i = 18; i <= 24; i++) if (p[i] >= 2) v += ANCHOR[i];
    // primes: consecutive made points with their checkers behind them
    let run = 0, start = 0;
    for (let i = 1; i <= 25; i++) {
      if (i <= 24 && p[i] >= 2) { if (!run) start = i; run++; }
      else {
        if (run >= 3 && opMin < start + run - 1) v += (run - 2) * (run - 2) * 2.5;
        run = 0;
      }
    }
    for (let i = 1; i <= 24; i++) if (p[i] > 3) v -= (p[i] - 3) * 1.2;
    return v;
  }
  function homePoints(p) { let n = 0; for (let i = 1; i <= 6; i++) if (p[i] >= 2) n++; return n; }

  // Score for "me" just after my move, with them to roll. Roughly in pips.
  function evaluate(p) {
    if (p[0] === 15) return 1000;
    if (p[OP + 25] === 15) return -1000;
    const [mine, theirs] = pips(p);
    if (!isContact(p)) {
      // Pure race: they are on roll, worth about 8 pips to them; spare checkers deep in home are slightly wasteful.
      let waste = 0;
      for (let i = 1; i <= 2; i++) waste += Math.max(0, p[i] - 2) * 0.6;
      return (theirs - mine) - 8 - waste;
    }
    const f = flip(p);
    let s = (theirs - mine) + positional(p) - positional(f);
    const myHome = homePoints(p), theirHome = homePoints(f);
    s -= p[25] * (5 + theirHome * 3.5);
    s += p[OP] * (5 + myHome * 3.5);
    const sh = shotsOn(p);
    for (const i in sh.per) s -= sh.per[i] / 36 * ((25 - i) * 0.55 + 5 + theirHome * 2.5);
    const theirShots = shotsOn(f);
    for (const i in theirShots.per) s += 0.3 * theirShots.per[i] / 36 * ((25 - i) * 0.55 + 5 + myHome * 2.5);
    return s;
  }

  const ROLLS = [];
  for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) ROLLS.push([a, b, a === b ? 1 : 2]);

  // Average over their 21 possible rolls of how good their best reply is (they choose by evaluate()).
  function lookahead(q) {
    if (q[0] === 15) return 1000;
    const f = flip(q);
    let tot = 0;
    for (const [a, b, w] of ROLLS) {
      const plays = genPlays(f, diceFor(a, b));
      let best = -Infinity;
      for (const pl of plays) { const v = evaluate(pl.pos); if (v > best) best = v; }
      tot += w * best;
    }
    return -tot / 36;
  }

  /* ---------- Opening book (first move of the game) ---------- */
  const BOOK = {
    '3-1': [[[8, 5], [6, 5]], 'makes your 5-point, the most valuable point on the board'],
    '4-2': [[[8, 4], [6, 4]], 'makes your 4-point, a strong point in your home board'],
    '6-1': [[[13, 7], [8, 7]], 'makes your bar point (7), a wall in front of their back checkers'],
    '5-3': [[[8, 3], [6, 3]], 'makes your 3-point, a safe point in your home board'],
    '6-5': [[[24, 18], [18, 13]], 'runs a back checker all the way to safety (called "Lover\'s Leap")'],
    '6-4': [[[24, 18], [18, 14]], 'runs a back checker out of their home board (8 → 2, 6 → 2 is about as good)'],
    '6-3': [[[24, 18], [13, 10]], 'splits your back checkers and brings down a builder for later'],
    '6-2': [[[24, 18], [13, 11]], 'splits your back checkers and brings down a builder for later'],
    '5-4': [[[24, 20], [13, 8]], 'moves a back checker up to their 5-point area and adds a builder'],
    '5-2': [[[13, 8], [13, 11]], 'brings two builders down, ready to make points next turn'],
    '5-1': [[[13, 8], [24, 23]], 'brings a builder down and splits your back checkers'],
    '4-3': [[[13, 9], [13, 10]], 'brings two builders down, ready to make points next turn'],
    '4-1': [[[24, 23], [13, 9]], 'splits your back checkers and brings down a builder'],
    '3-2': [[[24, 21], [13, 11]], 'splits your back checkers and brings down a builder'],
    '2-1': [[[13, 11], [24, 23]], 'brings down a builder and splits your back checkers'],
  };
  const START_KEY = key(startPos());
  function bookPlay(p, a, b, plays) {
    if (key(p) !== START_KEY || a === b) return null;
    const entry = BOOK[Math.max(a, b) + '-' + Math.min(a, b)];
    if (!entry) return null;
    let q = p;
    for (const [s, t] of entry[0]) q = applyMove(q, s, t).q;
    const k = key(q);
    const pl = plays.find(x => key(x.pos) === k);
    return pl ? { play: pl, why: entry[1] } : null;
  }

  /* ---------- Computer player ---------- */
  function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  function choose(p, a, b, level) {
    const plays = genPlays(p, diceFor(a, b));
    if (plays.length <= 1) return plays[0];
    if (level !== 'easy') { const bk = bookPlay(p, a, b, plays); if (bk) return bk.play; }
    const scored = plays.map(pl => ({ pl, v: evaluate(pl.pos) }));
    if (level === 'easy') {
      scored.forEach(x => { x.v += gauss() * 14; });
      return scored.reduce((m, x) => x.v > m.v ? x : m).pl;
    }
    if (level === 'medium') {
      scored.forEach(x => { x.v += gauss() * 1.5; });
      return scored.reduce((m, x) => x.v > m.v ? x : m).pl;
    }
    scored.sort((x, y) => y.v - x.v);
    let best = null, bv = -Infinity;
    for (const x of scored.slice(0, 8)) {
      const v = lookahead(x.pl.pos);
      if (v > bv) { bv = v; best = x.pl; }
    }
    return best;
  }

  // Best plays for "me" with lookahead scores, best first.
  function analyze(p, dice) {
    const plays = genPlays(p, dice);
    if (!plays.length || !plays[0].moves.length) return { plays, ranked: [] };
    const scored = plays.map(pl => ({ pl, v: evaluate(pl.pos) })).sort((x, y) => y.v - x.v);
    const ranked = scored.slice(0, 10).map(x => ({ play: x.pl, eq: lookahead(x.pl.pos) })).sort((x, y) => y.eq - x.eq);
    let book = null;
    if (dice.length === 2) {
      book = bookPlay(p, dice[0], dice[1], plays);
      if (book) {
        const k = key(book.play.pos);
        let r = ranked.find(x => key(x.play.pos) === k);
        if (!r) { r = { play: book.play, eq: lookahead(book.play.pos) }; ranked.push(r); }
        r.eq = Math.max(r.eq, ranked[0].eq + 0.01);
        r.book = book.why;
        ranked.sort((x, y) => y.eq - x.eq);
      }
    }
    return { plays, ranked };
  }

  function gameResult(p) {
    // From "my" view: who has won, and whether it's a gammon (×2) or backgammon (×3).
    if (p[0] === 15) {
      if (p[OP + 25] > 0) return { winner: 'me', mult: 1 };
      let bg = p[OP] > 0;
      for (let i = 1; i <= 6; i++) if (p[OP + i]) bg = true;
      return { winner: 'me', mult: bg ? 3 : 2 };
    }
    if (p[OP + 25] === 15) {
      if (p[0] > 0) return { winner: 'them', mult: 1 };
      let bg = p[25] > 0;
      for (let i = 19; i <= 24; i++) if (p[i]) bg = true;
      return { winner: 'them', mult: bg ? 3 : 2 };
    }
    return null;
  }

  /* ---------- Words for the coach ---------- */
  const ptName = i => i === 25 ? 'bar' : i === 0 ? 'off' : String(i);
  function describe(moves) {
    // Chain moves of the same checker: 24 → 18 → 13. A hit is marked with *.
    const chains = [];
    for (const [s, t, , hit] of moves) {
      const c = chains.find(x => x.end === s && x.end !== 0);
      if (c) { c.path.push(ptName(t) + (hit ? '*' : '')); c.end = t; }
      else chains.push({ end: t, path: [ptName(s), ptName(t) + (hit ? '*' : '')] });
    }
    return chains.map(c => c.path.join(' → ')).join(', ');
  }
  const POINT_WHY = {
    1: 'your 1-point (very deep: usually only worth it to hit)',
    2: 'your 2-point',
    3: 'your 3-point',
    4: 'your 4-point, a strong point in your home board',
    5: 'your 5-point, the most valuable point to own',
    6: 'your 6-point',
    7: 'your bar point (7), which blocks their back checkers from escaping with 6s',
  };
  const pointWhy = i => POINT_WHY[i] || (i <= 11 ? `your ${i}-point, which blocks their checkers` : `point ${i}`);

  function summary(p) {
    const made = new Set(), blots = [];
    for (let i = 1; i <= 24; i++) { if (p[i] >= 2) made.add(i); else if (p[i] === 1) blots.push(i); }
    const [mine, theirs] = pips(p);
    let back = 0;
    for (let i = 19; i <= 24; i++) back += p[i];
    const sh = shotsOn(p, 18);
    return { made, blots, backBlots: blots.filter(i => i >= 19).length, shots: sh.any, per: sh.per, bar: p[25], oppBar: p[OP], off: p[0], prime: primeLen(p),
      back, mine, theirs, contact: isContact(p), home: allHome(p) };
  }

  // A one-line strategy reminder for the position before moving.
  function headline(p) {
    const S = summary(p);
    const lead = S.theirs - S.mine;
    if (S.bar) return 'You have a checker on the bar. It must come back in before you move anything else. It enters on their home board (points 24 to 19): a 1 enters on 24, a 6 on 19.';
    if (!S.contact) return S.home
      ? 'Bearing off in a race: take a checker off with every die you can. If you can\'t bear off with a number, move a checker down to fill a gap.'
      : `It's a pure race now: nobody can hit anybody any more. Bring your checkers home as fast as you can. You are ${lead >= 0 ? 'ahead by ' + lead : 'behind by ' + (-lead)} pips.`;
    if (S.home) return 'All your checkers are home, so you can bear off. They still have a checker back, so safety first: avoid leaving a single checker where it can be hit.';
    if (key(p) === START_KEY) return 'Opening move: the classic goal is to make good points in your home board (especially your 5-point) or to start moving your back checkers out.';
    if (lead >= 20) return `You lead the race by ${lead} pips. Play safe: avoid leaving blots, and bring your back checkers home.`;
    if (lead <= -20) return `You're behind in the race by ${-lead} pips. Hold an anchor in their home board, build points, and look for a chance to hit them.`;
    return 'Build points in front of their back checkers (your 4, 5 and 7 points are best), and avoid leaving blots they can easily hit.';
  }

  // Why a play is good: compares the position before and after it.
  function reasons(before, after, moves) {
    const S = summary(before), A = summary(after), out = [];
    const hits = moves.filter(m => m[3]).map(m => m[1]);
    if (hits.length) out.push(`<b>Hits</b> their checker${hits.length > 1 ? 's' : ''} on ${hits.join(' and ')}, sending ${hits.length > 1 ? 'them' : 'it'} back to the bar. They lose ground and must come back in first.`);
    if (S.bar && !A.bar) out.push('Brings your checker in from the bar.');
    for (const i of [...A.made].sort((a, b) => b - a)) {
      if (S.made.has(i)) continue;
      if (i <= 11) out.push(`<b>Makes</b> ${pointWhy(i)}. Two or more checkers make a point they can't land on.`);
      else if (i >= 18) out.push(`<b>Makes an anchor</b> on their ${25 - i}-point (your ${i}): a safe base in their home board.`);
    }
    if (A.prime >= 4 && A.prime > S.prime) out.push(`<b>Builds a ${A.prime}-point prime</b>: a wall of points that's hard to jump over.`);
    if (A.back < S.back && A.contact) out.push('<b>Moves a back checker</b> out of their home board, so it\'s less likely to get trapped.');
    if (A.off > S.off) out.push(`<b>Bears off</b> ${A.off - S.off} checker${A.off - S.off > 1 ? 's' : ''}.`);
    if (A.contact) {
      if (!A.shots) out.push(A.backBlots ? '<b>Safe where it matters</b>: the only blot is a back checker in their home board, which loses little if it\'s hit.' : '<b>Safe</b>: leaves nothing they can hit.');
      else {
        const pct = Math.round(A.shots / 36 * 100);
        out.push(`Risk: leaves a blot they hit with <b>${A.shots} of 36</b> rolls (${pct}%)${A.shots <= 11 ? ', a fair risk' : A.shots >= 20 ? '. That\'s a lot, but the other options are worse' : ''}.`);
      }
    } else if (S.contact) out.push('<b>Breaks contact</b>: from now on it\'s a pure race.');
    if (!out.length) out.push('Moves the checkers where they do the most good with this roll.');
    return out;
  }

  return { OP, startPos, flip, key, allHome, target, applyMove, diceFor, genPlays, maxUsable, pips, isContact,
    shotsOn, evaluate, lookahead, choose, analyze, bookPlay, gameResult, describe, headline, reasons, summary, ROLLS };
})();
if (typeof module !== 'undefined') module.exports = BG;

'use strict';
/* Casino Night: shared cards, chips and the play-money bankroll */

const SUITS = [
  { sym: '♠', red: false },
  { sym: '♥', red: true  },
  { sym: '♦', red: true  },
  { sym: '♣', red: false },
];
const RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Fair random numbers from the browser's crypto source */
function randInt(n) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / n) * n;
  let x;
  do { crypto.getRandomValues(buf); x = buf[0]; } while (x >= limit);
  return x % n;
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function newDeck(decks = 1) {
  const d = [];
  for (let k = 0; k < decks; k++)
    for (let s = 0; s < 4; s++)
      for (let r = 1; r <= 13; r++) d.push({ rank: r, suit: s });
  return shuffle(d);
}

/* Cards */
const cardLabel = c => RANKS[c.rank - 1] + SUITS[c.suit].sym;
const miniCard = c => `<span class="m${SUITS[c.suit].red ? ' red' : ''}">${cardLabel(c)}</span>`;

// opts: { down, size: 'sm'|'md', cls }. A card with .fresh set animates in once.
function cardEl(c, opts = {}) {
  const el = document.createElement('div');
  const down = !c || opts.down;
  el.className = 'card' + (opts.size ? ' ' + opts.size : '') + (down ? ' back' : (SUITS[c.suit].red ? ' red' : ''));
  if (opts.cls) el.className += ' ' + opts.cls;
  if (c && c.fresh) { el.classList.add('deal'); c.fresh = false; }
  if (!down) {
    const r = RANKS[c.rank - 1], s = SUITS[c.suit].sym;
    el.innerHTML = `<div class="corner">${r}<small>${s}</small></div>
                    <div class="pip">${s}</div>
                    <div class="corner br">${r}<small>${s}</small></div>`;
    el.setAttribute('aria-label', cardLabel(c));
  } else {
    el.setAttribute('aria-label', 'face-down card');
  }
  return el;
}
function slotEl(size) {
  const el = document.createElement('div');
  el.className = 'slot' + (size ? ' ' + size : '');
  return el;
}

/* Money and chips */
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const DENOMS = [1, 5, 25, 100, 500, 1000];
function chipClass(amount) {
  let d = 1;
  for (const x of DENOMS) if (amount >= x) d = x;
  return 'c' + d;
}
function chipText(n) {
  if (n >= 1000) return (n % 1000 ? (n / 1000).toFixed(1) : n / 1000) + 'k';
  return String(n);
}
function chipEl(amount, small) {
  const el = document.createElement('div');
  el.className = 'chip ' + chipClass(amount) + (small ? ' sm' : '');
  el.textContent = chipText(amount);
  return el;
}

/* Bankroll: play money, kept in this browser only */
const Bank = {
  KEY: 'casinoNight.bank',
  START: 1000,
  mem: null,
  subs: [],
  refillLock: false,
  get() {
    let v = null;
    try { v = localStorage.getItem(this.KEY); } catch (e) {}
    if (v === null) return this.mem ?? this.START;
    const n = parseInt(v, 10);
    return Number.isFinite(n) && n >= 0 ? n : this.START;
  },
  set(v) {
    const old = this.get();
    v = Math.max(0, Math.round(v));
    this.mem = v;
    try { localStorage.setItem(this.KEY, String(v)); } catch (e) {}
    this.subs.forEach(f => f(v, old));
  },
  add(d) { this.set(this.get() + d); },
  subscribe(f) { this.subs.push(f); f(this.get(), this.get()); },
};
window.addEventListener('storage', e => {
  if (e.key === Bank.KEY) { const v = Bank.get(); Bank.subs.forEach(f => f(v, v)); }
});

const GAMES = [
  ['index.html', 'Lobby'],
  ['roulette.html', 'Roulette'],
  ['blackjack.html', 'Blackjack'],
  ['holdem.html', "Texas Hold'em"],
  ['backgammon.html', 'Backgammon'],
];

function mountHeader(page, titleHtml, sub) {
  const top = $('top');
  top.innerHTML = `
    <header class="top">
      <div>
        <h1><a href="index.html">${titleHtml}</a></h1>
        <div class="sub">${sub}</div>
      </div>
      <div class="bank">
        <button id="refillBtn" hidden title="Top your bankroll back up to ${money(Bank.START)}">Refill</button>
        <div class="amt" id="bankAmt"><small>Bankroll</small><span>$0</span></div>
      </div>
    </header>
    <nav class="games">${GAMES.map(([u, n]) => `<a href="${u}"${u === page ? ' class="on"' : ''}>${n}</a>`).join('')}</nav>`;
  const box = $('bankAmt'), amt = box.querySelector('span'), refill = $('refillBtn');
  Bank.subscribe((v, old) => {
    amt.textContent = money(v);
    refill.hidden = v >= 10;
    if (v !== old) {
      box.classList.remove('up', 'down');
      void box.offsetWidth;
      box.classList.add(v > old ? 'up' : 'down');
    }
  });
  refill.onclick = () => {
    if (Bank.refillLock) { alert('Finish the current hand first.'); return; }
    Bank.set(Math.max(Bank.get(), Bank.START));
  };
}

// A row of chip buttons. mode 'select' keeps one chip selected; 'add' calls onPick each click.
function chipRack(el, denoms, onPick, selected) {
  el.innerHTML = '';
  const btns = denoms.map(d => {
    const b = document.createElement('button');
    b.className = 'chip ' + chipClass(d) + (d === selected ? ' sel' : '');
    b.textContent = chipText(d);
    b.title = money(d);
    b.onclick = () => {
      if (selected !== undefined) {
        btns.forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
      }
      onPick(d);
    };
    el.appendChild(b);
    return b;
  });
  return {
    refresh(maxAffordable) { btns.forEach((b, i) => { b.disabled = denoms[i] > maxAffordable; }); },
  };
}

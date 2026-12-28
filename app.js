/* Objedinjeni kajkavski rječnik — stranica.
   Podaci: podaci/rjecnik.js (window.RJECNIK), generira ih alati/rjecnik.py izgradi.
   Ključevi za pretragu računaju se istim pravilima kao u alati/kajk.py (pravila.json).
   Svaka glosa i svaki frazem prikazuju se s izvorom, stranicom, mjestom i (za stari tisak) stoljećem. */
(function () {
  'use strict';
  const R = window.RJECNIK;
  const $ = (s, el) => (el || document).querySelector(s);
  const sadrzaj = $('#sadrzaj');
  if (!R) {
    sadrzaj.innerHTML = '<p class="upozorenje">Nema podataka (podaci/rjecnik.js). Pokreni <code>python alati/rjecnik.py izgradi</code>.</p>';
    return;
  }
  // E-adresa za ispravke i dopune. Prazno = napomena čitatelju bez adrese.
  const KONTAKT = '';
  function napomenaCitatelju(kratko) {
    const adresa = KONTAKT ? `<a href="mailto:${KONTAKT}?subject=${encodeURIComponent('Kajkavski rječnik — ispravak ili dopuna')}">${KONTAKT}</a>` : '';
    if (kratko) return `Rječnik je sastavljen strojno i može sadržavati pogreške; ispravci i dopune su dobrodošli${adresa ? ' (' + adresa + ')' : ''}.`;
    return `<div class="napomena-citatelju"><strong>Napomena čitatelju.</strong> Ovaj je rječnik sastavljen strojno: natuknice su računalno izvučene iz rječnika, leksikona i drugih djela, a oblici iz različitih izvora povezani su automatskim pravilima. Zato može sadržavati pogreške (krivo pročitan oblik, krivo spojene ili razdvojene riječi, pogrešno pridruženo značenje) i nije potpun. Ako uočite pogrešku ili znate riječ, oblik, značenje ili frazem kojega ovdje nema, molimo vas da pošaljete ispravak ili dopunu${adresa ? ' na ' + adresa : ''}. Uz dopunu je korisno navesti mjesto u kojem se tako govori.</div>`;
  }
  const I = R.izvori, Z = R.zapisi, L = R.leksemi, P = R.pravila;
  const F = R.frazemi || [], FZ = R.fzapisi || [];
  // Z[zi]  = [izvor, stranica, gram, značenje u izvoru, primjer, mjesto, oblik kako piše, [standard], doba, napomena, područje]
  // FZ[fi] = [izvor, stranica, frazem, značenje, primjer, mjesto, doba, uz oblik, napomena, područje]
  const K = R.karta, POD = K.podrucja;   // područja (id, naziv, opis, d = obris na karti) i položaji mjesta

  /* ------------------------------------------------------------ ključevi */
  const kosturRe = P.kostur.map(([a, b]) => [new RegExp(a, 'g'), b]);
  const suglRe = P.suglasnicki_kostur.map(([a, b]) => [new RegExp(a, 'g'), b]);
  const MN = /\p{Mn}/u, NESLOVA = /[^\p{L}\p{N}\s\-·]/gu;
  function kljucA(s) {
    let out = '', baza = '';
    for (const ch of (s || '').toLowerCase().normalize('NFD')) {
      if (MN.test(ch)) { if ((P.zadrzi_dijakritik[baza] || []).includes(ch)) out += ch; continue; }
      baza = ch; out += (P.posebna_slova[ch] ?? ch);
    }
    return out.normalize('NFC').replace(NESLOVA, '').replace(/_/g, '').replace(/\s+/g, ' ').trim();
  }
  function kljucB(a) { let o = ''; for (const ch of a) o += (P.bez_dijakritika[ch] ?? ch); return o; }
  function kostur(b) { for (const [re, z] of kosturRe) b = b.replace(re, z); return b; }
  function suglasnicki(c) { for (const [re, z] of suglRe) c = c.replace(re, z); return c; }
  function kljucevi(s) { const a = kljucA(s), b = kljucB(a), c = kostur(b); return { raw: (s || '').toLowerCase().normalize('NFC').trim(), a, b, c }; }
  window.kajkKljucevi = (s) => { const k = kljucevi(s); return [k.a, k.b, k.c, suglasnicki(k.c)]; }; // test podudarnosti s Pythonom
  const rijeci = (s) => (s || '').match(/[\p{L}\p{M}]+/gu) || [];

  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let min = i;
      for (let j = 1; j <= b.length; j++) {
        const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        cur.push(v); if (v < min) min = v;
      }
      if (min > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  /* ------------------------------------------------------------ abeceda */
  const ABC = ['a','b','c','č','ć','d','dž','đ','e','f','g','h','i','j','k','l','lj','m','n','nj','o','p','q','r','s','š','t','u','v','w','x','y','z','ž'];
  const kol = new Intl.Collator('hr', { sensitivity: 'base' });
  const usporedi = (x, y) => kol.compare(kljucA(x), kljucA(y)) || kol.compare(x, y);
  function prvoSlovo(s) {
    const a = kljucA(s);
    for (const d of ['dž', 'lj', 'nj']) if (a.startsWith(d)) return d;
    return ABC.includes(a[0]) ? a[0] : '#';
  }
  const velikoSlovo = (x) => x === '#' ? '…' : x.charAt(0).toUpperCase() + x.slice(1);

  /* ------------------------------------------------------------ filtri */
  // odabrana područja i rječnici (prazno = svi); u adresi su kao ?podrucje=medjimurje,zagorje&rjecnik=tuhelj pa se poveznica može podijeliti
  const podIdx = new Map(POD.map((x, i) => [x.id, i]));
  const izvIdx = new Map(I.map((c, ii) => [c.id, ii]));
  const izAdrese = (ime, idx) => new Set((new URLSearchParams(location.search).get(ime) || '').split(',').filter(x => idx.has(x)).map(x => idx.get(x)));
  const odabrana = izAdrese('podrucje', podIdx), odabraniIzvori = izAdrese('rjecnik', izvIdx);
  const podrucjeAktivno = (pi) => !odabrana.size || odabrana.has(pi);
  const naziviOdabranih = () => [...odabrana].sort((x, y) => x - y).map(pi => POD[pi].naziv);
  const izvorAktivan = (ii) => !odabraniIzvori.size || odabraniIzvori.has(ii);
  const kratkiNaziv = (ii) => [I[ii].naslov, I[ii].autor].filter(Boolean).join(', ');
  const naziviRjecnika = () => { const x = [...odabraniIzvori].sort((a, b) => a - b); return x.length > 3 ? [`odabrano rječnika: ${x.length}`] : x.map(kratkiNaziv); };
  const imaOdabira = () => odabrana.size > 0 || odabraniIzvori.size > 0;
  const opisOdabira = () => [...naziviOdabranih(), ...naziviRjecnika()].join('; ');
  const zapisAktivan = (zi) => izvorAktivan(Z[zi][0]) && podrucjeAktivno(Z[zi][10]);
  const fzapisAktivan = (fi) => izvorAktivan(FZ[fi][0]) && podrucjeAktivno(FZ[fi][9]);
  const varijanteAktivne = (l) => l.v.filter(v => v[1].some(zapisAktivan));
  // uz standardnu riječ s prikazuju se samo oblici kojima izvor daje baš to značenje, a ne cijeli leksem
  const varijanteSaZnacenjem = (l, s) => l.v.map(v => [v[0], v[1].filter(zi => zapisAktivan(zi) && Z[zi][7].includes(s))]).filter(v => v[1].length);
  const leksemiZaStandard = (s) => (stdMapa.get(s) || []).filter(li => varijanteSaZnacenjem(L[li], s).length);
  const leksemAktivan = (li) => L[li].v.some(v => v[1].some(zapisAktivan));
  const frazemAktivan = (gi) => F[gi].f.some(v => v[1].some(fzapisAktivan));

  /* ------------------------------------------------------------ indeks */
  const mape = { raw: new Map(), a: new Map(), b: new Map(), c: new Map() };
  const dodaj = (m, k, v) => { if (!k) return; let s = m.get(k); if (!s) m.set(k, s = []); s.push(v); };
  const stdMapa = new Map();   // standardna riječ → [li]
  L.forEach((l, li) => {
    l.v.forEach((v, vi) => {
      const k = kljucevi(v[0]);
      for (const t of ['raw', 'a', 'b', 'c']) dodaj(mape[t], k[t], [li, vi]);
      if (v[2]) for (const x of v[2].split(' ')) { const kx = kljucevi(x); for (const t of ['a', 'b', 'c']) dodaj(mape[t], kx[t], [li, vi]); }
    });
    for (const s of l.s) dodaj(stdMapa, s, li);
  });
  const stdRijeci = [...stdMapa.keys()].sort(usporedi);
  const stdPo = { raw: new Map(), a: new Map(), b: new Map(), c: new Map() };
  for (const s of stdRijeci) { const k = kljucevi(s); for (const t of ['raw', 'a', 'b', 'c']) dodaj(stdPo[t], k[t], s); }
  const sviB = [...mape.b.keys()].sort();
  const sviStdB = [...stdPo.b.keys()].sort();
  const opisTekst = L.map(l => kljucB(kljucA([...l.o, ...l.v.flatMap(v => v[1].map(zi => Z[zi][3]))].join(' '))));
  // frazemi: riječi na razinama A i C, značenja na razini B
  const fIndeks = F.map(g => {
    const tekstovi = g.f.map(v => v[0]);
    const tok = tekstovi.flatMap(rijeci).map(kljucevi);
    return {
      raw: tekstovi.map(t => t.toLowerCase().normalize('NFC')),
      a: new Set(tok.map(k => k.a)), c: new Set(tok.map(k => k.c)), cNiz: [...new Set(tok.map(k => k.c))],
      cijeli: new Set(tekstovi.map(t => kljucevi(t).c)),
      znacenje: ' ' + kljucB(kljucA(g.f.flatMap(v => v[1].map(fi => FZ[fi][3] + ' ' + (FZ[fi][8] || '').replace(/^ključna riječ:/, ''))).join(' '))) + ' ',
    };
  });

  // za traženje u značenjima: bez završnog samoglasnika (kuća → kuć- nađe i „kod kuće“)
  const osnovaZnacenja = (b) => b.length >= 4 ? b.replace(/[aeiou]$/, '') : b;
  function prefiksi(sortirano, p, max) {
    let lo = 0, hi = sortirano.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sortirano[m] < p) lo = m + 1; else hi = m; }
    const out = [];
    for (let i = lo; i < sortirano.length && sortirano[i].startsWith(p) && out.length < max; i++) out.push(sortirano[i]);
    return out;
  }

  /* ------------------------------------------------------------ pretraga */
  function trazi(upit, smjer, strogost) {
    const q = kljucevi(upit);
    const kajk = new Map(), std = new Map(), fraz = new Map();
    const biljezi = (li, vi, bod) => {
      if (!leksemAktivan(li)) return;
      let r = kajk.get(li); if (!r) kajk.set(li, r = { li, bod: 0, pogoci: new Set() });
      if (bod > r.bod) r.bod = bod;
      if (vi != null) r.pogoci.add(vi);
    };
    const biljeziStd = (s, bod) => { if ((stdMapa.get(s) || []).some(leksemAktivan)) std.set(s, Math.max(std.get(s) || 0, bod)); };
    const biljeziFraz = (gi, bod) => { if (frazemAktivan(gi)) fraz.set(gi, Math.max(fraz.get(gi) || 0, bod)); };
    const prag = q.c.length >= 8 ? 2 : 1;
    if (smjer !== 'std') {
      for (const [li, vi] of mape.raw.get(q.raw) || []) biljezi(li, vi, 100);
      if (strogost >= 1) for (const [li, vi] of mape.a.get(q.a) || []) biljezi(li, vi, 90);
      if (strogost >= 2) {
        for (const [li, vi] of mape.b.get(q.b) || []) biljezi(li, vi, 80);
        for (const [li, vi] of mape.c.get(q.c) || []) biljezi(li, vi, 70);
        if (q.b.length >= 3) for (const k of prefiksi(sviB, q.b, 400)) for (const [li, vi] of mape.b.get(k)) biljezi(li, vi, 40);
      }
      if (strogost >= 3 && q.c.length >= 3)
        for (const [k, lista] of mape.c) if (lev(q.c, k, prag) <= prag) for (const [li, vi] of lista) biljezi(li, vi, 30);
      // frazemi po riječima (sve upisane riječi moraju biti u frazemu)
      const qt = rijeci(upit).map(kljucevi);
      if (qt.length) fIndeks.forEach((x, gi) => {
        if (x.raw.some(t => t === q.raw)) return biljeziFraz(gi, 100);
        if (strogost >= 2 && x.cijeli.has(q.c)) return biljeziFraz(gi, 95);
        let sve;
        if (strogost === 0) sve = x.raw.some(t => t.includes(q.raw));
        else if (strogost === 1) sve = qt.every(k => x.a.has(k.a));
        else sve = qt.every((k, i) => x.c.has(k.c) || (i === qt.length - 1 && k.c.length >= 3 && x.cNiz.some(c => c.startsWith(k.c)))
          || (strogost >= 3 && k.c.length >= 4 && x.cNiz.some(c => lev(k.c, c, 1) <= 1)));
        if (sve) biljeziFraz(gi, 60);
      });
    }
    if (smjer !== 'kajk') {
      for (const s of stdPo.raw.get(q.raw) || []) biljeziStd(s, 100);
      if (strogost >= 1) for (const s of stdPo.a.get(q.a) || []) biljeziStd(s, 90);
      if (strogost >= 2) {
        for (const s of stdPo.b.get(q.b) || []) biljeziStd(s, 80);
        for (const s of stdPo.c.get(q.c) || []) biljeziStd(s, 70);
        if (q.b.length >= 3) for (const k of prefiksi(sviStdB, q.b, 200)) for (const s of stdPo.b.get(k)) biljeziStd(s, 40);
      }
      if (strogost >= 3 && q.c.length >= 3) {
        for (const [k, lista] of stdPo.c) if (lev(q.c, k, prag) <= prag) for (const s of lista) biljeziStd(s, 30);
        if (q.b.length >= 4) opisTekst.forEach((t, li) => { if (t.includes(q.b)) biljezi(li, null, 20); });
      }
      // frazemi po značenju
      const korijen = osnovaZnacenja(q.b);
      if (korijen.length >= 3) fIndeks.forEach((x, gi) => { if (x.znacenje.includes(' ' + korijen)) biljeziFraz(gi, 50); });
    }
    const kajkLista = [...kajk.values()].sort((x, y) => y.bod - x.bod || usporedi(L[x.li].n, L[y.li].n));
    const stdLista = [...std.entries()].map(([s, bod]) => ({ s, bod })).sort((x, y) => y.bod - x.bod || usporedi(x.s, y.s));
    const frazLista = [...fraz.entries()].map(([gi, bod]) => ({ gi, bod })).sort((x, y) => y.bod - x.bod || usporedi(F[x.gi].f[0][0], F[y.gi].f[0][0]));
    return { kajk: kajkLista, std: stdLista, fraz: frazLista };
  }

  /* ------------------------------------------------------------ prikaz: pomoćno */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = encodeURIComponent;
  const linkStd = (s) => `<a href="#s/${enc(s)}">${esc(s)}</a>`;
  const linkLeks = (li, tekst) => `<a href="#k/${li}">${esc(tekst ?? L[li].n)}</a>`;
  const dobaZapisa = (zi) => Z[zi][8] || I[Z[zi][0]].stoljece || '';
  const dobaFzapisa = (fi) => FZ[fi][6] || I[FZ[fi][0]].stoljece || '';
  const naslovIzvora = (ii) => { const c = I[ii]; return [c.naslov, c.autor, c.godina].filter(Boolean).join(', ') + (c.kraj ? ' — ' + c.kraj : ''); };
  const oznakaIzvora = (ii) => `<span class="izv" title="${esc(naslovIzvora(ii))}">${esc(I[ii].kratica || I[ii].id)}</span>`;
  const nizIzvora = (iis) => `<span class="izv-niz">${[...new Set(iis)].map(ii => oznakaIzvora(ii)).join('')}</span>`;
  const oznakeGlosa = (zis) => nizIzvora(zis.filter(zapisAktivan).map(zi => Z[zi][0]));
  const oznakeFrazema = (fis) => nizIzvora(fis.filter(fzapisAktivan).map(fi => FZ[fi][0]));
  // oznaka stoljeća uz oblik ili frazem zabilježen prije 20. st.; dobe = stoljeće svakoga zapisa ('' = 20. st. i novije)
  function oznakaStoljeca(dobe) {
    const stara = [...new Set(dobe.filter(Boolean))].sort((x, y) => parseInt(x, 10) - parseInt(y, 10));
    const opis = dobe.every(Boolean) ? 'povijesni zapis' : 'povijesni zapis; oblik je zabilježen i u novijem izvoru';
    return stara.map(d => `<span class="stoljece" title="${esc(`${d}: ${opis}`)}">${esc(d)}</span>`).join('');
  }

  /* ------------------------------------------------------------ mala karta uz oblik */
  // Pojednostavljeni obrisi područja (iz karte), nacrtani jednom; svaka ih mala karta samo poziva preko <use>.
  function pojednostavi(d, prag) {
    const udaljenost = (p, a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], m = dx * dx + dy * dy;
      const t = m ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / m)) : 0;
      return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
    };
    const dp = (t) => {
      let naj = 0, k = 0;
      for (let i = 1; i < t.length - 1; i++) { const u = udaljenost(t[i], t[0], t[t.length - 1]); if (u > naj) { naj = u; k = i; } }
      return naj > prag ? dp(t.slice(0, k + 1)).slice(0, -1).concat(dp(t.slice(k))) : [t[0], t[t.length - 1]];
    };
    return d.split('M').filter(Boolean).map(x => {
      const t = x.replace('Z', '').split('L').map(q => q.split(',').map(Number));
      return dp([...t, t[0]]).slice(0, -1);
    }).filter(t => t.length > 2).map(t => 'M' + t.map(q => q.map(Math.round).join()).join('L') + 'Z').join('');
  }
  const MK_OKVIR = '20 10 870 585', IZVAN = podIdx.get('izvan'), VISE = podIdx.get('vise');
  document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    ${POD.map((x, pi) => x.d ? `<path id="mk-${pi}" d="${pojednostavi(x.d, 5)}"/>` : '').join('')}
    <g id="mk-sva">${POD.map((x, pi) => x.d ? `<use href="#mk-${pi}"/>` : '').join('')}</g></defs></svg>`);
  // po = Map(područje → broj zapisa); izvan Hrvatske = kružić desno gore, bez poznatog kraja = upitnik
  function crtezMaleKarte(po) {
    const nepoznato = po.size === 1 && po.has(VISE);
    return `<use class="mk-podloga" href="#mk-sva"/>${[...po.keys()].map(pi => POD[pi].d ? `<use class="mk-da" href="#mk-${pi}"/>` : '').join('')}${po.has(IZVAN) ? '<circle class="mk-da" cx="830" cy="75" r="48"/>' : ''}${nepoznato ? '<text class="mk-upitnik" x="530" y="430">?</text>' : ''}`;
  }
  const opisMaleKarte = (po) => 'Zabilježeno: ' + [...po].sort((x, y) => y[1] - x[1]).map(([pi, n]) => POD[pi].naziv + (n > 1 ? ` (zapisa:\u00a0${n})` : '')).join('; ');
  function malaKarta(podrucja) {
    if (!podrucja.length) return '';
    const po = new Map();
    for (const pi of podrucja) po.set(pi, (po.get(pi) || 0) + 1);
    const opis = esc(opisMaleKarte(po));
    return `<svg class="mk" viewBox="${MK_OKVIR}" role="img" aria-label="${opis}" data-mk="${[...po].map(x => x.join(':')).join()}"><title>${opis}</title>${crtezMaleKarte(po)}</svg>`;
  }
  const kartaGlosa = (zis) => { const a = zis.filter(zapisAktivan); return oznakaStoljeca(a.map(dobaZapisa)) + malaKarta(a.map(zi => Z[zi][10])); };
  const kartaFrazema = (fis) => malaKarta(fis.filter(fzapisAktivan).map(fi => FZ[fi][9]));
  // oblik i njegova karta ostaju u istom retku (osim vrlo dugih oblika)
  const oblikSKartom = (html, tekst, zis) => `<span class="ob-mk${tekst.length < 22 ? ' skupa' : ''}">${html}${kartaGlosa(zis)}</span>`;
  // klik na malu kartu: veći prikaz s nazivima područja
  const mkOkvir = document.createElement('div');
  mkOkvir.className = 'mk-okvir'; mkOkvir.hidden = true; mkOkvir.setAttribute('role', 'status');
  document.body.append(mkOkvir);
  const zatvoriMaluKartu = () => { mkOkvir.hidden = true; };
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-mk]');
    if (!el) { if (!e.target.closest('.mk-okvir')) zatvoriMaluKartu(); return; }
    e.preventDefault();      // u sažetku oblika klik na kartu ne otvara i ne zatvara popis potvrda
    const po = new Map(el.dataset.mk.split(',').map(x => x.split(':').map(Number)));
    mkOkvir.innerHTML = `<svg viewBox="${MK_OKVIR}" aria-hidden="true">${crtezMaleKarte(po)}</svg><p>${esc(opisMaleKarte(po))}</p>`;
    mkOkvir.hidden = false;
    const k = el.getBoundingClientRect(), s = document.documentElement.clientWidth, w = mkOkvir.offsetWidth, h = mkOkvir.offsetHeight;
    mkOkvir.style.left = Math.max(8, Math.min(k.left, s - w - 8)) + window.scrollX + 'px';
    mkOkvir.style.top = (k.bottom + h + 14 > window.innerHeight && k.top > h + 14 ? k.top - h - 6 : k.bottom + 6) + window.scrollY + 'px';
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') zatvoriMaluKartu(); });
  const TILDA = ' <span class="tilda">~</span> ';
  function nizVarijanti(l, pogoci, bezNaslova) {
    return l.v.map((v, vi) => [v, vi])
      .filter(([v]) => v[1].some(zapisAktivan) && !(bezNaslova && v[0] === l.n))
      .map(([v, vi]) => oblikSKartom((pogoci && pogoci.has(vi)) ? `<mark>${esc(v[0])}</mark>` : esc(v[0]), v[0], v[1])).join(TILDA);
  }
  // standardna značenja leksema, svako s izvorima koji ga daju
  function znacenjaSIzvorima(l) {
    const po = new Map();
    for (const v of l.v) for (const zi of v[1]) if (zapisAktivan(zi)) for (const s of Z[zi][7]) { if (!po.has(s)) po.set(s, []); po.get(s).push(zi); }
    return l.s.filter(s => po.has(s)).map(s => `${linkStd(s)}${oznakeGlosa(po.get(s))}`).join('<span class="zarez">, </span>');
  }
  // opisna značenja (glose bez standardne natuknice), bez ponavljanja, svako s izvorima
  function opisnaZnacenja(l) {
    const po = new Map();
    for (const zi of l.v.flatMap(v => v[1])) {
      const znac = Z[zi][3];
      if (!zapisAktivan(zi) || !znac || Z[zi][7].length) continue;
      const k = znac.toLowerCase().replace(/[\s.]+$/, '');
      if (!po.has(k)) po.set(k, [znac, []]);
      po.get(k)[1].push(zi);
    }
    return [...po.values()];
  }
  function stdRedak(l) {
    const std = l.s.length ? znacenjaSIzvorima(l) : '';
    const opisna = opisnaZnacenja(l);
    if (std) return `<p class="std"><span class="jednako">=</span> ${std}${opisna.length ? ` <span class="opis">· još opisnih značenja: ${opisna.length}</span>` : ''}</p>`;
    if (!opisna.length) return '';
    const NAJVISE = 4;
    return `<p class="std opis">${opisna.slice(0, NAJVISE).map(([z, zis]) => `${esc(z)}${oznakeGlosa(zis)}`).join('<span class="zarez">; </span>')}${opisna.length > NAJVISE ? `<span class="zarez">; </span>još ${opisna.length - NAJVISE}` : ''}</p>`;
  }
  function karticaLeksema(r) {
    const l = L[r.li];
    const naslov = [...r.pogoci].some(vi => l.v[vi][0] === l.n) ? `<mark>${esc(l.n)}</mark>` : esc(l.n);
    const ostale = nizVarijanti(l, r.pogoci, true);
    const glavni = l.v.find(v => v[0] === l.n);
    return `<article class="kartica"><h3>${oblikSKartom(`<a href="#k/${r.li}">${naslov}</a>`, l.n, glavni ? glavni[1] : [])}${ostale ? ` <span class="var-niz">${TILDA}${ostale}</span>` : ''}</h3>${stdRedak(l)}</article>`;
  }
  // naslov leksema ako je i sam potvrđen s tim značenjem (ili je dopunjen objašnjenjem u zagradi), inače prvi potvrđeni oblik
  function naslovUZnacenju(l, vs) {
    return vs.some(v => v[0] === l.n) || !l.v.some(v => v[0] === l.n) ? l.n : vs[0][0];
  }
  function stavkaLeksemaUPojmu(li, s) {
    const l = L[li], vs = varijanteSaZnacenjem(l, s), n = naslovUZnacenju(l, vs);
    vs.sort((x, y) => (y[0] === n) - (x[0] === n));      // oznake naslovnog oblika stoje odmah uz njega
    return `<li><a class="gl" href="#k/${li}">${esc(n)}</a> ${vs.map(v => `<span class="var-s-izv">${v[0] === n ? '' : `<span class="ob">${esc(v[0])}</span>`}${kartaGlosa(v[1])}${oznakeGlosa(v[1])}</span>`).join('')}</li>`;
  }
  function karticaPojma(s) {
    const lis = leksemiZaStandard(s);
    return `<article class="kartica"><h3><a href="#s/${enc(s)}">${esc(s)}</a><span class="oznaka-vrste">standard</span></h3><ul class="pojam-leksemi">${lis.map(li => stavkaLeksemaUPojmu(li, s)).join('')}</ul></article>`;
  }
  function mjestoGlose(mj, ii) {
    if (mj) return esc(mj);
    const c = I[ii], d = c.mjesto || c.kraj;
    return d ? `<span class="podrazumijevano" title="područje izvora">${esc(d)}</span>` : '';
  }
  function karticaFrazema(gi) {
    const g = F[gi];
    let redovi = '';
    // stoljeće stoji uz naslov ako vrijedi za sve zapise naslovnog oblika, inače uz pojedini zapis
    const dobeNaslova = g.f[0][1].filter(fzapisAktivan).map(dobaFzapisa);
    const uNaslovu = new Set(dobeNaslova).size === 1;
    for (const [t, fis] of g.f) for (const fi of fis.filter(fzapisAktivan)) {
      const [ii, str, , znac, prim, mj, , uz, nap] = FZ[fi];
      const gdje = [I[ii].stranice && str != null ? 'str. ' + esc(str) : '', mjestoGlose(mj, ii)].filter(Boolean).join(' · ');
      const pocetak = t === g.f[0][0] ? (znac ? '<span class="jednako">=</span> ' : '') : `<span class="fr">${esc(t)}</span>${znac ? ' <span class="crta">—</span> ' : ''}`;
      redovi += `<li>${pocetak}${esc(znac)}${prim ? ` <span class="opis">(${esc(prim)})</span>` : ''}
        ${uNaslovu && t === g.f[0][0] ? '' : oznakaStoljeca([dobaFzapisa(fi)])}${kartaFrazema([fi])}${oznakeFrazema([fi])}<span class="gdje">${gdje}${uz ? ` · uz natuknicu <em>${esc(uz)}</em>` : ''}${nap ? ` · ${esc(nap)}` : ''}</span></li>`;
    }
    const veze = g.l.filter(leksemAktivan);
    return `<article class="kartica frazem"><h3>${esc(g.f[0][0])}${uNaslovu ? oznakaStoljeca(dobeNaslova) : ''}<span class="oznaka-vrste">frazem</span></h3><ul class="frazem-zapisi">${redovi}</ul>
      ${veze.length ? `<p class="veze">riječi: ${veze.map(li => linkLeks(li)).join(', ')}</p>` : ''}</article>`;
  }
  const frazemiLeksema = (li) => F.map((g, gi) => gi).filter(gi => F[gi].l.includes(li) && frazemAktivan(gi));

  /* ------------------------------------------------------------ prikaz: rezultati */
  const KORAK = 40;
  function puni(id, lista, fn) {
    const el = $('#' + id); if (!el) return;
    let n = 0;
    const jos = () => {
      el.querySelector('.jos')?.remove();
      el.insertAdjacentHTML('beforeend', lista.slice(n, n + KORAK).map(fn).join(''));
      n += KORAK;
      if (n < lista.length) {
        el.insertAdjacentHTML('beforeend', `<button class="jos" type="button">Prikaži još (${lista.length - n})</button>`);
        el.querySelector('.jos').onclick = jos;
      }
    };
    jos();
  }
  function prikaziRezultate(upit) {
    const { kajk, std, fraz } = trazi(upit, stanje.smjer, stanje.strogost);
    if (!kajk.length && !std.length && !fraz.length) {
      sadrzaj.innerHTML = `<p class="prazno">Ništa za „${esc(upit)}“${imaOdabira() ? ` u odabranoj građi (${esc(opisOdabira())})` : ''}.${stanje.strogost < 3 ? ' Probaj šire podudaranje.' : ''}${imaOdabira() ? ' <button class="kao-poveznica" type="button" data-sve>Traži u cijelom rječniku</button>' : ''}</p>`;
      return;
    }
    const blok = (naslov, id, n) => n ? `<h2 class="odjeljak-naslov">${naslov} <span>(${n})</span></h2><div id="${id}"></div>` : '';
    const dioK = blok('Kajkavski oblici', 'r-kajk', kajk.length);
    const dioS = blok('Standardni jezik → kajkavski', 'r-std', std.length);
    const stdPrvi = std.length && (!kajk.length || std[0].bod > kajk[0].bod);
    sadrzaj.innerHTML = (stdPrvi ? dioS + dioK : dioK + dioS) + blok('Frazemi', 'r-fraz', fraz.length);
    puni('r-kajk', kajk, karticaLeksema);
    puni('r-std', std, (x) => karticaPojma(x.s));
    puni('r-fraz', fraz, (x) => karticaFrazema(x.gi));
  }

  /* ------------------------------------------------------------ prikaz: leksem */
  // koliko je potvrda leksema iz kojega područja (bez obzira na odabrana područja)
  function brojPoPodrucjima(li) {
    const po = new Map();
    for (const zi of new Set(L[li].v.flatMap(v => v[1]))) if (izvorAktivan(Z[zi][0])) po.set(Z[zi][10], (po.get(Z[zi][10]) || 0) + 1);
    return po;
  }
  function potvrdePoPodrucjima(li) {
    const po = [...brojPoPodrucjima(li)].sort((x, y) => y[1] - x[1]);
    if (!po.length) return '';
    return `<p class="po-podrucjima">Potvrde po područjima: ${po.map(([pi, n]) => `<span>${esc(POD[pi].naziv)} <b>${n}</b></span>`).join(' · ')} <button class="kao-poveznica" type="button" data-karta>na karti</button></p>`;
  }
  function prikaziLeksem(li) {
    const l = L[li];
    if (!l) { sadrzaj.innerHTML = '<p class="prazno">Nema tog leksema.</p>'; return; }
    const vs = varijanteAktivne(l);
    if (!vs.length) {
      sadrzaj.innerHTML = `<div class="detalj-glava"><h2>${esc(l.n)}</h2></div><p class="prazno">Riječ nije zabilježena u odabranim područjima ili rječnicima.</p>${potvrdePoPodrucjima(li)}${imaOdabira() ? '<p><button class="kao-poveznica" type="button" data-sve>Prikaži cijeli rječnik</button></p>' : ''}`;
      return;
    }
    const sviIzv = new Set(vs.flatMap(v => v[1].filter(zapisAktivan).map(zi => Z[zi][0])));
    let html = `<div class="detalj-glava"><h2>${esc(l.n)}</h2><div class="podnaslov">kajkavski leksem · oblika: ${vs.length} · izvora: ${sviIzv.size}</div></div>`;
    if (l.s.length) html += `<p class="detalj-std"><span class="jednako">= </span>${znacenjaSIzvorima(l)}</p>`;
    html += potvrdePoPodrucjima(li);
    if (l.u.length) html += `<p>Usp. ${l.u.map(u => `<a href="#t/${enc(u)}">${esc(u)}</a>`).join(', ')}</p>`;
    const otvori = vs.reduce((n, v) => n + v[1].filter(zapisAktivan).length, 0) <= 15;
    html += '<div class="varijante">';
    for (const v of vs) {
      const zis = v[1].filter(zapisAktivan);
      const mjesta = [...new Set(zis.map(zi => Z[zi][5] || I[Z[zi][0]].mjesto || I[Z[zi][0]].kraj).filter(Boolean))];
      const krajevi = mjesta.length > 4 ? mjesta.slice(0, 4).concat(['…']) : mjesta;
      html += `<details class="varijanta"${otvori ? ' open' : ''}><summary><span class="oblik">${esc(v[0])}</span>${kartaGlosa(zis)}${oznakeGlosa(zis)}<span class="gdje">${esc(krajevi.join(', '))}</span></summary>
        <table class="potvrde"><thead><tr><th>Izvor</th><th>Str.</th><th>Gram.</th><th>Značenje u izvoru</th><th>Mjesto</th></tr></thead><tbody>`;
      for (const zi of zis) {
        const [ii, str, gram, znac, prim, mj, izvorno, , , nap] = Z[zi];
        const izv = I[ii];
        const zapisano = izvorno && izvorno !== v[0] ? `<div class="izvorno">zapisano: ${esc(izvorno)}</div>` : '';
        html += `<tr><td>${oznakaIzvora(ii)}${oznakaStoljeca([dobaZapisa(zi)])} ${esc(izv.naslov)}${izv.godina ? `, ${esc(izv.godina)}` : ''}${zapisano}</td>
          <td>${izv.stranice && str != null ? esc(str) : ''}</td><td>${esc(gram)}</td>
          <td>${esc(znac)}${prim ? `<div class="opis">${esc(prim)}</div>` : ''}${nap ? `<div class="napomena">${esc(nap)}</div>` : ''}</td><td>${mjestoGlose(mj, ii)}</td></tr>`;
      }
      html += '</tbody></table></details>';
    }
    html += '</div>';
    const fr = frazemiLeksema(li);
    if (fr.length) html += `<h2 class="odjeljak-naslov">Frazemi <span>(${fr.length})</span></h2>${fr.map(karticaFrazema).join('')}`;
    const redovi = l.s.map(s => [s, leksemiZaStandard(s).filter(x => x !== li)]).filter(([, xs]) => xs.length);
    if (redovi.length) {
      html += `<section class="sinonimi"><h3>Isto značenje — drugi kajkavski leksemi</h3>${redovi.map(([s, xs]) =>
        `<p class="sin-red"><span class="za">${linkStd(s)}:</span>${xs.map(x => { const vz = varijanteSaZnacenjem(L[x], s), n = naslovUZnacenju(L[x], vz), gl = vz.find(v => v[0] === n), o = vz.filter(v => v[0] !== n).map(v => oblikSKartom(esc(v[0]), v[0], v[1])).join(TILDA); return `${oblikSKartom(linkLeks(x, n), n, gl ? gl[1] : [])}${o ? ` <span class="var-niz">${TILDA}${o}</span>` : ''}`; }).join(' · ')}</p>`).join('')}</section>`;
    }
    sadrzaj.innerHTML = html;
  }

  /* ------------------------------------------------------------ prikaz: standardna riječ */
  function prikaziStandard(s) {
    const lis = leksemiZaStandard(s);
    let html = `<div class="detalj-glava"><h2>${esc(s)}</h2><div class="podnaslov">standardni hrvatski · kajkavskih leksema: ${lis.length}</div></div>`;
    if (!lis.length) html += '<p class="prazno">Nema kajkavskih leksema za ovu riječ (provjeri odabrana područja i rječnike).</p>';
    for (const li of lis) {
      const l = L[li];
      const vs = varijanteSaZnacenjem(l, s);
      html += `<article class="kartica"><h3>${linkLeks(li, naslovUZnacenju(l, vs))}<span class="oznaka-vrste">oblika: ${vs.length}</span></h3>
        <ul class="pojam-leksemi">${vs.map(v => `<li><span class="gl">${esc(v[0])}</span>${kartaGlosa(v[1])}${oznakeGlosa(v[1])}</li>`).join('')}</ul>
        ${l.s.length > 1 ? `<p class="std"><span class="jednako">također =</span> ${l.s.filter(x => x !== s).map(linkStd).join(', ')}</p>` : ''}</article>`;
    }
    const k = kljucB(kljucA(s));
    const ko = osnovaZnacenja(k);
    const fr = ko.length >= 3 ? fIndeks.map((x, gi) => gi).filter(gi => fIndeks[gi].znacenje.includes(' ' + ko) && frazemAktivan(gi)) : [];
    if (fr.length) html += `<h2 class="odjeljak-naslov">Frazemi sa značenjem „${esc(s)}“ <span>(${fr.length})</span></h2>${fr.slice(0, 40).map(karticaFrazema).join('')}`;
    const uOpisu = k.length >= 4 ? opisTekst.map((t, li) => [t, li]).filter(([t, li]) => t.includes(k) && !lis.includes(li) && leksemAktivan(li)).map(([, li]) => li) : [];
    if (uOpisu.length) html += `<h2 class="odjeljak-naslov">Spominje se u opisima značenja</h2>${uOpisu.slice(0, 60).map(li => karticaLeksema({ li, pogoci: new Set() })).join('')}`;
    sadrzaj.innerHTML = html;
  }

  /* ------------------------------------------------------------ kazalo i frazemi */
  function slovaINav(stavke, slovo, putanja) {
    const po = new Map();
    for (const s of stavke) { const p = prvoSlovo(s.t); if (!po.has(p)) po.set(p, []); po.get(p).push(s); }
    const slova = [...ABC, '#'].filter(x => po.has(x));
    if (!slovo || !po.has(slovo)) slovo = slova[0];
    const nav = `<nav class="slova">${slova.map(x => `<a href="#${putanja}/${enc(x)}" class="${x === slovo ? 'aktivno' : ''}">${velikoSlovo(x)}</a>`).join('')}</nav>`;
    return { nav, lista: po.get(slovo) || [] };
  }
  function prikaziKazalo(vrsta, slovo) {
    let stavke;
    if (vrsta === 's') stavke = stdRijeci.filter(s => (stdMapa.get(s) || []).some(leksemAktivan)).map(s => ({ t: s, h: `#s/${enc(s)}` }));
    else {
      stavke = [];
      L.forEach((l, li) => { if (leksemAktivan(li)) for (const v of varijanteAktivne(l)) stavke.push({ t: v[0], h: `#k/${li}`, na: v[0] !== l.n ? l.n : '', z: v[1] }); });
      stavke.sort((x, y) => usporedi(x.t, y.t));
    }
    if (!stavke.length) { sadrzaj.innerHTML = `<div class="detalj-glava"><h2>Kazalo</h2></div><p class="prazno">U odabranim područjima i rječnicima nema pojedinačnih riječi${F.some((_, gi) => frazemAktivan(gi)) ? ', ali ima <a href="#frazemi">frazema</a>' : ''}.</p>`; return; }
    const { nav, lista } = slovaINav(stavke, slovo, 'kazalo/' + vrsta);
    const tab = (v, t) => `<a href="#kazalo/${v}" class="${vrsta === v ? 'aktivno' : ''}">${t}</a>`;
    sadrzaj.innerHTML = `<div class="detalj-glava"><h2>Kazalo</h2></div>
      <div class="segment kazalo-tab">${tab('k', 'kajkavski oblici')}${tab('s', 'standardni jezik')}</div>${nav}
      <ul class="kazalo-popis">${lista.map(s => `<li><a href="${s.h}">${esc(s.t)}</a>${s.z ? kartaGlosa(s.z) : ''}${s.na ? ` <span class="na">→ ${esc(s.na)}</span>` : ''}</li>`).join('')}</ul>`;
  }
  function prikaziFrazeme(slovo) {
    const stavke = F.map((g, gi) => ({ t: g.f[0][0], gi })).filter(x => frazemAktivan(x.gi));
    if (!stavke.length) { sadrzaj.innerHTML = '<div class="detalj-glava"><h2>Frazemi</h2></div><p class="prazno">Nema frazema iz odabranih područja i rječnika.</p>'; return; }
    const { nav, lista } = slovaINav(stavke, slovo, 'frazemi');
    sadrzaj.innerHTML = `<div class="detalj-glava"><h2>Frazemi</h2><div class="podnaslov">frazema: ${stavke.length} · iz izvora: ${new Set(FZ.filter((_, fi) => fzapisAktivan(fi)).map(z => z[0])).size}</div></div>${nav}
      ${lista.map(x => karticaFrazema(x.gi)).join('')}`;
  }

  /* ------------------------------------------------------------ izvori, o rječniku, početna */
  function prikaziIzvore() {
    const red = (c, ii) => `<tr><td>${oznakaIzvora(ii)}${oznakaStoljeca([c.stoljece])}</td><td><strong>${esc(c.naslov)}</strong>${c.opseg === 'uzorak' ? ' <span class="uzorak">uzorak</span>' : ''}${c.autor ? '<br>' + esc(c.autor) : ''}${c.bibliografija ? `<br><small>${esc(c.bibliografija)}</small>` : ''}${c.url ? `<br><small><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url)}</a></small>` : ''}${c.licenca ? `<br><small>licenca: ${esc(c.licenca)}</small>` : ''}${c.napomena ? `<div class="opis">${esc(c.napomena)}</div>` : ''}<button class="kao-poveznica samo-ovaj" type="button" data-samo="${ii}">pretraži samo ovaj rječnik</button></td>
      <td>${esc(c.godina)}</td><td>${esc(c.vrsta_djela)}</td><td>${esc([c.kraj, c.mjesto].filter(Boolean).join(' — '))}</td><td class="broj">${c.broj}</td><td class="broj">${c.broj_fraz || ''}</td></tr>`;
    const uPodrucju = new Set([...Z.filter(z => podrucjeAktivno(z[10])), ...FZ.filter(z => podrucjeAktivno(z[9]))].map(z => z[0]));
    sadrzaj.innerHTML = `<div class="detalj-glava"><h2>Izvori</h2>${odabrana.size ? `<div class="podnaslov">odabrano: ${esc(naziviOdabranih().join('; '))} · izvora s građom iz tog područja: ${uPodrucju.size}</div>` : ''}<div class="podnaslov">izvora: ${I.length} · glosa: ${Z.length} · frazema: ${F.length} (${FZ.length} zapisa)</div></div>
      <div class="tablica-omot"><table class="tablica"><thead><tr><th></th><th>Naslov</th><th>God.</th><th>Vrsta</th><th>Kraj / mjesto</th><th>Glosa</th><th>Frazema</th></tr></thead><tbody>${I.map((c, ii) => uPodrucju.has(ii) ? red(c, ii) : '').join('')}</tbody></table></div>`;
  }
  function prikaziO() {
    sadrzaj.innerHTML = `<div class="tekst">
      <h2>O rječniku</h2>
      ${napomenaCitatelju()}
      <p>Ovo je objedinjeni rječnik kajkavskih govora sastavljen iz rječnika i leksikona pojedinih krajeva, ali i iz dijalektoloških, književnih, folklorističkih i etnoloških djela koja sadrže tumače riječi ili frazeme. Cilj nije standardizirati kajkavštinu nego <strong>sačuvati bogatstvo zapisanih oblika</strong> i pokazati ih jedan uz drugi.</p>
      <h3>Oblici su točno kako su zapisani</h3>
      <p>Svaki oblik prikazan je onako kako ga bilježi izvor: s autorovim dijakritičkim znakovima i načinom bilježenja diftonga, jata i poluglasa (npr. <em>breg, brêg, brieg, breig, brejg, brig</em>). Ništa se ne „ispravlja“.</p>
      <h3>Uz svaku glosu: izvor, mjesto, doba</h3>
      <p>Svaka glosa i svaki frazem imaju oznaku izvora (puni naslov kad se zadrži pokazivač), stranicu i značenje kako ga je izvor zapisao. Ako izvor bilježi mjesto, ono je navedeno; inače je <span class="podrazumijevano">ukošeno</span> navedeno područje na koje se izvor odnosi. </p>
      <h3>Oznaka stoljeća</h3>
      <p>Uz riječ ili frazem iz povijesnog rječnika ili drugoga izvora starijeg od 20. stoljeća stoji oznaka stoljeća iz kojeg je zapis, npr. <em>Bratva vinska</em>${oznakaStoljeca(['17. st.'])} iz Habdelićeva Dikcionara (1670.). Stoljeće je ono u kojem je riječ zapisana, i kad je preuzeta iz novijega djela koje stari zapis navodi. Građa bez te oznake iz izvora je 20. i 21. stoljeća; iznimka može biti Vnučecov popis, koji je sastavljen iz više rječnika, a ne navodi kojih.</p>
      <h3>Cijeli izvori i uzorci</h3>
      <p>U cijelosti su obrađeni samo izvori s otvorenim pristupom (osim onih s licencom „bez prerada“), izvori za koje postoji dopuštenje autora i radovi autora ovoga rječnika (${I.filter(c => c.opseg !== 'uzorak').length}). Od ostalih (${I.filter(c => c.opseg === 'uzorak').length}) donosi se samo mali uzorak: riječi i izrazi po kojima se taj izvor i taj kraj razlikuju od ostalih, bez primjera iz izvora. Iz izvora s licencom „bez prerada“ (CC BY-NC-ND) preuzeto je po deset riječi ili frazema kao citat, što piše uz svaki od njih. Iz povijesnih rječnika Habdelića (1670.), Belostenca (1740.) i Jambrešića (1742.), koji su javno dobro, zasad je uneseno po 30 riječi, prepisanih sa snimaka izvornika; značenje je ondje latinsko, a hrvatski prijevod je dodan. Takvi su izvori označeni s <span class="uzorak">uzorak</span>. To što neke riječi ovdje nema zato ne znači da je nema u tom govoru ni u tom rječniku; za cijelu građu treba uzeti izvornik.</p>
      <h3>Područja i karta</h3>
      <p>Klikom na kartu ili na naziv odabire se jedno područje ili više njih, npr. samo Međimurje ili samo Hrvatsko zagorje; pretraga, kazalo, frazemi i izvori tada pokazuju samo građu odande. Zapis se svrstava po mjestu koje izvor navodi uz njega, a ako ga nema, po kraju na koji se izvor odnosi. Građa bez podatka o mjestu nalazi se pod „Bez određenog kraja“ i ne pojavljuje se kad je odabrano koje drugo područje.</p>
      <p>Granice područja idu po granicama općina i samo su pomoć pri pretrazi: nisu dijalektne granice, a prema susjednim su krajevima ponegdje stvar dogovora.</p>
      <ul>${POD.map(x => `<li><strong>${esc(x.naziv)}</strong>: ${esc(x.opis)}</li>`).join('')}</ul>
      <p>Granice i položaji mjesta: © suradnici <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMapa</a> (ODbL), preko skupa Overture Maps.</p>
      <h3>Mala karta uz svaki oblik</h3>
      <p>Uz svaki oblik i uz svaki zapis frazema stoji pojednostavljena karta: obojena su područja u kojima je upravo taj oblik zabilježen. Klik na nju otvara veći prikaz s nazivima područja. Kružić desno gore znači mjesto izvan Hrvatske, a upitnik da izvor ne navodi kraj. Neobojeno područje ne znači da se ondje tako ne govori, nego samo da u ovdje uvrštenoj građi nema takva zapisa. Kad su odabrana područja ili rječnici, i male karte pokazuju samo odabranu građu.</p>
      <h3>Pojedini rječnici</h3>
      <p>Pod „Rječnici“ može se odabrati jedan rječnik ili više njih, npr. samo Đurđevečki rječnik. Odabir se može spojiti s područjima: tada se prikazuje samo građa odabranih rječnika iz odabranih područja. Odabir ostaje zapisan u adresi stranice, pa se može poslati kao poveznica.</p>
      <h3>Kako se oblici grupiraju</h3>
      <p>Oblici istog leksema skupljaju se pod jednu natuknicu automatski: ako su isti kad se zanemare naglasci, ili ako imaju isto standardno značenje i isti suglasnički „kostur“ (<em>breg, brig, brejg → br·g</em>). Leksemi s istim značenjem, a drukčijim korijenom (npr. <em>krumpir</em> i <em>bandurka</em>), prikazuju se kao sinonimi. Kad nije sigurno da je riječ ista, oblici ostaju odvojeni. Uz standardnu riječ stoje samo oblici kojima izvor daje upravo to značenje. Grupiranje se može ručno ispraviti.</p>
      <h3>Frazemi</h3>
      <p>Frazemi imaju zaseban <a href="#frazemi">popis</a>, pojavljuju se u rezultatima pretrage (po riječima i po značenju) i uz svaku riječ koju sadrže.</p>
      <h3>Pretraga</h3>
      <ul><li><strong>točno kako piše</strong> — samo oblik upisan s istim znakovima,</li>
      <li><strong>bez naglasaka</strong> — <em>hiža</em> nađe i <em>hîža</em>,</li>
      <li><strong>široko</strong> — zanemaruje i č/c, š/s, ž/z te diftonge i odraz jata (<em>brijeg</em> ↔ <em>brieg, breig, brejg</em>),</li>
      <li><strong>najšire</strong> — i oblici koji se razlikuju za slovo, te pojmovi spomenuti u opisima značenja.</li></ul>
      <p class="brojke">Podaci izgrađeni: ${esc(R.nastalo)}. Preuzimanje: <a href="podaci/rjecnik.csv" download>rjecnik.csv</a> · <a href="podaci/frazemi.csv" download>frazemi.csv</a>.</p></div>`;
  }
  function prikaziPocetnu() {
    const nOblika = L.reduce((n, l) => n + l.v.length, 0);
    const primjeri = L.map((l, li) => [li, varijanteAktivne(l).length]).filter(x => x[1] > 1 && leksemAktivan(x[0])).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
    const probni = I.some(c => /PROBN/i.test(c.napomena + c.naslov));
    sadrzaj.innerHTML = `${probni ? '<p class="upozorenje">Prikazani su <strong>probni, izmišljeni podaci</strong> za isprobavanje. Nestat će kad se dodaju pravi izvori.</p>' : ''}
      ${napomenaCitatelju()}
      ${imaOdabira() ? `<p class="brojke"><strong>${esc(opisOdabira())}:</strong> ${Z.filter((_, zi) => zapisAktivan(zi)).length} glosa · ${L.filter((_, li) => leksemAktivan(li)).length} leksema · ${F.filter((_, gi) => frazemAktivan(gi)).length} frazema · <a href="#kazalo/k">otvori kazalo</a></p>` : ''}
      <p class="brojke">${imaOdabira() ? 'Cijeli rječnik: ' : ''}${Z.length} glosa · ${L.length} leksema · ${nOblika} zabilježenih oblika · ${stdRijeci.length} standardnih riječi · ${F.length} frazema (${FZ.length} zapisa) · ${I.length} izvora</p>
      ${primjeri.length ? `<h2 class="odjeljak-naslov">Leksemi s najviše zabilježenih oblika</h2><div class="primjeri-pocetna">${primjeri.map(li => karticaLeksema({ li, pogoci: new Set() })).join('')}</div>` : ''}`;
  }

  /* ------------------------------------------------------------ odabir rječnika */
  const rjecniciEl = $('#rjecnici'), rjTrazi = $('#rjecnici-trazi');
  // broj zapisa (glosa i frazema) po izvoru i području
  const brojZapisa = I.map(() => POD.map(() => 0));
  Z.forEach(z => brojZapisa[z[0]][z[10]]++); FZ.forEach(z => brojZapisa[z[0]][z[9]]++);
  const brojIzvora = (ii) => brojZapisa[ii].reduce((n, x, pi) => n + (podrucjeAktivno(pi) ? x : 0), 0);
  const brojPodrucja = (pi) => brojZapisa.reduce((n, x, ii) => n + (izvorAktivan(ii) ? x[pi] : 0), 0);
  const rjTekst = I.map(c => kljucB(kljucA([c.naslov, c.autor, c.kratica, c.kraj, c.mjesto, c.godina].join(' '))));
  function nacrtajRjecnike() {
    $('#rjecnici-popis').innerHTML = POD.map((x, pi) => {
      const iz = I.map((c, ii) => ii).filter(ii => I[ii].podrucje === x.id).sort((p, q) => usporedi(I[p].naslov, I[q].naslov));
      return iz.length ? `<div class="rj-skupina"><h4>${esc(x.naziv)}</h4>${iz.map(ii => `<button type="button" data-izvor="${ii}" title="${esc(naslovIzvora(ii))}">
        <span class="izv">${esc(I[ii].kratica || I[ii].id)}</span><span class="rj-naziv">${esc(I[ii].naslov)}${I[ii].opseg === 'uzorak' ? ' <span class="uzorak">uzorak</span>' : ''}<small>${esc([I[ii].autor, I[ii].godina].filter(Boolean).join(', '))}</small></span><small class="rj-broj"></small></button>`).join('')}</div>` : '';
    }).join('');
  }
  function osvjeziRjecnike() {
    const h = location.hash.slice(1).split('/');
    const l = h[0] === 'k' && L[+h[1]];
    const potvrde = l ? new Set(l.v.flatMap(v => v[1]).filter(zi => podrucjeAktivno(Z[zi][10])).map(zi => Z[zi][0])) : null;   // na stranici riječi: gdje je potvrđena
    const q = kljucB(kljucA(rjTrazi.value));
    let vidljivih = 0;
    document.querySelectorAll('#rjecnici-popis [data-izvor]').forEach(el => {
      const ii = +el.dataset.izvor, n = brojIzvora(ii), odabran = odabraniIzvori.has(ii);
      el.hidden = !(odabran || (n > 0 && q.split(' ').every(t => rjTekst[ii].includes(t))));
      if (!el.hidden) vidljivih++;
      el.setAttribute('aria-pressed', String(odabran));
      el.classList.toggle('potvrdeno', !!(potvrde && potvrde.has(ii)));
      el.querySelector('.rj-broj').textContent = n;
    });
    document.querySelectorAll('#rjecnici-popis .rj-skupina').forEach(el => { el.hidden = !el.querySelector('[data-izvor]:not([hidden])'); });
    $('#rjecnici-svi').setAttribute('aria-pressed', String(!odabraniIzvori.size));
    $('#rjecnici-stanje').textContent = odabraniIzvori.size ? '· ' + naziviRjecnika().join('; ') : `· svi (${I.length})`;
    $('#rjecnici-legenda').textContent = !vidljivih ? 'Nijedan rječnik ne odgovara upisanom.'
      : potvrde ? `Crtkano: rječnici u kojima je potvrđena riječ „${l.n}“.`
      : odabrana.size ? `Prikazani su rječnici s građom iz odabranih područja (${naziviOdabranih().join('; ')}).`
      : 'Klikni rječnik; može se odabrati i više njih. Broj je broj zapisa u rječniku.';
  }
  function promijeniRjecnike(ii) {
    if (ii == null) odabraniIzvori.clear(); else if (!odabraniIzvori.delete(ii)) odabraniIzvori.add(ii);
    primijeniOdabir();
  }
  rjecniciEl.addEventListener('click', (e) => {
    const el = e.target.closest('[data-izvor]');
    if (el) promijeniRjecnike(+el.dataset.izvor);
  });
  $('#rjecnici-svi').onclick = () => promijeniRjecnike(null);
  rjTrazi.addEventListener('input', osvjeziRjecnike);

  /* ------------------------------------------------------------ područja i karta */
  const podrucjaEl = $('#podrucja'), kartaEl = $('#karta');
  let otvorenoRucno = null, klikNaSazetak = false;      // dok korisnik sam ne otvori ili zatvori: otvoreno samo na početnoj
  function nacrtajKartu() {
    const poMjestu = new Map();
    const zbroji = (ii, mj, pi) => {
      if (!izvorAktivan(ii)) return;
      for (const m of (mj || I[ii].mjesto || '').split(',').map(x => x.trim())) if (K.tocke[m]) {
        const k = K.tocke[m].join(), t = poMjestu.get(k) || { m, n: 0, pi };
        t.n++; poMjestu.set(k, t);
      }
    };
    Z.forEach(z => zbroji(z[0], z[5], z[10])); FZ.forEach(z => zbroji(z[0], z[5], z[9]));
    const tocke = [...poMjestu].sort((x, y) => y[1].n - x[1].n).map(([k, t]) => {
      const [x, y] = k.split(',');
      return `<circle class="tocka" data-p="${t.pi}" cx="${x}" cy="${y}" r="${Math.min(9, 3 + Math.log10(t.n) * 1.7).toFixed(1)}"><title>${esc(t.m)} — zapisa: ${t.n}</title></circle>`;
    });
    kartaEl.innerHTML = `<svg viewBox="0 0 ${K.sirina} ${K.visina}" aria-hidden="true">
      <path class="ostalo" d="${K.ostalo}"/>
      ${POD.map((x, pi) => x.d ? `<path class="podrucje" data-p="${pi}" d="${x.d}"><title>${esc(x.naziv)} — zapisa: ${brojPodrucja(pi)}</title></path>` : '').join('')}
      ${tocke.join('')}
      ${POD.map((x, pi) => x.natpis ? `<text class="natpis" data-p="${pi}" x="${x.natpis[1]}" y="${x.natpis[2]}">${x.natpis[0].split('|').map((r, i) => `<tspan x="${x.natpis[1]}" dy="${i ? '1em' : 0}">${esc(r)}</tspan>`).join('')}</text>` : '').join('')}
    </svg>`;
    $('#podrucja-popis').innerHTML = `<button type="button" data-sva>Sva područja</button>` +
      POD.map((x, pi) => `<button type="button" data-p="${pi}" title="${esc(x.opis)}"${brojPodrucja(pi) ? '' : ' class="bez-grade"'}>${esc(x.naziv)} <small>${brojPodrucja(pi)}</small></button>`).join('');
  }
  let nacrtanoZa = null;
  function osvjeziKartu() {
    const kljuc = [...odabraniIzvori].join();
    if (nacrtanoZa !== kljuc) { nacrtajKartu(); nacrtanoZa = kljuc; }     // točke i brojke ovise o odabranim rječnicima
    osvjeziRjecnike();
    const h = location.hash.slice(1).split('/');
    const po = h[0] === 'k' && L[+h[1]] ? brojPoPodrucjima(+h[1]) : null;    // na stranici riječi: gdje je potvrđena
    document.querySelectorAll('#podrucja [data-p]').forEach(el => {
      const pi = +el.dataset.p;
      el.classList.toggle('odabrano', odabrana.has(pi));
      el.classList.toggle('potvrdeno', !!(po && po.has(pi)));
      if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', String(odabrana.has(pi)));
    });
    $('#podrucja-popis [data-sva]').setAttribute('aria-pressed', String(!odabrana.size));
    kartaEl.classList.toggle('ima-odabir', odabrana.size > 0);
    $('#podrucja-stanje').textContent = odabrana.size ? '· ' + naziviOdabranih().join('; ') : '· sva';
    $('#karta-legenda').textContent = po ? `Crtkano: područja u kojima je potvrđena riječ „${L[+h[1]].n}“.` : 'Klikni područje na karti ili u popisu; može se odabrati i više njih. Točke su mjesta iz ' + (odabraniIzvori.size ? 'odabranih rječnika.' : 'izvora.');
    const naPocetnoj = !location.hash.slice(1) && !upitEl.value.trim();
    const otvori = otvorenoRucno ?? naPocetnoj;
    if (podrucjaEl.open !== otvori) podrucjaEl.open = otvori;
  }
  // nakon svake promjene odabira: adresa, karta, popis rječnika i sadržaj
  function primijeniOdabir() {
    otvorenoRucno = podrucjaEl.open;     // ne zatvaraj kartu usred biranja
    const p = new URLSearchParams(location.search);
    const upisi = (ime, skup, id) => { if (skup.size) p.set(ime, [...skup].map(id).join(',')); else p.delete(ime); };
    upisi('podrucje', odabrana, x => POD[x].id); upisi('rjecnik', odabraniIzvori, x => I[x].id);
    const upit = p.toString().replace(/%2C/g, ',');
    try { history.replaceState(null, '', location.pathname + (upit ? '?' + upit : '') + location.hash); } catch (e) { /* npr. otvoreno kao datoteka */ }
    const y = window.scrollY;
    usmjeri();
    window.scrollTo(0, y);
  }
  function promijeniPodrucja(pi) {
    if (pi == null) odabrana.clear(); else if (!odabrana.delete(pi)) odabrana.add(pi);
    primijeniOdabir();
  }
  podrucjaEl.addEventListener('click', (e) => {
    const sazetak = e.target.closest('summary');
    if (sazetak) { otvorenoRucno = !podrucjaEl.open; klikNaSazetak = true; return; }
    const el = e.target.closest('[data-p]');
    if (el) promijeniPodrucja(+el.dataset.p);
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-sva]')) promijeniPodrucja(null);
    if (e.target.closest('[data-sve]')) { odabrana.clear(); odabraniIzvori.clear(); primijeniOdabir(); }
    const samo = e.target.closest('[data-samo]');
    if (samo) {
      odabrana.clear(); odabraniIzvori.clear(); odabraniIzvori.add(+samo.dataset.samo);
      upitEl.value = ''; history.replaceState(null, '', location.pathname + location.search + '#');
      primijeniOdabir(); window.scrollTo(0, 0); upitEl.focus({ preventScroll: true });
    }
    if (e.target.closest('[data-karta]')) { otvorenoRucno = true; osvjeziKartu(); podrucjaEl.scrollIntoView({ block: 'start' }); }
  });

  /* ------------------------------------------------------------ stanje i usmjeravanje */
  const stanje = { smjer: 'oba', strogost: 2 };
  try { Object.assign(stanje, JSON.parse(localStorage.getItem('kr-stanje') || '{}')); } catch (e) {}
  const spremiStanje = () => { try { localStorage.setItem('kr-stanje', JSON.stringify(stanje)); } catch (e) {} };
  const upitEl = $('#upit'), strogostEl = $('#strogost');
  strogostEl.value = String(stanje.strogost);
  function osvjeziSmjer() { document.querySelectorAll('[data-smjer]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.smjer === stanje.smjer))); }
  osvjeziSmjer();
  document.querySelectorAll('[data-smjer]').forEach(b => b.onclick = () => { stanje.smjer = b.dataset.smjer; spremiStanje(); osvjeziSmjer(); if (upitEl.value.trim()) prikaziRezultate(upitEl.value.trim()); });
  strogostEl.onchange = () => { stanje.strogost = +strogostEl.value; spremiStanje(); if (upitEl.value.trim()) prikaziRezultate(upitEl.value.trim()); };

  let odgoda;
  upitEl.addEventListener('input', () => {
    clearTimeout(odgoda);
    odgoda = setTimeout(() => {
      const q = upitEl.value.trim();
      if (!klikNaSazetak) otvorenoRucno = null;     // kad se tipka, karta i popis rječnika sklope se da se vide rezultati
      rjecniciEl.open = false;
      history.replaceState(null, '', q ? '#t/' + enc(q) : '#');
      q ? prikaziRezultate(q) : prikaziPocetnu();
      oznaciIzbornik('pretraga'); osvjeziKartu();
    }, 140);
  });

  function oznaciIzbornik(ime) { document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('aktivno', a.dataset.nav === ime)); }
  function usmjeri() {
    zatvoriMaluKartu();
    const h = decodeURIComponent(location.hash.replace(/^#/, ''));
    const [vrsta, ...ostatak] = h.split('/');
    const arg = ostatak.join('/');
    if (vrsta === 'k') { prikaziLeksem(+arg); oznaciIzbornik(''); }
    else if (vrsta === 's') { prikaziStandard(arg); oznaciIzbornik(''); }
    else if (vrsta === 'kazalo') { const [v, sl] = arg.split('/'); prikaziKazalo(v === 's' ? 's' : 'k', sl); oznaciIzbornik('kazalo'); }
    else if (vrsta === 'frazemi') { prikaziFrazeme(arg); oznaciIzbornik('frazemi'); }
    else if (vrsta === 'izvori') { prikaziIzvore(); oznaciIzbornik('izvori'); }
    else if (vrsta === 'o') { prikaziO(); oznaciIzbornik('o'); }
    else if (vrsta === 't' && arg) { if (upitEl.value.trim() !== arg) upitEl.value = arg; prikaziRezultate(arg); oznaciIzbornik('pretraga'); }
    else { if (!upitEl.value.trim()) prikaziPocetnu(); else prikaziRezultate(upitEl.value.trim()); oznaciIzbornik('pretraga'); }
    osvjeziKartu();
    if (vrsta !== 't' && vrsta !== '') window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', usmjeri);
  nacrtajRjecnike();
  $('#pomoc').innerHTML = `${malaKarta([podIdx.get('zagorje')])} Mala karta uz oblik pokazuje područja u kojima je zabilježen. Klikni na nju za veći prikaz.`;
  $('#podnozje').innerHTML = `${Z.length} glosa · ${L.length} leksema · ${F.length} frazema (${FZ.length} zapisa) · ${I.length} izvora · podaci od ${esc(R.nastalo)} · preuzmi: <a href="podaci/rjecnik.csv" download>rječnik (CSV)</a>, <a href="podaci/frazemi.csv" download>frazemi (CSV)</a><br>${napomenaCitatelju(true)}`;
  usmjeri();
})();

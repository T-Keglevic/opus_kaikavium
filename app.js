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
  // Z[zi]  = [izvor, stranica, gram, značenje u izvoru, primjer, mjesto, oblik kako piše, [standard], doba, napomena]
  // FZ[fi] = [izvor, stranica, frazem, značenje, primjer, mjesto, doba, uz oblik, napomena]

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
  let iskljuceniIzvori = new Set(), iskljuceniKrajevi = new Set();
  try {
    const f = JSON.parse(localStorage.getItem('kr-filtri') || '{}');
    iskljuceniIzvori = new Set(f.izvori || []); iskljuceniKrajevi = new Set(f.krajevi || []);
  } catch (e) { /* lokalna pohrana nije dostupna */ }
  const izvorAktivan = (ii) => !iskljuceniIzvori.has(I[ii].id) && !iskljuceniKrajevi.has(I[ii].kraj || '—');
  const zapisAktivan = (zi) => izvorAktivan(Z[zi][0]);
  const fzapisAktivan = (fi) => izvorAktivan(FZ[fi][0]);
  const varijanteAktivne = (l) => l.v.filter(v => v[1].some(zapisAktivan));
  const leksemAktivan = (li) => L[li].v.some(v => v[1].some(zapisAktivan));
  const frazemAktivan = (gi) => F[gi].f.some(v => v[1].some(fzapisAktivan));
  function spremiFiltre() {
    try { localStorage.setItem('kr-filtri', JSON.stringify({ izvori: [...iskljuceniIzvori], krajevi: [...iskljuceniKrajevi] })); } catch (e) {}
  }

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
  // oznaka izvora; uz stari tisak i stoljeće
  const oznakaIzvora = (ii, doba) => `<span class="izv" title="${esc(naslovIzvora(ii))}">${esc(I[ii].kratica || I[ii].id)}${doba ? `<span class="st">${esc(doba)}</span>` : ''}</span>`;
  function oznakeZapisa(zis, dobaFn, aktivanFn) {
    const parovi = new Map();
    for (const zi of zis.filter(aktivanFn)) { const ii = (dobaFn === dobaFzapisa ? FZ : Z)[zi][0]; parovi.set(ii + '|' + dobaFn(zi), [ii, dobaFn(zi)]); }
    return `<span class="izv-niz">${[...parovi.values()].map(([ii, d]) => oznakaIzvora(ii, d)).join('')}</span>`;
  }
  const oznakeGlosa = (zis) => oznakeZapisa(zis, dobaZapisa, zapisAktivan);
  const oznakeFrazema = (fis) => oznakeZapisa(fis, dobaFzapisa, fzapisAktivan);
  const TILDA = ' <span class="tilda">~</span> ';
  function nizVarijanti(l, pogoci, bezNaslova) {
    return l.v.map((v, vi) => [v, vi])
      .filter(([v]) => v[1].some(zapisAktivan) && !(bezNaslova && v[0] === l.n))
      .map(([v, vi]) => (pogoci && pogoci.has(vi)) ? `<mark>${esc(v[0])}</mark>` : esc(v[0])).join(TILDA);
  }
  // standardna značenja leksema, svako s izvorima koji ga daju
  function znacenjaSIzvorima(l) {
    const po = new Map();
    for (const v of l.v) for (const zi of v[1]) if (zapisAktivan(zi)) for (const s of Z[zi][7]) { if (!po.has(s)) po.set(s, []); po.get(s).push(zi); }
    return l.s.filter(s => po.has(s)).map(s => `${linkStd(s)}${oznakeGlosa(po.get(s))}`).join('<span class="zarez">, </span>');
  }
  function stdRedak(l) {
    if (l.s.length) return `<p class="std"><span class="jednako">=</span> ${znacenjaSIzvorima(l)}</p>`;
    const zis = l.v.flatMap(v => v[1]).filter(zapisAktivan);
    if (zis.length) return `<p class="std opis">${esc(Z[zis[0]][3])}${oznakeGlosa([zis[0]])}</p>`;
    return '';
  }
  function karticaLeksema(r) {
    const l = L[r.li];
    const naslov = [...r.pogoci].some(vi => l.v[vi][0] === l.n) ? `<mark>${esc(l.n)}</mark>` : esc(l.n);
    const ostale = nizVarijanti(l, r.pogoci, true);
    return `<article class="kartica"><h3><a href="#k/${r.li}">${naslov}</a>${ostale ? ` <span class="var-niz">${TILDA}${ostale}</span>` : ''}</h3>${stdRedak(l)}</article>`;
  }
  function stavkaLeksemaUPojmu(li) {
    const l = L[li];
    return `<li><a class="gl" href="#k/${li}">${esc(l.n)}</a> ${varijanteAktivne(l).map(v => `<span class="var-s-izv">${v[0] === l.n ? '' : `<span class="ob">${esc(v[0])}</span>`}${oznakeGlosa(v[1])}</span>`).join('')}</li>`;
  }
  function karticaPojma(s) {
    const lis = (stdMapa.get(s) || []).filter(leksemAktivan);
    return `<article class="kartica"><h3><a href="#s/${enc(s)}">${esc(s)}</a><span class="oznaka-vrste">standard</span></h3><ul class="pojam-leksemi">${lis.map(stavkaLeksemaUPojmu).join('')}</ul></article>`;
  }
  function mjestoGlose(mj, ii) {
    if (mj) return esc(mj);
    const c = I[ii], d = c.mjesto || c.kraj;
    return d ? `<span class="podrazumijevano" title="područje izvora">${esc(d)}</span>` : '';
  }
  function karticaFrazema(gi) {
    const g = F[gi];
    let redovi = '';
    for (const [t, fis] of g.f) for (const fi of fis.filter(fzapisAktivan)) {
      const [ii, str, , znac, prim, mj, , uz, nap] = FZ[fi];
      const gdje = [I[ii].stranice && str != null ? 'str. ' + esc(str) : '', mjestoGlose(mj, ii)].filter(Boolean).join(' · ');
      const pocetak = t === g.f[0][0] ? (znac ? '<span class="jednako">=</span> ' : '') : `<span class="fr">${esc(t)}</span>${znac ? ' <span class="crta">—</span> ' : ''}`;
      redovi += `<li>${pocetak}${esc(znac)}${prim ? ` <span class="opis">(${esc(prim)})</span>` : ''}
        ${oznakeFrazema([fi])}<span class="gdje">${gdje}${uz ? ` · uz natuknicu <em>${esc(uz)}</em>` : ''}${nap ? ` · ${esc(nap)}` : ''}</span></li>`;
    }
    const veze = g.l.filter(leksemAktivan);
    return `<article class="kartica frazem"><h3>${esc(g.f[0][0])}<span class="oznaka-vrste">frazem</span></h3><ul class="frazem-zapisi">${redovi}</ul>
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
      sadrzaj.innerHTML = `<p class="prazno">Ništa za „${esc(upit)}“.${stanje.strogost < 3 ? ' Probaj šire podudaranje.' : ''}</p>`;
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
  function prikaziLeksem(li) {
    const l = L[li];
    if (!l) { sadrzaj.innerHTML = '<p class="prazno">Nema tog leksema.</p>'; return; }
    const vs = l.v.filter(v => v[1].some(zapisAktivan));
    const sviIzv = new Set(vs.flatMap(v => v[1].filter(zapisAktivan).map(zi => Z[zi][0])));
    let html = `<div class="detalj-glava"><h2>${esc(l.n)}</h2><div class="podnaslov">kajkavski leksem · oblika: ${vs.length} · izvora: ${sviIzv.size}</div></div>`;
    if (l.s.length) html += `<p class="detalj-std"><span class="jednako">= </span>${znacenjaSIzvorima(l)}</p>`;
    if (l.u.length) html += `<p>Usp. ${l.u.map(u => `<a href="#t/${enc(u)}">${esc(u)}</a>`).join(', ')}</p>`;
    const otvori = vs.reduce((n, v) => n + v[1].filter(zapisAktivan).length, 0) <= 15;
    html += '<div class="varijante">';
    for (const v of vs) {
      const zis = v[1].filter(zapisAktivan);
      const mjesta = [...new Set(zis.map(zi => Z[zi][5] || I[Z[zi][0]].mjesto || I[Z[zi][0]].kraj).filter(Boolean))];
      const krajevi = mjesta.length > 4 ? mjesta.slice(0, 4).concat(['…']) : mjesta;
      html += `<details class="varijanta"${otvori ? ' open' : ''}><summary><span class="oblik">${esc(v[0])}</span>${oznakeGlosa(zis)}<span class="gdje">${esc(krajevi.join(', '))}</span></summary>
        <table class="potvrde"><thead><tr><th>Izvor</th><th>Str.</th><th>Gram.</th><th>Značenje u izvoru</th><th>Mjesto</th></tr></thead><tbody>`;
      for (const zi of zis) {
        const [ii, str, gram, znac, prim, mj, izvorno, , , nap] = Z[zi];
        const izv = I[ii];
        const zapisano = izvorno && izvorno !== v[0] ? `<div class="izvorno">zapisano: ${esc(izvorno)}</div>` : '';
        html += `<tr><td>${oznakaIzvora(ii, dobaZapisa(zi))} ${esc(izv.naslov)}${izv.godina ? `, ${esc(izv.godina)}` : ''}${zapisano}</td>
          <td>${izv.stranice && str != null ? esc(str) : ''}</td><td>${esc(gram)}</td>
          <td>${esc(znac)}${prim ? `<div class="opis">${esc(prim)}</div>` : ''}${nap ? `<div class="napomena">${esc(nap)}</div>` : ''}</td><td>${mjestoGlose(mj, ii)}</td></tr>`;
      }
      html += '</tbody></table></details>';
    }
    html += '</div>';
    const fr = frazemiLeksema(li);
    if (fr.length) html += `<h2 class="odjeljak-naslov">Frazemi <span>(${fr.length})</span></h2>${fr.map(karticaFrazema).join('')}`;
    const redovi = l.s.map(s => [s, (stdMapa.get(s) || []).filter(x => x !== li && leksemAktivan(x))]).filter(([, xs]) => xs.length);
    if (redovi.length) {
      html += `<section class="sinonimi"><h3>Isto značenje — drugi kajkavski leksemi</h3>${redovi.map(([s, xs]) =>
        `<p class="sin-red"><span class="za">${linkStd(s)}:</span>${xs.map(x => { const o = nizVarijanti(L[x], null, true); return `${linkLeks(x)}${o ? ` <span class="var-niz">${TILDA}${o}</span>` : ''}`; }).join(' · ')}</p>`).join('')}</section>`;
    }
    sadrzaj.innerHTML = html;
  }

  /* ------------------------------------------------------------ prikaz: standardna riječ */
  function prikaziStandard(s) {
    const lis = (stdMapa.get(s) || []).filter(leksemAktivan);
    let html = `<div class="detalj-glava"><h2>${esc(s)}</h2><div class="podnaslov">standardni hrvatski · kajkavskih leksema: ${lis.length}</div></div>`;
    if (!lis.length) html += '<p class="prazno">Nema kajkavskih leksema za ovu riječ (provjeri filtre izvora).</p>';
    for (const li of lis) {
      const l = L[li];
      const vs = varijanteAktivne(l);
      html += `<article class="kartica"><h3>${linkLeks(li)}<span class="oznaka-vrste">oblika: ${vs.length}</span></h3>
        <ul class="pojam-leksemi">${vs.map(v => `<li><span class="gl">${esc(v[0])}</span>${oznakeGlosa(v[1])}</li>`).join('')}</ul>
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
      L.forEach((l, li) => { if (leksemAktivan(li)) for (const v of varijanteAktivne(l)) stavke.push({ t: v[0], h: `#k/${li}`, na: v[0] !== l.n ? l.n : '' }); });
      stavke.sort((x, y) => usporedi(x.t, y.t));
    }
    const { nav, lista } = slovaINav(stavke, slovo, 'kazalo/' + vrsta);
    const tab = (v, t) => `<a href="#kazalo/${v}" class="${vrsta === v ? 'aktivno' : ''}">${t}</a>`;
    sadrzaj.innerHTML = `<div class="detalj-glava"><h2>Kazalo</h2></div>
      <div class="segment kazalo-tab">${tab('k', 'kajkavski oblici')}${tab('s', 'standardni jezik')}</div>${nav}
      <ul class="kazalo-popis">${lista.map(s => `<li><a href="${s.h}">${esc(s.t)}</a>${s.na ? ` <span class="na">→ ${esc(s.na)}</span>` : ''}</li>`).join('')}</ul>`;
  }
  function prikaziFrazeme(slovo) {
    const stavke = F.map((g, gi) => ({ t: g.f[0][0], gi })).filter(x => frazemAktivan(x.gi));
    if (!stavke.length) { sadrzaj.innerHTML = '<div class="detalj-glava"><h2>Frazemi</h2></div><p class="prazno">Još nema frazema.</p>'; return; }
    const { nav, lista } = slovaINav(stavke, slovo, 'frazemi');
    sadrzaj.innerHTML = `<div class="detalj-glava"><h2>Frazemi</h2><div class="podnaslov">frazema: ${stavke.length} · iz izvora: ${new Set(FZ.map(z => z[0])).size}</div></div>${nav}
      ${lista.map(x => karticaFrazema(x.gi)).join('')}`;
  }

  /* ------------------------------------------------------------ izvori, o rječniku, početna */
  function prikaziIzvore() {
    const red = (c, ii) => `<tr><td>${oznakaIzvora(ii, c.stoljece)}</td><td><strong>${esc(c.naslov)}</strong>${c.autor ? '<br>' + esc(c.autor) : ''}${c.bibliografija ? `<br><small>${esc(c.bibliografija)}</small>` : ''}${c.url ? `<br><small><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url)}</a></small>` : ''}${c.napomena ? `<div class="opis">${esc(c.napomena)}</div>` : ''}</td>
      <td>${esc(c.godina)}</td><td>${esc(c.vrsta_djela)}</td><td>${esc([c.kraj, c.mjesto].filter(Boolean).join(' — '))}</td><td class="broj">${c.broj}</td><td class="broj">${c.broj_fraz || ''}</td></tr>`;
    sadrzaj.innerHTML = `<div class="detalj-glava"><h2>Izvori</h2><div class="podnaslov">izvora: ${I.length} · glosa: ${Z.length} · frazema: ${F.length} (${FZ.length} zapisa)</div></div>
      <div class="tablica-omot"><table class="tablica"><thead><tr><th></th><th>Naslov</th><th>God.</th><th>Vrsta</th><th>Kraj / mjesto</th><th>Glosa</th><th>Frazema</th></tr></thead><tbody>${I.map(red).join('')}</tbody></table></div>`;
  }
  function prikaziO() {
    sadrzaj.innerHTML = `<div class="tekst">
      <h2>O rječniku</h2>
      ${napomenaCitatelju()}
      <p>Ovo je objedinjeni rječnik kajkavskih govora sastavljen iz rječnika i leksikona pojedinih krajeva, ali i iz dijalektoloških, književnih, folklorističkih i etnoloških djela koja sadrže tumače riječi ili frazeme. Cilj nije standardizirati kajkavštinu nego <strong>sačuvati bogatstvo zapisanih oblika</strong> i pokazati ih jedan uz drugi.</p>
      <h3>Oblici su točno kako su zapisani</h3>
      <p>Svaki oblik prikazan je onako kako ga bilježi izvor: s autorovim dijakritičkim znakovima i načinom bilježenja diftonga, jata i poluglasa (npr. <em>breg, brêg, brieg, breig, brejg, brig</em>). Ništa se ne „ispravlja“.</p>
      <h3>Uz svaku glosu: izvor, mjesto, doba</h3>
      <p>Svaka glosa i svaki frazem imaju oznaku izvora (puni naslov kad se zadrži pokazivač), stranicu i značenje kako ga je izvor zapisao. Ako izvor bilježi mjesto, ono je navedeno; inače je <span class="podrazumijevano">ukošeno</span> navedeno područje na koje se izvor odnosi. Građa iz tiskovina starijih od 1901. nosi oznaku stoljeća, npr. Habdelićevi frazemi iz 1670. <span class="izv">Vel<span class="st">17. st.</span></span>.</p>
      <h3>Kako se oblici grupiraju</h3>
      <p>Oblici istog leksema skupljaju se pod jednu natuknicu automatski: ako su isti kad se zanemare naglasci, ili ako imaju isto standardno značenje i isti suglasnički „kostur“ (<em>breg, brig, brejg → br·g</em>). Leksemi s istim značenjem, a drukčijim korijenom (npr. <em>krumpir</em> i <em>bandurka</em>), prikazuju se kao sinonimi. Grupiranje se može ručno ispraviti.</p>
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
      <p class="brojke">${Z.length} glosa · ${L.length} leksema · ${nOblika} zabilježenih oblika · ${stdRijeci.length} standardnih riječi · ${F.length} frazema (${FZ.length} zapisa) · ${I.length} izvora</p>
      ${primjeri.length ? `<h2 class="odjeljak-naslov">Leksemi s najviše zabilježenih oblika</h2><div class="primjeri-pocetna">${primjeri.map(li => karticaLeksema({ li, pogoci: new Set() })).join('')}</div>` : ''}`;
  }

  /* ------------------------------------------------------------ filtri: sučelje */
  function nacrtajFiltre() {
    const krajevi = [...new Set(I.map(c => c.kraj || '—'))].sort(usporedi);
    $('#filtri-krajevi').innerHTML = krajevi.map(k => `<label><input type="checkbox" data-kraj="${esc(k)}" ${iskljuceniKrajevi.has(k) ? '' : 'checked'}> ${esc(k)}</label>`).join('');
    $('#filtri-izvori').innerHTML = I.map((c, ii) => `<label><input type="checkbox" data-izvor="${esc(c.id)}" ${iskljuceniIzvori.has(c.id) ? '' : 'checked'}> ${oznakaIzvora(ii, c.stoljece)} ${esc(c.naslov)} <small>${c.broj}${c.broj_fraz ? ' + ' + c.broj_fraz + ' fr.' : ''}</small></label>`).join('');
    const n = iskljuceniIzvori.size + iskljuceniKrajevi.size;
    $('#filtri-stanje').textContent = n ? `· isključeno ${n}` : '';
  }
  $('#filtri').addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.izvor) (t.checked ? iskljuceniIzvori.delete(t.dataset.izvor) : iskljuceniIzvori.add(t.dataset.izvor));
    if (t.dataset.kraj) (t.checked ? iskljuceniKrajevi.delete(t.dataset.kraj) : iskljuceniKrajevi.add(t.dataset.kraj));
    spremiFiltre(); nacrtajFiltre(); usmjeri();
  });
  $('#filtri-svi').onclick = () => { iskljuceniIzvori.clear(); iskljuceniKrajevi.clear(); spremiFiltre(); nacrtajFiltre(); usmjeri(); };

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
      history.replaceState(null, '', q ? '#t/' + enc(q) : '#');
      q ? prikaziRezultate(q) : prikaziPocetnu();
      oznaciIzbornik('pretraga');
    }, 140);
  });

  function oznaciIzbornik(ime) { document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('aktivno', a.dataset.nav === ime)); }
  function usmjeri() {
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
    if (vrsta !== 't' && vrsta !== '') window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', usmjeri);
  nacrtajFiltre();
  $('#podnozje').innerHTML = `${Z.length} glosa · ${L.length} leksema · ${F.length} frazema (${FZ.length} zapisa) · ${I.length} izvora · podaci od ${esc(R.nastalo)} · preuzmi: <a href="podaci/rjecnik.csv" download>rječnik (CSV)</a>, <a href="podaci/frazemi.csv" download>frazemi (CSV)</a><br>${napomenaCitatelju(true)}`;
  usmjeri();
})();

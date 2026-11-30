/* ==========================================================
   Bandbreite – App-Logik (ohne Build-Schritt, ohne Abhängigkeiten)
   Hash-Routing:
     #/                      Fachbereiche
     #/fach/<id>             Krankheitsbilder eines Fachbereichs
     #/kb/<id>               Krankheitsbild mit Übungen
     #/uebungen              Alle Übungen (Filter)
     #/uebung/<id>           Übungsdetail
     #/programm[/<kb-id>]    Programm: Krankheitsbild eingeben → Übungen ausgesucht
     #/suche                 Suche
     #/merkliste             Merkliste (druckbar)
     #/info                  Hinweise & Quellen
   ========================================================== */
(function () {
  "use strict";

  var PT = window.PT;
  var main = document.getElementById("main");

  /* ---------- Indizes ---------- */
  var fachById = {};
  PT.fachbereiche.forEach(function (f) { fachById[f.id] = f; });

  var exById = {};
  PT.uebungen.forEach(function (u) { exById[u.id] = u; u.verwendung = []; });

  var kbById = {};
  PT.krankheitsbilder.forEach(function (k) {
    kbById[k.id] = k;
    if (!k.phasen) k.phasen = [{ titel: "Übungen", uebungen: k.uebungen || [] }];
    k.phasen.forEach(function (p) {
      p.eintraege = p.uebungen.map(function (e) {
        var id = Array.isArray(e) ? e[0] : e;
        var hinweis = Array.isArray(e) ? e[1] : "";
        var ex = exById[id];
        if (!ex) { console.warn("Unbekannte Übung in " + k.id + ": " + id); return null; }
        ex.verwendung.push({ kb: k, phase: p.titel, hinweis: hinweis });
        return { ex: ex, hinweis: hinweis };
      }).filter(Boolean);
    });
  });

  function kbExerciseIds(k) {
    var set = {};
    k.phasen.forEach(function (p) { p.eintraege.forEach(function (e) { set[e.ex.id] = true; }); });
    return Object.keys(set);
  }
  function fachExerciseIds(fachId) {
    var set = {};
    PT.krankheitsbilder.forEach(function (k) {
      if (k.fach === fachId) kbExerciseIds(k).forEach(function (id) { set[id] = true; });
    });
    return Object.keys(set);
  }
  function exFachIds(ex) {
    var set = {};
    ex.verwendung.forEach(function (v) { set[v.kb.fach] = true; });
    return PT.fachbereiche.map(function (f) { return f.id; }).filter(function (id) { return set[id]; });
  }

  /* ---------- Hilfsfunktionen ---------- */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .normalize("NFD").replace(/[̀-ͯ]/g, "");
  }
  function sortKey(name) { return String(name).replace(/^[„"»‚'“]+/, ""); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function fachStyle(f) { return "--fach:" + f.farbe + ";--fach-ink:" + f.text; }
  function setTitle(t) { document.title = t ? t + " – Bandbreite" : "Bandbreite – Physio-Übungen nach Krankheitsbild"; }

  var ICON_SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg>';
  var ICON_BOOKMARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h10v17l-5-3.5-5 3.5z"/></svg>';
  var ICON_PRINT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3.5h10V9M7 17H4.5V9h15v8H17M7 14h10v6.5H7z"/></svg>';

  /* ---------- Merkliste (localStorage, abgesichert) ---------- */
  var STORE_KEY = "bandbreite.merkliste";
  var memoryStore = [];
  function loadSaved() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(function (id) { return exById[id]; }) : [];
    } catch (e) { return memoryStore.slice(); }
  }
  function storeSaved(arr) {
    memoryStore = arr.slice();
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(arr)); } catch (e) { /* privat/gesperrt */ }
    updateCounts();
  }
  function isSaved(id) { return loadSaved().indexOf(id) !== -1; }
  function toggleSaved(id) {
    var arr = loadSaved();
    var i = arr.indexOf(id);
    if (i === -1) { arr.push(id); toast("Zur Merkliste hinzugefügt"); }
    else { arr.splice(i, 1); toast("Von der Merkliste entfernt"); }
    storeSaved(arr);
    return i === -1;
  }
  function updateCounts() {
    var n = loadSaved().length;
    document.querySelectorAll("[data-merk-count]").forEach(function (el) { el.textContent = n ? String(n) : ""; });
  }

  var toastTimer;
  function toast(msg) {
    var el = document.querySelector(".toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 1800);
  }

  function saveButton(id, label) {
    var on = isSaved(id);
    return '<button class="save" type="button" data-save="' + esc(id) + '" aria-pressed="' + on + '" aria-label="' +
      esc((on ? "Von der Merkliste entfernen: " : "Auf die Merkliste: ") + label) + '">' + ICON_BOOKMARK + "</button>";
  }

  function dots(ex) {
    return '<span class="dots" aria-hidden="true">' + exFachIds(ex).map(function (fid) {
      return '<i style="--c:' + fachById[fid].farbe + '" title="' + esc(fachById[fid].name) + '"></i>';
    }).join("") + "</span>";
  }

  function exRow(ex, hinweis) {
    var n = ex.verwendung.length;
    var fachNames = exFachIds(ex).map(function (f) { return fachById[f].name; }).join(", ");
    return '<li><a class="ex-link" href="#/uebung/' + esc(ex.id) + '">' +
      '<span class="ex-name">' + esc(ex.name) + "</span>" +
      '<span class="ex-meta"><span>' + esc(PT.arten[ex.art].name) + "</span>" +
      (ex.heim ? '<span class="tag-home">Eigenübung</span>' : "") +
      dots(ex) + '<span class="sr">Fachbereiche: ' + esc(fachNames) + "</span>" +
      "<span>" + plural(n, "Krankheitsbild", "Krankheitsbilder") + "</span></span>" +
      (hinweis ? '<span class="ex-hint">' + esc(hinweis) + "</span>" : "") +
      "</a>" + saveButton(ex.id, ex.name) + "</li>";
  }

  /* ---------- Ansichten ---------- */
  var firstHome = true;

  function viewHome() {
    setTitle("");
    var counts = PT.fachbereiche.map(function (f) { return fachExerciseIds(f.id).length; });
    var max = Math.max.apply(null, counts);
    var html = '<div class="wrap">' +
      '<section class="hero"><h1>Übungen nach Krankheitsbild</h1>' +
      '<p class="lead">' + plural(PT.uebungen.length, "Übung", "Übungen") + " aus deinen Unterlagen, zugeordnet zu " +
      plural(PT.krankheitsbilder.length, "Krankheits- und Rehabild", "Krankheits- und Rehabildern") +
      ". Viele Übungen tauchen in mehreren Fachbereichen auf.</p>" +
      '<form class="search" role="search" data-go-search><label class="sr" for="home-q">Suchen</label>' + ICON_SEARCH +
      '<input id="home-q" type="search" name="q" placeholder="Krankheitsbild oder Übung suchen" autocomplete="off"></form>' +
      '<a class="hero-link" href="#/programm">Oder ein Programm erstellen: Krankheitsbild eingeben, Übungen werden ausgesucht</a></section>' +
      '<ul class="bands' + (firstHome ? " stretch-in" : "") + '">';
    PT.fachbereiche.forEach(function (f, i) {
      var kbs = PT.krankheitsbilder.filter(function (k) { return k.fach === f.id; }).length;
      var span = Math.round(62 + 38 * (counts[i] / max));
      html += '<li><a class="band" href="#/fach/' + f.id + '" style="' + fachStyle(f) + ";--i:" + i + ";--span:" + span + '%">' +
        '<span class="band-name">' + esc(f.name) + "</span>" +
        '<span class="band-meta"><b>' + kbs + "</b> Bilder<br><b>" + counts[i] + "</b> Übungen</span></a></li>";
    });
    html += "</ul>" +
      '<p class="small muted band-caption" style="margin-top:.8rem">Die Länge eines Bandes zeigt, wie viele Übungen im Fachbereich vorkommen. Die Farben folgen den Thera-Band-Stärken.</p>' +
      '<div class="home-tools">' +
      '<a class="tool tool-main" href="#/programm"><strong>Programm erstellen</strong><span>Krankheitsbild eingeben – passende Übungen werden direkt ausgesucht, druckbar als Übungsblatt</span></a>' +
      '<a class="tool" href="#/uebungen"><strong>Alle Übungen</strong><span>Nach Art, Fachbereich oder Eigenübung filtern</span></a>' +
      '<a class="tool" href="#/merkliste"><strong>Merkliste</strong><span>Übungen sammeln und als Übungsblatt drucken</span></a>' +
      "</div></div>";
    main.innerHTML = html;
    firstHome = false;
  }

  function viewFach(id) {
    var f = fachById[id];
    if (!f) return viewNotFound();
    setTitle(f.name);
    var kbs = PT.krankheitsbilder.filter(function (k) { return k.fach === id; });
    var html = '<div class="wrap" style="' + fachStyle(f) + '">' +
      '<div class="page-head"><a class="crumb" href="#/"><span class="swatch"></span>Alle Fachbereiche</a>' +
      "<h1>" + esc(f.name) + '</h1><div class="headband" aria-hidden="true"></div>' +
      '<p class="lead">' + esc(f.beschreibung) + "</p></div>" +
      '<form class="search" role="search" data-filter-kb>' + ICON_SEARCH +
      '<input type="search" placeholder="In ' + esc(f.name) + ' suchen" aria-label="Krankheitsbilder filtern" autocomplete="off"></form>' +
      '<p class="result-count" data-kb-count>' + plural(kbs.length, "Krankheitsbild", "Krankheitsbilder") + "</p>" +
      '<ul class="kb-list">';
    kbs.forEach(function (k) {
      var n = kbExerciseIds(k).length;
      html += '<li data-text="' + esc(norm(k.name + " " + k.kurz)) + '"><a href="#/kb/' + k.id + '">' +
        '<span class="kb-name">' + esc(k.name) + '</span><span class="kb-count">' + plural(n, "Übung", "Übungen") + "</span>" +
        '<span class="kb-desc">' + esc(k.kurz) + "</span></a></li>";
    });
    html += "</ul></div>";
    main.innerHTML = html;
  }

  function viewKb(id) {
    var k = kbById[id];
    if (!k) return viewNotFound();
    var f = fachById[k.fach];
    setTitle(k.name);
    var html = '<div class="wrap" style="' + fachStyle(f) + '">' +
      '<div class="page-head"><a class="crumb" href="#/fach/' + f.id + '"><span class="swatch"></span>' + esc(f.name) + "</a>" +
      "<h1>" + esc(k.name) + '</h1><div class="headband" aria-hidden="true"></div>' +
      "<p>" + esc(k.kurz) + "</p>" +
      '<div class="actions"><a class="btn primary" href="#/programm/' + k.id + '">Programm vorschlagen</a></div></div>';

    if (k.ziele && k.ziele.length) {
      html += '<section class="section"><h2>Ziele und Gesichtspunkte</h2><ul class="goals">' +
        k.ziele.map(function (z) { return "<li>" + esc(z) + "</li>"; }).join("") + "</ul></section>";
    }
    if (k.cave && k.cave.length) {
      html += '<section class="section cave"><h2>Vorsicht</h2><ul>' +
        k.cave.map(function (z) { return "<li>" + esc(z) + "</li>"; }).join("") + "</ul></section>";
    }
    k.phasen.forEach(function (p) {
      html += '<section class="phase"><h2 class="phase-title">' + esc(p.titel) + "</h2>" +
        (p.info ? '<p class="phase-info">' + esc(p.info) + "</p>" : "") +
        '<ul class="ex-list">' + p.eintraege.map(function (e) { return exRow(e.ex, e.hinweis); }).join("") + "</ul></section>";
    });
    if (k.quelle && k.quelle.length) {
      html += '<section class="section"><h2>Quellen aus den Unterlagen</h2><ul class="sources">' +
        k.quelle.map(function (q) { return "<li>" + esc(q) + "</li>"; }).join("") + "</ul></section>";
    }
    html += '<p class="small muted">Dosierungen und Freigaben immer an Befund und ärztliche Vorgaben anpassen.</p></div>';
    main.innerHTML = html;
  }

  function viewUebung(id) {
    var ex = exById[id];
    if (!ex) return viewNotFound();
    setTitle(ex.name);
    var saved = isSaved(id);
    var html = '<div class="wrap"><div class="page-head ex-head">' +
      '<a class="crumb" href="#/uebungen">Alle Übungen</a>' +
      '<span class="art">' + esc(PT.arten[ex.art].name) + (ex.heim ? " – als Eigenübung geeignet" : "") + "</span>" +
      "<h1>" + esc(ex.name) + "</h1></div>" +
      '<div class="actions"><button class="btn' + (saved ? " primary" : "") + '" type="button" data-save="' + esc(id) + '" aria-pressed="' + saved + '">' +
      ICON_BOOKMARK + (saved ? "Auf der Merkliste" : "Auf die Merkliste") + "</button></div>" +
      '<div class="facts">' +
      '<div class="fact"><h2>Ausgangsstellung</h2><p>' + esc(ex.aste) + "</p></div>" +
      (ex.dosierung ? '<div class="fact"><h2>Dosierung</h2><p>' + esc(ex.dosierung) + "</p></div>" : "") +
      (ex.material ? '<div class="fact"><h2>Material</h2><p>' + esc(ex.material) + "</p></div>" : "") +
      "</div>" +
      '<section class="section"><h2>Durchführung</h2><ol class="steps">' +
      ex.ablauf.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol></section>";
    if (ex.technik && ex.technik.length) {
      var rows = [["proximal", "Proximale Hand"], ["distal", "Distale Hand"], ["weiterlaufend", "Weiterlaufende Bewegung"], ["fixation", "Fixation"], ["resistiv", "Resistiver Griff"]];
      html += '<section class="section"><h2>Grifftechnik</h2><div class="grips">' +
        ex.technik.map(function (t) {
          return '<div class="grip"><h3>' + esc(t.bewegung) + "</h3>" +
            (t.hinweis ? '<p class="grip-note">' + esc(t.hinweis) + "</p>" : "") +
            "<dl>" + rows.filter(function (r) { return t[r[0]]; }).map(function (r) {
              return "<dt>" + r[1] + "</dt><dd>" + esc(t[r[0]]) + "</dd>";
            }).join("") + "</dl></div>";
        }).join("") + "</div></section>";
    }
    if (ex.wirkung && ex.wirkung.length) {
      html += '<section class="section"><h2>Wirkung und Ziel</h2><ul class="bullets">' +
        ex.wirkung.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul></section>";
    }
    if (ex.achtung && ex.achtung.length) {
      html += '<section class="section cave"><h2>Vorsicht</h2><ul>' +
        ex.achtung.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul></section>";
    }
    // Verwendung gruppiert nach Fachbereich
    html += '<section class="section"><h2>Eingesetzt bei ' + plural(ex.verwendung.length, "Krankheitsbild", "Krankheitsbildern") + "</h2>";
    if (!ex.verwendung.length) {
      html += '<p class="muted">Noch keinem Krankheitsbild zugeordnet.</p>';
    } else {
      html += '<div class="usage">';
      PT.fachbereiche.forEach(function (f) {
        var items = ex.verwendung.filter(function (v) { return v.kb.fach === f.id; });
        if (!items.length) return;
        html += '<div class="usage-group" style="--c:' + f.farbe + '"><h3><span class="swatch" aria-hidden="true"></span>' + esc(f.name) + "</h3><ul>" +
          items.map(function (v) {
            var extra = [v.kb.phasen.length > 1 ? v.phase : "", v.hinweis].filter(Boolean).join(" – ");
            return '<li><a href="#/kb/' + v.kb.id + '">' + esc(v.kb.name) + "</a>" + (extra ? "<small>" + esc(extra) + "</small>" : "") + "</li>";
          }).join("") + "</ul></div>";
      });
      html += "</div>";
    }
    html += "</section>" +
      '<section class="section"><h2>Quellen aus den Unterlagen</h2><ul class="sources">' +
      ex.quelle.map(function (q) { return "<li>" + esc(q) + "</li>"; }).join("") + "</ul></section></div>";
    main.innerHTML = html;
  }

  /* Übungsliste mit Filtern – Zustand bleibt während der Sitzung erhalten */
  var filterState = { q: "", art: "", fach: "", heim: false };

  function viewUebungen() {
    setTitle("Alle Übungen");
    var artKeys = Object.keys(PT.arten).filter(function (a) { return PT.uebungen.some(function (u) { return u.art === a; }); });
    var html = '<div class="wrap"><div class="page-head"><h1>Alle Übungen</h1>' +
      '<p class="lead">Jede Übung zeigt, in welchen Fachbereichen sie vorkommt.</p></div>' +
      '<form class="search" role="search" data-ex-filter>' + ICON_SEARCH +
      '<input type="search" name="q" value="' + esc(filterState.q) + '" placeholder="Übung suchen, z. B. Lippenbremse" aria-label="Übungen durchsuchen" autocomplete="off"></form>' +
      '<div class="filters">' +
      '<div class="chips" role="group" aria-label="Fachbereich">' +
      '<button type="button" class="chip" data-fach="" aria-pressed="' + (filterState.fach === "") + '">Alle Fachbereiche</button>' +
      PT.fachbereiche.map(function (f) {
        return '<button type="button" class="chip" data-fach="' + f.id + '" aria-pressed="' + (filterState.fach === f.id) + '"><span class="sw" style="--c:' + f.farbe + '"></span>' + esc(f.name) + "</button>";
      }).join("") + "</div>" +
      '<div class="chips" role="group" aria-label="Übungsart">' +
      '<button type="button" class="chip" data-art="" aria-pressed="' + (filterState.art === "") + '">Alle Arten</button>' +
      artKeys.map(function (a) {
        return '<button type="button" class="chip" data-art="' + a + '" aria-pressed="' + (filterState.art === a) + '">' + esc(PT.arten[a].name) + "</button>";
      }).join("") + "</div>" +
      '<div class="filter-row"><label class="check"><input type="checkbox" data-heim' + (filterState.heim ? " checked" : "") + "> Nur Eigenübungen</label></div>" +
      "</div>" +
      '<div data-ex-results></div></div>';
    main.innerHTML = html;
    renderExResults();
  }

  function renderExResults() {
    var box = main.querySelector("[data-ex-results]");
    if (!box) return;
    var q = norm(filterState.q).trim();
    var list = PT.uebungen.filter(function (u) {
      if (filterState.art && u.art !== filterState.art) return false;
      if (filterState.heim && !u.heim) return false;
      if (filterState.fach && exFachIds(u).indexOf(filterState.fach) === -1) return false;
      if (q) {
        var hay = norm(u.name + " " + (u.wirkung || []).join(" ") + " " + u.aste);
        return q.split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
      }
      return true;
    }).sort(function (a, b) { return sortKey(a.name).localeCompare(sortKey(b.name), "de"); });

    if (!list.length) {
      box.innerHTML = '<div class="empty"><h2>Keine Übung gefunden</h2><p class="muted">Lockere einen Filter oder suche nach einem anderen Begriff.</p>' +
        '<button class="btn" type="button" data-reset-filter>Filter zurücksetzen</button></div>';
      return;
    }
    var html = '<p class="result-count">' + plural(list.length, "Übung", "Übungen") + "</p>";
    var letter = "";
    var open = false;
    list.forEach(function (u) {
      var l = norm(sortKey(u.name)).charAt(0).toUpperCase();
      if (!q && l !== letter) {
        if (open) html += "</ul>";
        html += '<p class="letter" aria-hidden="true">' + esc(l) + '</p><ul class="ex-list">';
        letter = l; open = true;
      } else if (!open) { html += '<ul class="ex-list">'; open = true; }
      html += exRow(u, "");
    });
    if (open) html += "</ul>";
    box.innerHTML = html;
  }

  var lastSearch = "";
  function viewSuche(initial) {
    setTitle("Suche");
    if (typeof initial === "string") lastSearch = initial;
    main.innerHTML = '<div class="wrap"><div class="page-head"><h1>Suche</h1>' +
      '<p class="lead">Finde Krankheitsbilder und Übungen über alle Fachbereiche hinweg.</p></div>' +
      '<form class="search" role="search" data-search>' + ICON_SEARCH +
      '<input type="search" name="q" value="' + esc(lastSearch) + '" placeholder="z. B. Parkinson, Beckenboden, Bridging" aria-label="Suchbegriff" autocomplete="off"></form>' +
      '<div data-search-results></div></div>';
    renderSearch();
    var input = main.querySelector("[data-search] input");
    if (input && window.matchMedia("(min-width: 900px)").matches) input.focus();
  }

  function renderSearch() {
    var box = main.querySelector("[data-search-results]");
    if (!box) return;
    var q = norm(lastSearch).trim();
    if (q.length < 2) {
      box.innerHTML = '<div class="empty"><p class="muted">Gib mindestens zwei Buchstaben ein.</p></div>';
      return;
    }
    var words = q.split(/\s+/);
    function match(text) { var h = norm(text); return words.every(function (w) { return h.indexOf(w) !== -1; }); }
    var kbs = PT.krankheitsbilder.filter(function (k) { return match(k.name + " " + k.kurz + " " + fachById[k.fach].name); });
    var exs = PT.uebungen.filter(function (u) { return match(u.name + " " + u.aste + " " + (u.wirkung || []).join(" ") + " " + PT.arten[u.art].name + " " + (u.technik || []).map(function (t) { return t.bewegung; }).join(" ")); });
    if (!kbs.length && !exs.length) {
      box.innerHTML = '<div class="empty"><h2>Nichts gefunden</h2><p class="muted">Versuche einen kürzeren oder anderen Begriff, z. B. „Knie“ statt „Kniegelenk“.</p></div>';
      return;
    }
    var html = "";
    if (kbs.length) {
      html += '<section class="section"><h2>Krankheitsbilder (' + kbs.length + ')</h2><ul class="kb-list">' +
        kbs.map(function (k) {
          var f = fachById[k.fach];
          return '<li><a href="#/kb/' + k.id + '"><span class="kb-name">' + esc(k.name) + "</span>" +
            '<span class="kb-count"><span class="dots"><i style="--c:' + f.farbe + '"></i></span> ' + esc(f.name) + "</span>" +
            '<span class="kb-desc">' + esc(k.kurz) + "</span></a></li>";
        }).join("") + "</ul></section>";
    }
    if (exs.length) {
      html += '<section class="section"><h2>Übungen (' + exs.length + ')</h2><ul class="ex-list">' +
        exs.map(function (u) { return exRow(u, ""); }).join("") + "</ul></section>";
    }
    box.innerHTML = html;
  }

  /* ---------- Programm-Finder: Krankheitsbild eingeben → Übungen werden ausgesucht ---------- */
  var stichworte = PT.stichworte || {};
  var prog = { kb: "", phase: -1, anzahl: 8, heim: false, seed: 0, q: "", active: -1, treffer: [] };

  // Krankheitsbilder nach Passung zur Eingabe sortieren (Name, Stichworte, Kurztext)
  function findKbs(text) {
    var q = norm(text).trim();
    if (q.length < 2) return [];
    var words = q.split(/\s+/);
    // kurze Wörter (z. B. „ms“, „op“) nur am Wortanfang suchen, sonst überall
    function has(hay, w) {
      if (w.length > 3) return hay.indexOf(w) !== -1;
      return new RegExp("(^|[^a-z0-9])" + w.replace(/[^a-z0-9]/g, "")).test(hay);
    }
    var scored = PT.krankheitsbilder.map(function (k) {
      var name = norm(k.name);
      var tags = (stichworte[k.id] || []).map(norm);
      var rest = norm(k.kurz + " " + fachById[k.fach].name);
      var all = name + " " + tags.join(" ") + " " + rest;
      if (!words.every(function (w) { return has(all, w); })) return null;
      var s = 0;
      if (name.indexOf(q) === 0) s += 40; else if (has(name, q)) s += 25;
      var tagBest = 0;
      tags.forEach(function (t) { tagBest = Math.max(tagBest, t === q ? 35 : t.indexOf(q) === 0 ? 20 : has(t, q) ? 10 : 0); });
      s += tagBest;
      words.forEach(function (w) {
        if (has(name, w)) s += 6;
        if (tags.some(function (t) { return has(t, w); })) s += 4;
        if (has(rest, w)) s += 1;
      });
      return { kb: k, s: s };
    }).filter(Boolean);
    scored.sort(function (a, b) { return b.s - a.s || a.kb.name.localeCompare(b.kb.name, "de"); });
    return scored.map(function (x) { return x.kb; });
  }

  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Wählt Übungen aus: abwechselnd aus jeder Phase, möglichst verschiedene Übungsarten.
  // seed 0 = Reihenfolge der Unterlagen (Kernübungen zuerst), sonst gemischt.
  function buildProgram(k) {
    var phases = prog.phase >= 0 && k.phasen[prog.phase] ? [k.phasen[prog.phase]] : k.phasen;
    var r = rng(hashStr(k.id) + prog.seed * 7919);
    var pools = phases.map(function (p) {
      var list = p.eintraege.filter(function (e) { return !prog.heim || e.ex.heim; });
      if (prog.seed) {
        for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var tmp = list[i]; list[i] = list[j]; list[j] = tmp; }
      }
      return list;
    });
    var used = {}, artCount = {}, groups = phases.map(function (p) { return { phase: p, items: [] }; });
    var picked = 0, progress = true;
    while (picked < prog.anzahl && progress) {
      progress = false;
      for (var pi = 0; pi < pools.length && picked < prog.anzahl; pi++) {
        var best = -1;
        pools[pi].forEach(function (e, idx) {
          if (used[e.ex.id]) return;
          if (best === -1 || (artCount[e.ex.art] || 0) < (artCount[pools[pi][best].ex.art] || 0)) best = idx;
        });
        if (best === -1) continue;
        var e = pools[pi][best];
        used[e.ex.id] = true;
        artCount[e.ex.art] = (artCount[e.ex.art] || 0) + 1;
        groups[pi].items.push(e);
        picked++; progress = true;
      }
    }
    var available = {};
    pools.forEach(function (pl) { pl.forEach(function (e) { available[e.ex.id] = true; }); });
    return { groups: groups.filter(function (g) { return g.items.length; }), total: picked, available: Object.keys(available).length };
  }

  function programIds() {
    var k = kbById[prog.kb];
    if (!k) return [];
    var ids = [];
    buildProgram(k).groups.forEach(function (g) { g.items.forEach(function (e) { ids.push(e.ex.id); }); });
    return ids;
  }

  var BEISPIELE = ["knie-tep", "schlaganfall-akut", "copd", "sectio", "lws-syndrom", "asthma-kind", "depression"];

  function viewProgramm(kbId) {
    var k = kbById[kbId];
    if (kbId && !k) return viewNotFound();
    if (k && prog.kb !== k.id) { prog.kb = k.id; prog.phase = -1; prog.seed = 0; }
    if (!k) prog.kb = "";
    prog.q = k ? k.name : "";
    prog.active = -1; prog.treffer = [];
    setTitle(k ? "Programm: " + k.name : "Programm erstellen");
    main.innerHTML = '<div class="wrap"><div class="page-head no-print"><h1>Programm erstellen</h1>' +
      '<p class="lead">Krankheitsbild eingeben – die App sucht passende Übungen aus und mischt die Übungsarten.</p></div>' +
      '<form class="search combo no-print" role="search" data-prog-form autocomplete="off">' + ICON_SEARCH +
      '<label class="sr" for="prog-q">Krankheitsbild</label>' +
      '<input id="prog-q" type="search" value="' + esc(prog.q) + '" placeholder="z. B. Knie-TEP, Kreuzschmerzen, Kaiserschnitt" ' +
      'role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="prog-list">' +
      '<ul class="suggest" id="prog-list" role="listbox" aria-label="Passende Krankheitsbilder" hidden></ul></form>' +
      '<p class="sr" aria-live="polite" data-prog-live></p>' +
      '<div data-prog-result></div></div>';
    renderProgram();
    if (!k) {
      var input = main.querySelector("#prog-q");
      if (input && window.matchMedia("(min-width: 900px)").matches) input.focus();
    }
  }

  function renderSuggest() {
    var list = main.querySelector("#prog-list");
    var input = main.querySelector("#prog-q");
    if (!list || !input) return;
    var items = prog.treffer.slice(0, 7);
    var open = items.length > 0 && document.activeElement === input;
    list.hidden = !open;
    input.setAttribute("aria-expanded", String(open));
    list.innerHTML = items.map(function (kb, i) {
      var f = fachById[kb.fach];
      return '<li role="option" id="prog-opt-' + i + '" data-pick-kb="' + kb.id + '" aria-selected="' + (i === prog.active) + '">' +
        '<span class="sw" style="--c:' + f.farbe + '" aria-hidden="true"></span><span><span class="sg-name">' + esc(kb.name) + "</span>" +
        "<small>" + esc(f.name) + "</small></span></li>";
    }).join("");
    if (prog.active >= 0 && items[prog.active]) input.setAttribute("aria-activedescendant", "prog-opt-" + prog.active);
    else input.removeAttribute("aria-activedescendant");
    var live = main.querySelector("[data-prog-live]");
    if (live) live.textContent = prog.q.trim().length >= 2 ? plural(prog.treffer.length, "passendes Krankheitsbild", "passende Krankheitsbilder") : "";
  }

  function pickKb(id) {
    var list = main.querySelector("#prog-list");
    if (list) list.hidden = true;
    if (location.hash === "#/programm/" + id) viewProgramm(id);
    else location.hash = "#/programm/" + id;
  }

  function renderProgram() {
    var box = main.querySelector("[data-prog-result]");
    if (!box) return;
    var k = kbById[prog.kb];
    if (!k) {
      var q = prog.q.trim();
      var html = "";
      if (q.length >= 2 && !prog.treffer.length) {
        html += '<div class="empty"><h2>Kein passendes Krankheitsbild</h2><p class="muted">Zu „' + esc(q) + '“ gibt es kein Krankheitsbild. Versuche einen anderen Begriff ' +
          'oder suche nach einzelnen Übungen.</p><a class="btn" href="#/suche/' + encodeURIComponent(q) + '">In Übungen suchen</a></div>';
      }
      html += '<section class="section no-print"><h2>Zum Ausprobieren</h2><div class="chips wrap-chips">' +
        BEISPIELE.filter(function (id) { return kbById[id]; }).map(function (id) {
          var kb = kbById[id], f = fachById[kb.fach];
          return '<a class="chip" href="#/programm/' + id + '"><span class="sw" style="--c:' + f.farbe + '"></span>' + esc(kb.name) + "</a>";
        }).join("") + "</div></section>";
      box.innerHTML = html;
      return;
    }
    var f = fachById[k.fach];
    var res = buildProgram(k);
    var ids = [];
    res.groups.forEach(function (g) { g.items.forEach(function (e) { ids.push(e.ex.id); }); });

    var html2 = '<div class="prog" style="' + fachStyle(f) + '">' +
      '<div class="prog-head no-print"><a class="crumb" href="#/fach/' + f.id + '"><span class="swatch"></span>' + esc(f.name) + "</a>" +
      "<h2>" + esc(k.name) + '</h2><a class="small" href="#/kb/' + k.id + '">Alle Übungen und Phasen ansehen</a></div>' +
      '<div class="prog-controls no-print">';
    if (k.phasen.length > 1) {
      html2 += '<label class="field"><span>Phase</span><select data-prog-phase>' +
        '<option value="-1"' + (prog.phase === -1 ? " selected" : "") + ">Alle Phasen (je Phase etwas)</option>" +
        k.phasen.map(function (p, i) { return '<option value="' + i + '"' + (prog.phase === i ? " selected" : "") + ">" + esc(p.titel) + "</option>"; }).join("") +
        "</select></label>";
    }
    html2 += '<div class="field"><span id="prog-anzahl-l">Anzahl</span><div class="chips" role="group" aria-labelledby="prog-anzahl-l">' +
      [5, 8, 12].map(function (n) { return '<button type="button" class="chip" data-prog-anzahl="' + n + '" aria-pressed="' + (prog.anzahl === n) + '">' + n + "</button>"; }).join("") +
      "</div></div>" +
      '<label class="check"><input type="checkbox" data-prog-heim' + (prog.heim ? " checked" : "") + "> Nur Eigenübungen (Heimprogramm)</label></div>";

    if (!res.total) {
      html2 += '<div class="empty"><h2>Keine Übung passt zu dieser Auswahl</h2><p class="muted">Für diese Phase gibt es keine Eigenübungen. Nimm den Haken bei „Nur Eigenübungen“ heraus oder wähle eine andere Phase.</p></div></div>';
      box.innerHTML = html2;
      return;
    }

    html2 += '<p class="result-count no-print">' + plural(res.total, "Übung", "Übungen") + " ausgewählt aus " + res.available + " passenden.</p>";
    if (k.cave && k.cave.length) {
      html2 += '<section class="section cave cave-compact no-print"><h3>Vorsicht bei ' + esc(k.name) + "</h3><ul>" +
        k.cave.map(function (z) { return "<li>" + esc(z) + "</li>"; }).join("") + "</ul></section>";
    }
    var showPhase = res.groups.length > 1 || k.phasen.length > 1;
    res.groups.forEach(function (g) {
      html2 += '<section class="phase no-print">' + (showPhase ? '<h3 class="phase-title">' + esc(g.phase.titel) + "</h3>" : "") +
        '<ul class="ex-list">' + g.items.map(function (e) { return exRow(e.ex, e.hinweis); }).join("") + "</ul></section>";
    });
    html2 += '<div class="actions">' +
      '<button class="btn" type="button" data-prog-mix>Neu mischen</button>' +
      '<button class="btn primary" type="button" data-prog-saveall>' + ICON_BOOKMARK + "Alle auf die Merkliste</button>" +
      '<button class="btn" type="button" data-print>' + ICON_PRINT + "Drucken</button></div>" +
      '<p class="small muted no-print">Ein Vorschlag aus den Unterlagen – Auswahl und Dosierung immer an Befund und ärztliche Freigabe anpassen.</p>' +
      sheetHtml(ids, "Übungsprogramm: " + k.name) + "</div>";
    box.innerHTML = html2;
  }

  function viewMerkliste() {
    setTitle("Merkliste");
    var ids = loadSaved();
    var html = '<div class="wrap"><div class="page-head no-print"><h1>Merkliste</h1>';
    if (!ids.length) {
      html += '<p class="lead">Noch leer. Tippe bei einer Übung auf das Lesezeichen, um sie hier zu sammeln – zum Beispiel als Heimprogramm für einen Patienten.</p></div>' +
        '<a class="btn" href="#/uebungen">Übungen ansehen</a></div>';
      main.innerHTML = html;
      return;
    }
    html += '<p class="lead no-print">' + plural(ids.length, "Übung", "Übungen") + " gesammelt. Drucke die Liste als Übungsblatt mit Ausgangsstellung, Ablauf und Dosierung.</p></div>" +
      '<div class="actions"><button class="btn primary" type="button" data-print>' + ICON_PRINT + "Übungsblatt drucken</button>" +
      '<button class="btn" type="button" data-clear>Merkliste leeren</button></div>' +
      '<ul class="ex-list no-print">' + ids.map(function (id) { return exRow(exById[id], ""); }).join("") + "</ul>" +
      sheetHtml(ids, "Übungsblatt") + "</div>";
    main.innerHTML = html;
  }

  /* Druckansicht (Übungsblatt) für Merkliste und Programm */
  function sheetHtml(ids, title) {
    return '<div class="print-only"><h1>' + esc(title) + '</h1><p style="margin:.5em 0 1em">Für: ________________________ &nbsp; Datum: ______________</p>' + ids.map(function (id) {
      var u = exById[id];
      return '<div class="print-ex"><h2>' + esc(u.name) + "</h2><p><b>Ausgangsstellung:</b> " + esc(u.aste) + "</p><ol>" +
        u.ablauf.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>" +
        (u.dosierung ? "<p><b>Dosierung:</b> " + esc(u.dosierung) + "</p>" : "") +
        (u.achtung && u.achtung.length ? "<p><b>Vorsicht:</b> " + esc(u.achtung.join(" · ")) + "</p>" : "") + "</div>";
    }).join("") + "</div>";
  }

  function viewInfo() {
    setTitle("Info");
    var srcCount = {};
    PT.uebungen.forEach(function (u) { u.quelle.forEach(function (q) { srcCount[q] = (srcCount[q] || 0) + 1; }); });
    var srcs = Object.keys(srcCount).sort(function (a, b) { return a.localeCompare(b, "de"); });
    main.innerHTML = '<div class="wrap"><div class="page-head"><h1>Über diese App</h1>' +
      '<p class="lead">Eine Lernhilfe für die Physiotherapie-Ausbildung: Übungen aus den Unterrichtsunterlagen, sortiert nach Fachbereich und Krankheits- bzw. Rehabild.</p></div>' +
      '<section class="section cave"><h2>Wichtig</h2><ul>' +
      "<li>Die App ersetzt keinen Befund und keine ärztliche Freigabe. Belastungsstufen, Bewegungsgrenzen und Kontraindikationen gelten immer individuell.</li>" +
      "<li>Die Zuordnung der Übungen zu Krankheitsbildern ist ein Vorschlag auf Basis der Unterlagen und sollte mit Lehrkräften abgeglichen werden.</li>" +
      "</ul></section>" +
      '<section class="section"><h2>Farben der Fachbereiche</h2><p>Wie die Stärken des Thera-Bands – von gelb bis gold.</p><ul class="legend">' +
      PT.fachbereiche.map(function (f) { return '<li><span class="swatch" style="--c:' + f.farbe + '"></span>' + esc(f.name) + " <span class=\"muted\">(" + esc(f.band) + ")</span></li>"; }).join("") +
      "</ul></section>" +
      '<section class="section"><h2>Zahlen</h2><p>' + plural(PT.uebungen.length, "Übung", "Übungen") + ", " + plural(PT.krankheitsbilder.length, "Krankheitsbild", "Krankheitsbilder") + ", " +
      plural(PT.uebungen.filter(function (u) { return exFachIds(u).length > 1; }).length, "Übung", "Übungen") + " in mehr als einem Fachbereich.</p></section>" +
      '<section class="section"><h2>Quellen</h2><p class="small muted">Unterlagen, aus denen die Übungen stammen (Ordner – Datei):</p><ul class="sources">' +
      srcs.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul></section>" +
      '<footer class="foot">Version ' + esc(PT.version) + ". Schriften: Atkinson Hyperlegible, Bricolage Grotesque (SIL Open Font License).</footer></div>";
  }

  function viewNotFound() {
    setTitle("Nicht gefunden");
    main.innerHTML = '<div class="wrap"><div class="empty"><h1>Seite nicht gefunden</h1><p class="muted">Der Link verweist auf einen Eintrag, den es nicht (mehr) gibt.</p>' +
      '<a class="btn" href="#/">Zu den Fachbereichen</a></div></div>';
  }

  /* ---------- Router ---------- */
  var lastRoute = "";
  function route() {
    var hash = location.hash.replace(/^#\/?/, "");
    var parts = hash.split("/");
    var tab = "start";
    var sameView = parts[0] === lastRoute.split("/")[0] && parts[0] === "uebungen";
    switch (parts[0]) {
      case "": viewHome(); break;
      case "fach": viewFach(decodeURIComponent(parts[1] || "")); break;
      case "kb": viewKb(decodeURIComponent(parts[1] || "")); break;
      case "uebungen": tab = "uebungen"; viewUebungen(); break;
      case "uebung": tab = "uebungen"; viewUebung(decodeURIComponent(parts[1] || "")); break;
      case "programm": tab = "programm"; viewProgramm(decodeURIComponent(parts[1] || "")); break;
      case "suche": tab = "suche"; viewSuche(parts[1] ? decodeURIComponent(parts[1]) : undefined); break;
      case "merkliste": tab = "merkliste"; viewMerkliste(); break;
      case "info": tab = "info"; viewInfo(); break;
      default: viewNotFound();
    }
    document.querySelectorAll("[data-tab]").forEach(function (a) {
      if (a.getAttribute("data-tab") === tab) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    if (!sameView) window.scrollTo(0, 0);
    lastRoute = hash;
  }

  /* ---------- Ereignisse (Delegation) ---------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-save],[data-fach],[data-art],[data-print],[data-clear],[data-reset-filter],[data-pick-kb],[data-prog-anzahl],[data-prog-mix],[data-prog-saveall]");
    if (!t) return;
    if (t.hasAttribute("data-save")) {
      ev.preventDefault();
      var id = t.getAttribute("data-save");
      var now = toggleSaved(id);
      document.querySelectorAll('[data-save="' + id + '"]').forEach(function (b) {
        b.setAttribute("aria-pressed", String(now));
        if (b.classList.contains("btn")) {
          b.classList.toggle("primary", now);
          b.innerHTML = ICON_BOOKMARK + (now ? "Auf der Merkliste" : "Auf die Merkliste");
        } else {
          b.setAttribute("aria-label", (now ? "Von der Merkliste entfernen: " : "Auf die Merkliste: ") + exById[id].name);
        }
      });
      if (location.hash === "#/merkliste" && !now) viewMerkliste();
    } else if (t.hasAttribute("data-fach")) {
      filterState.fach = t.getAttribute("data-fach");
      main.querySelectorAll("[data-fach]").forEach(function (b) { b.setAttribute("aria-pressed", String(b === t)); });
      renderExResults();
    } else if (t.hasAttribute("data-art")) {
      filterState.art = t.getAttribute("data-art");
      main.querySelectorAll("[data-art]").forEach(function (b) { b.setAttribute("aria-pressed", String(b === t)); });
      renderExResults();
    } else if (t.hasAttribute("data-print")) {
      window.print();
    } else if (t.hasAttribute("data-clear")) {
      storeSaved([]);
      toast("Merkliste geleert");
      viewMerkliste();
    } else if (t.hasAttribute("data-reset-filter")) {
      filterState = { q: "", art: "", fach: "", heim: false };
      viewUebungen();
    } else if (t.hasAttribute("data-pick-kb")) {
      pickKb(t.getAttribute("data-pick-kb"));
    } else if (t.hasAttribute("data-prog-anzahl")) {
      prog.anzahl = parseInt(t.getAttribute("data-prog-anzahl"), 10);
      renderProgram();
    } else if (t.hasAttribute("data-prog-mix")) {
      prog.seed++;
      renderProgram();
      toast("Neu gemischt");
    } else if (t.hasAttribute("data-prog-saveall")) {
      var saved = loadSaved(), neu = 0;
      programIds().forEach(function (pid) { if (saved.indexOf(pid) === -1) { saved.push(pid); neu++; } });
      storeSaved(saved);
      renderProgram();
      toast(neu ? plural(neu, "Übung", "Übungen") + " zur Merkliste hinzugefügt" : "Schon alle auf der Merkliste");
    }
  });

  // Vorschlagsliste schließen, wenn außerhalb geklickt wird
  document.addEventListener("pointerdown", function (ev) {
    if (!ev.target.closest(".combo")) {
      var list = main.querySelector("#prog-list");
      if (list && !list.hidden) { list.hidden = true; var inp = main.querySelector("#prog-q"); if (inp) inp.setAttribute("aria-expanded", "false"); }
    }
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.target.id !== "prog-q") return;
    var n = Math.min(prog.treffer.length, 7);
    if (ev.key === "ArrowDown" && n) { ev.preventDefault(); prog.active = (prog.active + 1) % n; renderSuggest(); }
    else if (ev.key === "ArrowUp" && n) { ev.preventDefault(); prog.active = prog.active <= 0 ? n - 1 : prog.active - 1; renderSuggest(); }
    else if (ev.key === "Escape") { prog.active = -1; prog.treffer = []; renderSuggest(); }
  });

  document.addEventListener("focusin", function (ev) {
    if (ev.target.id === "prog-q" && prog.q.trim().length >= 2 && !kbById[prog.kb]) { prog.treffer = findKbs(prog.q); renderSuggest(); }
  });

  document.addEventListener("input", function (ev) {
    var t = ev.target;
    if (t.closest("[data-ex-filter]")) { filterState.q = t.value; renderExResults(); }
    else if (t.closest("[data-search]")) { lastSearch = t.value; renderSearch(); }
    else if (t.closest("[data-prog-form]")) {
      prog.q = t.value; prog.active = -1;
      prog.treffer = findKbs(t.value);
      if (prog.kb && (!kbById[prog.kb] || t.value !== kbById[prog.kb].name)) prog.kb = "";
      renderSuggest();
      if (!prog.kb) renderProgram();
    }
    else if (t.closest("[data-filter-kb]")) {
      var q = norm(t.value).trim();
      var n = 0;
      main.querySelectorAll(".kb-list li").forEach(function (li) {
        var show = !q || q.split(/\s+/).every(function (w) { return li.getAttribute("data-text").indexOf(w) !== -1; });
        li.hidden = !show; if (show) n++;
      });
      var c = main.querySelector("[data-kb-count]");
      if (c) c.textContent = plural(n, "Krankheitsbild", "Krankheitsbilder");
    }
  });

  document.addEventListener("change", function (ev) {
    if (ev.target.hasAttribute("data-heim")) { filterState.heim = ev.target.checked; renderExResults(); }
    else if (ev.target.hasAttribute("data-prog-heim")) { prog.heim = ev.target.checked; renderProgram(); }
    else if (ev.target.hasAttribute("data-prog-phase")) { prog.phase = parseInt(ev.target.value, 10); renderProgram(); }
  });

  document.addEventListener("submit", function (ev) {
    var form = ev.target;
    if (form.hasAttribute("data-go-search")) {
      ev.preventDefault();
      var q = form.querySelector("input").value.trim();
      location.hash = "#/suche/" + encodeURIComponent(q);
    } else if (form.hasAttribute("data-prog-form")) {
      ev.preventDefault();
      var hit = prog.treffer[prog.active >= 0 ? prog.active : 0];
      if (hit) pickKb(hit.id);
      else { var inp = form.querySelector("input"); if (inp) inp.blur(); renderProgram(); }
    } else if (form.matches("[data-search],[data-ex-filter],[data-filter-kb]")) {
      ev.preventDefault();
      var input = form.querySelector("input");
      if (input) input.blur();
    }
  });

  window.addEventListener("hashchange", route);
  updateCounts();
  route();

  /* ---------- Offline-Unterstützung (nur über http/https) ---------- */
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol) && window.self === window.top) {
    window.addEventListener("load", function () {
      try { navigator.serviceWorker.register("sw.js").catch(function () {}); } catch (e) { /* ignorieren */ }
    });
  }
})();

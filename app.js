/* Resume Check (local) - page logic. No network calls anywhere in this file. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var drop = $('drop'), fileInput = $('file'), paste = $('paste'), statusEl = $('status');
  var RING_LEN = 2 * Math.PI * 52;

  var SAMPLE = [
    'Jordan Rivera',
    'jordan.rivera@example.com | 555-010-0199 | linkedin.com/in/jordan-rivera-example | github.com/jordan-example',
    '',
    'Summary',
    'Passionate, hardworking team player and fast learner looking for a software internship.',
    '',
    'Education',
    'Example State University, BSc Computer Science          Sep 2023 - Apr 2027',
    '',
    'Experience',
    'Software Developer Intern, Northwind Labs               May 2025 - Aug 2025',
    '\u2022 Built a caching layer for the search API that cut median response time from 420 ms to 95 ms',
    '\u2022 Responsible for fixing bugs in the checkout flow',
    '\u2022 Wrote 140 unit tests, raising coverage of the billing module from 48% to 81%',
    '\u2022 Helped the team with code reviews',
    '',
    'Teaching Assistant, Example State University            01/2024 - 04/2024',
    '\u2022 Led weekly labs for 60 first year students and graded 300 assignments',
    '\u2022 Worked on course materials',
    '',
    'Projects',
    'Campus Eats (React, Node, Postgres)',
    '\u2022 Shipped a meal deal finder used by 1,200 students in its first month',
    '\u2022 Designed the database schema and REST API',
    '',
    'Skills',
    'Python, TypeScript, React, Node.js, PostgreSQL, Docker, Git'
  ].join('\n');

  function setStatus(msg, isErr) {
    statusEl.textContent = msg || '';
    statusEl.classList.toggle('err', !!isErr);
  }

  // ---------- PDF text extraction (pdf.js, running on this page) ----------

  function itemsToLines(items) {
    var rows = [];
    items.forEach(function (it) {
      if (!it.str) return;
      var x = it.transform[4], y = it.transform[5];
      var h = it.height || Math.abs(it.transform[3]) || 10;
      var row = null;
      for (var i = rows.length - 1; i >= 0 && i >= rows.length - 6; i--) {
        if (Math.abs(rows[i].y - y) <= Math.max(2, h * 0.45)) { row = rows[i]; break; }
      }
      if (!row) { row = { y: y, parts: [] }; rows.push(row); }
      row.parts.push({ x: x, w: it.width || 0, h: h, str: it.str });
    });
    rows.sort(function (a, b) { return b.y - a.y; });
    return rows.map(function (row) {
      row.parts.sort(function (a, b) { return a.x - b.x; });
      var text = '', end = null;
      row.parts.forEach(function (p) {
        if (end !== null) {
          var gap = p.x - end;
          if (gap > p.h * 0.15 && !/\s$/.test(text) && !/^\s/.test(p.str)) text += ' ';
        }
        text += p.str;
        end = p.x + p.w;
      });
      return { text: text, x: row.parts[0].x };
    }).filter(function (l) { return l.text.trim().length > 0; });
  }

  function readPdf(buffer) {
    if (!window.pdfjsLib) return Promise.reject(new Error('pdf.js did not load. Make sure the vendor folder sits next to index.html.'));
    var task = window.pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      useWorkerFetch: false,
      disableFontFace: true,
      useSystemFonts: false,
      disableAutoFetch: true,
      disableStream: true,
      disableRange: true,
      verbosity: 0
    });
    return task.promise.then(function (pdf) {
      var lines = [];
      var chain = Promise.resolve();
      var pages = pdf.numPages;
      var limit = Math.min(pages, 12);
      for (var n = 1; n <= limit; n++) {
        (function (num) {
          chain = chain.then(function () { return pdf.getPage(num); })
            .then(function (page) { return page.getTextContent(); })
            .then(function (tc) {
              lines = lines.concat(itemsToLines(tc.items));
              lines.push({ text: '', x: 0 });
            });
        })(n);
      }
      return chain.then(function () {
        try { task.destroy(); } catch (e) { /* ignore */ }
        return { lines: lines, pages: pages };
      });
    });
  }

  // ---------- rendering ----------

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function fmt(n) { return (Math.round(n * 10) / 10).toString(); }

  function render(result) {
    $('empty').hidden = true;
    $('report').hidden = false;

    var color = result.score >= 70 ? 'var(--pass)' : result.score >= 50 ? 'var(--warn)' : 'var(--fail)';
    var ring = $('ringFg');
    ring.style.stroke = color;
    ring.style.strokeDashoffset = String(RING_LEN);
    $('scoreNum').textContent = String(result.score);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        ring.style.strokeDashoffset = String(RING_LEN * (1 - result.score / 100));
      });
    });

    $('verdict').textContent = result.verdict;
    var s = result.stats;
    $('stats').textContent = [
      s.source === 'pdf' ? 'PDF' : 'pasted text',
      s.pages ? s.pages + (s.pages === 1 ? ' page' : ' pages') : null,
      s.words + ' words',
      s.bullets + ' bullets'
    ].filter(Boolean).join('  /  ');

    var fixes = $('fixes');
    fixes.textContent = '';
    result.fixes.forEach(function (f) {
      var li = el('li');
      li.appendChild(el('strong', null, f.title));
      li.appendChild(el('span', 'lost', '-' + fmt(f.lost) + ' pts'));
      li.appendChild(el('span', 'tip', f.tip));
      fixes.appendChild(li);
    });

    var wrap = $('checks');
    wrap.textContent = '';
    result.checks.forEach(function (c) {
      var card = el('article', 'check ' + c.status);
      card.setAttribute('data-check', c.id);
      var head = el('div', 'check-head');
      var title = el('div', 'check-title');
      title.appendChild(el('span', 'pip'));
      title.appendChild(el('span', null, c.title));
      head.appendChild(title);
      head.appendChild(el('span', 'check-score', fmt(c.score) + ' / ' + c.max));
      card.appendChild(head);
      var bar = el('div', 'bar'), fill = el('i');
      bar.appendChild(fill);
      card.appendChild(bar);
      card.appendChild(el('p', 'check-summary', c.summary));
      if (c.details.length) {
        var ul = el('ul');
        c.details.forEach(function (d) { ul.appendChild(el('li', null, d)); });
        card.appendChild(ul);
      }
      c.examples.forEach(function (ex) {
        var box = el('div', 'ex');
        box.appendChild(el('q', null, ex.text));
        box.appendChild(el('span', null, ex.note));
        card.appendChild(box);
      });
      wrap.appendChild(card);
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { fill.style.width = Math.round((c.score / c.max) * 100) + '%'; });
      });
    });

    $('rawText').textContent = result.text || '(nothing could be read)';
    window.__lastResult = result; // handy for debugging in the console
  }

  function runText(text) {
    if (!text.trim()) { setStatus('Paste some text or drop a PDF first.', true); return; }
    var result = window.ResumeCheck.analyze(text, { source: 'text' });
    render(result);
    setStatus('Checked pasted text. Score ' + result.score + '/100.');
  }

  function handleFile(file) {
    if (!file) return;
    var name = file.name || 'file';
    var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(name);
    var isTxt = /^text\//.test(file.type) || /\.(txt|md)$/i.test(name);
    if (!isPdf && !isTxt) {
      setStatus('That file type is not supported. Use a PDF, or paste the text.', true);
      return;
    }
    if (file.size > 25 * 1024 * 1024) { setStatus('That file is over 25 MB. A resume should be far smaller.', true); return; }
    setStatus('Reading ' + name + ' on this page...');
    var reader = new FileReader();
    reader.onerror = function () { setStatus('Could not read that file.', true); };
    reader.onload = function () {
      if (isTxt) {
        paste.value = String(reader.result);
        runText(paste.value);
        return;
      }
      readPdf(reader.result).then(function (out) {
        var result = window.ResumeCheck.analyze(out.lines, { source: 'pdf', pages: out.pages });
        render(result);
        setStatus('Checked ' + name + '. Score ' + result.score + '/100.');
      }).catch(function (err) {
        var msg = err && err.name === 'PasswordException'
          ? 'That PDF is password protected. Remove the password and try again.'
          : 'Could not read that PDF (' + ((err && err.message) || 'unknown error') + '). Try pasting the text instead.';
        setStatus(msg, true);
      });
    };
    if (isTxt) reader.readAsText(file); else reader.readAsArrayBuffer(file);
  }

  // ---------- events ----------

  drop.addEventListener('click', function () { fileInput.click(); });
  drop.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener('change', function () {
    handleFile(fileInput.files[0]);
    fileInput.value = '';
  });
  ['dragenter', 'dragover'].forEach(function (t) {
    window.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach(function (t) {
    window.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('over'); });
  });
  window.addEventListener('drop', function (e) {
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleFile(f);
  });

  $('checkBtn').addEventListener('click', function () { runText(paste.value); });
  $('sampleBtn').addEventListener('click', function () { paste.value = SAMPLE; runText(SAMPLE); });
  $('clearBtn').addEventListener('click', function () {
    paste.value = '';
    $('report').hidden = true;
    $('empty').hidden = false;
    setStatus('');
  });

  // ---------- privacy note ----------

  function countOutside() {
    var n = 0;
    try {
      performance.getEntriesByType('resource').forEach(function (e) {
        var u = new URL(e.name, location.href);
        if ((u.protocol === 'http:' || u.protocol === 'https:') && u.host !== location.host) n++;
      });
    } catch (e) { /* ignore */ }
    return n;
  }
  function refreshPrivacy() {
    var n = countOutside();
    $('outsideCount').textContent = String(n);
    $('loadedFrom').textContent = location.protocol === 'file:' ? 'a file on this computer' : location.origin;
    // The headline only keeps saying 0 if the browser's own log agrees.
    if (n > 0) $('bytesSent').textContent = n + ' outside request(s) seen';
  }
  $('privacyBtn').addEventListener('click', function () {
    var panel = $('privacyPanel');
    panel.hidden = !panel.hidden;
    this.setAttribute('aria-expanded', String(!panel.hidden));
    refreshPrivacy();
  });
  refreshPrivacy();
  window.addEventListener('load', refreshPrivacy);
})();

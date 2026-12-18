/*
 * Resume Check (local) - scoring rules.
 * Pure functions, no DOM, no network. Works in the browser (window.ResumeCheck)
 * and in Node (module.exports) so the rules can be unit tested.
 */
(function (root) {
  'use strict';

  var ACTION_VERBS = (
    'accelerated achieved acquired adapted administered advised analyzed architected automated ' +
    'boosted built captured championed coached collaborated completed composed conducted consolidated ' +
    'contributed converted coordinated created cut debugged decreased defined delivered deployed designed ' +
    'developed devised diagnosed directed doubled drafted drove earned edited eliminated engineered enhanced ' +
    'established evaluated executed expanded facilitated fixed formed founded generated grew guided hired ' +
    'identified implemented improved increased influenced initiated instructed integrated introduced ' +
    'launched led lowered maintained managed mapped mentored merged migrated modeled modernized monitored ' +
    'negotiated onboarded operated optimized orchestrated organized overhauled oversaw partnered performed ' +
    'pioneered pitched planned prepared presented prioritized processed produced programmed prototyped ' +
    'published raised ran rebuilt recruited redesigned reduced refactored released replaced researched ' +
    'resolved restructured revamped reviewed saved scaled secured served shipped simplified sold solved ' +
    'spearheaded standardized started streamlined strengthened supervised supported taught tested tracked ' +
    'trained transformed translated tripled tutored unified upgraded validated won wrote ' +
    // present tense, for a current role
    'analyze architect automate build coach collaborate coordinate create deliver deploy design develop ' +
    'direct drive engineer implement improve lead maintain manage mentor migrate optimize organize own ' +
    'plan present research run scale ship support teach test train write'
  ).split(/\s+/);
  var VERB_SET = {};
  ACTION_VERBS.forEach(function (v) { VERB_SET[v] = true; });

  var WEAK_OPENERS = /^(responsible for|helped( to| with)?|worked (on|with|in|as)|assisted( with| in)?|participated in|involved in|tasked with|duties includ(ed|e)|in charge of|was |were |did |handled )/i;

  var BUZZWORDS = [
    'team player', 'hard working', 'hardworking', 'hard-working', 'detail oriented', 'detail-oriented',
    'results driven', 'results-driven', 'results oriented', 'results-oriented', 'self starter', 'self-starter',
    'go-getter', 'go getter', 'think outside the box', 'outside the box', 'synergy', 'synergies',
    'proven track record', 'highly motivated', 'self motivated', 'self-motivated', 'fast learner',
    'quick learner', 'passionate', 'dynamic', 'guru', 'ninja', 'rockstar', 'rock star',
    'excellent communication skills', 'strong communication skills', 'strategic thinker',
    'best of breed', 'thought leader', 'value add', 'wear many hats', 'people person',
    'responsible for', 'duties included', 'references available upon request', 'utilized', 'utilize'
  ];

  var SECTION_RULES = [
    { id: 'experience', label: 'Experience', pts: 4, re: /^(work|professional|relevant|industry|technical|internship|employment)?\s*(experience|experiences|employment|work history|employment history)$/i },
    { id: 'education', label: 'Education', pts: 4, re: /^(education|academic background|academics|education and training|education & training)$/i },
    { id: 'skills', label: 'Skills', pts: 4, re: /^(technical|core|key|relevant)?\s*(skills|skills and tools|skills & tools|technologies|tech stack|technical skills and interests|skills and interests|skills & interests|competencies)$/i },
    { id: 'extra', label: 'Projects or Summary', pts: 2, re: /^(personal|selected|side|academic|technical|key)?\s*(projects|summary|profile|objective|professional summary|about|about me|leadership|activities|awards|certifications|publications|volunteering|volunteer experience|extracurriculars|leadership and activities|leadership & activities)$/i }
  ];

  var MONTH_ABBR = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)';
  var MONTH_FULL = '(?:january|february|march|april|june|july|august|september|october|november|december)';
  var DATE_FORMATS = [
    { id: 'Month YYYY (full, like "January 2024")', re: new RegExp('\\b' + MONTH_FULL + '\\.?,?\\s+(?:19|20)\\d{2}\\b', 'gi') },
    { id: 'Mon YYYY (short, like "Jan 2024")', re: new RegExp('\\b' + MONTH_ABBR + '\\.?,?\\s+(?:19|20)\\d{2}\\b', 'gi') },
    { id: 'MM/YYYY (like "01/2024")', re: /\b(?:0?[1-9]|1[0-2])\/(?:19|20)\d{2}\b/g },
    { id: 'YYYY-MM (like "2024-01")', re: /\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])\b/g },
    { id: 'Season YYYY (like "Summer 2024")', re: /\b(?:spring|summer|fall|autumn|winter)\s+(?:19|20)\d{2}\b/gi }
  ];
  var YEAR_RANGE = /\b((?:19|20)\d{2})\s*(?:-|\u2013|\u2014|to)\s*((?:19|20)\d{2}|present|current|now)\b/gi;

  // Bullet markers: common glyphs, private use area (Word symbol fonts), "-" and "*".
  var BULLET_RE = /^\s*(?:[\u2022\u25CF\u25AA\u25A0\u25E6\u25CB\u2023\u2043\u2219\u00B7\u27A2\u27A4\u25BA\u25B8\u2713\u2714\u2192\u00A7\uE000-\uF8FF]|[*\-\u2013\u2014]|o(?=\s{1,3}[A-Z]))\s+(.*)$/;

  function words(s) {
    var m = String(s).match(/[A-Za-z0-9][A-Za-z0-9'+#./&-]*/g);
    return m || [];
  }

  function normalizeHeading(s) {
    return String(s).replace(/[:\u2022|_]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function isHeading(text) {
    var t = normalizeHeading(text);
    if (!t || t.length > 42 || words(t).length > 5) return null;
    for (var i = 0; i < SECTION_RULES.length; i++) {
      if (SECTION_RULES[i].re.test(t)) return SECTION_RULES[i].id;
    }
    return null;
  }

  function hasDate(text) {
    for (var i = 0; i < DATE_FORMATS.length; i++) {
      DATE_FORMATS[i].re.lastIndex = 0;
      if (DATE_FORMATS[i].re.test(text)) return true;
    }
    YEAR_RANGE.lastIndex = 0;
    return YEAR_RANGE.test(text);
  }

  // Accepts a string, or an array of {text, x}. Returns [{text, x}].
  function toLines(input) {
    if (Array.isArray(input)) {
      return input.map(function (l) {
        return { text: String(l.text == null ? '' : l.text).replace(/\s+/g, ' ').trim(), x: typeof l.x === 'number' ? l.x : null };
      });
    }
    return String(input).replace(/\r\n?/g, '\n').split('\n').map(function (raw) {
      var expanded = raw.replace(/\t/g, '    ');
      var indent = expanded.length - expanded.replace(/^\s+/, '').length;
      return { text: expanded.replace(/\s+/g, ' ').trim(), x: indent };
    });
  }

  function extractBullets(lines) {
    var bullets = [];
    var current = null;
    var section = null;
    var fallbackPool = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var text = line.text;
      if (!text) { current = null; continue; }
      var head = isHeading(text);
      if (head) { section = head; current = null; continue; }
      var m = text.match(BULLET_RE);
      if (m && m[1].trim()) {
        current = { text: m[1].trim(), x: line.x, section: section };
        bullets.push(current);
        continue;
      }
      if (current) {
        var startsLower = /^[a-z(]/.test(text);
        var prevOpen = !/[.;:!?]$/.test(current.text);
        var indented = line.x != null && current.x != null && line.x > current.x;
        if (startsLower || (prevOpen && indented && !hasDate(text))) {
          current.text += ' ' + text;
          continue;
        }
        current = null;
      }
      if ((section === 'experience' || section === 'extra') && words(text).length >= 7 && !hasDate(text)) {
        fallbackPool.push({ text: text, x: line.x, section: section });
      }
    }
    if (bullets.length < 3 && fallbackPool.length >= 3) {
      return { bullets: fallbackPool, usedFallback: true };
    }
    return { bullets: bullets, usedFallback: false };
  }

  function clip(s, n) {
    s = String(s);
    return s.length > n ? s.slice(0, n - 1).trim() + '...' : s;
  }

  function firstWord(s) {
    var m = String(s).match(/[A-Za-z][A-Za-z'-]*/);
    return m ? m[0].toLowerCase() : '';
  }

  function statusFor(score, max) {
    var r = max ? score / max : 0;
    if (r >= 0.85) return 'pass';
    if (r >= 0.5) return 'warn';
    return 'fail';
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  // ---------- individual checks ----------

  function checkReadable(ctx) {
    var max = 10, score, summary, details = [];
    if (ctx.source === 'pdf') {
      var perPage = ctx.pages ? ctx.charCount / ctx.pages : ctx.charCount;
      if (ctx.wordCount < 30 || perPage < 150) {
        score = 0;
        summary = 'Almost no selectable text was found in this PDF.';
        details.push('It looks like a scan or an image export. Resume screening software reads text, not pictures.');
        details.push('Fix: export the PDF straight from Word, Google Docs or your LaTeX editor instead of printing and scanning it.');
      } else if (ctx.garbledRatio > 0.2) {
        score = 4;
        summary = 'Text was found but a lot of it came out garbled.';
        details.push('This usually means unusual fonts or icon fonts. Try a standard font and export again.');
      } else {
        score = 10;
        summary = 'The PDF has real, selectable text (' + ctx.wordCount + ' words read).';
      }
    } else {
      score = ctx.wordCount >= 30 ? 10 : 0;
      summary = ctx.wordCount >= 30
        ? 'You pasted text, so there is nothing to scan here. Drop the PDF itself to test this for real.'
        : 'There is not enough text to check.';
    }
    return { id: 'readable', title: 'Text is machine readable', score: score, max: max, summary: summary, details: details, examples: [] };
  }

  function checkContact(ctx) {
    var text = ctx.text, max = 12, score = 0, details = [];
    var email = text.match(/[A-Za-z0-9._%+-]+\s?@\s?[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
    var phone = null;
    var phoneRe = /(?:\+?\d[\d\s().-]{7,}\d)/g, pm;
    while ((pm = phoneRe.exec(text)) !== null) {
      var candidate = pm[0];
      if (/\n/.test(candidate)) continue;
      var digits = candidate.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15) continue;
      if (/^(19|20)\d{2}\s*[-\u2013\u2014]\s*(19|20)\d{2}/.test(candidate.trim())) continue;
      phone = candidate.trim();
      break;
    }
    var linkedin = /linkedin\.com\/(in|pub)\/[A-Za-z0-9\-_%]+/i.test(text);
    var github = /github\.com\/[A-Za-z0-9\-_]+/i.test(text);
    var site = /\b(https?:\/\/|www\.)[^\s]+/i.test(text) || /\b[a-z0-9-]+\.(dev|io|me|com|ca|app|net|org|tech|xyz|co)\b(?!\S*@)/i.test(text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/g, ''));
    if (email) score += 5; else details.push('No email address found. Put it on the first line under your name.');
    if (phone) score += 4; else details.push('No phone number found. Recruiters still call.');
    if (linkedin || github || site) score += 3; else details.push('No link found. Add LinkedIn, GitHub or a portfolio URL as plain text.');
    var found = [];
    if (email) found.push('email');
    if (phone) found.push('phone');
    if (linkedin) found.push('LinkedIn');
    if (github) found.push('GitHub');
    if (!linkedin && !github && site) found.push('website');
    var summary = found.length ? 'Found: ' + found.join(', ') + '.' : 'No contact details found.';
    if (email) {
      var firstLines = ctx.lines.slice(0, Math.max(8, Math.ceil(ctx.lines.length * 0.15))).map(function (l) { return l.text; }).join('\n');
      if (firstLines.indexOf(email[0]) === -1) details.push('Your email is not near the top. Move contact details into the header.');
    }
    return { id: 'contact', title: 'Contact info', score: score, max: max, summary: summary, details: details, examples: [] };
  }

  function checkSections(ctx) {
    var found = {}, max = 14, score = 0, details = [];
    ctx.lines.forEach(function (l) {
      var h = isHeading(l.text);
      if (h) found[h] = true;
    });
    var have = [], missing = [];
    SECTION_RULES.forEach(function (r) {
      if (found[r.id]) { score += r.pts; have.push(r.label); } else { missing.push(r.label); }
    });
    if (missing.length) {
      details.push('Missing or not recognised: ' + missing.join(', ') + '.');
      details.push('Use plain heading words on their own line, like "Experience", "Education", "Skills", "Projects". Creative headings confuse parsers.');
    }
    var summary = have.length ? 'Found headings: ' + have.join(', ') + '.' : 'No standard section headings found.';
    return { id: 'sections', title: 'Section headings', score: score, max: max, summary: summary, details: details, examples: [] };
  }

  function checkBullets(ctx) {
    var b = ctx.bullets, max = 8, details = [], examples = [];
    if (!b.length) {
      return { id: 'bullets', title: 'Bullet points', score: 0, max: max, summary: 'No bullet points found.', details: ['Describe each job or project with 2 to 5 short bullets. Paragraphs get skipped.'], examples: [] };
    }
    var countScore = Math.min(1, b.length / 6) * 4;
    var good = 0;
    b.forEach(function (x) {
      var n = words(x.text).length;
      if (n >= 6 && n <= 32) { good++; }
      else if (examples.length < 3) {
        examples.push({ text: clip(x.text, 150), note: n < 6 ? 'Only ' + n + ' words. Say what you did and what happened.' : n + ' words. Split it or cut it to one or two lines.' });
      }
    });
    var lenScore = (good / b.length) * 4;
    var score = round1(countScore + lenScore);
    if (ctx.usedFallback) details.push('No bullet symbols were found, so long lines under Experience and Projects were treated as bullets.');
    if (b.length < 6) details.push('Only ' + b.length + ' bullets. Aim for at least 6 across the page.');
    if (good < b.length) details.push((b.length - good) + ' of ' + b.length + ' bullets are too short (under 6 words) or too long (over 32 words).');
    return { id: 'bullets', title: 'Bullet points', score: score, max: max, summary: b.length + ' bullets found, ' + good + ' are a good length.', details: details, examples: examples };
  }

  function checkVerbs(ctx) {
    var b = ctx.bullets, max = 14, details = [], examples = [];
    if (!b.length) {
      return { id: 'verbs', title: 'Action verbs', score: 0, max: max, summary: 'No bullets to check.', details: ['Start each bullet with a verb like Built, Led, Reduced or Shipped.'], examples: [] };
    }
    var strong = 0, weak = 0;
    var seen = {};
    b.forEach(function (x) {
      var fw = firstWord(x.text);
      if (WEAK_OPENERS.test(x.text)) {
        weak++;
        if (examples.length < 4) examples.push({ text: clip(x.text, 150), note: 'Weak opener. Lead with what you actually did: Built, Led, Cut, Shipped.' });
      } else if (VERB_SET[fw]) {
        strong++;
        seen[fw] = (seen[fw] || 0) + 1;
      } else if (examples.length < 4) {
        examples.push({ text: clip(x.text, 150), note: 'Starts with "' + (fw || '?') + '". Try starting with an action verb.' });
      }
    });
    var ratio = strong / b.length;
    var score = round1(Math.min(1, ratio / 0.8) * max);
    var repeated = Object.keys(seen).filter(function (k) { return seen[k] >= 4; });
    if (repeated.length) details.push('You start ' + seen[repeated[0]] + ' bullets with "' + repeated[0] + '". Mix up the verbs.');
    if (weak) details.push(weak + ' bullets open with a weak phrase like "Responsible for" or "Helped".');
    details.push('The checker knows about ' + Object.keys(VERB_SET).length + ' common verbs. A good verb that is not on the list will be flagged by mistake.');
    return { id: 'verbs', title: 'Action verbs', score: score, max: max, summary: strong + ' of ' + b.length + ' bullets start with a strong action verb.', details: details, examples: examples };
  }

  function checkNumbers(ctx) {
    var b = ctx.bullets, max = 16, details = [], examples = [];
    if (!b.length) {
      return { id: 'numbers', title: 'Bullets with numbers', score: 0, max: max, summary: 'No bullets to check.', details: ['Add numbers: users, dollars, percent, time saved, team size.'], examples: [] };
    }
    var withNum = 0;
    b.forEach(function (x) {
      var noYears = x.text.replace(/\b(19|20)\d{2}\b/g, '');
      if (/\d/.test(noYears) || /\b(half|doubled|tripled|hundreds|thousands|millions)\b/i.test(noYears)) {
        withNum++;
      } else if (examples.length < 4) {
        examples.push({ text: clip(x.text, 150), note: 'No number. How many, how much, how fast, or for how many people?' });
      }
    });
    var ratio = withNum / b.length;
    var score = round1(Math.min(1, ratio / 0.5) * max);
    if (ratio < 0.5) details.push('Aim for a number in at least half your bullets. You are at ' + Math.round(ratio * 100) + '%.');
    return { id: 'numbers', title: 'Bullets with numbers', score: score, max: max, summary: withNum + ' of ' + b.length + ' bullets include a number.', details: details, examples: examples };
  }

  function checkLength(ctx) {
    var w = ctx.wordCount, max = 10, score, details = [];
    if (w >= 300 && w <= 850) score = 10;
    else if ((w >= 200 && w < 300) || (w > 850 && w <= 1100)) score = 6;
    else score = 2;
    if (w < 300) details.push('That is thin. A full one page resume is usually 300 to 850 words.');
    if (w > 850) details.push('That is long. Cut older or weaker items until it reads in under a minute.');
    if (ctx.pages && ctx.pages > 2) {
      score = Math.min(score, 4);
      details.push(ctx.pages + ' pages. Keep it to 1 page as a student or early career, 2 at most.');
    }
    var summary = w + ' words' + (ctx.pages ? ' on ' + ctx.pages + (ctx.pages === 1 ? ' page' : ' pages') : '') + '.';
    return { id: 'length', title: 'Length', score: score, max: max, summary: summary, details: details, examples: [] };
  }

  function checkBuzzwords(ctx) {
    var lower = ctx.text.toLowerCase().replace(/\s+/g, ' '), max = 8, hits = [], details = [];
    var seenRoot = {};
    BUZZWORDS.forEach(function (bw) {
      var re = new RegExp('(^|[^a-z])' + bw.replace(/[-\s]/g, '[-\\s]') + '([^a-z]|$)', 'i');
      if (re.test(lower)) {
        var key = bw.replace(/[-\s]/g, '');
        if (!seenRoot[key]) { seenRoot[key] = true; hits.push(bw); }
      }
    });
    var score = Math.max(0, max - 2 * hits.length);
    var pronouns = (ctx.text.match(/(^|[\s(])(I|I'm|I've|my|me)(?=[\s,.;:!?)])/gm) || []).length;
    if (pronouns >= 3) {
      score = Math.max(0, score - 2);
      details.push('Found ' + pronouns + ' uses of "I", "my" or "me". Resumes usually drop the pronouns.');
    }
    if (hits.length) {
      details.push('Found: ' + hits.map(function (h) { return '"' + h + '"'; }).join(', ') + '.');
      details.push('These phrases say nothing a recruiter can check. Replace each one with a thing you did that proves it.');
    }
    var summary = hits.length ? hits.length + ' filler ' + (hits.length === 1 ? 'phrase' : 'phrases') + ' found.' : 'No filler phrases found.';
    return { id: 'buzzwords', title: 'Buzzwords and filler', score: score, max: max, summary: summary, details: details, examples: [] };
  }

  function checkDates(ctx) {
    var text = ctx.text, max = 8, details = [];
    var counts = [], total = 0, stripped = text;
    DATE_FORMATS.forEach(function (f) {
      f.re.lastIndex = 0;
      var m = stripped.match(f.re) || [];
      if (m.length) counts.push({ id: f.id, n: m.length, sample: m[0] });
      total += m.length;
      stripped = stripped.replace(f.re, ' ');
    });
    YEAR_RANGE.lastIndex = 0;
    var yr = stripped.match(YEAR_RANGE) || [];
    if (yr.length) { counts.push({ id: 'Year only (like "2022 - 2024")', n: yr.length, sample: yr[0] }); total += yr.length; }
    if (!total) {
      return { id: 'dates', title: 'Date format', score: 0, max: max, summary: 'No dates found.', details: ['Every job and degree needs dates. "Jan 2024 - Aug 2024" is a safe format.'], examples: [] };
    }
    counts.sort(function (a, b) { return b.n - a.n; });
    var share = counts[0].n / total;
    var score;
    if (counts.length === 1) score = 8;
    else if (share >= 0.8) score = 6;
    else score = 3;
    if (counts.length > 1) {
      details.push('You mix ' + counts.length + ' date styles: ' + counts.map(function (c) { return '"' + c.sample + '" (' + c.n + ')'; }).join(', ') + '.');
      details.push('Pick one style and use it everywhere.');
    }
    if (counts[0].id.indexOf('Year only') === 0 && counts.length === 1) {
      score = 6;
      details.push('Only years are shown. Adding months, like "May 2024 - Aug 2024", tells a recruiter how long each role was.');
    }
    var summary = total + ' dates found, mostly ' + counts[0].id + '.';
    return { id: 'dates', title: 'Date format', score: score, max: max, summary: summary, details: details, examples: [] };
  }

  // ---------- main ----------

  /**
   * analyze(input, meta)
   *   input: string, or array of {text, x} lines
   *   meta:  { source: 'pdf' | 'text', pages: number | null }
   */
  function analyze(input, meta) {
    meta = meta || {};
    var lines = toLines(input);
    var text = lines.map(function (l) { return l.text; }).join('\n');
    var allWords = words(text);
    var nonSpace = text.replace(/\s/g, '');
    var odd = (nonSpace.match(/[^\x20-\x7E\u00A0-\u024F\u2010-\u2027\u2030-\u205E\u20A0-\u20BF\u2190-\u21FF\u2500-\u27BF]/g) || []).length;
    var eb = extractBullets(lines);
    var ctx = {
      source: meta.source === 'pdf' ? 'pdf' : 'text',
      pages: meta.pages || null,
      lines: lines,
      text: text,
      wordCount: allWords.length,
      charCount: nonSpace.length,
      garbledRatio: nonSpace.length ? odd / nonSpace.length : 0,
      bullets: eb.bullets,
      usedFallback: eb.usedFallback
    };
    var checks = [
      checkReadable(ctx), checkContact(ctx), checkSections(ctx), checkBullets(ctx), checkVerbs(ctx),
      checkNumbers(ctx), checkLength(ctx), checkBuzzwords(ctx), checkDates(ctx)
    ];
    var total = 0, max = 0;
    checks.forEach(function (c) {
      c.status = statusFor(c.score, c.max);
      total += c.score; max += c.max;
    });
    var unreadable = ctx.wordCount < 30;
    // With almost no text there is nothing to judge, so no points for things like "no buzzwords".
    var score = unreadable ? 0 : Math.round(total);
    var verdict;
    if (unreadable) verdict = 'Could not read enough text to judge this';
    else if (score >= 85) verdict = 'Strong. Polish the small stuff';
    else if (score >= 70) verdict = 'Good base, a few clear fixes';
    else if (score >= 50) verdict = 'Needs work before you send it';
    else verdict = 'Rewrite it with the notes below';
    var fixes = checks
      .filter(function (c) { return c.max - c.score >= 1; })
      .sort(function (a, b) { return (b.max - b.score) - (a.max - a.score); })
      .slice(0, 3)
      .map(function (c) { return { id: c.id, title: c.title, lost: round1(c.max - c.score), tip: c.details[0] || c.summary }; });
    return {
      score: score, max: max, verdict: verdict, unreadable: unreadable, checks: checks, fixes: fixes,
      stats: { words: ctx.wordCount, pages: ctx.pages, bullets: ctx.bullets.length, source: ctx.source },
      text: text
    };
  }

  var api = { analyze: analyze, _internal: { toLines: toLines, extractBullets: extractBullets, isHeading: isHeading, hasDate: hasDate } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ResumeCheck = api;
})(typeof window !== 'undefined' ? window : globalThis);

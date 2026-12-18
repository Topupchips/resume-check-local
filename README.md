# Resume Check (local)

A resume checker that runs in your browser, from one folder, on your own machine.
Drop a PDF or paste the text and you get a score out of 100 with the exact lines to fix.
Your resume is never uploaded. There is no server.

## Run it

1. Download this repo (green **Code** button, then **Download ZIP**) and unzip it.
2. Double-click `index.html`.
3. Drop your resume PDF on the page, or paste the text and press **Check pasted text**.

No install, no account, no build step. `sample/sample-resume.pdf` is a made-up resume you can try first.

## What it checks

| Check | Points |
| --- | --- |
| The PDF has real text (not a scan) | 10 |
| Contact info: email, phone, a link | 12 |
| Section headings: Experience, Education, Skills, Projects or Summary | 14 |
| Bullet points: enough of them, sensible length | 8 |
| Bullets start with an action verb | 14 |
| Bullets include a number | 16 |
| Length: word count and pages | 10 |
| Buzzwords and filler phrases | 8 |
| Date format is consistent | 8 |

## How it works

- `vendor/pdfjs/` is Mozilla's pdf.js, saved in this folder. It pulls the text out of your PDF inside the page.
- `analyze.js` is a set of plain rules (regular expressions and word lists) that score the text. You can read every rule.
- `app.js` wires up the drop zone and draws the results.

## "0 bytes sent" is enforced, not promised

`index.html` sets a Content-Security-Policy with `connect-src 'none'` and `default-src 'none'`.
That tells the browser to refuse every fetch, XHR, WebSocket and beacon from the page, and to load
scripts and styles only from this folder. There are no web fonts, no analytics and no CDN links.
Easy way to check for yourself: turn off Wi-Fi and use it, or open the Network tab in DevTools.

## Honest limits

- It is rule based, not AI. It judges structure and wording patterns. It cannot tell if your experience fits a job.
- It is not a copy of any company's applicant tracking system. A high score here is not a promise about any real screening tool.
- The action verb list has about 170 verbs. A good verb that is not on the list gets flagged by mistake.
- Two column layouts can come out with lines merged, which lowers the bullet and heading scores. Open "See the text the checker could read" to see what it saw.
- Scanned PDFs get flagged but not read. There is no OCR.
- PDF and plain text only. No .docx. Export to PDF first.
- English only.
- PDFs that depend on special character maps (some Chinese, Japanese and Korean files) may not extract, because the page is not allowed to fetch anything.
- Tested in Chrome on desktop, from both a double-clicked file and a local web server. Other browsers have not been tested.

## Tests

    node --test

Runs the scoring rules against small fixtures. No dependencies.

## License

MIT, see `LICENSE`. pdf.js is Apache 2.0, see `vendor/pdfjs/LICENSE`.

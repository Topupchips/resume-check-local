# pdf.js (vendored)

These two files are Mozilla's pdf.js, from the npm package `pdfjs-dist` version 6.5.438
(legacy build), licensed under Apache 2.0. See `LICENSE` in this folder.

They were bundled from the package's ES modules into plain scripts so the page works
when you open `index.html` straight from disk:

    npm i pdfjs-dist@6.5.438 esbuild
    npx esbuild node_modules/pdfjs-dist/legacy/build/pdf.mjs --bundle --format=iife --global-name=pdfjsLib --minify --target=es2020 --outfile=pdf.js
    npx esbuild node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs --bundle --format=iife --global-name=pdfjsWorker --minify --target=es2020 --outfile=pdf.worker.js

Nothing else was changed.

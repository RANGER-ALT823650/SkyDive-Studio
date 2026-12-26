// No runtime dependencies. Each build is a self-contained, offline HTML file.
const fs = require('node:fs'),
  path = require('node:path');
const read = (name) => fs.readFileSync(path.join(__dirname, 'src', name), 'utf8');
const html = read('studio.html')
  .replace('/*STYLE*/', () => read('studio.css'))
  .replace('/*SCRIPTS*/', () => ['flow.js', 'landscape.js', 'editor.js', 'export.js'].map(read).join('\n;\n'));
fs.writeFileSync(path.join(__dirname, 'index.html'), html);

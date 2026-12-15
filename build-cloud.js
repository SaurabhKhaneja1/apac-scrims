const fs = require('node:fs')
const path = require('node:path')
const page = require('./page')

const output = path.join(__dirname, 'dist')
fs.mkdirSync(output, { recursive: true })
const html = page().replace('<html lang="en">', '<html lang="en" data-hosted="true">')
if (!html.includes('data-hosted="true"') || /<!--(theme|art)-->/.test(html)) {
  throw new Error('Incomplete hosted page')
}
fs.writeFileSync(path.join(output, 'index.html'), html)
fs.writeFileSync(path.join(output, 'app.js'), page.client())

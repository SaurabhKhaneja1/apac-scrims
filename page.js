const fs = require('node:fs')
const path = require('node:path')
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8')

module.exports = function page() {
  return read('index.html')
    .replace('<!--theme-->', () => read('theme.css'))
    .replace('<!--art-->', () => read('art.svg'))
}

module.exports.client = () => read('admin.js') + '\n' + read('app.js')

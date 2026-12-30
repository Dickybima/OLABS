// Copies the compiled creation code to where the website's /deploy page reads it.
const fs = require('fs')
const path = require('path')
const code = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, `../out/${n}.sol/${n}.json`))).bytecode.object
const pairs = JSON.parse(fs.readFileSync(path.join(__dirname, '../pairs.json')))
fs.writeFileSync(path.join(__dirname, '../../src/lib/contractCode.json'), JSON.stringify({ launchpad: code('OlabsLaunchpad'), router: code('OlabsRouter'), ...pairs }))

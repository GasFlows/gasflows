// Loads the game's engine (everything except the user interface) into Node, in the order index.html loads it.
// The files are classic browser scripts that share one global scope, so they run as scripts, not modules.
// Afterwards the game is on the global SG, as in the browser: SG.E (engine), SG.Market, SG.SM, SG.Inv, SG.PE, SG.FH ...
const fs = require('fs'), vm = require('vm'), path = require('path');
global.window = global;
const JS = path.join(__dirname, '..', 'js');
const FILES = ['data', 'land', 'scenarios', 'market', 'geo', 'engine', 'ops', 'charter', 'brand', 'credit', 'termsheet', 'finhealth', 'repay', 'pe', 'stocks', 'stakes', 'ma',
  'routes', 'miles', 'liner', 'cargo', 'rivals-data', 'rivals', 'traffic'];
for (const f of FILES) vm.runInThisContext(fs.readFileSync(path.join(JS, f + '.js'), 'utf8'), { filename: f + '.js' });
module.exports = { JS, FILES };

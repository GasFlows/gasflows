const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const E = SG.E;
const G = E.newGame({ name: 'A', year: 2012, mode: 'history', capital: 2e8, seed: 2 }); E.starter(G, 'dry');
G.co.shares = 130; G.co.pe = 30; // an old save: 30 of 130 shares sold to a fund before exit terms existed
const G2 = JSON.parse(JSON.stringify(G)); E.step(G2);
const d = G2.co.peDeal; console.log('migrated:', d && d.fund, d && (d.sh / G2.co.shares * 100).toFixed(1) + '%', 'exit', d && SG.fmtMonth(SG.monthIdx(d.end)), 'old field gone', G2.co.pe === undefined);

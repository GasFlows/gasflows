const fs = require('fs'), path = require('path'), vm = require('vm'); require('./load.js');
const G = SG.E.newGame({ name: 'A', year: 2025, mode: 'sim', capital: 1e9, seed: 3 }); const now = () => Number(process.hrtime.bigint()) / 1e6; for (let i = 0; i < 200; i++) SG.E.step(G);
const t = now(); let mx = 0; for (let i = 0; i < 1000; i++) { const a = now(); SG.E.step(G); mx = Math.max(mx, now() - a); } console.log('ms/day', ((now() - t) / 1000).toFixed(2), 'worst', mx.toFixed(0), 'save kB', (JSON.stringify(G).length / 1024).toFixed(0));

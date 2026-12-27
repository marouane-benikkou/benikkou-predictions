import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Model = require('../model.js');
const data = JSON.parse(fs.readFileSync(new URL('../data/leagues.json', import.meta.url), 'utf8'));

let tot = {n:0, correct:0, brier:0, logloss:0, baseCorrect:0, baseBrier:0, homeWins:0, avgP:0};
for (const L of data.leagues) {
  for (const useForm of [false, true]) {
    const bt = Model.backtest(L, {useForm});
    if (!useForm) {
      console.log(`${L.slug.padEnd(6)} n=${String(bt.n).padStart(3)} acc=${(bt.acc*100).toFixed(1)}% brier=${bt.brier.toFixed(3)} log=${bt.logloss.toFixed(3)} | baseline acc=${(bt.baseAcc*100).toFixed(1)}% brier=${bt.baseBrier.toFixed(3)} | home-win=${(bt.homeAcc*100).toFixed(1)}% | avgP=${(bt.avgP*100).toFixed(1)}%`);
      tot.n += bt.n; tot.correct += Math.round(bt.acc*bt.n); tot.brier += bt.brier*bt.n; tot.logloss += bt.logloss*bt.n;
      tot.baseCorrect += Math.round(bt.baseAcc*bt.n); tot.baseBrier += bt.baseBrier*bt.n; tot.homeWins += Math.round(bt.homeAcc*bt.n); tot.avgP += bt.avgP*bt.n;
    } else {
      console.log(`       +form  acc=${(bt.acc*100).toFixed(1)}% brier=${bt.brier.toFixed(3)} log=${bt.logloss.toFixed(3)}`);
    }
  }
}
console.log(`\nALL    n=${tot.n} acc=${(tot.correct/tot.n*100).toFixed(1)}% brier=${(tot.brier/tot.n).toFixed(3)} log=${(tot.logloss/tot.n).toFixed(3)} | baseline acc=${(tot.baseCorrect/tot.n*100).toFixed(1)}% brier=${(tot.baseBrier/tot.n).toFixed(3)} | home ${(tot.homeWins/tot.n*100).toFixed(1)}% | avgP ${(tot.avgP/tot.n*100).toFixed(1)}%`);

// sample forecast + table
const L = data.leagues[0];
const st = Model.buildState(L, null);
const tbl = Model.table(st);
console.log('\nEPL top 6:', tbl.slice(0,6).map(t=>`${t.rank}.${t.ar} ${t.pts}pts xpts=${t.xpts.toFixed(2)} form=${t.formStr}`).join(' | '));
const next = L.matches.filter(m=>m.state!=='post')[0];
const pr = Model.predict(st, next.home, next.away);
console.log(`\nnext: ${pr.home.ar} vs ${pr.away.ar} -> H ${(pr.pH*100).toFixed(0)}% D ${(pr.pD*100).toFixed(0)}% A ${(pr.pA*100).toFixed(0)}% lam ${pr.lamH.toFixed(2)}-${pr.lamA.toFixed(2)} score ${pr.score}`);

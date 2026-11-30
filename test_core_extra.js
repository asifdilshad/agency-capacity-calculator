/* Run: node test_core_extra.js  -- combined role, add-one-person, and the page's worked example. */
const C = require('./capacity-core.js');
let fails = 0;
function ok(cond, msg) { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); }
function near(a, b, e) { return Math.abs(a - b) < (e || 1e-6); }
function mk(o) { return Object.assign({}, C.DEFAULTS, o || {}); }

/* combined: reviewers also manage clients */
let r = C.compute(mk({ combined: 1, reviewers: 2, V: 3, C: 2, ams: 5 }));
const rev = r.base.stages.find(s => s.id === 'rev');
ok(near(rev.hpa, 5, 1e-9), 'combined: review hours per account = V + C = 5');
ok(near(rev.cap, 2 * 130 / 5, 1e-9), 'combined: review capacity = 2*130/5 = 52');
ok(r.base.stages.find(s => s.id === 'am').status === 'skipped', 'combined: account manager stage skipped even if ams > 0');
ok(r.base.headcount === 4 + 2, 'combined: headcount ignores account managers');
ok(rev.name === 'Review and client management', 'combined: stage is renamed');
ok(near(r.base.marginNow.cost, 4 * 1500 + 2 * 3000, 1e-9), 'combined: team cost ignores account managers');
const sepProd = C.compute(mk({ combined: 0, reviewers: 2, V: 3, C: 2, ams: 1 }));
ok(sepProd.base.stages.find(s => s.id === 'am').status === 'active', 'not combined: account manager stage is active');

/* combined + scenario: rule checking only reduces the review part, not client management */
r = C.compute(mk({ combined: 1, reviewers: 2, V: 4, C: 2, ruleShare: 50, shareMoved: 100 }));
const sv = r.scenario.stages.find(s => s.id === 'rev');
ok(near(sv.hpa, 4 * 0.5 + 2, 1e-9), 'combined scenario: (V x 0.5) + C = 4');
ok(near(r.base.stages.find(s => s.id === 'rev').hpa, 6, 1e-9), 'combined base: V + C = 6');

/* combined with no reviewers: nothing staffed */
r = C.compute(mk({ combined: 1, reviewers: 0, ams: 3, producers: 0, P: 0, R: 0 }));
ok(r.base.state === 'empty', 'combined with no reviewers or producers -> empty state');

/* combined does not change non-combined results */
const a = C.compute(mk());
const b = C.compute(mk({ combined: 0 }));
ok(a.base.max === b.base.max, 'combined flag defaults to off');

/* addOneAll */
r = C.compute(mk());
ok(r.addOne.length === 3, 'add-one list has one entry per active stage');
ok(r.addOne.filter(x => x.isLimit).length === 1 && r.addOne.find(x => x.isLimit).stage.id === 'prod', 'only the limiting stage is flagged');
ok(r.addOne.find(x => x.stage.id === 'rev').gain === 0, 'adding a reviewer when production limits changes nothing');
ok(r.addOne.find(x => x.stage.id === 'prod').gain > 0, 'adding a producer adds capacity');
r = C.compute(mk({ combined: 1 }));
ok(r.addOne.length === 2 && !r.addOne.some(x => x.stage.id === 'am'), 'combined: no add-one entry for account managers');
r = C.compute(mk({ producers: 0, reviewers: 0, ams: 0, P: 0, R: 0, V: 0, C: 0 }));
ok(Array.isArray(r.addOne) && r.addOne.length === 0, 'empty state: add-one list is empty');

/* a blank or invalid account-manager field is ignored when reviewers also manage clients */
r = C.compute(mk({ combined: 1, ams: NaN }));
ok(Object.keys(r.errors).length === 0 && r.base.state === 'ok', 'combined: invalid account-manager value does not block results');
r = C.compute(mk({ combined: 0, ams: NaN }));
ok(r.errors.ams, 'not combined: invalid account-manager value is still an error');
r = C.compute(mk({ combined: 1, ams: 3.5 }));
ok(Object.keys(r.errors).length === 0, 'combined: fractional account managers ignored');

/* The page's worked example, with the new hours */
const ex = mk({ producers: 8, reviewers: 1, ams: 1, H: 130, P: 20, R: 4, V: 6, C: 4, ruleShare: 60,
  fee: 1500, costP: 2000, costR: 3500, costA: 2500, tools: 100, current: 24, shareMoved: 80, addedMin: 20 });
r = C.compute(ex);
const [p, rv, am] = r.base.stages;
ok(near(p.cap, 8 * 130 / 24, 1e-9) && near(p.perPerson, 130 / 24, 1e-9), 'example: production 43.3 accounts, 5.4 per producer');
ok(near(rv.cap, 130 / 6, 1e-9), 'example: review 21.7 accounts');
ok(near(am.cap, 32.5, 1e-9), 'example: client management 32.5 accounts');
ok(r.base.max === 18 && r.base.bottleneck.id === 'rev', 'example: 18 accounts, review is the limit');
ok(r.base.over && r.base.over.accounts === 6 && near(r.base.over.extraHours, 14, 1e-9), 'example: 6 over, 14 hours short');
ok(near(r.base.util.rev, 144 / 130, 1e-9), 'example: review 110.8% used at 24 accounts');
ok(r.scenario.max === 27 && r.scenario.bottleneck.id === 'am', 'example after: 27 accounts, client management is next');
ok(near(r.scenario.hours.V, 3.12, 1e-9) && near(r.scenario.hours.P, 20 + 20 / 60, 1e-9), 'example after: V = 3.12, P = 20.33');
const hv = C.evaluate(ex, C.baseHours(ex), { reviewers: 2 });
ok(hv.max === 27 && hv.bottleneck.id === 'am', 'example with a second reviewer: 27, then client management');
ok(near(hv.marginCap.cost, 25500, 1e-9), 'example with a second reviewer: team cost 25,500');
ok(near(r.scenario.marginCap.perAccount, (27 * 1400 - 22000) / 27, 1e-9), 'example after: margin per account at 27 accounts');

console.log(fails ? ('\n' + fails + ' FAILED') : '\nALL PASSED');
process.exit(fails ? 1 : 0);

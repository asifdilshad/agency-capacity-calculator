/* Run: node test_core.js  -- exercises the six cases from the build spec plus extras. */
const C = require('./capacity-core.js');
let fails = 0;
function ok(cond, msg) { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); }
function near(a, b, e) { return Math.abs(a - b) < (e || 1e-6); }
function mk(over) { return Object.assign({}, C.DEFAULTS, over || {}); }
function noBadNumbers(o, path) {
  path = path || 'result';
  if (typeof o === 'number') { if (isNaN(o)) { fails++; console.log('FAIL NaN at', path); } return; }
  if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (k !== 'stages' || true) noBadNumbers(o[k], path + '.' + k); });
}

/* (a) defaults */
let r = C.compute(mk());
ok(Object.keys(r.errors).length === 0, 'defaults validate');
const b = r.base;
ok(near(b.stages[0].cap, 4 * 130 / 13.5, 1e-9), 'prod cap = 520/13.5');
ok(near(b.stages[1].cap, 260 / 3, 1e-9), 'rev cap = 260/3');
ok(near(b.stages[2].cap, 65, 1e-9), 'am cap = 65');
ok(b.max === Math.floor((520 / 13.5) * 0.85), 'max accounts = floor(38.52*0.85)=32 -> ' + b.max);
ok(b.bottleneck.id === 'prod' && b.bottlenecks.length === 1, 'production is the sole bottleneck');
ok(near(b.util.prod, 20 * 13.5 / 520, 1e-9), 'prod utilization now');
ok(near(b.marginNow.margin, 20 * 1900 - (4 * 1500 + 2 * 3000 + 2000), 1e-9), 'margin now = 38000-14000 = 24000');
ok(near(b.marginNow.pct, 24000 / 40000, 1e-9), 'margin pct 60%');
ok(r.hire && r.hire.stage.id === 'prod' && r.hire.after.max > b.max, 'hire test adds capacity at production');
ok(!r.scenarioActive, 'scenario inactive by default');
ok(r.scenario.max === b.max, 'scenario equals base when nothing moved');
noBadNumbers(r);

/* (b) 0 reviewers */
r = C.compute(mk({ reviewers: 0 }));
ok(r.base.stages[1].status === 'skipped', '0 reviewers -> review stage skipped');
ok(r.base.state === 'ok' && r.base.bottleneck.id === 'prod', '0 reviewers -> production still limits');
ok(r.base.util.rev === null, 'skipped stage has null utilization');
noBadNumbers(r);

/* (c) current accounts = 60 */
r = C.compute(mk({ current: 60 }));
ok(r.base.over && r.base.over.accounts === 60 - r.base.max, 'over capacity by ' + (60 - r.base.max));
ok(r.base.over.extraHours > 0 && near(r.base.over.extraHours, 60 * 13.5 - 520, 1e-9), 'extra hours = 810-520 = 290');
ok(r.rec.book === true, 'over capacity -> book CTA');
noBadNumbers(r);
r = C.compute(mk({ current: 35 }));
ok(r.base.over && r.base.over.extraHours === 0, 'between threshold and full: over flag but 0 extra hours');

/* (d) fee below cost */
r = C.compute(mk({ fee: 500 }));
ok(r.base.marginNow.margin < 0 && r.base.marginNow.pct < 0, 'negative margin when fee < cost');
ok(r.rec.book === true, 'negative margin -> book CTA');
noBadNumbers(r);

/* (e) all zeros */
r = C.compute(mk({ producers: 0, reviewers: 0, ams: 0, P: 0, R: 0, V: 0, C: 0 }));
ok(Object.keys(r.errors).length === 0 && r.base.state === 'empty', 'all zero -> empty state');
ok(r.hire === null && r.rec === null, 'no hire test or recommendation in empty state');
noBadNumbers(r);
r = C.compute(mk({ P: 0, R: 0, V: 0, C: 0 }));
ok(Object.keys(r.errors).length === 0 === false, 'producers>0 with P=0 is rejected');
r = C.compute(mk({ producers: 0, reviewers: 2, V: 0, C: 0, ams: 0 }));
ok(r.base.state === 'nolimit', 'only an unlimited stage -> no finite limit');
noBadNumbers(r);

/* (f) shareMoved 100% with ruleShare 50% */
r = C.compute(mk({ shareMoved: 100, ruleShare: 50 }));
ok(near(r.scenario.hours.V, 1.5, 1e-9), 'newV = 3*(1-0.5) = 1.5');
ok(r.scenarioActive, 'scenario active');
r = C.compute(mk({ shareMoved: 100, ruleShare: 50, addedMin: 30 }));
ok(near(r.scenario.hours.P, 12.5, 1e-9), 'newP = 12 + 30/60 = 12.5');

/* tie within 5% names both */
r = C.compute(mk({ producers: 4, reviewers: 2, ams: 2, P: 11.5, R: 0, V: 2.9, C: 2 }));
/* prod 520/11.5=45.2 ; rev 260/2.9=89.7 ; am 260/2=130 -> single */
ok(r.base.bottlenecks.length === 1, 'clear bottleneck is single');
r = C.compute(mk({ producers: 1, reviewers: 1, ams: 1, H: 100, P: 10, R: 0, V: 10.4, C: 1 }));
/* prod 10 ; rev 9.615 -> within 5% */
ok(r.base.bottlenecks.length === 2, 'two stages within 5% are both named');

/* unlimited stage with staff but 0 hours */
r = C.compute(mk({ C: 0 }));
ok(r.base.stages[2].status === 'unlimited' && r.base.max > 0, 'staffed stage with 0 hours is unlimited, not a divide-by-zero');
noBadNumbers(r);

/* validation */
r = C.compute(mk({ producers: -1 }));
ok(r.errors.producers, 'negative rejected');
r = C.compute(mk({ producers: 2.5 }));
ok(r.errors.producers, 'fractional headcount rejected');
r = C.compute(mk({ H: NaN }));
ok(r.errors.H, 'NaN rejected');
r = C.compute(mk({ slack: 40 }));
ok(r.errors.slack, 'slack below 50 rejected');
r = C.compute(mk({ current: 0 }));
ok(r.base.marginNow.perAccount === null && r.base.marginNow.pct === null, '0 current accounts -> no per-account margin, no NaN');
noBadNumbers(r);

/* worked example used on the page */
const ex = mk({ producers: 8, reviewers: 1, ams: 1, H: 130, P: 10, R: 2, V: 4, C: 2, ruleShare: 60,
  fee: 1500, costP: 2000, costR: 3500, costA: 2500, tools: 100, current: 24, shareMoved: 80, addedMin: 20 });
r = C.compute(ex);
console.log('example base max', r.base.max, 'bottleneck', r.base.bottleneck.name, 'scenario max', r.scenario.max,
  'scenario bottlenecks', r.scenario.bottlenecks.map(s => s.name).join('+'));

console.log(fails ? ('\n' + fails + ' FAILED') : '\nALL PASSED');
process.exit(fails ? 1 : 0);

/* Agency capacity calculator: pure calculation core (no DOM).
   Inlined into the page by build_capacity_calculator.py and unit-tested by test_core.js. */
var CapCore = (function () {
  'use strict';

  var STAGES = [
    { id: 'prod', role: 'producer', people: 'producers' },
    { id: 'rev', role: 'senior reviewer', people: 'reviewers' },
    { id: 'am', role: 'account manager', people: 'ams' }
  ];

  var DEFAULTS = {
    producers: 4, reviewers: 2, ams: 1, H: 130,
    P: 12, R: 1.5, V: 3, C: 2,
    ruleShare: 50,
    fee: 2000, costP: 1500, costR: 3000, costA: 2000, tools: 100,
    current: 20,
    shareMoved: 0, addedMin: 0,
    slack: 85,
    combined: 0
  };

  /* Limits used for validation. int = whole number. `combined` is a checkbox and always valid. */
  var RULES = {
    producers: { label: 'Producers', min: 0, max: 200, int: true },
    reviewers: { label: 'Senior reviewers', min: 0, max: 50, int: true },
    ams: { label: 'Account managers', min: 0, max: 50, int: true },
    H: { label: 'Productive hours per person', min: 1, max: 200 },
    P: { label: 'Production hours', min: 0, max: 1000 },
    R: { label: 'Rework hours', min: 0, max: 1000 },
    V: { label: 'Senior review hours', min: 0, max: 1000 },
    C: { label: 'Client management hours', min: 0, max: 1000 },
    ruleShare: { label: 'Rule-checking share', min: 0, max: 100 },
    fee: { label: 'Monthly fee', min: 0, max: 10000000 },
    costP: { label: 'Producer cost', min: 0, max: 10000000 },
    costR: { label: 'Reviewer cost', min: 0, max: 10000000 },
    costA: { label: 'Account manager cost', min: 0, max: 10000000 },
    tools: { label: 'Tools and overhead', min: 0, max: 10000000 },
    current: { label: 'Current accounts', min: 0, max: 100000, int: true },
    shareMoved: { label: 'Share moved', min: 0, max: 100 },
    addedMin: { label: 'Self-check minutes', min: 0, max: 600 },
    slack: { label: 'Slack threshold', min: 50, max: 100 }
  };

  function stageName(id, combined) {
    if (id === 'prod') return 'Production';
    if (id === 'rev') return combined ? 'Review and client management' : 'Senior review';
    return 'Client management';
  }

  /* Returns {} when valid, otherwise {field: message}. Values must already be numbers or NaN. */
  function validate(v) {
    var errs = {};
    Object.keys(RULES).forEach(function (k) {
      if (k === 'ams' && v.combined) return;
      var r = RULES[k], x = v[k];
      if (typeof x !== 'number' || !isFinite(x)) { errs[k] = 'Enter a number.'; return; }
      if (x < r.min) { errs[k] = 'Must be ' + r.min + ' or more.'; return; }
      if (x > r.max) { errs[k] = 'Must be ' + r.max + ' or less.'; return; }
      if (r.int && Math.floor(x) !== x) { errs[k] = 'Use a whole number.'; }
    });
    if (!errs.producers && !errs.P && v.producers > 0 && !(v.P > 0)) {
      errs.P = 'Enter production hours above 0 when you have producers.';
    }
    return errs;
  }

  /* Capacity of each stage for one scenario. v is already normalised, hours = {P, R, V, C}. */
  function stages(v, hours) {
    var perAccount = { prod: hours.P + hours.R, rev: hours.V, am: hours.C };
    return STAGES.map(function (s) {
      var people = v[s.people], hpa = perAccount[s.id], st;
      if (people <= 0) st = 'skipped';
      else if (hpa <= 0) st = 'unlimited';
      else st = 'active';
      var cap = st === 'active' ? (people * v.H) / hpa : (st === 'unlimited' ? Infinity : null);
      return {
        id: s.id, name: stageName(s.id, v.combined), role: s.role, people: people, hpa: hpa,
        status: st, cap: cap, perPerson: st === 'active' ? v.H / hpa : null,
        available: people * v.H
      };
    });
  }

  function costOf(v, people) {
    return people.producers * v.costP + people.reviewers * v.costR + people.ams * v.costA;
  }

  function margin(v, accounts, people) {
    var cost = costOf(v, people);
    var revenue = accounts * v.fee;
    var m = accounts * (v.fee - v.tools) - cost;
    return {
      cost: cost, revenue: revenue, margin: m,
      perAccount: accounts > 0 ? m / accounts : null,
      pct: revenue > 0 ? m / revenue : null
    };
  }

  /* Full evaluation of one scenario. When v.combined is set, the senior reviewers also run client
     management: account managers are ignored and client management hours are added to review hours. */
  function evaluate(v, hours, peopleOverride) {
    var vv = Object.assign({}, v, peopleOverride || {});
    var hh = { P: hours.P, R: hours.R, V: hours.V, C: hours.C };
    if (vv.combined) {
      vv.ams = 0;
      hh.V = hh.V + hh.C;
      hh.C = 0;
    }
    var st = stages(vv, hh);
    var finite = st.filter(function (s) { return s.status === 'active'; });
    var staffed = st.filter(function (s) { return s.status !== 'skipped'; });
    var out = { stages: st, hours: hours, v: vv };
    var slack = v.slack / 100;
    out.headcount = vv.producers + vv.reviewers + vv.ams;

    if (!staffed.length) { out.state = 'empty'; return out; }
    if (!finite.length) { out.state = 'nolimit'; return out; }

    var minCap = Math.min.apply(null, finite.map(function (s) { return s.cap; }));
    out.state = 'ok';
    out.minCap = minCap;
    out.max = Math.floor(minCap * slack + 1e-9);
    out.bottlenecks = finite.filter(function (s) { return s.cap <= minCap * 1.05 + 1e-9; })
      .sort(function (a, b) { return a.cap - b.cap; });
    out.bottleneck = out.bottlenecks[0];
    out.util = {};
    st.forEach(function (s) {
      if (s.status === 'active') out.util[s.id] = (v.current * s.hpa) / s.available;
      else if (s.status === 'unlimited') out.util[s.id] = 0;
      else out.util[s.id] = null;
    });
    out.headroom = out.max - v.current;
    out.perPerson = out.headcount > 0 ? out.max / out.headcount : null;
    out.marginNow = margin(v, v.current, vv);
    out.marginCap = margin(v, out.max, vv);
    /* Over capacity: more current accounts than the threshold-adjusted maximum. */
    if (v.current > out.max) {
      var b = out.bottleneck;
      var needed = v.current * b.hpa;
      out.over = {
        accounts: v.current - out.max,
        stage: b,
        needed: needed,
        available: b.available,
        extraHours: Math.max(0, needed - b.available),
        utilization: needed / b.available
      };
    }
    return out;
  }

  function peopleKey(stageId) {
    return stageId === 'prod' ? 'producers' : (stageId === 'rev' ? 'reviewers' : 'ams');
  }

  /* Add one person to a stage and recompute. */
  function addOne(v, hours, stage) {
    var key = peopleKey(stage.id);
    var bump = {}; bump[key] = v[key] + 1;
    return evaluate(v, hours, bump);
  }

  /* Hire test: one more person on the bottleneck stage. */
  function hireTest(v, hours) {
    var base = evaluate(v, hours);
    if (base.state !== 'ok') return null;
    var s = base.bottleneck;
    var after = addOne(v, hours, s);
    if (after.state !== 'ok') return null;
    return { stage: s, after: after, gain: after.max - base.max };
  }

  /* "What if I add one person?" for every active stage. */
  function addOneAll(v, hours) {
    var base = evaluate(v, hours);
    if (base.state !== 'ok') return [];
    var list = [];
    base.stages.forEach(function (s) {
      if (s.status !== 'active') return;
      var after = addOne(v, hours, s);
      if (after.state !== 'ok') return;
      list.push({
        stage: s, key: peopleKey(s.id), after: after, gain: after.max - base.max,
        isLimit: base.bottlenecks.some(function (b) { return b.id === s.id; })
      });
    });
    return list;
  }

  /* Rule-checking scenario. */
  function scenarioHours(v) {
    var moved = (v.shareMoved / 100) * (v.ruleShare / 100);
    return {
      P: v.P + v.addedMin / 60,
      R: v.R,
      V: v.V * (1 - moved),
      C: v.C
    };
  }

  function baseHours(v) { return { P: v.P, R: v.R, V: v.V, C: v.C }; }

  /* Which single recommendation to show. */
  function recommend(v, res) {
    if (res.state !== 'ok') return null;
    var b = res.bottleneck.id;
    var rec = { stage: b };
    if (b === 'prod') rec.reworkHeavy = v.R > 0.2 * v.P;
    rec.book = !!res.over || (res.marginNow.pct !== null && res.marginNow.pct < 0);
    return rec;
  }

  function compute(input) {
    var v = Object.assign({}, input, { combined: input.combined ? 1 : 0 });
    var errs = validate(v);
    if (Object.keys(errs).length) return { errors: errs };
    var base = evaluate(v, baseHours(v));
    var scen = evaluate(v, scenarioHours(v));
    return {
      errors: {},
      base: base,
      scenario: scen,
      scenarioActive: v.shareMoved > 0 || v.addedMin > 0,
      hire: hireTest(v, baseHours(v)),
      addOne: addOneAll(v, baseHours(v)),
      rec: recommend(v, base)
    };
  }

  return {
    STAGES: STAGES, DEFAULTS: DEFAULTS, RULES: RULES,
    validate: validate, evaluate: evaluate, compute: compute,
    hireTest: hireTest, addOneAll: addOneAll,
    scenarioHours: scenarioHours, baseHours: baseHours, recommend: recommend
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = CapCore;

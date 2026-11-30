// Usage: node example.js
// An example agency with 8 producers, 1 senior reviewer and 1 account manager.
// These are illustrative numbers, not benchmarks. Replace them with your own log.
const Cap = require('./capacity-core.js');

const result = Cap.compute(
  Object.assign({}, Cap.DEFAULTS, {
    producers: 8,
    reviewers: 1,
    ams: 1,
    H: 130, // productive hours per person per month
    P: 20, // production hours per account per month
    R: 4, // rework hours per account per month
    V: 6, // senior review hours per account per month
    C: 4, // client management hours per account per month
    current: 24, // accounts you serve today
  })
);

if (Object.keys(result.errors).length) {
  console.log('Fix these inputs:', result.errors);
  process.exit(1);
}

const base = result.base;
console.log('Most accounts the team can hold (at the slack threshold):', base.max);
console.log('Bottleneck stage:', base.bottleneck.name);
base.stages.forEach(function (s) {
  console.log(
    '  ' + s.name + ': capacity ' + s.cap.toFixed(1) + ' accounts, utilization now ' +
      Math.round(base.util[s.id] * 100) + '%'
  );
});
console.log('Headroom against current accounts:', base.headroom);
if (result.hire) {
  console.log('One more person at the bottleneck adds', result.hire.gain, 'accounts.');
}

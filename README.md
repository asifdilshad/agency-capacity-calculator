# Agency capacity calculator

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24683662.svg)](https://doi.org/10.5281/zenodo.24683662)

Find the bottleneck stage in an SEO, AEO or GEO agency's delivery process, and how many accounts the team can hold before something breaks.

This is the calculation core behind the [agency capacity calculator](https://asifdilshad.com/tools/agency-capacity-calculator) on asifdilshad.com. It is plain JavaScript with no dependencies and no DOM, so you can run it in Node, drop it into a page, or read the formulas.

## The idea

An agency does not run out of capacity everywhere at once. Work flows through stages (production, senior review, client management), and each stage has its own limit. The scarcest stage decides how many accounts you can really serve. Hiring for any other stage does not raise the ceiling.

For each stage:

```
capacity (accounts) = people x productive hours per person / hours per account
```

The bottleneck is the stage with the lowest capacity. The recommended maximum is that capacity multiplied by a slack threshold (85% by default), because a stage running at 100% has no room for rework, sick days or a client emergency.

Background on the method: [SEO agency capacity planning: find the bottleneck before you hire](https://asifdilshad.com/posts/seo-agency-capacity-planning).

## Quick start

```bash
git clone https://github.com/asifdilshad/agency-capacity-calculator.git
cd agency-capacity-calculator
node example.js
```

Tested with Node 24. The code uses only basic JavaScript, so older versions should work too. No install step.

Example output (illustrative numbers, not benchmarks):

```
Most accounts the team can hold (at the slack threshold): 18
Bottleneck stage: Senior review
  Production: capacity 43.3 accounts, utilization now 55%
  Senior review: capacity 21.7 accounts, utilization now 111%
  Client management: capacity 32.5 accounts, utilization now 74%
Headroom against current accounts: -6
One more person at the bottleneck adds 9 accounts.
```

Here 8 producers are not the problem. One senior reviewer is, and adding a second one lifts the ceiling from 18 to 27 accounts.

## Use it in your own code

```js
const Cap = require('./capacity-core.js');

const result = Cap.compute(
  Object.assign({}, Cap.DEFAULTS, {
    producers: 8,
    reviewers: 1,
    ams: 1,
    P: 20, // production hours per account per month
    R: 4, // rework hours per account per month
    V: 6, // senior review hours per account per month
    C: 4, // client management hours per account per month
    current: 24, // accounts today
  })
);

console.log(result.base.max); // most accounts at the slack threshold
console.log(result.base.bottleneck.name); // the stage that limits you
console.log(result.hire); // what one more person at the bottleneck adds
```

`compute(input)` returns `{ errors }` when an input is invalid, otherwise:

| Field | What it holds |
| --- | --- |
| `base` | The scenario for your current numbers: per-stage capacity, utilization, the bottleneck, the maximum, margin now and at capacity. |
| `scenario` | The same evaluation after moving a share of rule-checking review work out of senior review (`shareMoved`, `addedMin`). |
| `hire` | What one more person at the bottleneck stage adds. |
| `addOne` | The same question for every stage, so you can see that other hires add nothing. |
| `rec` | Which single recommendation applies. |

All inputs, defaults and validation limits are in `Cap.DEFAULTS` and `Cap.RULES`.

## Inputs

| Input | Meaning |
| --- | --- |
| `producers`, `reviewers`, `ams` | Headcount per stage: producers, senior reviewers, account managers. |
| `H` | Productive hours per person per month. |
| `P`, `R`, `V`, `C` | Monthly hours per account for production, rework, senior review and client management. |
| `ruleShare` | Percent of senior review time that is rule checking rather than judgment. |
| `shareMoved`, `addedMin` | Scenario: share of rule checking moved earlier, and extra self-check minutes per account in production. |
| `slack` | Slack threshold in percent. Default 85. |
| `fee`, `costP`, `costR`, `costA`, `tools` | Optional margin inputs: monthly fee, cost per person, tools and overhead per account. |
| `current` | Accounts you serve today. |
| `combined` | Set to 1 when the reviewers also run client management. |

The defaults in `capacity-core.js` are placeholders so the code runs. They are not industry benchmarks. Measure your own hours before you trust the output.

## Tests

```bash
npm test
```

Runs `test_core.js` and `test_core_extra.js`. They check the formulas, validation, the combined-role mode, the add-one-person view and a worked example.

## Limits

- It models steady-state monthly hours per account. It does not model seasonality, onboarding spikes or tool changes.
- It treats each stage as one pool of interchangeable people.
- The result is only as good as the hours you feed it.

## License

MIT. See [LICENSE](LICENSE).

## Author

[Asif Dilshad](https://asifdilshad.com), SEO & AEO / GEO operations and fulfillment consultant for agencies.

## Cite this

Dilshad, A. (2026). Agency capacity calculator (v1.0.0) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.24683662

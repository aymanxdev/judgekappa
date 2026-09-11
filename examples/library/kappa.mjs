// Compute agreement on labels you already have, no provider needed.
//   node examples/library/kappa.mjs
import { band, bootstrapCI, cohensKappa, krippendorffsAlpha } from '@aymanx/judgekappa';

const labels = ['pass', 'fail'];

// 50 items: both say pass 20 times, human pass / judge fail 5, human fail / judge pass 10, both fail 15.
const human = [...Array(25).fill('pass'), ...Array(25).fill('fail')];
const judge = [
  ...Array(20).fill('pass'),
  ...Array(5).fill('fail'),
  ...Array(10).fill('pass'),
  ...Array(15).fill('fail'),
];

const k = cohensKappa(human, judge, labels);
const a = krippendorffsAlpha([human, judge], { labels });
const ci = bootstrapCI(
  human.length,
  (idx) =>
    cohensKappa(
      idx.map((i) => human[i]),
      idx.map((i) => judge[i]),
      labels,
    ).kappa,
  { iterations: 2000, seed: 7 },
);

console.log(`accuracy ${k.po.toFixed(3)}   chance ${k.pe.toFixed(3)}`);
console.log(
  `kappa    ${k.kappa.toFixed(3)}   95% ci ${ci.low.toFixed(2)} to ${ci.high.toFixed(2)}   ${band(k.kappa)}`,
);
console.log(`alpha    ${a.alpha.toFixed(3)}`);

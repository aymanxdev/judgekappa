import type { GateConfig } from '../types.js';
import type { Report } from './compute.js';

export interface GateFailure {
  judge: string;
  check: 'kappa' | 'alpha' | 'perCategory' | 'maxLenient';
  category?: string;
  value: number;
  floor: number;
}

export interface GateResult {
  passed: boolean;
  failures: GateFailure[];
  checks: number;
}

/**
 * Compare a report against floors. Every judge is checked; a judge whose
 * metric is undefined (NaN) fails the check, because an unknown kappa is not
 * a passing kappa.
 */
export function evaluateGate(report: Report, gate: GateConfig): GateResult {
  const failures: GateFailure[] = [];
  let checks = 0;
  const below = (value: number, floor: number) => !Number.isFinite(value) || value < floor;
  for (const j of report.judges) {
    if (gate.kappa !== undefined) {
      checks++;
      if (below(j.kappa, gate.kappa)) {
        failures.push({ judge: j.name, check: 'kappa', value: j.kappa, floor: gate.kappa });
      }
    }
    if (gate.alpha !== undefined) {
      checks++;
      if (below(j.alpha, gate.alpha)) {
        failures.push({ judge: j.name, check: 'alpha', value: j.alpha, floor: gate.alpha });
      }
    }
    if (gate.perCategory !== undefined) {
      for (const c of j.perCategory) {
        checks++;
        if (below(c.kappa, gate.perCategory)) {
          failures.push({
            judge: j.name,
            check: 'perCategory',
            category: c.category,
            value: c.kappa,
            floor: gate.perCategory,
          });
        }
      }
    }
    if (gate.maxLenient !== undefined) {
      checks++;
      const share = j.n === 0 ? Number.NaN : j.lenient / j.n;
      if (!Number.isFinite(share) || share > gate.maxLenient) {
        failures.push({ judge: j.name, check: 'maxLenient', value: share, floor: gate.maxLenient });
      }
    }
  }
  return { passed: failures.length === 0, failures, checks };
}

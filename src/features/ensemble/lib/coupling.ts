import type { Grid, Rule } from '../../../shared/types';
import { gridHash } from '../../../shared/grid';
import { evolve, neighborCount } from '../../grid/lib/evolve';
import { edgeCellIndex, mappedSourcePosition } from './edges';
import type {
  CandidateEvidence, EnsembleCandidate, InterfacePort, SolverEvidence,
} from '../model/types';

export interface CouplingProblem {
  size: number;
  grids: Record<'L' | 'R', Grid>;
  rules: Record<'L' | 'R', Rule>;
  /** 仅含 delay === 0 的启用接口。 */
  d0Ports: InterfacePort[];
  /** 每侧每格的固定虚拟邻格增量（来自已送达的延迟内容）。 */
  fixedExtras: Record<'L' | 'R', number[]>;
  candidateCap?: number;
}

export interface RawSolution {
  assignment: Record<string, 0 | 1>;
  grids: Record<'L' | 'R', Grid>;
  events: Record<'L' | 'R', import('../../../shared/types').CellEvent[]>;
  changes: Record<'L' | 'R', number>;
  totalChanges: number;
  wireLines: Record<string, Grid>;
}

export interface CouplingResult {
  status: 'ok' | 'conflict';
  solutions: EnsembleCandidate[];
  evidence: SolverEvidence;
  conflictPortIds: string[];
}

interface Var {
  key: string;
  side: 'L' | 'R';
  index: number;
  oldValue: number;
}

interface Equation {
  varId: number;
  side: 'L' | 'R';
  index: number;
  rule: Rule;
  realCount: number;
  fixedExtra: number;
  oldAlive: number;
  /** 依赖的线变量（去重）。 */
  deps: number[];
  /** 每个落地的同代虚拟位对应一个线变量（保留重复，因多个接口可叠加）。 */
  contribs: number[];
}

const UNASSIGNED = -1;

function fnv1a(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function countChanges(before: Grid, after: Grid): number {
  let total = 0;
  for (let i = 0; i < before.length; i++) if (before[i] !== after[i]) total++;
  return total;
}

function assignmentHash(assignment: Record<string, 0 | 1>): string {
  const keys = Object.keys(assignment).sort();
  return fnv1a(keys.map(key => `${key}=${assignment[key]}`).join(';'));
}

function toCandidate(raw: RawSolution): EnsembleCandidate {
  const leftHash = gridHash(raw.grids.L);
  const rightHash = gridHash(raw.grids.R);
  const evidence: CandidateEvidence = {
    signature: `${leftHash}${rightHash}`,
    totalChanges: raw.totalChanges,
    leftChanges: raw.changes.L,
    rightChanges: raw.changes.R,
    leftHash,
    rightHash,
    assignmentHash: assignmentHash(raw.assignment),
  };
  return { ...raw, signature: evidence.signature, evidence };
}

/**
 * 精确求解同代反馈环。
 *
 * 把所有“被同代接口读取的源边缘细胞”作为布尔变量 V；
 * 每个变量对应一个边缘细胞的本代输出方程（它的邻居数 = 同网格八邻域
 * + 固定延迟增量 + 各同代线位）。自洽解即方程组的不动点 a = Φ(a)。
 *
 * 搜索为带确定性传播的完整 DFS：方程右端在依赖全部赋值后是唯一布尔函数，
 * 传播只强制必然值，不排除任何合法解；分支枚举每个未赋值变量的两种取值，
 * 因此不会像“固定先算一边”或“迭代到稳定”那样漏掉合法解或陷入振荡。
 * 代价为两侧相对上一代的变化总数，分支限界保留全部最小代价并列解。
 */
export function solveCoupling(problem: CouplingProblem): CouplingResult {
  const size = problem.size;
  const cap = problem.candidateCap ?? 12;
  const d0 = problem.d0Ports;

  // 1) 收集变量（同代接口的源边缘细胞，按 侧:索引 去重）。
  const vars: Var[] = [];
  const varIdByKey = new Map<string, number>();
  const sourcePortOfVar = new Map<number, Set<string>>();
  for (const port of d0) {
    for (let i = 0; i < size; i++) {
      const index = edgeCellIndex(port.fromEdge, i, size);
      const key = `${port.from}:${index}`;
      let id = varIdByKey.get(key);
      if (id === undefined) {
        id = vars.length;
        varIdByKey.set(key, id);
        vars.push({ key, side: port.from, index, oldValue: problem.grids[port.from][index] === 1 ? 1 : 0 });
        sourcePortOfVar.set(id, new Set());
      }
      sourcePortOfVar.get(id)!.add(port.id);
    }
  }
  const n = vars.length;

  // 2) 为每侧每格建立同代线贡献表。
  const contribsByCell: Record<'L' | 'R', number[][]> = {
    L: Array.from({ length: size * size }, () => []),
    R: Array.from({ length: size * size }, () => []),
  };
  const targetPortsOfCell: Record<'L' | 'R', Set<string>[]> = {
    L: Array.from({ length: size * size }, () => new Set<string>()),
    R: Array.from({ length: size * size }, () => new Set<string>()),
  };
  for (const port of d0) {
    for (let j = 0; j < size; j++) {
      const targetIndex = edgeCellIndex(port.toEdge, j, size);
      const sourcePos = mappedSourcePosition(port, j, size);
      const sourceIndex = edgeCellIndex(port.fromEdge, sourcePos, size);
      const sourceKey = `${port.from}:${sourceIndex}`;
      const varId = varIdByKey.get(sourceKey);
      if (varId === undefined) throw new Error('同代接口变量构造失败');
      contribsByCell[port.to][targetIndex].push(varId);
      targetPortsOfCell[port.to][targetIndex].add(port.id);
    }
  }

  // 3) 每个变量（源边缘细胞）的输出方程。
  const equations: Equation[] = vars.map((variable, varId) => {
    const x = variable.index % size;
    const y = Math.floor(variable.index / size);
    const grid = problem.grids[variable.side];
    const rule = problem.rules[variable.side];
    const realCount = neighborCount(grid, size, x, y, rule.boundary);
    const contribs = contribsByCell[variable.side][variable.index];
    return {
      varId,
      side: variable.side,
      index: variable.index,
      rule,
      realCount,
      fixedExtra: problem.fixedExtras[variable.side][variable.index] ?? 0,
      oldAlive: grid[variable.index] === 1 ? 1 : 0,
      deps: [...new Set(contribs)],
      contribs,
    };
  });

  const evalEquation = (eq: Equation, a: Int8Array): number => {
    let total = eq.realCount + eq.fixedExtra;
    for (const vid of eq.contribs) if (a[vid] === 1) total += 1;
    return (eq.oldAlive ? eq.rule.survive : eq.rule.birth).includes(total) ? 1 : 0;
  };

  // 4) 权威全量评估：把赋值作为同代虚拟增量，同时复算两边。
  const evaluate = (a: Int8Array): RawSolution => {
    const extras: Record<'L' | 'R', number[]> = {
      L: [...problem.fixedExtras.L],
      R: [...problem.fixedExtras.R],
    };
    for (const port of d0) {
      for (let j = 0; j < size; j++) {
        const targetIndex = edgeCellIndex(port.toEdge, j, size);
        const sourcePos = mappedSourcePosition(port, j, size);
        const sourceIndex = edgeCellIndex(port.fromEdge, sourcePos, size);
        const varId = varIdByKey.get(`${port.from}:${sourceIndex}`)!;
        extras[port.to][targetIndex] += a[varId] === 1 ? 1 : 0;
      }
    }
    const evolvedL = evolve(problem.grids.L, size, problem.rules.L, extras.L);
    const evolvedR = evolve(problem.grids.R, size, problem.rules.R, extras.R);
    const grids = { L: evolvedL.grid, R: evolvedR.grid };
    const events = { L: evolvedL.events, R: evolvedR.events };
    const changes = {
      L: countChanges(problem.grids.L, evolvedL.grid),
      R: countChanges(problem.grids.R, evolvedR.grid),
    };
    const assignment: Record<string, 0 | 1> = {};
    for (let k = 0; k < n; k++) assignment[vars[k].key] = a[k] === 1 ? 1 : 0;
    const wireLines: Record<string, Grid> = {};
    for (const port of d0) {
      const line = Array<number>(size);
      for (let i = 0; i < size; i++) line[i] = grids[port.from][edgeCellIndex(port.fromEdge, i, size)];
      wireLines[port.id] = line;
    }
    return { assignment, grids, events, changes, totalChanges: changes.L + changes.R, wireLines };
  };

  let nodes = 0;
  let feasibleCount = 0;
  let optimalTotal = 0;
  let bestCost = Number.POSITIVE_INFINITY;
  let bestRaw: RawSolution[] = [];

  const propagate = (a: Int8Array, owners: number[] | null): boolean => {
    const ownerSet = owners === null ? null : new Set(owners);
    let changed = true;
    while (changed) {
      changed = false;
      for (let k = 0; k < n; k++) {
        if (ownerSet && !ownerSet.has(k)) continue;
        const eq = equations[k];
        let ready = true;
        for (const dep of eq.deps) {
          if (a[dep] === UNASSIGNED) { ready = false; break; }
        }
        if (!ready) continue;
        const forced = evalEquation(eq, a);
        if (a[k] === UNASSIGNED) {
          a[k] = forced;
          changed = true;
        } else if (a[k] !== forced) {
          return false;
        }
      }
    }
    return true;
  };

  const assignedVariableCost = (a: Int8Array): number => {
    let cost = 0;
    for (let k = 0; k < n; k++) if (a[k] !== UNASSIGNED && a[k] !== vars[k].oldValue) cost++;
    return cost;
  };

  const dfs = (a: Int8Array): void => {
    nodes++;
    if (!propagate(a, null)) return;
    // 安全下界：已赋值变量中与上一代不同的数量（最终总变化不可能更小）。
    if (assignedVariableCost(a) > bestCost) return;
    let branch = -1;
    for (let k = 0; k < n; k++) {
      if (a[k] === UNASSIGNED) { branch = k; break; }
    }
    if (branch === -1) {
      feasibleCount++;
      const raw = evaluate(a);
      if (raw.totalChanges < bestCost) {
        bestCost = raw.totalChanges;
        bestRaw = [raw];
        optimalTotal = 1;
      } else if (raw.totalChanges === bestCost) {
        optimalTotal++;
        if (bestRaw.length < cap) bestRaw.push(raw);
      }
      return;
    }
    // 优先取与上一代相同的值，通常能更早到达低代价解并收紧限界。
    const preferred = vars[branch].oldValue as 0 | 1;
    for (const value of [preferred, (1 - preferred) as 0 | 1]) {
      const next = Int8Array.from(a);
      next[branch] = value;
      dfs(next);
    }
  };

  const startedAt = performance.now();
  dfs(new Int8Array(n).fill(UNASSIGNED));
  const searchMs = performance.now() - startedAt;

  // 5) 无解时按方程依赖图的连通分量定位冲突接口。
  const conflictPortIds: string[] = [];
  if (bestRaw.length === 0) {
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const union = (x: number, y: number) => { parent[find(x)] = find(y); };
    for (let k = 0; k < n; k++) for (const dep of equations[k].deps) union(k, dep);
    const components = new Map<number, number[]>();
    for (let k = 0; k < n; k++) {
      const root = find(k);
      const list = components.get(root) ?? [];
      list.push(k);
      components.set(root, list);
    }
    for (const members of components.values()) {
      // 分量内独立可行性 DFS（传播只看本分量方程）。
      let feasible = false;
      const componentDfs = (a: Int8Array): void => {
        if (feasible) return;
        if (!propagate(a, members)) return;
        let branch = -1;
        for (const k of members) if (a[k] === UNASSIGNED) { branch = k; break; }
        if (branch === -1) { feasible = true; return; }
        for (const value of [0, 1]) {
          const next = Int8Array.from(a);
          next[branch] = value;
          componentDfs(next);
          if (feasible) return;
        }
      };
      componentDfs(new Int8Array(n).fill(UNASSIGNED));
      if (!feasible) {
        for (const k of members) {
          for (const portId of sourcePortOfVar.get(k) ?? []) if (!conflictPortIds.includes(portId)) conflictPortIds.push(portId);
          for (const portId of targetPortsOfCell[vars[k].side][vars[k].index]) if (!conflictPortIds.includes(portId)) conflictPortIds.push(portId);
        }
      }
    }
    // 兜底：任何处于网格级同代环中的接口都视为冲突相关。
    for (const port of d0) {
      const inCycle = d0.some(other => other.id !== port.id && other.from === port.to && other.to === port.from);
      if (inCycle && !conflictPortIds.includes(port.id)) conflictPortIds.push(port.id);
    }
  }

  const candidates = bestRaw.map(toCandidate)
    .sort((a, b) => a.signature.localeCompare(b.signature));
  // 排序后重新截取 cap（DFS 收集时已限 cap，这里保证证据与候选一致）。
  const capped = candidates.slice(0, cap);
  const evidence: SolverEvidence = {
    method: 'csp-exact',
    variableCount: n,
    searchNodes: nodes,
    feasibleCount,
    optimalCount: Number.isFinite(bestCost) ? optimalTotal : 0,
    minChanges: Number.isFinite(bestCost) ? bestCost : -1,
    candidates: capped.map(candidate => candidate.evidence),
    conflictPortIds,
    conflictReason: bestRaw.length === 0
      ? '同代反馈环不存在同时满足两边本代输出的自洽赋值'
      : '',
    searchMs: Math.round(searchMs * 100) / 100,
    tie: Number.isFinite(bestCost) && optimalTotal > 1,
  };

  return {
    status: bestRaw.length === 0 ? 'conflict' : 'ok',
    solutions: capped,
    evidence,
    conflictPortIds,
  };
}

/** 无同代接口时的确定性单步（两边各自独立演化，仅叠加延迟输入）。 */
export function solveIndependent(problem: Omit<CouplingProblem, 'd0Ports' | 'candidateCap'>): CouplingResult {
  const started = performance.now();
  const evolvedL = evolve(problem.grids.L, problem.size, problem.rules.L, problem.fixedExtras.L);
  const evolvedR = evolve(problem.grids.R, problem.size, problem.rules.R, problem.fixedExtras.R);
  const grids = { L: evolvedL.grid, R: evolvedR.grid };
  const events = { L: evolvedL.events, R: evolvedR.events };
  const changes = {
    L: countChanges(problem.grids.L, evolvedL.grid),
    R: countChanges(problem.grids.R, evolvedR.grid),
  };
  const raw: RawSolution = {
    assignment: {},
    grids,
    events,
    changes,
    totalChanges: changes.L + changes.R,
    wireLines: {},
  };
  const candidate = toCandidate(raw);
  const evidence: SolverEvidence = {
    method: 'independent',
    variableCount: 0,
    searchNodes: 0,
    feasibleCount: 1,
    optimalCount: 1,
    minChanges: raw.totalChanges,
    candidates: [candidate.evidence],
    conflictPortIds: [],
    conflictReason: '',
    searchMs: Math.round((performance.now() - started) * 100) / 100,
    tie: false,
  };
  return { status: 'ok', solutions: [candidate], evidence, conflictPortIds: [] };
}

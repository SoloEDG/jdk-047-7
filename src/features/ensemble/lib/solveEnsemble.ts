import type { CellEvent, Grid } from '../../../shared/types';
import type {
  EnsembleCandidate, EnsembleDocument, EnsembleStepResult, GridId, InterfaceFlow,
  TransitMessage,
} from '../model/types';
import { edgeAliveCount, edgeCellIndex, extractEdge, mappedSourcePosition } from './edges';
import { solveCoupling, solveIndependent } from './coupling';

export type TransitQueues = Record<string, TransitMessage[]>;

export interface EnsembleSolve {
  status: 'ok' | 'conflict';
  nextGeneration: number;
  candidates: EnsembleCandidate[];
  evidence: EnsembleStepResult['evidence'];
  conflictPortIds: string[];
  /** 本步按时间语义应当送达的延迟包（求解时已作为固定输入）。 */
  dueDeliveries: { portId: string; message: TransitMessage }[];
  /** 移除已送达包之后的在途队列（提交时再追加新发送）。 */
  queuesAfterDelivery: TransitQueues;
  delayedExtras: Record<GridId, number[]>;
}

export interface EnsembleCommit {
  nextGeneration: number;
  grids: Record<GridId, Grid>;
  events: Record<GridId, CellEvent[]>;
  queuesAfter: TransitQueues;
  flows: InterfaceFlow[];
}

export function cloneQueues(queues: TransitQueues | undefined): TransitQueues {
  const result: TransitQueues = {};
  for (const [portId, messages] of Object.entries(queues ?? {})) {
    result[portId] = messages.map(message => ({ ...message, line: [...message.line] }));
  }
  return result;
}

function zeroExtras(size: number): number[] {
  return Array<number>(size * size).fill(0);
}

/**
 * 计算合奏的一代（不提交状态）。
 *
 * 时间语义：
 * - 当前状态为第 generation 代；本步产出第 generation+1 代。
 * - delay>=1 的接口只消费“确实已送出”且 feedGeneration<=本代产出号 的在途包，
 *   它们是固定历史输入，绝不与同代反馈混用。
 * - delay===0 的接口进入精确不动点求解。
 * 无解时返回 conflict，调用方必须停在本代之前并保留全部队列。
 */
export function solveEnsembleStep(
  doc: EnsembleDocument,
  grids: Record<GridId, Grid>,
  generation: number,
  queuesBefore: TransitQueues,
  options: { candidateCap?: number } = {},
): EnsembleSolve {
  const size = doc.size;
  const nextGeneration = generation + 1;
  const enabled = doc.ports.filter(port => port.enabled);
  const delayedPorts = enabled.filter(port => port.delay >= 1);
  const sameGenerationPorts = enabled.filter(port => port.delay === 0);

  const delayedExtras: Record<GridId, number[]> = { L: zeroExtras(size), R: zeroExtras(size) };
  const queues = cloneQueues(queuesBefore);
  const dueDeliveries: { portId: string; message: TransitMessage }[] = [];

  // 1) 延迟送达：只使用在途队列中真实存在的包。
  for (const port of delayedPorts) {
    const queue = queues[port.id] ?? [];
    const due = queue.filter(message => message.feedGeneration <= nextGeneration);
    const rest = queue.filter(message => message.feedGeneration > nextGeneration);
    queues[port.id] = rest;
    for (const message of due) {
      dueDeliveries.push({ portId: port.id, message });
      for (let j = 0; j < size; j++) {
        const targetIndex = edgeCellIndex(port.toEdge, j, size);
        const sourcePos = mappedSourcePosition(port, j, size);
        if (message.line[sourcePos] === 1) delayedExtras[port.to][targetIndex] += 1;
      }
    }
  }

  const problem = {
    size,
    grids,
    rules: { L: doc.sides.L.rule, R: doc.sides.R.rule },
    fixedExtras: delayedExtras,
    candidateCap: options.candidateCap ?? 12,
  };

  // 2) 同代反馈精确求解；没有同代接口时两边各自确定性演化。
  const result = sameGenerationPorts.length === 0
    ? solveIndependent(problem)
    : solveCoupling({ ...problem, d0Ports: sameGenerationPorts });

  if (result.status === 'conflict') {
    return {
      status: 'conflict',
      nextGeneration,
      candidates: [],
      evidence: result.evidence,
      conflictPortIds: result.conflictPortIds,
      dueDeliveries,
      queuesAfterDelivery: cloneQueues(queuesBefore),
      delayedExtras,
    };
  }

  return {
    status: 'ok',
    nextGeneration,
    candidates: result.solutions,
    evidence: result.evidence,
    conflictPortIds: [],
    dueDeliveries,
    queuesAfterDelivery: queues,
    delayedExtras,
  };
}

/**
 * 提交一个选定候选：生成两边新状态、新在途队列与本代接口流动记录。
 * 延迟接口在本代输出产生后才把新边缘包送入队列（d 代后生效）；
 * 同代接口的流动线直接取自候选解中自洽的输出边缘。
 */
export function commitEnsembleCandidate(
  doc: EnsembleDocument,
  solve: EnsembleSolve,
  candidate: EnsembleCandidate,
  generation: number,
): EnsembleCommit {
  const nextGeneration = generation + 1;
  const size = doc.size;
  const queuesAfter = cloneQueues(solve.queuesAfterDelivery);
  const flows: InterfaceFlow[] = [];

  for (const delivery of solve.dueDeliveries) {
    const port = doc.ports.find(item => item.id === delivery.portId);
    if (!port) continue;
    flows.push({
      portId: port.id, generation: nextGeneration, mode: 'deliver',
      from: port.from, to: port.to, fromEdge: port.fromEdge, toEdge: port.toEdge,
      delay: port.delay, alive: edgeAliveCount(delivery.message.line),
    });
  }

  for (const port of doc.ports.filter(item => item.enabled && item.delay >= 1)) {
    const line = extractEdge(candidate.grids[port.from], port.fromEdge, size);
    const message: TransitMessage = {
      id: `${port.id}-g${nextGeneration}`,
      portId: port.id,
      sentGeneration: nextGeneration,
      feedGeneration: nextGeneration + port.delay,
      line,
    };
    queuesAfter[port.id] = [...(queuesAfter[port.id] ?? []), message];
    flows.push({
      portId: port.id, generation: nextGeneration, mode: 'send',
      from: port.from, to: port.to, fromEdge: port.fromEdge, toEdge: port.toEdge,
      delay: port.delay, alive: edgeAliveCount(line),
    });
  }

  for (const port of doc.ports.filter(item => item.enabled && item.delay === 0)) {
    const line = candidate.wireLines[port.id] ?? extractEdge(candidate.grids[port.from], port.fromEdge, size);
    flows.push({
      portId: port.id, generation: nextGeneration, mode: 'same',
      from: port.from, to: port.to, fromEdge: port.fromEdge, toEdge: port.toEdge,
      delay: 0, alive: edgeAliveCount(line),
    });
  }

  return {
    nextGeneration,
    grids: candidate.grids,
    events: candidate.events,
    queuesAfter,
    flows,
  };
}

/** 在候选列表中按录制签名找回重放时选定的解。 */
export function findCandidateBySignature(candidates: EnsembleCandidate[], signature: string | undefined): EnsembleCandidate | undefined {
  if (!signature) return candidates[0];
  return candidates.find(candidate => candidate.signature === signature) ?? candidates[0];
}

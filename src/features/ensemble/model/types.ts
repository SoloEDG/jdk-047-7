import type { CellEvent, Grid, Rhythm, Rule, Voice } from '../../../shared/types';

/** 双网格中的一侧：左网格 / 右网格。 */
export type GridId = 'L' | 'R';
/** 网格的四条边（沿规范遍历方向取整条边缘线）。 */
export type EdgeId = 'N' | 'E' | 'S' | 'W';

export const GRID_IDS: GridId[] = ['L', 'R'];
export const EDGE_IDS: EdgeId[] = ['N', 'E', 'S', 'W'];

export const GRID_NAMES: Record<GridId, string> = { L: '左网格', R: '右网格' };
export const EDGE_NAMES: Record<EdgeId, string> = { N: '上边', E: '右边', S: '下边', W: '左边' };
export const EDGE_SHORT: Record<EdgeId, string> = { N: 'N', E: 'E', S: 'S', W: 'W' };

/**
 * 有向接口：把 from 网格 fromEdge 的边缘细胞线，
 * 按位置映射成 to 网格 toEdge 对应边缘细胞的“虚拟邻格”。
 * delay === 0 表示同代响应（进入同代反馈环，需求解自洽）；
 * delay >= 1 表示延迟若干代，内容先入在途队列。
 */
export interface InterfacePort {
  id: string;
  from: GridId;
  fromEdge: EdgeId;
  to: GridId;
  toEdge: EdgeId;
  delay: number;
  /** 沿边缘方向反转对位（true 时源位置 i 对目标位置 size-1-i）。 */
  flip: boolean;
  enabled: boolean;
}

/** 一条在途的边缘内容包；line 始终按源边的规范顺序保存。 */
export interface TransitMessage {
  id: string;
  portId: string;
  /** 内容取自第几代的输出状态。 */
  sentGeneration: number;
  /** 该内容参与计算哪一代的输出（sentGeneration + delay）。 */
  feedGeneration: number;
  line: Grid;
}

/** 每一侧各自的现有规则、声部映射与节奏门控。 */
export interface EnsembleSide {
  id: GridId;
  name: string;
  size: number;
  seed: Grid;
  rule: Rule;
  voices: Voice[];
  rhythm: Rhythm;
}

export interface EnsembleDocument {
  kind: 'ensemble';
  size: number;
  sides: Record<GridId, EnsembleSide>;
  ports: InterfacePort[];
}

/** 一次接口流动的展示记录（本代实际发生的发送 / 送达 / 同代接线）。 */
export interface InterfaceFlow {
  portId: string;
  /** 该流动所属的输出代。 */
  generation: number;
  mode: 'same' | 'send' | 'deliver';
  from: GridId;
  to: GridId;
  fromEdge: EdgeId;
  toEdge: EdgeId;
  delay: number;
  /** 边缘线内存活细胞数。 */
  alive: number;
}

/** 选解证据中的单个候选摘要（可 JSON 序列化，用于录制与重放校验）。 */
export interface CandidateEvidence {
  /** 由两侧输出哈希组成的稳定候选签名。 */
  signature: string;
  totalChanges: number;
  leftChanges: number;
  rightChanges: number;
  leftHash: string;
  rightHash: string;
  assignmentHash: string;
}

export interface SolverEvidence {
  method: 'independent' | 'csp-exact';
  /** 同代反馈变量数（被同代接口读取的源边缘细胞）。 */
  variableCount: number;
  /** DFS 搜索节点数。 */
  searchNodes: number;
  /** 找到的全部自洽解数量（含非最优）。 */
  feasibleCount: number;
  /** 达到最小变化总数的并列解数量。 */
  optimalCount: number;
  minChanges: number;
  /** 最小变化并列候选（最多 candidateCap 个），按签名稳定排序。 */
  candidates: CandidateEvidence[];
  /** 无解时卷入冲突的接口 id。 */
  conflictPortIds: string[];
  conflictReason: string;
  searchMs: number;
  /** 是否存在最小代价并列（需要试听后选定）。 */
  tie: boolean;
}

/** 一个自洽候选解的完整运行时对象。 */
export interface EnsembleCandidate {
  signature: string;
  grids: Record<GridId, Grid>;
  events: Record<GridId, CellEvent[]>;
  changes: Record<GridId, number>;
  totalChanges: number;
  /** 同代线变量赋值：`${GridId}:${cellIndex}` -> 0/1。 */
  assignment: Record<string, 0 | 1>;
  /** 每个同代接口在该解中实际使用的源边缘线（规范顺序）。 */
  wireLines: Record<string, Grid>;
  evidence: CandidateEvidence;
}

export interface EnsembleStepResult {
  status: 'ok' | 'conflict';
  nextGeneration: number;
  candidates: EnsembleCandidate[];
  evidence: SolverEvidence;
  /** 本代消耗的延迟送达。 */
  deliveries: { portId: string; message: TransitMessage }[];
  /** 提交后各接口的在途队列（已移除送达、已加入新发送）。 */
  queuesAfter: Record<string, TransitMessage[]>;
  flows: InterfaceFlow[];
  conflictPortIds: string[];
  /** 每侧本代实际使用的虚拟邻格增量（固定延迟 + 同代，按候选）。 */
  delayedExtras: Record<GridId, number[]>;
}

/** 录制中的一帧：既记录成功提交，也记录无解停步（冲突证据）。 */
export interface EnsembleFrame {
  type: 'ensemble-step';
  generation: number;
  bpm: number;
  doc: EnsembleDocument;
  transitBefore: Record<string, TransitMessage[]>;
  outcome: 'committed' | 'conflict';
  leftInput: Grid;
  rightInput: Grid;
  leftOutputHash?: string;
  rightOutputHash?: string;
  choiceSignature?: string;
  evidence: SolverEvidence;
  flows: InterfaceFlow[];
  transitAfter?: Record<string, TransitMessage[]>;
}

export interface EnsembleTake {
  version: 2;
  kind: 'ensemble';
  id: string;
  name: string;
  created: string;
  size: number;
  frames: EnsembleFrame[];
}

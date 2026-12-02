import type { EnsembleDocument, EnsembleSide, InterfacePort } from '../model/types';
import { defaultRule, rulePresets } from '../../rules';
import { defaultVoices } from '../../mapping';
import { defaultRhythm } from '../../rhythm';
import { makePattern } from '../../grid';

export const ENSEMBLE_SIZE = 24;

export function newPortId(): string {
  return `port-${crypto.randomUUID().slice(0, 8)}`;
}

function cloneVoices() {
  return structuredClone(defaultVoices);
}

function leftSide(): EnsembleSide {
  return {
    id: 'L',
    name: '左网格',
    size: ENSEMBLE_SIZE,
    seed: makePattern('garden', ENSEMBLE_SIZE, 47),
    rule: structuredClone(defaultRule),
    voices: cloneVoices(),
    rhythm: defaultRhythm(),
  };
}

function rightSide(): EnsembleSide {
  return {
    id: 'R',
    name: '右网格',
    size: ENSEMBLE_SIZE,
    seed: makePattern('gliders', ENSEMBLE_SIZE, 47),
    // 两侧各用自己的现有规则：右网格使用“高生命”。
    rule: structuredClone(rulePresets[1].rule),
    voices: cloneVoices(),
    rhythm: defaultRhythm(),
  };
}

/** 默认合奏：L·E ↔ R·W 构成同代反馈环，另有一条 L·N → R·N 的两代延迟接口。 */
export function createDefaultEnsemble(): EnsembleDocument {
  const ports: InterfacePort[] = [
    { id: 'port-loop-le-rw', from: 'L', fromEdge: 'E', to: 'R', toEdge: 'W', delay: 0, flip: false, enabled: true },
    { id: 'port-loop-rw-le', from: 'R', fromEdge: 'W', to: 'L', toEdge: 'E', delay: 0, flip: false, enabled: true },
    { id: 'port-delay-ln-rn', from: 'L', fromEdge: 'N', to: 'R', toEdge: 'N', delay: 2, flip: false, enabled: true },
  ];
  return { kind: 'ensemble', size: ENSEMBLE_SIZE, sides: { L: leftSide(), R: rightSide() }, ports };
}

/**
 * 并列解演示：在对位位置 j=12 构造一对镜像方程
 *   l_new = r_new（左规则 B1/S 空，旧 l 死，真实邻域 0）
 *   r_new = l_new（右规则 B 空/S1，旧 r 活，真实邻域 0）
 * 旧值 l=0、r=1，于是 (0,0) 与 (1,1) 两个自洽解的变化总数都为 1。
 */
export function createTieScenario(): EnsembleDocument {
  const size = ENSEMBLE_SIZE;
  const seam = 12;
  const rIndex = seam * size + 0;         // R.W 第 12 位 = (0,12)
  const lSeed = Array<number>(size * size).fill(0);
  const rSeed = Array<number>(size * size).fill(0);
  rSeed[rIndex] = 1; // 仅右缝格存活，其五邻域全空 -> 真实计数 0；左缝格保持死亡
  const ports: InterfacePort[] = [
    { id: 'tie-le-rw', from: 'L', fromEdge: 'E', to: 'R', toEdge: 'W', delay: 0, flip: false, enabled: true },
    { id: 'tie-rw-le', from: 'R', fromEdge: 'W', to: 'L', toEdge: 'E', delay: 0, flip: false, enabled: true },
  ];
  return {
    kind: 'ensemble', size,
    sides: {
      L: { id: 'L', name: '左网格 · 镜像', size, seed: lSeed,
        rule: { birth: [1], survive: [], boundary: 'wall' }, voices: cloneVoices(), rhythm: defaultRhythm() },
      R: { id: 'R', name: '右网格 · 镜像', size, seed: rSeed,
        rule: { birth: [], survive: [1], boundary: 'wall' }, voices: cloneVoices(), rhythm: defaultRhythm() },
    },
    ports,
  };
}

/**
 * 无解演示：把左缝方程改成反相 l_new = NOT r_new（左规则 B0/S 空），
 * 右缝仍为 r_new = l_new（B 空/S1），联立得 l = NOT l，不存在自洽赋值。
 * 求解器应停在第 0 代之前并标红两条同代环接口。
 */
export function createConflictScenario(): EnsembleDocument {
  const doc = createTieScenario();
  doc.sides.L.rule = { birth: [0], survive: [], boundary: 'wall' };
  doc.sides.L.name = '左网格 · 冲突';
  doc.sides.R.name = '右网格 · 冲突';
  doc.ports = doc.ports.map(port => ({ ...port, id: port.id.replace('tie-', 'conflict-') }));
  return doc;
}

export interface EnsembleScenario {
  id: string;
  label: string;
  description: string;
  build: () => EnsembleDocument;
}

export const ENSEMBLE_SCENARIOS: EnsembleScenario[] = [
  { id: 'classic', label: '经典双环', description: '生命 × 高生命，同代环 + 两代延迟', build: createDefaultEnsemble },
  { id: 'tie', label: '并列试听', description: '两个最小变化解，可试听后选定', build: createTieScenario },
  { id: 'conflict', label: '无解冲突', description: '反相环无解，停步并标出冲突接口', build: createConflictScenario },
];

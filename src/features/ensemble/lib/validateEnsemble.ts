import type { EnsembleTake } from '../model/types';

const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, low: number, high: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high;
const finite = (value: unknown, low: number, high: number): value is number => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;
const hex8 = (value: unknown): boolean => typeof value === 'string' && /^[a-f0-9]{8}$/.test(value);
const hex16 = (value: unknown): boolean => typeof value === 'string' && /^[a-f0-9]{16}$/.test(value);

function counts(value: unknown): boolean {
  return Array.isArray(value) && value.length <= 9 && value.every(n => integer(n, 0, 8)) && new Set(value).size === value.length;
}

function binaryGrid(value: unknown, length: number): boolean {
  return Array.isArray(value) && value.length === length && value.every(n => n === 0 || n === 1);
}

function validateRule(value: unknown): boolean {
  if (!object(value) || !counts(value.birth) || !counts(value.survive)) return false;
  return ['wrap', 'wall'].includes(String(value.boundary));
}

function validateVoices(value: unknown): boolean {
  return Array.isArray(value) && value.length === 4 && value.every(voice => object(voice)
    && typeof voice.name === 'string' && voice.name.length > 0 && voice.name.length <= 20
    && ['bell', 'pluck', 'bass', 'drum'].includes(String(voice.birth))
    && ['bell', 'pluck', 'bass', 'drum'].includes(String(voice.death))
    && integer(voice.root, 24, 84) && finite(voice.gain, 0, 1) && typeof voice.muted === 'boolean');
}

function validateRhythm(value: unknown): boolean {
  return object(value) && finite(value.bpm, 40, 200)
    && Array.isArray(value.gates) && value.gates.length === 4
    && value.gates.every(row => Array.isArray(row) && row.length === 16 && row.every(cell => typeof cell === 'boolean'));
}

function validateSide(value: unknown, size: number): boolean {
  return object(value)
    && (value.id === 'L' || value.id === 'R')
    && typeof value.name === 'string' && value.name.length <= 40
    && integer(value.size, 8, 48) && value.size === size
    && binaryGrid(value.seed, size * size)
    && validateRule(value.rule) && validateVoices(value.voices) && validateRhythm(value.rhythm);
}

function validatePort(value: unknown): boolean {
  return object(value)
    && typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 60
    && ['L', 'R'].includes(String(value.from)) && ['L', 'R'].includes(String(value.to))
    && ['N', 'E', 'S', 'W'].includes(String(value.fromEdge))
    && ['N', 'E', 'S', 'W'].includes(String(value.toEdge))
    && integer(value.delay, 0, 12) && typeof value.flip === 'boolean' && typeof value.enabled === 'boolean';
}

function validateMessage(value: unknown, size: number): boolean {
  return object(value)
    && typeof value.id === 'string' && value.id.length <= 80
    && typeof value.portId === 'string' && value.portId.length <= 60
    && integer(value.sentGeneration, 0, Number.MAX_SAFE_INTEGER)
    && integer(value.feedGeneration, 0, Number.MAX_SAFE_INTEGER)
    && binaryGrid(value.line, size);
}

function validateQueues(value: unknown, size: number): boolean {
  if (!object(value)) return false;
  return Object.values(value).every(queue => Array.isArray(queue) && queue.length <= 64 && queue.every(message => validateMessage(message, size)));
}

function validateEvidence(value: unknown): boolean {
  if (!object(value)) return false;
  if (!['independent', 'csp-exact'].includes(String(value.method))) return false;
  if (!integer(value.variableCount, 0, 400) || !integer(value.searchNodes, 0, 10_000_000)) return false;
  if (!integer(value.feasibleCount, 0, 10_000_000) || !integer(value.optimalCount, 0, 10_000_000)) return false;
  if (!integer(value.minChanges, -1, 10_000)) return false;
  if (typeof value.tie !== 'boolean' || typeof value.conflictReason !== 'string' || typeof value.searchMs !== 'number') return false;
  if (!Array.isArray(value.conflictPortIds) || value.conflictPortIds.every(id => typeof id === 'string' && id.length <= 60) === false) return false;
  if (!Array.isArray(value.candidates) || value.candidates.length > 12) return false;
  return value.candidates.every(candidate => object(candidate)
    && hex16(candidate.signature)
    && integer(candidate.totalChanges, 0, 10_000)
    && integer(candidate.leftChanges, 0, 10_000)
    && integer(candidate.rightChanges, 0, 10_000)
    && hex8(candidate.leftHash) && hex8(candidate.rightHash) && hex8(candidate.assignmentHash));
}

function validateFlow(value: unknown): boolean {
  return object(value)
    && typeof value.portId === 'string'
    && integer(value.generation, 0, Number.MAX_SAFE_INTEGER)
    && ['same', 'send', 'deliver'].includes(String(value.mode))
    && ['L', 'R'].includes(String(value.from)) && ['L', 'R'].includes(String(value.to))
    && ['N', 'E', 'S', 'W'].includes(String(value.fromEdge))
    && ['N', 'E', 'S', 'W'].includes(String(value.toEdge))
    && integer(value.delay, 0, 12) && integer(value.alive, 0, 64);
}

function validateFrame(value: unknown, size: number): boolean {
  if (!object(value) || value.type !== 'ensemble-step') return false;
  if (!integer(value.generation, 0, Number.MAX_SAFE_INTEGER) || !finite(value.bpm, 40, 200)) return false;
  if (!object(value.doc) || value.doc.kind !== 'ensemble' || integer(value.doc.size, 8, 48) !== true || value.doc.size !== size) return false;
  const doc = value.doc;
  if (!object(doc.sides) || !validateSide(doc.sides.L, size) || !validateSide(doc.sides.R, size)) return false;
  if (!Array.isArray(doc.ports) || doc.ports.length > 24 || !doc.ports.every(validatePort)) return false;
  if (!validateQueues(value.transitBefore, size)) return false;
  if (value.transitAfter !== undefined && !validateQueues(value.transitAfter, size)) return false;
  if (value.outcome !== 'committed' && value.outcome !== 'conflict') return false;
  if (!binaryGrid(value.leftInput, size * size) || !binaryGrid(value.rightInput, size * size)) return false;
  if (!validateEvidence(value.evidence) || !Array.isArray(value.flows) || value.flows.length > 64 || !value.flows.every(validateFlow)) return false;
  if (value.outcome === 'committed') {
    if (!hex8(value.leftOutputHash) || !hex8(value.rightOutputHash) || !hex16(value.choiceSignature)) return false;
  }
  return true;
}

export function validateEnsembleTake(value: unknown): asserts value is EnsembleTake {
  if (!object(value) || value.version !== 2 || value.kind !== 'ensemble') throw new Error('不是双网格合奏演出文件');
  if (typeof value.id !== 'string' || value.id.length === 0 || value.id.length > 100) throw new Error('合奏演出缺少有效 id');
  if (typeof value.name !== 'string' || value.name.length === 0 || value.name.length > 100) throw new Error('合奏演出名称非法');
  if (typeof value.created !== 'string' || !Number.isFinite(Date.parse(value.created))) throw new Error('合奏演出时间非法');
  if (!integer(value.size, 8, 48)) throw new Error('合奏演出尺寸不受支持');
  if (!Array.isArray(value.frames) || value.frames.length < 1 || value.frames.length > 512) throw new Error('合奏演出帧数不受支持');
  for (const frame of value.frames) {
    if (!validateFrame(frame, value.size)) throw new Error('合奏演出包含损坏的帧、在途内容或选解证据');
  }
}

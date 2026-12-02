import type { CellEvent, Grid } from '../../../shared/types';
import { population } from '../../../shared/grid';
import { GridCanvas } from '../../grid/ui/GridCanvas';
import type { EdgeMark } from '../../grid/ui/GridCanvas';
import type { PatternName } from '../../grid';
import { ruleLabel } from '../../rules';
import type { EnsembleSide } from '../model/types';
import { GRID_NAMES } from '../model/types';

interface Props {
  side: EnsembleSide;
  grid: Grid;
  generation: number;
  events: CellEvent[];
  edgeMarks: EdgeMark[];
  disabled: boolean;
  onPaint: (from: number, to: number, value: number) => void;
  onPattern: (name: PatternName) => void;
}

const PATTERNS: [PatternName, string][] = [['garden', '花园'], ['gliders', '滑翔'], ['pulse', '脉冲'], ['random', '随机'], ['empty', '清空']];

export function GridStage({ side, grid, generation, events, edgeMarks, disabled, onPaint, onPattern }: Props) {
  const births = events.filter(event => event.kind === 'birth').length;
  const accent = side.id === 'L' ? '#367e89' : '#d77b60';
  return <section className={`grid-stage stage-${side.id.toLowerCase()}`} aria-label={`${GRID_NAMES[side.id]}演化`} data-testid={`grid-stage-${side.id}`}>
    <div className="grid-title">
      <div><span className="eyebrow" style={{ color: accent }}>CELLULAR {side.id} STAGE</span><h2>{side.name} <span className="stage-rule mono">{ruleLabel(side.rule)}</span></h2></div>
      <span className="mono stage-gen">{String(generation).padStart(4, '0')} <small>代</small></span>
    </div>
    <div className="pattern-row">
      <span>初始图案</span>
      {PATTERNS.map(([value, label]) => <button key={value} disabled={disabled} onClick={() => onPattern(value)}>{label}</button>)}
    </div>
    <div className="canvas-frame ensemble-canvas-frame" style={{ ['--stage-accent' as string]: accent }}>
      <GridCanvas grid={grid} size={side.size} events={events} disabled={disabled} onPaint={onPaint} edgeMarks={edgeMarks} />
    </div>
    <div className="grid-stats">
      <span><i className="dot alive" style={{ background: accent }}/>存活 <strong data-testid={`population-${side.id}`}>{population(grid)}</strong></span>
      <span><i className="dot birth"/>出生 <strong data-testid={`births-${side.id}`}>{births}</strong></span>
      <span><i className="dot death"/>消亡 <strong data-testid={`deaths-${side.id}`}>{events.length - births}</strong></span>
      <span>{side.size} × {side.size}</span>
    </div>
    <p className="hint stage-hint">点击或拖动绘制 · 彩边为接口接线 · 亮点为本代出生</p>
  </section>;
}

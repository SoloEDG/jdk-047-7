import type { EdgeId, InterfaceFlow, InterfacePort } from '../model/types';
import { portColor } from './TransitViewer';

interface Props {
  ports: InterfacePort[];
  flows: InterfaceFlow[];
  generation: number;
  conflictPortIds: string[];
}

interface Point { x: number; y: number }

const BOX = {
  L: { x: 34, y: 86, w: 118, h: 118 },
  R: { x: 368, y: 86, w: 118, h: 118 },
};

function anchor(side: 'L' | 'R', edge: EdgeId, slot: number, count: number): Point {
  const box = BOX[side];
  const offset = count > 1 ? (slot - (count - 1) / 2) * 22 : 0;
  switch (edge) {
    case 'N': return { x: box.x + box.w / 2 + offset, y: box.y };
    case 'S': return { x: box.x + box.w / 2 + offset, y: box.y + box.h };
    case 'W': return { x: box.x, y: box.y + box.h / 2 + offset };
    case 'E': return { x: box.x + box.w, y: box.y + box.h / 2 + offset };
  }
}

function pathBetween(start: Point, end: Point): string {
  const horizontal = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y);
  if (horizontal) {
    const mx = (start.x + end.x) / 2;
    return `M ${start.x} ${start.y} C ${mx} ${start.y}, ${mx} ${end.y}, ${end.x} ${end.y}`;
  }
  const my = (start.y + end.y) / 2;
  return `M ${start.x} ${start.y} C ${start.x} ${my}, ${end.x} ${my}, ${end.x} ${end.y}`;
}

export function InterfaceDiagram({ ports, flows, generation, conflictPortIds }: Props) {
  const enabled = ports.filter(port => port.enabled);
  // 同一端点边上的接口分摊锚点，避免完全重叠。
  const endpointSlots = new Map<string, { slot: number; count: number }>();
  const slotFor = (side: 'L' | 'R', edge: EdgeId): { slot: number; count: number } => {
    const key = `${side}:${edge}`;
    const total = enabled.filter(p => (p.from === side && p.fromEdge === edge) || (p.to === side && p.toEdge === edge)).length;
    const used = endpointSlots.get(key);
    const slot = used ? used.slot + 1 : 0;
    const value = { slot, count: total };
    endpointSlots.set(key, value);
    return value;
  };
  const flowByPort = new Map(flows.filter(f => f.generation === generation).map(f => [f.portId, f]));

  return <div className="diagram-wrap">
    <svg viewBox="0 0 520 290" className="interface-diagram" role="img" aria-label="双网格有向接口接线图">
      <defs>
        <marker id="arrow-head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#51687c" />
        </marker>
      </defs>
      {(['L', 'R'] as const).map(side => {
        const box = BOX[side];
        return <g key={side}>
          <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="12" className={`diagram-box diagram-box-${side}`} />
          <text x={box.x + box.w / 2} y={box.y + box.h / 2 - 6} textAnchor="middle" className="diagram-side-letter">{side}</text>
          <text x={box.x + box.w / 2} y={box.y + box.h / 2 + 18} textAnchor="middle" className="diagram-side-name">{side === 'L' ? '左网格' : '右网格'}</text>
        </g>;
      })}
      {enabled.map(port => {
        const fromSlot = slotFor(port.from, port.fromEdge);
        const toSlot = slotFor(port.to, port.toEdge);
        const start = anchor(port.from, port.fromEdge, fromSlot.slot, fromSlot.count);
        const end = anchor(port.to, port.toEdge, toSlot.slot, toSlot.count);
        const d = pathBetween(start, end);
        const conflict = conflictPortIds.includes(port.id);
        const flow = flowByPort.get(port.id);
        const color = conflict ? '#c0392b' : portColor(port.id, ports);
        const animated = !!flow;
        return <g key={port.id} className={conflict ? 'diagram-port conflict' : 'diagram-port'} data-testid={`diagram-port-${port.id}`}>
          <path d={d} fill="none" stroke={color} strokeWidth={conflict ? 3.4 : 2.4} strokeOpacity={port.enabled ? 0.9 : 0.3}
            strokeDasharray={port.delay === 0 ? undefined : '7 5'} markerEnd="url(#arrow-head)" className={animated ? 'flow-line' : ''} />
          {animated && <path d={d} fill="none" stroke="#ffffff" strokeWidth={1.6} strokeDasharray="2 14" className="flow-packet" />}
          <g transform={`translate(${(start.x + end.x) / 2}, ${(start.y + end.y) / 2})`}>
            <rect x={-24} y={-11} width={48} height={20} rx={10} fill="#f7f8f9" stroke={color} strokeWidth={1.2} />
            <text x={0} y={3.5} textAnchor="middle" className="diagram-delay" fill={color}>{port.delay === 0 ? '同代' : `延迟${port.delay}`}</text>
          </g>
          {conflict && <text x={(start.x + end.x) / 2} y={(start.y + end.y) / 2 + 26} textAnchor="middle" className="diagram-conflict-text">冲突</text>}
        </g>;
      })}
      {enabled.length === 0 && <text x={260} y={150} textAnchor="middle" className="diagram-empty">尚未启用任何接口</text>}
    </svg>
    <p className="hint diagram-legend"><span className="legend-line same"/>实线=同代反馈　<span className="legend-line delayed"/>虚线=延迟接口　流动光点表示本代实际传输</p>
  </div>;
}

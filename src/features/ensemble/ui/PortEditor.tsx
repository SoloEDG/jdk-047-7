import { useState } from 'react';
import type { EdgeId, GridId, InterfaceFlow, InterfacePort } from '../model/types';
import { EDGE_IDS, EDGE_NAMES, GRID_IDS, GRID_NAMES } from '../model/types';
import { portColor } from './TransitViewer';

interface Props {
  ports: InterfacePort[];
  flows: InterfaceFlow[];
  conflictPortIds: string[];
  disabled: boolean;
  onChange: (ports: InterfacePort[]) => void;
  onAdd: (draft: Omit<InterfacePort, 'id'>) => void;
}

function flowText(flow: InterfaceFlow | undefined): string {
  if (!flow) return '本代未流动';
  if (flow.mode === 'same') return `同代接线 · ${flow.alive} 活细胞`;
  if (flow.mode === 'send') return `已送出 ${flow.alive} 活细胞`;
  return `已送达 ${flow.alive} 活细胞`;
}

export function PortEditor({ ports, flows, conflictPortIds, disabled, onChange, onAdd }: Props) {
  const [from, setFrom] = useState<GridId>('L');
  const [fromEdge, setFromEdge] = useState<EdgeId>('E');
  const [toEdge, setToEdge] = useState<EdgeId>('W');
  const [delay, setDelay] = useState(0);
  const [flip, setFlip] = useState(false);
  const flowByPort = new Map(flows.map(flow => [flow.portId, flow]));
  const to: GridId = from === 'L' ? 'R' : 'L';

  function update(id: string, patch: Partial<InterfacePort>) {
    onChange(ports.map(port => port.id === id ? { ...port, ...patch } : port));
  }
  function remove(id: string) {
    onChange(ports.filter(port => port.id !== id));
  }
  function add() {
    onAdd({ from, fromEdge, to, toEdge, delay, flip, enabled: true });
  }

  return <div className="port-editor">
    <div className="port-list">
      {ports.length === 0 && <p className="hint">还没有接口。添加一条有向接口，把一张网格的边缘细胞送成另一张网格的虚拟邻格。</p>}
      {ports.map((port, index) => {
        const conflict = conflictPortIds.includes(port.id);
        const flow = flowByPort.get(port.id);
        const color = conflict ? '#c0392b' : portColor(port.id, ports);
        return <div key={port.id} className={`port-row ${conflict ? 'conflict' : ''} ${!port.enabled ? 'disabled-port' : ''}`} data-testid="interface-port" data-port-id={port.id}>
          <div className="port-row-head">
            <i className="port-color-dot" style={{ background: color }} />
            <strong className="port-direction">{GRID_NAMES[port.from]}·{EDGE_NAMES[port.fromEdge]} <span className="port-arrow">→</span> {GRID_NAMES[port.to]}·{EDGE_NAMES[port.toEdge]}</strong>
            {conflict && <span className="conflict-tag" data-testid="conflict-tag">冲突接口</span>}
            <span className={`port-flow ${flow ? 'live' : ''}`}>{flowText(flow)}</span>
          </div>
          <div className="port-controls">
            <label className="port-field">延迟
              <select aria-label={`接口 ${index + 1} 延迟代数`} disabled={disabled} value={port.delay} onChange={event => update(port.id, { delay: Math.min(12, Math.max(0, Number(event.target.value))) })}>
                {[0, 1, 2, 3, 4, 5, 6, 8, 12].map(value => <option key={value} value={value}>{value === 0 ? '0 · 同代响应' : `${value} 代`}</option>)}
              </select>
            </label>
            <button type="button" className={`toggle-chip ${port.flip ? 'on' : ''}`} aria-pressed={port.flip} disabled={disabled} onClick={() => update(port.id, { flip: !port.flip })}>反向对位</button>
            <button type="button" className={`toggle-chip ${port.enabled ? 'on' : ''}`} aria-pressed={port.enabled} disabled={disabled} onClick={() => update(port.id, { enabled: !port.enabled })}>{port.enabled ? '已启用' : '已停用'}</button>
            <button type="button" className="port-delete" aria-label={`删除接口 ${index + 1}`} disabled={disabled} onClick={() => remove(port.id)}>删除</button>
          </div>
        </div>;
      })}
    </div>
    <div className="port-add">
      <span className="port-add-title">新增有向接口</span>
      <div className="port-add-grid">
        <label>源网格<select aria-label="新接口源网格" disabled={disabled} value={from} onChange={e => setFrom(e.target.value as GridId)}>{GRID_IDS.map(id => <option key={id} value={id}>{GRID_NAMES[id]}</option>)}</select></label>
        <label>源边<select aria-label="新接口源边缘" disabled={disabled} value={fromEdge} onChange={e => setFromEdge(e.target.value as EdgeId)}>{EDGE_IDS.map(edge => <option key={edge} value={edge}>{EDGE_NAMES[edge]}（{edge}）</option>)}</select></label>
        <span className="port-add-arrow" aria-hidden="true">→ {GRID_NAMES[to]}</span>
        <label>目标边<select aria-label="新接口目标边缘" disabled={disabled} value={toEdge} onChange={e => setToEdge(e.target.value as EdgeId)}>{EDGE_IDS.map(edge => <option key={edge} value={edge}>{EDGE_NAMES[edge]}（{edge}）</option>)}</select></label>
        <label>延迟<select aria-label="新接口延迟代数" disabled={disabled} value={delay} onChange={e => setDelay(Number(e.target.value))}>{[0, 1, 2, 3, 4, 6].map(value => <option key={value} value={value}>{value === 0 ? '同代' : `${value} 代`}</option>)}</select></label>
        <button type="button" className="toggle-chip" aria-pressed={flip} disabled={disabled} onClick={() => setFlip(!flip)}>反向</button>
        <button type="button" className="add-port-button" disabled={disabled} onClick={add}>＋ 添加接口</button>
      </div>
    </div>
  </div>;
}

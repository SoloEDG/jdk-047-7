import { useMemo } from 'react';
import type { InterfacePort, TransitMessage } from '../model/types';
import { EDGE_NAMES, GRID_NAMES } from '../model/types';
import type { TransitQueues } from '../lib/solveEnsemble';
import { edgeAliveCount } from '../lib/edges';
import { TransitStrip } from './TransitStrip';

interface Props {
  queues: TransitQueues;
  ports: InterfacePort[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

interface FlatMessage {
  message: TransitMessage;
  port: InterfacePort | undefined;
}

export function TransitViewer({ queues, ports, selectedId, onSelect }: Props) {
  const portById = useMemo(() => new Map(ports.map(port => [port.id, port])), [ports]);
  const messages = useMemo<FlatMessage[]>(() => {
    const flat: FlatMessage[] = [];
    for (const queue of Object.values(queues)) for (const message of queue) flat.push({ message, port: portById.get(message.portId) });
    // 最近发送的排在前面，便于查看“延迟中的内容”。
    return flat.sort((a, b) => b.message.sentGeneration - a.message.sentGeneration || b.message.feedGeneration - a.message.feedGeneration);
  }, [queues, portById]);
  const selected = messages.find(item => item.message.id === selectedId) ?? null;

  return <div className="transit-viewer" aria-label="在途内容">
    <div className="transit-head"><h3>在途内容</h3><span className="mono">{messages.length} 包</span></div>
    {messages.length === 0
      ? <p className="hint transit-empty">延迟接口送出的边缘包会在这里按代排队，可随时点开查看。</p>
      : <div className="transit-list">
        {messages.map(({ message, port }) => <button
          key={message.id}
          className={`transit-row ${selected?.message.id === message.id ? 'selected' : ''}`}
          aria-pressed={selected?.message.id === message.id}
          data-testid="transit-message"
          onClick={() => onSelect(selected?.message.id === message.id ? null : message.id)}
        >
          <span className="transit-meta">
            <strong>{port ? `${GRID_NAMES[port.from]}·${EDGE_NAMES[port.fromEdge]} → ${GRID_NAMES[port.to]}·${EDGE_NAMES[port.toEdge]}` : message.portId}</strong>
            <small className="mono">GEN {message.sentGeneration} 送出 · 将于 GEN {message.feedGeneration} 生效 · {edgeAliveCount(message.line)} 活</small>
          </span>
          <TransitStrip line={message.line} color={port ? portColor(port.id, ports) : '#367e89'} />
        </button>)}
      </div>}
    {selected && <div className="transit-detail" data-testid="transit-detail">
      <div className="transit-detail-head"><strong>包 {selected.message.id}</strong><button className="mini-close" aria-label="关闭在途详情" onClick={() => onSelect(null)}>×</button></div>
      <TransitStrip line={selected.message.line} color={selected.port ? portColor(selected.port.id, ports) : '#367e89'} className="large" />
      <p className="hint">该内容只来自第 {selected.message.sentGeneration} 代确实送出的边缘细胞，将在第 {selected.message.feedGeneration} 代作为固定虚拟邻格送达，不与同代反馈混用。</p>
    </div>}
  </div>;
}

export function portColor(portId: string, ports: InterfacePort[]): string {
  const palette = ['#367e89', '#d77b60', '#7472a3', '#af8d4e', '#2f8f6b', '#b0568a'];
  const index = ports.findIndex(port => port.id === portId);
  return palette[(index < 0 ? 0 : index) % palette.length];
}

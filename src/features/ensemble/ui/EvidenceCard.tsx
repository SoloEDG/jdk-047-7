import type { SolverEvidence } from '../model/types';

export function EvidenceCard({ evidence }: { evidence: SolverEvidence | null }) {
  if (!evidence) return <div className="evidence-card"><h3>选解证据</h3><p className="hint">完成一次演化后，这里显示同代反馈求解的证据：变量数、搜索节点、自洽解数量、最小代价与并列候选签名。</p></div>;
  return <div className="evidence-card" data-testid="solver-evidence">
    <h3>选解证据 <span className={`method-badge ${evidence.method === 'csp-exact' ? 'exact' : ''}`}>{evidence.method === 'csp-exact' ? '精确不动点求解' : '独立演化'}</span></h3>
    <dl className="evidence-stats">
      <div><dt>反馈变量</dt><dd>{evidence.variableCount}</dd></div>
      <div><dt>搜索节点</dt><dd>{evidence.searchNodes}</dd></div>
      <div><dt>自洽解</dt><dd>{evidence.feasibleCount}</dd></div>
      <div><dt>最优并列</dt><dd>{evidence.optimalCount}</dd></div>
      <div><dt>最小变化</dt><dd>{evidence.minChanges < 0 ? '—' : evidence.minChanges}</dd></div>
      <div><dt>耗时</dt><dd>{evidence.searchMs} ms</dd></div>
    </dl>
    {evidence.candidates.length > 0 && <div className="evidence-candidates">
      {evidence.candidates.map((candidate, index) => <div key={candidate.signature} className="evidence-candidate">
        <span className="mono">#{index + 1} {candidate.signature.slice(0, 12)}</span>
        <span className="mono">Δ{candidate.totalChanges}（L{candidate.leftChanges}/R{candidate.rightChanges}）</span>
      </div>)}
    </div>}
    {evidence.conflictPortIds.length > 0 && <p className="evidence-conflict">冲突接口：{evidence.conflictPortIds.join('、')}</p>}
  </div>;
}

import type { EnsembleCandidate } from '../model/types';
import type { EnsembleSolve } from '../lib/solveEnsemble';

interface Pending {
  generation: number;
  solve: EnsembleSolve;
}
interface Conflict {
  portIds: string[];
  reason: string;
  generation: number;
}

interface Props {
  pending: Pending | null;
  conflict: Conflict | null;
  auditionSignature: string | null;
  onAudition: (candidate: EnsembleCandidate) => void;
  onChoose: (candidate: EnsembleCandidate) => void;
  onDismissConflict?: () => void;
}

export function CandidateBar({ pending, conflict, auditionSignature, onAudition, onChoose, onDismissConflict }: Props) {
  if (conflict && !pending) {
    return <section className="candidate-bar conflict-bar" data-testid="ensemble-conflict" role="alert">
      <div className="candidate-bar-head">
        <span className="conflict-icon" aria-hidden="true">⚠</span>
        <div><h2>第 {conflict.generation} 代无解 —— 已停在第 {conflict.generation - 1} 代之前</h2>
          <p>{conflict.reason || '同代反馈环不存在同时满足两边本代输出的自洽结果。'} 冲突接口已在接线图与接口列表中标红。</p>
        </div>
        {onDismissConflict && <button className="mini-close" aria-label="关闭冲突提示" onClick={onDismissConflict}>×</button>}
      </div>
    </section>;
  }
  if (!pending) return null;
  const { solve } = pending;
  const evidence = solve.evidence;
  return <section className="candidate-bar choice-bar" data-testid="candidate-bar" aria-label="并列解选择">
    <div className="candidate-bar-head">
      <span className="choice-icon" aria-hidden="true">≡</span>
      <div><h2>发现 {evidence.optimalCount} 个最小变化并列解（每解合计 {evidence.minChanges} 个变化）</h2>
        <p>求解器枚举了全部自洽结果并按两边相对上一代的变化总数排序。可先试听每个候选，再选定一个进入第 {pending.generation + 1} 代。</p>
      </div>
    </div>
    <div className="candidate-cards">
      {solve.candidates.map((candidate, index) => {
        const auditioning = auditionSignature === candidate.signature;
        return <article className="candidate-card" key={candidate.signature} data-testid="candidate-card" data-signature={candidate.signature}>
          <header><span className="candidate-rank">候选 {index + 1}</span><span className="mono candidate-sig">{candidate.signature.slice(0, 8)}</span></header>
          <dl className="candidate-cost">
            <div><dt>左网格变化</dt><dd>{candidate.changes.L}</dd></div>
            <div><dt>右网格变化</dt><dd>{candidate.changes.R}</dd></div>
            <div className="total"><dt>合计</dt><dd>{candidate.totalChanges}</dd></div>
          </dl>
          <div className="candidate-actions">
            <button className={`audition-button ${auditioning ? 'auditioning' : ''}`} data-testid="audition-candidate" onClick={() => onAudition(candidate)}>{auditioning ? '♪ 试听中…' : '♪ 试听'}</button>
            <button className="choose-button" data-testid="choose-candidate" onClick={() => onChoose(candidate)}>选定此解</button>
          </div>
        </article>;
      })}
    </div>
  </section>;
}

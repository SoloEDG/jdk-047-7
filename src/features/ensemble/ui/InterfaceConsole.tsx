import { ENSEMBLE_SCENARIOS } from '../model/defaults';
import type { EnsembleDocument, InterfaceFlow, InterfacePort, SolverEvidence } from '../model/types';
import type { TransitQueues } from '../lib/solveEnsemble';
import { InterfaceDiagram } from './InterfaceDiagram';
import { PortEditor } from './PortEditor';
import { TransitViewer } from './TransitViewer';
import { EvidenceCard } from './EvidenceCard';

interface Props {
  doc: EnsembleDocument;
  flows: InterfaceFlow[];
  displayGeneration: number;
  queues: TransitQueues;
  evidence: SolverEvidence | null;
  conflictPortIds: string[];
  transitSelected: string | null;
  onTransitSelect: (id: string | null) => void;
  disabled: boolean;
  onPortsChange: (ports: InterfacePort[]) => void;
  onAddPort: (draft: Omit<InterfacePort, 'id'>) => void;
  onScenario: (id: string) => void;
}

export function InterfaceConsole(props: Props) {
  return <aside className="ensemble-console" aria-label="接口与在途内容控制台">
    <section className="panel console-panel scenario-panel">
      <div className="section-heading"><h2>合奏场景</h2><span className="small-label">一键载入验证构型</span></div>
      <div className="scenario-row">
        {ENSEMBLE_SCENARIOS.map(scenario => <button key={scenario.id} className="scenario-button" disabled={props.disabled} onClick={() => props.onScenario(scenario.id)} title={scenario.description}>
          <strong>{scenario.label}</strong><small>{scenario.description}</small>
        </button>)}
      </div>
    </section>
    <section className="panel console-panel">
      <div className="section-heading"><h2>有向接口</h2><span className="small-label">边缘细胞 → 虚拟邻格</span></div>
      <InterfaceDiagram ports={props.doc.ports} flows={props.flows} generation={props.displayGeneration} conflictPortIds={props.conflictPortIds} />
      <PortEditor ports={props.doc.ports} flows={props.flows} conflictPortIds={props.conflictPortIds} disabled={props.disabled} onChange={props.onPortsChange} onAdd={props.onAddPort} />
    </section>
    <section className="panel console-panel">
      <TransitViewer queues={props.queues} ports={props.doc.ports} selectedId={props.transitSelected} onSelect={props.onTransitSelect} />
    </section>
    <section className="panel console-panel">
      <EvidenceCard evidence={props.evidence} />
    </section>
  </aside>;
}

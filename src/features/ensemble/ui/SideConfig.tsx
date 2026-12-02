import type { Note } from '../../../shared/types';
import { RulesPanel } from '../../rules';
import { MappingPanel } from '../../mapping';
import { RhythmPanel } from '../../rhythm';
import type { EnsembleSide } from '../model/types';

interface Props {
  side: EnsembleSide;
  notes: Note[];
  generation: number;
  disabled: boolean;
  onChange: (side: EnsembleSide) => void;
}

export function SideConfig({ side, notes, generation, disabled, onChange }: Props) {
  const accent = side.id === 'L' ? '#367e89' : '#d77b60';
  return <div className={`side-config side-config-${side.id.toLowerCase()}`} style={{ ['--side-accent' as string]: accent }}>
    <div className="side-config-head"><i style={{ background: accent }}/><h3>{side.name} · 独立规则 / 声部 / 节奏</h3></div>
    <RulesPanel rule={side.rule} disabled={disabled} onChange={rule => onChange({ ...side, rule })} />
    <MappingPanel voices={side.voices} notes={notes} disabled={disabled} onChange={voices => onChange({ ...side, voices })} />
    <RhythmPanel rhythm={side.rhythm} voices={side.voices} generation={generation} disabled={disabled} onChange={rhythm => onChange({ ...side, rhythm })} />
  </div>;
}

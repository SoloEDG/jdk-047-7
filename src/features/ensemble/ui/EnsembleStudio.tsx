import { useEffect, useRef, useState } from 'react';
import type { Grid, Note } from '../../../shared/types';
import { gridHash } from '../../../shared/grid';
import { makePattern, paintLine } from '../../grid';
import type { PatternName } from '../../grid';
import { createAudioEngine, mapEvents } from '../../mapping';
import type { AudioEngine } from '../../mapping';
import { gateNotes, stepDuration } from '../../rhythm';
import { RecordingPanel, exportPerformance, isEnsembleTake } from '../../recording';
import type { AnyTake } from '../../recording';
import type { useArchive } from '../../../app/useArchive';
import { TransportBar } from '../../../app/TransportBar';
import { useTransport } from '../../../app/useTransport';
import { useEnsemble } from './useEnsemble';
import { CandidateBar } from './CandidateBar';
import { GridStage } from './GridStage';
import { SideConfig } from './SideConfig';
import { InterfaceConsole } from './InterfaceConsole';
import { portColor } from './TransitViewer';
import { newPortId, ENSEMBLE_SCENARIOS } from '../model/defaults';
import type {
  EnsembleCandidate, EnsembleDocument, EnsembleFrame, EnsembleTake, GridId, InterfaceFlow,
  InterfacePort, SolverEvidence,
} from '../model/types';
import {
  solveEnsembleStep, commitEnsembleCandidate, cloneQueues, findCandidateBySignature,
} from '../lib/solveEnsemble';
import type { EnsembleSolve, TransitQueues } from '../lib/solveEnsemble';
import { createEnsembleTake, appendEnsembleFrame, ENSEMBLE_MAX_FRAMES } from '../lib/recording';
import './ensemble.css';

type Archive = ReturnType<typeof useArchive>;
type PendingChoice = { generation: number; solve: EnsembleSolve };
type ConflictState = { portIds: string[]; reason: string; generation: number };
type ReplayState = {
  take: EnsembleTake;
  index: number;
  saved: { doc: EnsembleDocument; grids: Record<GridId, Grid>; generation: number; queues: TransitQueues };
};

function cloneGrids(grids: Record<GridId, Grid>): Record<GridId, Grid> {
  return { L: [...grids.L], R: [...grids.R] };
}

export function EnsembleStudio({ archive }: { archive: Archive }) {
  const ensemble = useEnsemble();
  const engineRef = useRef<AudioEngine | null>(null);
  engineRef.current ??= createAudioEngine();
  const [sound, setSound] = useState(false);
  const audible = useRef(false);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const [busy, setBusy] = useState(false);
  const operation = useRef(0);

  const [flows, setFlows] = useState<InterfaceFlow[]>([]);
  const [evidence, setEvidence] = useState<SolverEvidence | null>(null);
  const [pending, setPendingState] = useState<PendingChoice | null>(null);
  const pendingRef = useRef<PendingChoice | null>(null);
  const [conflict, setConflict] = useState<ConflictState | null>(null);
  const [auditionSignature, setAuditionSignature] = useState<string | null>(null);
  const [transitSelected, setTransitSelected] = useState<string | null>(null);

  const [recording, setRecording] = useState(false);
  const takeRef = useRef<EnsembleTake | null>(null);
  const [frameCount, setFrameCount] = useState(0);
  const [replaying, setReplaying] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const replayRef = useRef<ReplayState | null>(null);
  const conflictKeyRef = useRef('');
  const randomSeed = useRef(47);

  useEffect(() => () => { engineRef.current?.dispose(); }, []);

  function setPending(next: PendingChoice | null) {
    pendingRef.current = next;
    setPendingState(next);
  }

  function buildNotes(candidate: EnsembleCandidate, gated: boolean, generation: number): Record<GridId, Note[]> {
    const doc = ensemble.current.current.doc;
    const sideNotes = (id: GridId): Note[] => {
      const mapped = mapEvents(candidate.events[id], doc.sides[id].voices, doc.size);
      return gated ? gateNotes(mapped, doc.sides[id].rhythm, generation) : mapped;
    };
    return { L: sideNotes('L'), R: sideNotes('R') };
  }

  function finishRecording() {
    if (takeRef.current?.frames.length) archive.store(takeRef.current);
    else archive.setStatus('录制尚未包含演化，可单步或开始演奏。');
    takeRef.current = null;
    setRecording(false);
  }

  function recordFrame(frame: EnsembleFrame) {
    if (!takeRef.current) return;
    takeRef.current = appendEnsembleFrame(takeRef.current, frame);
    setFrameCount(takeRef.current.frames.length);
    if (takeRef.current.frames.length >= ENSEMBLE_MAX_FRAMES) finishRecording();
  }

  /** 提交一个选定候选：更新两边状态、在途队列、流动与声音，并写入录制帧。 */
  function applyCommit(
    solve: EnsembleSolve,
    candidate: EnsembleCandidate,
    generation: number,
    queuesBefore: TransitQueues,
    gridsBefore: Record<GridId, Grid>,
    record: boolean,
  ) {
    const doc = ensemble.current.current.doc;
    const commit = commitEnsembleCandidate(doc, solve, candidate, generation);
    const notes = buildNotes(candidate, true, generation);
    ensemble.updateGrids(commit.grids, commit.nextGeneration);
    ensemble.setEvents(commit.events);
    ensemble.setNotes(notes);
    ensemble.updateQueues(commit.queuesAfter);
    setFlows(commit.flows);
    setEvidence(solve.evidence);
    setPending(null);
    setConflict(null);
    conflictKeyRef.current = '';
    if (audible.current) engineRef.current?.play([...notes.L, ...notes.R]);
    if (record) {
      recordFrame({
        type: 'ensemble-step',
        generation,
        bpm: doc.sides.L.rhythm.bpm,
        doc: structuredClone(doc),
        transitBefore: queuesBefore,
        outcome: 'committed',
        leftInput: [...gridsBefore.L],
        rightInput: [...gridsBefore.R],
        leftOutputHash: gridHash(commit.grids.L),
        rightOutputHash: gridHash(commit.grids.R),
        choiceSignature: candidate.signature,
        evidence: solve.evidence,
        flows: commit.flows,
        transitAfter: commit.queuesAfter,
      });
    }
  }

  function endReplay() {
    const active = replayRef.current;
    if (active) {
      ensemble.resetWorkspace(active.saved.doc);
      ensemble.updateGrids(cloneGrids(active.saved.grids), active.saved.generation);
      ensemble.updateQueues(cloneQueues(active.saved.queues));
    }
    replayRef.current = null;
    setReplaying(false);
    setFlows([]);
    setEvidence(null);
    setPending(null);
    setConflict(null);
    setTransitSelected(null);
    archive.setStatus('重放结束，已回到演出前的工作区。');
  }

  /** 重放一帧：用保存的两边状态与在途内容重新求解/复算两边，再核对选解与哈希。 */
  function replayTick(active: ReplayState): number | null {
    const frame = active.take.frames[active.index];
    if (!frame) { endReplay(); return null; }
    const doc = structuredClone(frame.doc);
    const queuesBefore = cloneQueues(frame.transitBefore);
    const gridsBefore: Record<GridId, Grid> = { L: [...frame.leftInput], R: [...frame.rightInput] };
    ensemble.updateDoc(doc);
    ensemble.updateQueues(queuesBefore);
    ensemble.updateGrids(gridsBefore, frame.generation);
    const solve = solveEnsembleStep(doc, gridsBefore, frame.generation, queuesBefore);

    if (frame.outcome === 'conflict') {
      const samePorts = JSON.stringify([...solve.conflictPortIds].sort()) === JSON.stringify([...frame.evidence.conflictPortIds].sort());
      if (solve.status !== 'conflict' || !samePorts) {
        endReplay(); archive.setStatus('合奏录制校验失败（冲突证据不一致），已恢复工作区。'); return null;
      }
      setEvidence(solve.evidence);
      setFlows([]);
      setConflict({ portIds: solve.conflictPortIds, reason: solve.evidence.conflictReason, generation: solve.nextGeneration });
      setPending(null);
      ensemble.setEvents({ L: [], R: [] });
      ensemble.setNotes({ L: [], R: [] });
      active.index++;
      setReplayIndex(active.index);
      return stepDuration(doc.sides.L.rhythm);
    }

    if (solve.status !== 'ok') {
      endReplay(); archive.setStatus('合奏录制校验失败（重算无解），已恢复工作区。'); return null;
    }
    const candidate = findCandidateBySignature(solve.candidates, frame.choiceSignature);
    if (!candidate
      || gridHash(candidate.grids.L) !== frame.leftOutputHash
      || gridHash(candidate.grids.R) !== frame.rightOutputHash) {
      endReplay(); archive.setStatus('合奏录制校验失败（两边输出哈希不一致），已恢复工作区。'); return null;
    }
    const commit = commitEnsembleCandidate(doc, solve, candidate, frame.generation);
    const notes = buildNotes(candidate, true, frame.generation);
    ensemble.updateGrids(commit.grids, commit.nextGeneration);
    ensemble.setEvents(commit.events);
    ensemble.setNotes(notes);
    ensemble.updateQueues(commit.queuesAfter);
    setFlows(commit.flows);
    setEvidence(solve.evidence);
    setConflict(null);
    setPending(null);
    if (audible.current) engineRef.current?.play([...notes.L, ...notes.R]);
    active.index++;
    setReplayIndex(active.index);
    return stepDuration(doc.sides.L.rhythm);
  }

  function tick(): number | null {
    const activeReplay = replayRef.current;
    if (activeReplay) return replayTick(activeReplay);
    if (pendingRef.current) return null; // 并列解等待试听选定
    const core = ensemble.current.current;
    const { doc, grids, generation, queues } = core;
    const solve = solveEnsembleStep(doc, grids, generation, queues);
    setEvidence(solve.evidence);

    if (solve.status === 'conflict') {
      const key = `${generation}#${solve.conflictPortIds.join(',')}`;
      setConflict({ portIds: solve.conflictPortIds, reason: solve.evidence.conflictReason, generation: solve.nextGeneration });
      setPending(null);
      setFlows([]);
      if (takeRef.current && conflictKeyRef.current !== key) {
        conflictKeyRef.current = key;
        recordFrame({
          type: 'ensemble-step',
          generation,
          bpm: doc.sides.L.rhythm.bpm,
          doc: structuredClone(doc),
          transitBefore: cloneQueues(queues),
          outcome: 'conflict',
          leftInput: [...grids.L],
          rightInput: [...grids.R],
          evidence: solve.evidence,
          flows: [],
        });
      }
      archive.setStatus(`第 ${solve.nextGeneration} 代无自洽解，已停在第 ${generation} 代；冲突接口已标红。`);
      return null;
    }

    setConflict(null);
    if (solve.evidence.tie) {
      setPending({ generation, solve });
      archive.setStatus(`第 ${solve.nextGeneration} 代有 ${solve.evidence.optimalCount} 个最小变化并列解，请试听后选定。`);
      return null;
    }

    applyCommit(solve, solve.candidates[0], generation, cloneQueues(queues), grids, true);
    return stepDuration(doc.sides.L.rhythm);
  }

  const transport = useTransport(tick, () => engineRef.current?.stop());

  async function enableSound(): Promise<boolean> {
    try { await engineRef.current?.unlock(); return true; }
    catch { archive.setStatus('浏览器未能启动声音，可继续无声演化。'); return false; }
  }

  async function play() {
    if (transport.running) { transport.stop(); return; }
    if (pendingRef.current) {
      const choice = pendingRef.current;
      chooseCandidate(choice.solve.candidates[0]);
    }
    const token = ++operation.current;
    setBusy(true);
    if (soundRef.current) audible.current = await enableSound();
    if (token === operation.current) transport.start();
    setBusy(false);
  }

  function reset() {
    operation.current++;
    transport.stop();
    if (replayRef.current) { endReplay(); return; }
    ensemble.resetWorkspace();
    setFlows([]);
    setEvidence(null);
    setPending(null);
    setConflict(null);
    setTransitSelected(null);
    setAuditionSignature(null);
    conflictKeyRef.current = '';
    archive.setStatus('已复位到两侧初始图案与接口。');
  }

  function applyPattern(sideId: GridId, name: PatternName) {
    transport.stop();
    const doc = ensemble.current.current.doc;
    const side = doc.sides[sideId];
    const grid = makePattern(name, doc.size, randomSeed.current++);
    const nextDoc: EnsembleDocument = {
      ...doc,
      sides: { ...doc.sides, [sideId]: { ...side, seed: [...grid] } },
    };
    ensemble.resetWorkspace(nextDoc);
    setFlows([]); setEvidence(null); setPending(null); setConflict(null); setTransitSelected(null);
  }

  function paint(sideId: GridId, from: number, to: number, value: number) {
    const core = ensemble.current.current;
    const painted = paintLine(core.grids[sideId], core.doc.size, from, to, value);
    ensemble.updateGrids({ ...core.grids, [sideId]: painted });
    if (core.generation === 0) {
      const side = core.doc.sides[sideId];
      ensemble.updateDoc({ ...core.doc, sides: { ...core.doc.sides, [sideId]: { ...side, seed: [...painted] } } });
    }
    setPending(null);
    setConflict(null);
  }

  function changeSide(sideId: GridId, side: EnsembleDocument['sides'][GridId]) {
    const doc = ensemble.current.current.doc;
    ensemble.updateDoc({ ...doc, sides: { ...doc.sides, [sideId]: side } });
    setPending(null);
    setConflict(null);
  }

  function changePorts(ports: InterfacePort[]) {
    const doc = ensemble.current.current.doc;
    ensemble.updateDoc({ ...doc, ports });
    const aliveIds = new Set(ports.map(port => port.id));
    const queues = ensemble.current.current.queues;
    const nextQueues: TransitQueues = {};
    for (const [id, messages] of Object.entries(queues)) if (aliveIds.has(id)) nextQueues[id] = messages;
    ensemble.updateQueues(nextQueues);
    setPending(null);
    setConflict(null);
  }

  function addPort(draft: Omit<InterfacePort, 'id'>) {
    changePorts([...ensemble.current.current.doc.ports, { ...draft, id: newPortId() }]);
    setTransitSelected(null);
  }

  function loadScenario(id: string) {
    const scenario = ENSEMBLE_SCENARIOS.find(item => item.id === id);
    if (!scenario) return;
    transport.stop();
    ensemble.resetWorkspace(scenario.build());
    setFlows([]); setEvidence(null); setPending(null); setConflict(null); setTransitSelected(null);
    conflictKeyRef.current = '';
    archive.setStatus(`已载入场景「${scenario.label}」：${scenario.description}。点单步或开始演奏。`);
  }

  function chooseCandidate(candidate: EnsembleCandidate) {
    const choice = pendingRef.current;
    if (!choice) return;
    const queuesBefore = cloneQueues(ensemble.current.current.queues);
    const gridsBefore = ensemble.current.current.grids;
    applyCommit(choice.solve, candidate, choice.generation, queuesBefore, gridsBefore, true);
    setAuditionSignature(null);
    archive.setStatus(`已选定候选 ${candidate.signature.slice(0, 8)}（合计 ${candidate.totalChanges} 个变化），进入第 ${choice.generation + 1} 代。`);
  }

  async function audition(candidate: EnsembleCandidate) {
    try { await engineRef.current?.unlock(); }
    catch { archive.setStatus('浏览器未能启动声音进行试听。'); return; }
    const notes = buildNotes(candidate, false, 0);
    engineRef.current?.play([...notes.L, ...notes.R]);
    setAuditionSignature(candidate.signature);
    archive.setStatus(`试听候选 ${candidate.signature.slice(0, 8)}：左 ${candidate.changes.L} / 右 ${candidate.changes.R} 变化，合计 ${candidate.totalChanges}。`);
    window.setTimeout(() => setAuditionSignature(current => current === candidate.signature ? null : current), 1400);
  }

  function toggleRecording() {
    if (takeRef.current) { finishRecording(); return; }
    takeRef.current = createEnsembleTake(ensemble.doc.size);
    setRecording(true);
    setFrameCount(0);
    archive.setStatus('合奏录制中：每代包含两边状态、在途内容与选解证据，重放将同时复算两边。');
  }

  function beginReplay(selected: AnyTake) {
    if (!isEnsembleTake(selected)) return;
    transport.stop();
    replayRef.current = {
      take: selected,
      index: 0,
      saved: structuredClone({
        doc: ensemble.current.current.doc,
        grids: ensemble.current.current.grids,
        generation: ensemble.current.current.generation,
        queues: ensemble.current.current.queues,
      }),
    };
    setReplaying(true);
    setReplayIndex(0);
    setPending(null);
    setConflict(null);
    setTransitSelected(null);
    transport.start();
  }

  // 为两块画布计算接口边缘标记。
  const edgeMarks: Record<GridId, { edge: InterfacePort['fromEdge']; color: string; active: boolean }[]> = { L: [], R: [] };
  for (const port of ensemble.doc.ports) {
    const isConflict = conflict?.portIds.includes(port.id) ?? false;
    const color = isConflict ? '#c0392b' : portColor(port.id, ensemble.doc.ports);
    const active = isConflict || flows.some(flow => flow.portId === port.id);
    edgeMarks[port.from].push({ edge: port.fromEdge, color, active });
    edgeMarks[port.to].push({ edge: port.toEdge, color, active });
  }

  return <>
    <TransportBar
      running={transport.running}
      replaying={replaying}
      generation={ensemble.generation}
      sound={sound}
      busy={busy}
      stepDisabled={!!pending}
      onPlay={() => { void play(); }}
      onStep={() => { tick(); }}
      onReset={reset}
      onSound={() => {
        const next = !sound;
        soundRef.current = next;
        setSound(next);
        if (!next) { audible.current = false; engineRef.current?.stop(); }
        else { void enableSound().then(ok => { if (soundRef.current) audible.current = ok; }); }
      }}
    />
    <CandidateBar
      pending={pending}
      conflict={conflict}
      auditionSignature={auditionSignature}
      onAudition={candidate => { void audition(candidate); }}
      onChoose={chooseCandidate}
      onDismissConflict={() => setConflict(null)}
    />
    <div className="ensemble-stage">
      <GridStage
        side={ensemble.doc.sides.L}
        grid={ensemble.grids.L}
        generation={ensemble.generation}
        events={ensemble.events.L}
        edgeMarks={edgeMarks.L}
        disabled={replaying}
        onPaint={(from, to, value) => paint('L', from, to, value)}
        onPattern={name => applyPattern('L', name)}
      />
      <InterfaceConsole
        doc={ensemble.doc}
        flows={flows}
        displayGeneration={ensemble.generation}
        queues={ensemble.queues}
        evidence={evidence}
        conflictPortIds={conflict?.portIds ?? []}
        transitSelected={transitSelected}
        onTransitSelect={setTransitSelected}
        disabled={replaying}
        onPortsChange={changePorts}
        onAddPort={addPort}
        onScenario={loadScenario}
      />
      <GridStage
        side={ensemble.doc.sides.R}
        grid={ensemble.grids.R}
        generation={ensemble.generation}
        events={ensemble.events.R}
        edgeMarks={edgeMarks.R}
        disabled={replaying}
        onPaint={(from, to, value) => paint('R', from, to, value)}
        onPattern={name => applyPattern('R', name)}
      />
    </div>
    <div className="ensemble-config">
      <SideConfig side={ensemble.doc.sides.L} notes={ensemble.notes.L} generation={ensemble.generation} disabled={replaying} onChange={side => changeSide('L', side)} />
      <SideConfig side={ensemble.doc.sides.R} notes={ensemble.notes.R} generation={ensemble.generation} disabled={replaying} onChange={side => changeSide('R', side)} />
    </div>
    <RecordingPanel
      takes={archive.takes.filter(isEnsembleTake)}
      recording={recording}
      frameCount={frameCount}
      replaying={replaying}
      replayIndex={replayIndex}
      status={archive.status}
      onRecord={toggleRecording}
      onReplay={beginReplay}
      onExport={exportPerformance}
      onDelete={archive.remove}
      onImport={archive.importTake}
    />
  </>;
}

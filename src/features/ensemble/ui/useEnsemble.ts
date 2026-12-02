import { useRef, useState } from 'react';
import type { CellEvent, Grid, Note } from '../../../shared/types';
import type { EnsembleDocument, GridId } from '../model/types';
import type { TransitQueues } from '../lib/solveEnsemble';
import { createDefaultEnsemble } from '../model/defaults';

export interface EnsembleCore {
  doc: EnsembleDocument;
  grids: Record<GridId, Grid>;
  generation: number;
  queues: TransitQueues;
}

function initialGrids(doc: EnsembleDocument): Record<GridId, Grid> {
  return { L: [...doc.sides.L.seed], R: [...doc.sides.R.seed] };
}

/** 双网格合奏的工作区状态：两边网格、代次、在途队列与事件/音符。 */
export function useEnsemble() {
  const [doc, setDocument] = useState<EnsembleDocument>(createDefaultEnsemble);
  const [grids, setGrids] = useState<Record<GridId, Grid>>(() => initialGrids(doc));
  const [generation, setGeneration] = useState(0);
  const [queues, setQueues] = useState<TransitQueues>({});
  const [events, setEvents] = useState<Record<GridId, CellEvent[]>>({ L: [], R: [] });
  const [notes, setNotes] = useState<Record<GridId, Note[]>>({ L: [], R: [] });
  const current = useRef<EnsembleCore>({ doc, grids, generation: 0, queues: {} });

  function updateDoc(next: EnsembleDocument) {
    current.current.doc = next;
    setDocument(next);
  }
  function updateGrids(next: Record<GridId, Grid>, nextGeneration = current.current.generation) {
    current.current.grids = next;
    current.current.generation = nextGeneration;
    setGrids(next);
    setGeneration(nextGeneration);
  }
  function updateQueues(next: TransitQueues) {
    current.current.queues = next;
    setQueues(next);
  }
  function resetWorkspace(nextDoc?: EnsembleDocument) {
    const document = nextDoc ?? current.current.doc;
    const nextGrids = initialGrids(document);
    current.current.doc = document;
    current.current.grids = nextGrids;
    current.current.generation = 0;
    current.current.queues = {};
    setDocument(document);
    setGrids(nextGrids);
    setGeneration(0);
    setQueues({});
    setEvents({ L: [], R: [] });
    setNotes({ L: [], R: [] });
  }

  return {
    doc, grids, generation, queues, events, notes, current,
    updateDoc, updateGrids, updateQueues, setEvents, setNotes, resetWorkspace,
  };
}

export type EnsembleBand = ReturnType<typeof useEnsemble>;

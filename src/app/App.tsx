import { useState } from 'react';
import { useArchive } from './useArchive';
import { SingleStudio } from './SingleStudio';
import { EnsembleStudio } from '../features/ensemble/ui/EnsembleStudio';

type Mode = 'ensemble' | 'single';

function initialMode(): Mode {
  const param = new URLSearchParams(window.location.search).get('mode');
  if (param === 'single') return 'single';
  if (param === 'ensemble') return 'ensemble';
  return 'ensemble';
}

export function App() {
  const archive = useArchive();
  const [mode, setMode] = useState<Mode>(initialMode);
  return <main>
    <header className="page-header">
      <div className="brand-mark" aria-hidden="true"><span/><span/><span/><span/></div>
      <div className="brand"><span className="eyebrow">CELLULAR BAND</span><h1>细胞自动机乐队</h1></div>
      <p>让规则生长，让变化发声。</p>
      <div className="mode-switch" role="tablist" aria-label="工作台模式">
        <button role="tab" aria-selected={mode === 'ensemble'} className={mode === 'ensemble' ? 'active' : ''} onClick={() => setMode('ensemble')}>双网格合奏</button>
        <button role="tab" aria-selected={mode === 'single'} className={mode === 'single' ? 'active' : ''} onClick={() => setMode('single')}>单网格</button>
      </div>
      <span className="studio-label">演奏工作台</span>
    </header>
    {mode === 'ensemble' ? <EnsembleStudio archive={archive}/> : <SingleStudio archive={archive}/>}
    <footer className="page-footer"><span>出生与消亡，都是一次演奏。</span><span className="mono">BAND / JDK–047</span></footer>
  </main>;
}

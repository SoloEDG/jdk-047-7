import { useRef, useState } from 'react';
import type { AnyTake } from '../features/recording';
import { loadAnyTakes, saveAnyTakes, parseTake } from '../features/recording';
export function useArchive() {
  const initial = useRef<ReturnType<typeof loadAnyTakes> | null>(null);
  initial.current ??= loadAnyTakes();
  const [takes, setTakes] = useState<AnyTake[]>(initial.current.takes);
  const [status, setStatus] = useState(initial.current.error || '就绪');
  const current = useRef(takes);
  function replace(next: AnyTake[]) {
    current.current = next;
    setTakes(next);
    try { saveAnyTakes(next); setStatus('已保存到本地'); }
    catch { setStatus('本地空间不足，本场仍可下载。'); }
  }
  function store(take: AnyTake) {
    replace([take, ...current.current.filter(value => value.id !== take.id)].slice(0, 8));
  }
  function importTake(text: string) {
    try { store(parseTake(text)); }
    catch (error) { setStatus(error instanceof Error ? error.message : '导入失败'); }
  }
  return { takes, status, setStatus, store, importTake, remove: (id: string) => replace(current.current.filter(take => take.id !== id)) };
}

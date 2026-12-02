import type { Evolution, Grid, Rule } from '../../../shared/types';

/** 计算某格在同一网格内的八邻域存活数（边界规则与原演化一致）。 */
export function neighborCount(grid: Grid, size: number, x: number, y: number, boundary: Rule['boundary']): number {
  let count = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      let nx = x + dx;
      let ny = y + dy;
      if (boundary === 'wrap') {
        nx = (nx + size) % size;
        ny = (ny + size) % size;
      }
      if (nx >= 0 && nx < size && ny >= 0 && ny < size) count += grid[ny * size + nx];
    }
  }
  return count;
}

/** 单格下一代状态；extra 为接口注入的虚拟邻格存活数（可使总数超过 8）。 */
export function cellNextState(grid: Grid, size: number, x: number, y: number, rule: Rule, extra = 0): number {
  const index = y * size + x;
  const count = neighborCount(grid, size, x, y, rule.boundary) + extra;
  const alive = grid[index] === 1;
  return (alive ? rule.survive : rule.birth).includes(count) ? 1 : 0;
}

export function evolve(grid: Grid, size: number, rule: Rule, extras?: ArrayLike<number>): Evolution {
  const next = Array<number>(grid.length).fill(0);
  const events: Evolution['events'] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      const extra = extras ? extras[index] ?? 0 : 0;
      const value = cellNextState(grid, size, x, y, rule, extra);
      next[index] = value;
      if (next[index] !== grid[index]) events.push({ index, x, y, kind: next[index] ? 'birth' : 'death' });
    }
  }
  return { grid: next, events };
}

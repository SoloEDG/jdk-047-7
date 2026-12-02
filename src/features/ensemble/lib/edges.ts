import type { Grid } from '../../../shared/types';
import type { EdgeId, InterfacePort } from '../model/types';

/**
 * 边缘线的规范遍历方向（均为视觉上的“从左到右 / 从上到下”）：
 * N: (x=0..s-1, y=0)      左上 -> 右上
 * S: (x=0..s-1, y=s-1)    左下 -> 右下
 * W: (x=0, y=0..s-1)      左上 -> 左下
 * E: (x=s-1, y=0..s-1)    右上 -> 右下
 * 角细胞会同时属于相邻两条边（按各自遍历位置各出现一次）。
 */
export function edgeCellIndex(edge: EdgeId, position: number, size: number): number {
  switch (edge) {
    case 'N': return 0 * size + position;
    case 'S': return (size - 1) * size + position;
    case 'W': return position * size + 0;
    case 'E': return position * size + (size - 1);
  }
}

export function edgeCellXY(edge: EdgeId, position: number, size: number): { x: number; y: number } {
  switch (edge) {
    case 'N': return { x: position, y: 0 };
    case 'S': return { x: position, y: size - 1 };
    case 'W': return { x: 0, y: position };
    case 'E': return { x: size - 1, y: position };
  }
}

/** 提取整条边缘线（规范顺序）。 */
export function extractEdge(grid: Grid, edge: EdgeId, size: number): Grid {
  const line = Array<number>(size);
  for (let i = 0; i < size; i++) line[i] = grid[edgeCellIndex(edge, i, size)];
  return line;
}

/**
 * 目标边位置 j 对应的源边位置。
 * flip=false 时同向对位；flip=true 时反向对位。
 */
export function mappedSourcePosition(port: Pick<InterfacePort, 'flip'>, targetPosition: number, size: number): number {
  return port.flip ? size - 1 - targetPosition : targetPosition;
}

/** 一个细胞坐标所属的边（角点属于两条边）。 */
export function edgesContaining(x: number, y: number, size: number): EdgeId[] {
  const edges: EdgeId[] = [];
  if (y === 0) edges.push('N');
  if (y === size - 1) edges.push('S');
  if (x === 0) edges.push('W');
  if (x === size - 1) edges.push('E');
  return edges;
}

export function edgeAliveCount(line: Grid): number {
  return line.reduce((sum, value) => sum + (value === 1 ? 1 : 0), 0);
}

export function formatEdgeLabel(port: Pick<InterfacePort, 'from' | 'fromEdge' | 'to' | 'toEdge'>): string {
  return `${port.from}·${port.fromEdge} → ${port.to}·${port.toEdge}`;
}

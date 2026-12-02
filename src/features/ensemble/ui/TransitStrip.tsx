import type { Grid } from '../../../shared/types';

interface StripProps {
  line: Grid;
  color?: string;
  className?: string;
  testId?: string;
}

/** 一条边缘细胞线的迷你可视化（24 格），用于在途内容查看与接口流动。 */
export function TransitStrip({ line, color = '#367e89', className = '', testId }: StripProps) {
  return <div className={`transit-strip ${className}`} data-testid={testId} style={{ gridTemplateColumns: `repeat(${line.length}, 1fr)` }} aria-label={`边缘线，${line.reduce((s, v) => s + v, 0)} 个存活细胞`}>
    {line.map((value, i) => <span key={i} className={`transit-cell ${value ? 'alive' : ''}`} style={value ? { background: color, borderColor: color } : undefined} title={`位置 ${i}：${value ? '存活' : '空'}`} />)}
  </div>;
}

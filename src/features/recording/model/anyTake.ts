import type { Performance } from '../../../shared/types';
import type { EnsembleTake } from '../../ensemble/model/types';

export type AnyTake = Performance | EnsembleTake;

export function isEnsembleTake(take: AnyTake): take is EnsembleTake {
  const version = (take as { version?: unknown }).version;
  return (take as EnsembleTake).kind === 'ensemble' || version === 2;
}

export function isPerformanceTake(take: AnyTake): take is Performance {
  return !isEnsembleTake(take);
}

import type { Buchungsanfragen } from './app';

export type EnrichedBuchungsanfragen = Buchungsanfragen & {
  hausName: string;
};

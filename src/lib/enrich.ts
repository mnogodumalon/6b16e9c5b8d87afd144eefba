import type { EnrichedBuchungsanfragen } from '@/types/enriched';
import type { Buchungsanfragen, Ferienhaeuser } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { displayPart } from '@/lib/journey/rules';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => displayPart(r.fields[f])).filter(Boolean).join(' ').trim();
}

interface BuchungsanfragenMaps {
  ferienhaeuserMap: Map<string, Ferienhaeuser>;
}

export function enrichBuchungsanfragen(
  buchungsanfragen: Buchungsanfragen[],
  maps: BuchungsanfragenMaps
): EnrichedBuchungsanfragen[] {
  return buchungsanfragen.map(r => ({
    ...r,
    hausName: resolveDisplay(r.fields.haus, maps.ferienhaeuserMap, 'haus_name'),
  }));
}

import { useMemo, useState } from 'react';
import { format, parseISO, addDays, differenceInCalendarDays } from 'date-fns';
import { IconPlus, IconHome, IconCalendarEvent, IconInbox, IconUsers } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor, countOf } from '@/config/plan';
import type { EnrichedBuchungsanfragen } from '@/types/enriched';
import { extractRecordId } from '@/services/livingAppsService';
import { formatDate, formatCurrency, lookupKey } from '@/lib/formatters';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { useClock, gruss, namen } from '@/lib/polish';
import { DashboardGrid } from '@/components/DashboardGrid';
import { WorkList } from '@/components/WorkList';
import { StatCard, StatCardRow } from '@/components/StatCard';
import { CalendarWidget, type CalendarEvent } from '@/components/widgets/CalendarWidget';
import { HausAnfragenQr } from '@/components/widgets/JoinQr';
import { Button } from '@/components/ui/button';

type KpiFilter = 'all' | 'open';

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { ferienhaeuser, buchungsanfragen } = data;
  const clock = useClock();
  const [houseFilter, setHouseFilter] = useState<string | null>(null);
  const [kpi, setKpi] = useState<KpiFilter>('all');

  // One shared advance helper: the status write belongs to the flows.
  const advance = (r: EnrichedBuchungsanfragen) => {
    const st = lookupKey(r.fields.status);
    if (st === 'angefragt') {
      const go = flowActionFor('buchungsanfragen', 'status', r.record_id, 'bestaetigt');
      return go ? { label: tx('Bestätigen'), onClick: go } : undefined;
    }
    if (st === 'bestaetigt') {
      const go = flowActionFor('buchungsanfragen', 'status', r.record_id, 'storniert');
      return go ? { label: tx('Stornieren'), onClick: go } : undefined;
    }
    return undefined;
  };

  const crud = useEntityCrud(data, {
    footer: (top) => {
      if (top.type !== 'buchungsanfragen') return undefined;
      const rec = crud_enriched().find(b => b.record_id === top.record.record_id);
      return rec ? advance(rec) : undefined;
    },
  });
  const enriched = crud.enriched.buchungsanfragen;
  function crud_enriched(): EnrichedBuchungsanfragen[] { return enriched; }

  const todayKey = format(clock, 'yyyy-MM-dd');
  const horizonKey = format(addDays(clock, 30), 'yyyy-MM-dd');

  const hausOf = (b: EnrichedBuchungsanfragen) => extractRecordId(b.fields.haus) ?? '';
  const guest = (b: EnrichedBuchungsanfragen) =>
    `${b.fields.gast_vorname ?? ''} ${b.fields.gast_nachname ?? ''}`.trim() || tx('Gast');
  const range = (b: EnrichedBuchungsanfragen) =>
    `${b.fields.anreise ? formatDate(b.fields.anreise) : '—'} – ${b.fields.abreise ? formatDate(b.fields.abreise) : '—'}`;

  const { open, confirmed, conflicts } = useMemo(() => {
    const o = enriched.filter(b => lookupKey(b.fields.status) === 'angefragt')
      .sort((a, b) => (a.fields.anreise ?? '').localeCompare(b.fields.anreise ?? ''));
    const c = enriched.filter(b => lookupKey(b.fields.status) === 'bestaetigt');
    const clash = new Set<string>();
    for (const r of o) {
      for (const k of c) {
        if (hausOf(r) === hausOf(k) && (r.fields.anreise ?? '') < (k.fields.abreise ?? '') && (k.fields.anreise ?? '') < (r.fields.abreise ?? '')) {
          clash.add(r.record_id);
        }
      }
    }
    return { open: o, confirmed: c, conflicts: clash };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enriched]);

  const arrivals = useMemo(() => confirmed
    .filter(b => (b.fields.anreise ?? '') >= todayKey)
    .sort((a, b) => (a.fields.anreise ?? '').localeCompare(b.fields.anreise ?? '')),
  [confirmed, todayKey]);
  const arrivals30 = arrivals.filter(b => (b.fields.anreise ?? '') <= horizonKey);

  const events: CalendarEvent[] = useMemo(() => enriched
    .filter(b => {
      const st = lookupKey(b.fields.status);
      if (st !== 'angefragt' && st !== 'bestaetigt') return false;
      if (kpi === 'open' && st !== 'angefragt') return false;
      if (houseFilter && hausOf(b) !== houseFilter) return false;
      return !!b.fields.anreise && !!b.fields.abreise;
    })
    .map(b => ({
      id: `b:${b.record_id}`,
      start: b.fields.anreise!.slice(0, 10),
      end: b.fields.abreise!.slice(0, 10),
      allDay: true,
      title: `${b.hausName ? b.hausName + ' · ' : ''}${guest(b)}`,
      subtitle: lookupKey(b.fields.status) === 'angefragt' ? tx('angefragt') : tx('bestätigt'),
      tone: lookupKey(b.fields.status) === 'angefragt' ? 'warning' as const : 'success' as const,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  [enriched, kpi, houseFilter]);

  const houses = useMemo(() => ferienhaeuser.map(h => {
    const mine = confirmed.filter(b => hausOf(b) === h.record_id);
    let nights = 0;
    for (const b of mine) {
      if (!b.fields.anreise || !b.fields.abreise) continue;
      const s = parseISO(b.fields.anreise) > clock ? parseISO(b.fields.anreise) : clock;
      const e = parseISO(b.fields.abreise) < addDays(clock, 30) ? parseISO(b.fields.abreise) : addDays(clock, 30);
      nights += Math.max(0, differenceInCalendarDays(e, s));
    }
    const next = mine.filter(b => (b.fields.anreise ?? '') >= todayKey)
      .sort((a, b) => (a.fields.anreise ?? '').localeCompare(b.fields.anreise ?? ''))[0];
    const stay = mine.find(b => (b.fields.anreise ?? '') <= todayKey && (b.fields.abreise ?? '') > todayKey);
    return { h, pct: Math.min(100, Math.round((nights / 30) * 100)), next, stay };
  }), [ferienhaeuser, confirmed, todayKey]);

  // Context line — names in every branch
  let context: string;
  if (open.length > 0) {
    context = tx`${namen(open.map(b => b.fields.gast_nachname ?? guest(b)))} warten auf deine Antwort — ${countOf('buchungsanfragen', open.length, appLabel('buchungsanfragen'))} offen.`;
  } else if (arrivals.length > 0) {
    const a = arrivals[0];
    context = tx`Alles beantwortet. Nächste Anreise: ${guest(a)} am ${formatDate(a.fields.anreise)} in ${a.hausName || tx('deinem Haus')}.`;
  } else {
    context = tx('Keine offenen Anfragen und keine anstehenden Anreisen — die Häuser warten auf neue Gäste.');
  }

  const openById = (id: string) => {
    const r = buchungsanfragen.find(b => b.record_id === id);
    if (r) crud.buchungsanfragen.openDetail(r);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{gruss(clock)}</h1>
          <p className="text-muted-foreground mt-1">{context}</p>
        </div>
        {crud.buchungsanfragen.canWrite && (
          <Button onClick={() => crud.buchungsanfragen.openCreate({ status: 'angefragt', ...(houseFilter ? { haus: houseFilter } : {}) })}>
            <IconPlus size={16} className="shrink-0" />
            <span>{tx('Buchung erfassen')}</span>
          </Button>
        )}
      </div>

      <DashboardGrid
        variant="split"
        kpis={
          <StatCardRow>
            <StatCard
              title={tx('Offene Anfragen')}
              value={open.length}
              description={open.length > 0 ? tx('Warten auf Bestätigung') : tx('Alles beantwortet')}
              icon={<IconInbox size={18} className="text-muted-foreground" />}
              tone={open.length > 0 ? 'warning' : 'default'}
              onClick={() => setKpi(k => (k === 'open' ? 'all' : 'open'))}
              active={kpi === 'open'}
            />
            <StatCard
              title={tx('Anreisen in 30 Tagen')}
              value={arrivals30.length}
              description={arrivals30[0] ? tx`Nächste: ${formatDate(arrivals30[0].fields.anreise)}` : tx('Keine geplant')}
              icon={<IconCalendarEvent size={18} className="text-muted-foreground" />}
            />
            <StatCard
              title={tx('Aktuell im Haus')}
              value={houses.filter(x => x.stay).length}
              description={tx`von ${countOf('ferienhaeuser', ferienhaeuser.length, appLabel('ferienhaeuser'))}`}
              icon={<IconUsers size={18} className="text-muted-foreground" />}
            />
          </StatCardRow>
        }
        primary={
          <CalendarWidget
            events={events}
            defaultView="month"
            weekStartsOn={1}
            locale={dateFnsLocale()}
            onEventClick={ev => openById(ev.id.split(':')[1])}
            onEmptyClick={crud.buchungsanfragen.canWrite ? (d) => crud.buchungsanfragen.openCreate({
              status: 'angefragt',
              anreise: format(d, 'yyyy-MM-dd'),
              ...(houseFilter ? { haus: houseFilter } : {}),
            }) : undefined}
          />
        }
        aside={
          <>
            <WorkList
              title={tx('Offene Anfragen')}
              items={open.map(r => ({
                id: r.record_id,
                title: `${guest(r)} · ${r.hausName}`,
                secondLine: (
                  <>
                    {conflicts.has(r.record_id)
                      ? <span className="font-medium text-destructive">{tx('Überschneidet Buchung')}</span>
                      : <span className="font-medium text-amber-600">{tx('angefragt')}</span>}
                    <span className="text-muted-foreground"> · {range(r)}</span>
                  </>
                ),
                action: advance(r),
              }))}
              onItemClick={openById}
              empty={{ text: arrivals[0] ? tx`Keine offenen Anfragen — nächste Anreise: ${guest(arrivals[0])}, ${formatDate(arrivals[0].fields.anreise)}` : tx('Keine offenen Anfragen.') }}
            />
            <WorkList
              title={tx('Anstehende Anreisen')}
              items={arrivals.map(r => ({
                id: r.record_id,
                title: `${guest(r)} · ${r.hausName}`,
                secondLine: (
                  <>
                    <span className="font-medium text-emerald-600">{tx('bestätigt')}</span>
                    <span className="text-muted-foreground"> · {range(r)}</span>
                  </>
                ),
                action: advance(r),
              }))}
              onItemClick={openById}
              empty={{ text: tx('Noch keine bestätigten Anreisen.') }}
            />
          </>
        }
      />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{appLabel('ferienhaeuser')}</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {houses.map(({ h, pct, next, stay }) => (
            <div
              key={h.record_id}
              className={`bg-card overflow-hidden rounded-xl border p-4 space-y-3 ${houseFilter === h.record_id ? 'ring-2 ring-primary' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  className="min-w-0 text-left"
                  onClick={() => crud.ferienhaeuser.openDetail(h)}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <IconHome size={16} className="shrink-0" />
                    <span className="truncate">{h.fields.haus_name}</span>
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {tx`${h.fields.personenzahl ?? 0} Personen`} · {tx`${formatCurrency(h.fields.preis_pro_nacht ?? 0)} / Nacht`}
                  </div>
                </button>
                <HausAnfragenQr recordId={h.record_id} size={72} showLink={false} />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{tx('Belegung nächste 30 Tage')}</span>
                  <span>{pct}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                </div>
              </div>
              <div className="text-sm text-muted-foreground">
                {stay
                  ? tx`Gerade da: ${guest(stay)} bis ${formatDate(stay.fields.abreise)}`
                  : next
                    ? tx`Nächste Anreise: ${guest(next)} am ${formatDate(next.fields.anreise)}`
                    : tx('Frei — keine bestätigte Anreise')}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={houseFilter === h.record_id ? 'default' : 'outline'}
                  onClick={() => setHouseFilter(f => (f === h.record_id ? null : h.record_id))}
                >
                  {houseFilter === h.record_id ? tx('Alle Häuser zeigen') : tx('Im Kalender zeigen')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>
      {crud.surfaces}
    </div>
  );
}

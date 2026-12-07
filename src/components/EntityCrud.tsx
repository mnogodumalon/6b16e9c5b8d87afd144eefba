/**
 * EntityCrud — pre-generated CRUD + overlay plumbing for the dashboard.
 * Compose it; NEVER re-roll dialog state, submit handlers, an overlay stack
 * or a RecordOverlayHost in the page — this file owns all of it.
 *
 * API at a glance:
 *   const data = useDashboardData();
 *   const crud = useEntityCrud(data, {
 *     // optional — the ONE semantic slot on the overlay: the record's next
 *     // workflow step. Return undefined for types without one.
 *     footer: (top) => top.type === 'ferienhaeuser'
 *       ? { label: …, onClick: () => … }
 *       : undefined,
 *   });
 *
 *   `top.type` is the SAME camelCase key as `crud.<entity>` — one spelling
 *   per entity, everywhere in this API.
 *   …
 *   crud.ferienhaeuser.openCreate({ …defaults })   // create dialog, prefilled — defaults are
 *                                       // shape-tolerant: bare lookup keys / record ids are fine
 *   crud.ferienhaeuser.openEdit(record)            // edit dialog (recordId + defaults wired)
 *   crud.ferienhaeuser.openDetail(record)          // record overlay — pass the RAW record,
 *                                       // enrichment is resolved inside
 *   crud.overlay                         // RecordOverlayStack<OverlayItem> for drills:
 *                                       // push / pop / replace / close
 *   crud.enriched.ferienhaeuser              // the display-ready array for EVERY entity —
 *                                       // Enriched* where relations exist, the raw array
 *                                       // otherwise. Reuse these; never call enrich*()
 *                                       // in the page, and never guess which entity has
 *                                       // one: they all do.
 *   {crud.surfaces}                      // render ONCE at the end of the page JSX:
 *                                       // all entity dialogs + the overlay host
 *
 * Built in (do NOT re-implement): optimistic update + Rückgängig counter-write
 * on edit, fetchAll-on-error, edit-from-overlay, and per-entity overlay bodies
 * (RecordHeader + <{Entity}Details> with every relation reachable and the
 * contextual "+" prefilled; list-field back-references additionally get a
 * "choose existing" picker that links an EXISTING record — built in, do not
 * re-roll). Drag writes (onEventDrop/onCardMove) stay YOURS:
 * optimistic setter first, PATCH in background, undoToast with counter-write.
 *
 * Overlay content per entity (the host renders these — you never compose
 * Details blocks yourself):
 *   ferienhaeuser: haus_name, personenzahl, preis_pro_nacht, beschreibung  ·  ← buchungsanfragen (list + contextual +)
 *   buchungsanfragen: haus, anreise, abreise, gast_vorname, gast_nachname, gast_email, gast_telefon, anzahl_personen, …  ·  → ferienhaeuser
 */
import { useState, useMemo, type ReactNode } from 'react';
import type { Ferienhaeuser, Buchungsanfragen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { enrichBuchungsanfragen } from '@/lib/enrich';
import type { EnrichedBuchungsanfragen } from '@/types/enriched';
import { useDashboardData } from '@/hooks/useDashboardData';
import {
  useRecordOverlayStack, RecordOverlayHost, RecordHeader,
  type RecordOverlayStack,
} from '@/components/widgets/RecordView';
import { FerienhaeuserDialog, type FerienhaeuserDialogDefaults } from '@/components/dialogs/FerienhaeuserDialog';
import { FerienhaeuserDetails } from '@/components/details/FerienhaeuserDetails';
import { BuchungsanfragenDialog, type BuchungsanfragenDialogDefaults } from '@/components/dialogs/BuchungsanfragenDialog';
import { BuchungsanfragenDetails } from '@/components/details/BuchungsanfragenDetails';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { t, appLabel } from '@/i18n';
import { undoToast } from '@/lib/polish';
import { usePermissions } from '@/lib/permissions';
import { toast } from 'sonner';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import { displayNameOf, displayPart } from '@/lib/journey/rules';
import { formatDate } from '@/lib/formatters';

// The overlay union — one branch per entity, `record` typed the way the data
// flows: Enriched* where enrichment exists, the raw record type otherwise.
// The host resolves enrichment itself; pages pass raw records everywhere.
export type OverlayItem =
  | { type: 'ferienhaeuser'; record: Ferienhaeuser }
  | { type: 'buchungsanfragen'; record: EnrichedBuchungsanfragen };

/** The useDashboardData() return — pass it in, never re-fetch inside. */
export type EntityCrudData = ReturnType<typeof useDashboardData>;

export interface EntityCrudOptions {
  /** Per-type overlay footer — the record's next workflow step. */
  /** The action may return a sentence — the reason the step was NOT taken; the overlay shows it under the button. */
  footer?: (top: OverlayItem) => ReactNode | { label: ReactNode; onClick: () => void | string | Promise<void | string> } | undefined;
  placement?: 'side' | 'center';
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export interface EntityCrudApi<TRecord, TDefaults> {
  /** Open the create dialog, optionally prefilled (shape-tolerant defaults). */
  openCreate: (defaults?: TDefaults) => void;
  /** Open the edit dialog for a record (recordId + defaults are wired). */
  openEdit: (record: TRecord) => void;
  /** Open the record overlay (raw record is fine — enrichment resolved inside). */
  openDetail: (record: TRecord) => void;
  /** May the signed-in user create/change records of this list? (the
   *  platform's rights — show a „+ Neu“ only when true; openCreate/openEdit
   *  refuse with a notice otherwise). */
  canWrite: boolean;
}

export interface EntityCrud {
  /** The overlay stack for drills: push / pop / replace / close. */
  overlay: RecordOverlayStack<OverlayItem>;
  /** Render ONCE at the end of the page JSX — all dialogs + the overlay host. */
  surfaces: ReactNode;
  ferienhaeuser: EntityCrudApi<Ferienhaeuser, FerienhaeuserDialogDefaults>;
  buchungsanfragen: EntityCrudApi<Buchungsanfragen, BuchungsanfragenDialogDefaults>;
  /** The display-ready array per entity: Enriched* where an enrich function
   *  exists, the raw array otherwise. One key per entity so no page has to
   *  know which is which. Reuse these; never re-enrich in the page. */
  enriched: { ferienhaeuser: Ferienhaeuser[]; buchungsanfragen: EnrichedBuchungsanfragen[] };
}

export function useEntityCrud(data: EntityCrudData, options?: EntityCrudOptions): EntityCrud {
  const overlay = useRecordOverlayStack<OverlayItem>();
  // the platform's rights of the signed-in user (lib/permissions.ts) — unknown = allowed
  const perms = usePermissions();
  const refuse = () => { toast.error(t('perm_denied_title'), { description: t('perm_denied_desc') }); };
  const [ferienhaeuserDialog, setFerienhaeuserDialog] = useState<{ defaults?: FerienhaeuserDialogDefaults; editing?: Ferienhaeuser } | null>(null);
  const [buchungsanfragenDialog, setBuchungsanfragenDialog] = useState<{ defaults?: BuchungsanfragenDialogDefaults; editing?: Buchungsanfragen } | null>(null);
  const enrichedBuchungsanfragen = useMemo(() => enrichBuchungsanfragen(data.buchungsanfragen, { ferienhaeuserMap: data.ferienhaeuserMap }), [data.buchungsanfragen, data.ferienhaeuserMap]);

  function detailFerienhaeuser(record: Ferienhaeuser, push = false) {
    const item: OverlayItem = { type: 'ferienhaeuser', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitFerienhaeuser(fields: Ferienhaeuser['fields']) {
    const editing = ferienhaeuserDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setFerienhaeuser(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateFerienhaeuserEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('ferienhaeuser')} — ${t('crud_updated')}`, async () => {
        data.setFerienhaeuser(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateFerienhaeuserEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('ferienhaeuser', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createFerienhaeuserEntry(fields);
      undoToast(`${appLabel('ferienhaeuser')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('ferienhaeuser', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailBuchungsanfragen(record: Buchungsanfragen, push = false) {
    const rec = enrichedBuchungsanfragen.find(r => r.record_id === record.record_id);
    if (!rec) return;
    const item: OverlayItem = { type: 'buchungsanfragen', record: rec };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitBuchungsanfragen(fields: Buchungsanfragen['fields']) {
    const editing = buchungsanfragenDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setBuchungsanfragen(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateBuchungsanfragenEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('buchungsanfragen')} — ${t('crud_updated')}`, async () => {
        data.setBuchungsanfragen(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateBuchungsanfragenEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('buchungsanfragen', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createBuchungsanfragenEntry(fields);
      undoToast(`${appLabel('buchungsanfragen')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('buchungsanfragen', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  const surfaces = (
    <>
      <FerienhaeuserDialog
        open={ferienhaeuserDialog !== null}
        onClose={() => setFerienhaeuserDialog(null)}
        onSubmit={submitFerienhaeuser}
        defaultValues={ferienhaeuserDialog?.defaults}
        recordId={ferienhaeuserDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Ferienhaeuser']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Ferienhaeuser']}
      />
      <BuchungsanfragenDialog
        open={buchungsanfragenDialog !== null}
        onClose={() => setBuchungsanfragenDialog(null)}
        onSubmit={submitBuchungsanfragen}
        defaultValues={buchungsanfragenDialog?.defaults}
        recordId={buchungsanfragenDialog?.editing?.record_id}
        ferienhaeuserList={data.ferienhaeuser}
        enablePhotoScan={AI_PHOTO_SCAN['Buchungsanfragen']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Buchungsanfragen']}
      />
      <RecordOverlayHost
        overlay={overlay}
        placement={options?.placement}
        size={options?.size}
        footer={options?.footer}
        render={(top) => {
          if (top.type === 'ferienhaeuser') {
            return (
              <>
                <RecordHeader title={displayNameOf('ferienhaeuser', top.record.fields as Record<string, unknown>) || appLabel('ferienhaeuser')} subtitle={undefined} />
                <FerienhaeuserDetails
                  record={top.record}
                  buchungsanfragenList={data.buchungsanfragen}
                  onOpenBuchungsanfragen={(r) => detailBuchungsanfragen(r, true)}
                  onAddBuchungsanfragen={perms.canWrite('buchungsanfragen') ? () => setBuchungsanfragenDialog({ defaults: { haus: createRecordUrl(APP_IDS.FERIENHAEUSER, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'buchungsanfragen') {
            return (
              <>
                <RecordHeader title={displayNameOf('buchungsanfragen', top.record.fields as Record<string, unknown>) || appLabel('buchungsanfragen')} subtitle={top.record.fields.anreise ? formatDate(top.record.fields.anreise) : undefined} />
                <BuchungsanfragenDetails
                  record={top.record}
                  ferienhaeuserList={data.ferienhaeuser}
                  onOpenFerienhaeuser={(r) => detailFerienhaeuser(r, true)}
                />
              </>
            );
          }
          return null;
        }}
        canEdit={(top) => {
          if (top.type === 'ferienhaeuser') return perms.canWrite('ferienhaeuser');
          if (top.type === 'buchungsanfragen') return perms.canWrite('buchungsanfragen');
          return true;
        }}
        onEdit={(top) => {
          overlay.close();
          if (top.type === 'ferienhaeuser') setFerienhaeuserDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'buchungsanfragen') setBuchungsanfragenDialog({ editing: top.record, defaults: top.record.fields });
        }}
      />
    </>
  );

  return {
    overlay,
    surfaces,
    ferienhaeuser: {
      openCreate: (defaults?: FerienhaeuserDialogDefaults) => (perms.canWrite('ferienhaeuser') ? setFerienhaeuserDialog({ defaults }) : refuse()),
      openEdit: (record: Ferienhaeuser) => (perms.canWrite('ferienhaeuser') ? setFerienhaeuserDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Ferienhaeuser) => detailFerienhaeuser(record, false),
      canWrite: perms.canWrite('ferienhaeuser'),
    },
    buchungsanfragen: {
      openCreate: (defaults?: BuchungsanfragenDialogDefaults) => (perms.canWrite('buchungsanfragen') ? setBuchungsanfragenDialog({ defaults }) : refuse()),
      openEdit: (record: Buchungsanfragen) => (perms.canWrite('buchungsanfragen') ? setBuchungsanfragenDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Buchungsanfragen) => detailBuchungsanfragen(record, false),
      canWrite: perms.canWrite('buchungsanfragen'),
    },
    enriched: { ferienhaeuser: data.ferienhaeuser, buchungsanfragen: enrichedBuchungsanfragen },
  };
}

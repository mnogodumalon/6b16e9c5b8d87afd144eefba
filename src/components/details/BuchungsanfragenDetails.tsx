import type { Buchungsanfragen, Ferienhaeuser } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf } from '@/lib/journey/rules';

export interface BuchungsanfragenDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Buchungsanfragen;
  /** N:1-Ziel „Ferienhaeuser": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  ferienhaeuserList: Ferienhaeuser[];
  /** Klick auf die Ferienhaeuser-Relation → overlay.push auf dessen Detail. */
  onOpenFerienhaeuser?: (record: Ferienhaeuser) => void;
}

export function BuchungsanfragenDetails({
  record,
  ferienhaeuserList,
  onOpenFerienhaeuser,
}: BuchungsanfragenDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  const hausTarget = ferienhaeuserList.find(r => r.record_id === extractRecordId(record.fields.haus));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('buchungsanfragen', 'anreise')} value={record.fields.anreise} format="date" />
        <RecordField label={fieldLabel('buchungsanfragen', 'abreise')} value={record.fields.abreise} format="date" />
        <RecordField label={fieldLabel('buchungsanfragen', 'gast_vorname')} value={record.fields.gast_vorname} format="text" />
        <RecordField label={fieldLabel('buchungsanfragen', 'gast_nachname')} value={record.fields.gast_nachname} format="text" />
        <RecordField label={fieldLabel('buchungsanfragen', 'gast_email')} value={record.fields.gast_email} format="email" />
        <RecordField label={fieldLabel('buchungsanfragen', 'gast_telefon')} value={record.fields.gast_telefon} format="text" />
        <RecordField label={fieldLabel('buchungsanfragen', 'anzahl_personen')} value={record.fields.anzahl_personen} format="text" />
        <RecordField label={fieldLabel('buchungsanfragen', 'nachricht')} value={record.fields.nachricht} format="longtext" className="md:col-span-2" />
        <RecordField label={fieldLabel('buchungsanfragen', 'status')} value={record.fields.status} format="pill" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={1}>
        <RecordRelation
          label={fieldLabel('buchungsanfragen', 'haus')}
          name={hausTarget ? (displayNameOf('ferienhaeuser', hausTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={undefined}
          onClick={hausTarget && onOpenFerienhaeuser ? () => onOpenFerienhaeuser!(hausTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.BUCHUNGSANFRAGEN} recordId={record.record_id} readOnly={!perms.canWrite('buchungsanfragen')} />
    </>
  );
}

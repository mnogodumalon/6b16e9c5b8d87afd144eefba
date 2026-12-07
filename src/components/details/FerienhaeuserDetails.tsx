import type { Ferienhaeuser, Buchungsanfragen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf, displayPart } from '@/lib/journey/rules';

export interface FerienhaeuserDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Ferienhaeuser;
  /** 1:N „Buchungsanfragen" (haus): VOLLE Liste — der Block filtert auf diesen Record. */
  buchungsanfragenList: Buchungsanfragen[];
  /** Zeilen-Klick → overlay.push auf das Buchungsanfragen-Detail (nie der Edit-Dialog). */
  onOpenBuchungsanfragen: (record: Buchungsanfragen) => void;
  /** Kontextuelles „+": öffnet den Buchungsanfragen-Dialog mit diesem Record vorgesetzt. */
  onAddBuchungsanfragen?: () => void;
}

export function FerienhaeuserDetails({
  record,
  buchungsanfragenList,
  onOpenBuchungsanfragen,
  onAddBuchungsanfragen,
}: FerienhaeuserDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('ferienhaeuser', 'haus_name')} value={record.fields.haus_name} format="text" />
        <RecordField label={fieldLabel('ferienhaeuser', 'personenzahl')} value={record.fields.personenzahl} format="text" />
        <RecordField label={fieldLabel('ferienhaeuser', 'preis_pro_nacht')} value={record.fields.preis_pro_nacht} format="text" />
        <RecordField label={fieldLabel('ferienhaeuser', 'beschreibung')} value={record.fields.beschreibung} format="longtext" className="md:col-span-2" />
      </RecordSection>

      <SatelliteSection
        title={appLabel('buchungsanfragen')}
        items={buchungsanfragenList.filter(r => extractRecordId(r.fields.haus) === record.record_id)}
        map={r => ({ name: displayNameOf('buchungsanfragen', r.fields as Record<string, unknown>) || appLabel('buchungsanfragen'), meta: displayPart(r.fields.anreise) })}
        onOpen={onOpenBuchungsanfragen}
        onAdd={onAddBuchungsanfragen}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.FERIENHAEUSER} recordId={record.record_id} readOnly={!perms.canWrite('ferienhaeuser')} />
    </>
  );
}

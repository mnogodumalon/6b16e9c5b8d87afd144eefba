/**
 * widgets/JoinQr.tsx — the plan's public pages as BOUND QR codes and links.
 *
 * @since 2026-11-26 (a QR view asked for its page by an entity the page has no link to and
 *        read „noch nicht veröffentlicht“ over a published page)
 *
 * GENERATED FROM THE PLAN — one component and one hook per public page, already tied to
 * its page. Place it; never name an entity or a slug, never call PublicPageQr or
 * usePublicPageLink yourself for a page listed here:
 *   <HausAnfragenQr recordId={<id of the ferienhaeuser record>} size="34vh" />   → #/public/haus-anfragen?…=<that record>
 * Every component takes the QR's own props (size, showLink, linkClassName …).
 */
import { PublicPageQr, usePublicPageLink, type PublicPageQrProps } from '@/components/widgets/PublicPageQr';

type QrProps = Omit<PublicPageQrProps, 'entity' | 'recordId' | 'page'>;
type ForRecord = QrProps & { recordId: string | null | undefined };

/** „haus-anfragen“ for ONE ferienhaeuser record — Gäste öffnen den Link ihres Hauses (QR-Code im Prospekt), sehen oben Name, Personenzahl und Preis pro Nacht und darunter einen Kalender, in dem belegte Zeiträum */
export function HausAnfragenQr({ recordId, ...qr }: ForRecord) {
  return <PublicPageQr entity="ferienhaeuser" recordId={recordId} page="haus-anfragen" {...qr} />;
}
export function useHausAnfragenLink(recordId: string | null | undefined) {
  return usePublicPageLink('ferienhaeuser', recordId, 'haus-anfragen');
}

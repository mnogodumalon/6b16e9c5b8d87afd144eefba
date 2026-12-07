/**
 * useHausAnfragenPage — the workings of the public page „haus-anfragen“, generated from the plan.
 *
 * Gäste öffnen den Link ihres Hauses (QR-Code im Prospekt), sehen oben Name, Personenzahl und Preis pro Nacht und darunter einen Kalender, in dem belegte Zeiträume ohne Gästenamen gesperrt sind. Sie wählen Anreise und Abreise, tragen Vorname, Nachname, E-Mail, Telefon, Anzahl Personen und eine Nachricht ein und schicken die Anfrage ab.
 *
 * A surface draws what this returns and nothing else: it loads no config, makes no port,
 * reads no link and sends nothing itself.
 *
 *   const page = useHausAnfragenPage();
 *   switch (page.state) { case 'open': …; case 'sent': …; case 'empty': …; … }
 *
 * States: loading · unavailable (not published, or it could not be read — `retry`) ·
 * missing-link (opened without its record, or the record is gone) · empty (nothing to answer
 * right now) · open (the visitor makes the entry) · sent (just sent — `entry.another()`).
 */
import type { JourneyRecord } from '@/lib/journey';
import { usePublicEntry, type PublicEntryView } from '@/lib/journey/usePublicEntry';
import type { EntityKey } from '@/lib/journey/rules';
import type { PublicPageBase } from '@/lib/journey/usePublicPage';
import { frameHeading, frameState, usePageFacts, usePageFrame } from '@/lib/journey/pageFrame';
import { ENTRIES } from '@/config/entries';

export const HausAnfragenSlug = 'haus-anfragen';

export type HausAnfragenState = 'loading' | 'unavailable' | 'missing-link' | 'empty' | 'open' | 'sent';
export type HausAnfragenFactKey = 'personenzahl' | 'preis_pro_nacht' | 'beschreibung';

export interface HausAnfragenFact {
  key: HausAnfragenFactKey;
  /** the field's label in the structure */
  label: string;
  /** the value as text (dates and choices formatted); never empty — an empty field is no fact */
  text: string;
}

export interface HausAnfragenPage {
  state: HausAnfragenState;
  /** the link record's name (its „haus_name“), else the page's own title */
  heading: string;
  /** the page's sentence under the heading (the owner's words, Seitenverwaltung) */
  lead: string;
  /** what the page says about its link record, in the plan's order; only filled fields */
  facts: HausAnfragenFact[];
  fact(key: HausAnfragenFactKey): string;
  /** the link record, once read */
  record: JourneyRecord | null;
  /** the entry: the shown record, the visitor's input and send, what was sent, the entries so far */
  entry: PublicEntryView;
  retry(): void;
  base: PublicPageBase;
}

const FACTS: Array<{ key: HausAnfragenFactKey; label: string }> = [  { key: 'personenzahl', label: "Personenzahl" },  { key: 'preis_pro_nacht', label: "Preis pro Nacht (€)" },  { key: 'beschreibung', label: "Kurzbeschreibung" },];
const HEAD: EntityKey | null = 'ferienhaeuser' as EntityKey;
/** the design's steps: the visitor fields each step asks — [] = one card (checked against the page before the code) */
const STEPS: string[][] = [["anreise", "abreise", "anzahl_personen"], ["gast_vorname", "gast_nachname", "gast_email", "gast_telefon"], ["nachricht"]];
/** the design's last step „Alles richtig?“ before the send */
const REVIEW = true;

export function useHausAnfragenPage(): HausAnfragenPage {
  // the frame (base, door, link record, facts), then the page's one section with its send
  const frame = usePageFrame(HausAnfragenSlug, HEAD);
  const { base, record } = frame;
  const entry = usePublicEntry({ port: base.port, spec: ENTRIES[HausAnfragenSlug], linkedId: base.linkedId, draftKey: HausAnfragenSlug, steps: STEPS, review: REVIEW });
  const { facts, fact } = usePageFacts(record, FACTS);
  const state: HausAnfragenState = frameState(base, frame.head)
    ?? (entry.status === 'loading' ? 'loading'
      : entry.status === 'error' ? 'unavailable'
        : entry.status === 'done' ? 'sent'
          : entry.status === 'empty' ? 'empty' : 'open');
  return {
    state,
    heading: frameHeading(base, record, 'haus_name'),
    lead: base.description,
    facts,
    fact,
    record,
    entry,
    retry: () => { frame.reloadHead(); entry.reload(); },
    base,
  };
}

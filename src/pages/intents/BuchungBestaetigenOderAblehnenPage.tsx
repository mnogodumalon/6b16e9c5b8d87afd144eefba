/**
 * Anfrage bestätigen oder ablehnen — 3-Schritt-Wizard.
 * Steps: 1) Offene Anfrage wählen → 2) Zeitraum, Haus, Gast und Personenzahl prüfen → 3) Bestätigen oder ablehnen (Prüfen).
 * Reads: buchungsanfragen (Status „angefragt“). Writes: buchungsanfragen (status, Update der gewählten Anfrage).
 * Composes: IntentWizardShell, EntitySelectStep, StepNav, SummaryStep (variants), SuccessStep (undo).
 */
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldDate, fieldNumber, fieldLookup } from '@/lib/journey';
import { useBuchungBestaetigenOderAblehnenFlow } from '@/lib/journey/flows/BuchungBestaetigenOderAblehnen';
import { tx } from '@/i18n';

function day(iso: string | null): string {
  if (!iso) return '—';
  try {
    return format(parseISO(iso), 'dd.MM.yyyy');
  } catch {
    return iso;
  }
}

export default function BuchungBestaetigenOderAblehnenPage() {
  const [step, setStep] = useState(1);
  const flow = useBuchungBestaetigenOderAblehnenFlow({
    steps: { buchungsanfragen: 1 },
    items: {
      buchungsanfragen: (r, ctx) => ({
        id: r.id,
        title: `${fieldText(r, 'gast_vorname')} ${fieldText(r, 'gast_nachname')}`.trim() || tx('Ohne Namen'),
        subtitle: `${ctx.ref('haus') ?? ''} · ${day(fieldDate(r, 'anreise'))} – ${day(fieldDate(r, 'abreise'))}`,
      }),
    },
    where: {
      buchungsanfragen: r => fieldLookup(r, 'status')?.key === 'angefragt',
    },
    check: async () => null,
  });

  const record = flow.targets.buchungsanfragen.record;
  const rows = record
    ? [
        { label: tx('Haus'), value: flow.picks.buchungsanfragen.refLabel(record, 'haus') ?? '—' },
        { label: tx('Anreise'), value: day(fieldDate(record, 'anreise')) },
        { label: tx('Abreise'), value: day(fieldDate(record, 'abreise')) },
        { label: tx('Gast'), value: `${fieldText(record, 'gast_vorname')} ${fieldText(record, 'gast_nachname')}`.trim() || '—' },
        { label: tx('Personen'), value: String(fieldNumber(record, 'anzahl_personen') ?? '—') },
        { label: tx('E-Mail'), value: fieldText(record, 'gast_email') || '—' },
        { label: tx('Telefon'), value: fieldText(record, 'gast_telefon') || '—' },
      ]
    : [];
  const nachricht = record ? fieldText(record, 'nachricht') : '';

  return (
    <IntentWizardShell
      title={tx('Anfrage bestätigen oder ablehnen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine offene Buchungsanfrage prüfen und entscheiden.'),
        needs: [tx('Eine Anfrage mit Status „angefragt“')],
      }}
    >
      <WizardStep label={tx('Anfrage')} description={tx('Welche offene Anfrage möchtest du bearbeiten?')}>
        <EntitySelectStep
          {...flow.picks.buchungsanfragen.select}
          {...flow.pick('buchungsanfragen')}
          searchPlaceholder={tx('Nach Gast suchen …')}
          emptyText={tx('Aktuell gibt es keine offene Anfrage.')}
        />
      </WizardStep>

      <WizardStep label={tx('Prüfen der Angaben')} description={tx('Zeitraum, Haus, Gast und Personenzahl ansehen.')}>
        {record ? (
          <div className="space-y-4">
            <dl className="grid grid-cols-1 gap-3 overflow-hidden rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
              {rows.map(r => (
                <div key={r.label} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{r.label}</dt>
                  <dd className="truncate text-sm font-medium text-foreground">{r.value}</dd>
                </div>
              ))}
            </dl>
            {nachricht && (
              <div className="rounded-2xl border border-border bg-muted p-4">
                <p className="text-xs text-muted-foreground">{tx('Nachricht des Gasts')}</p>
                <p className="mt-1 whitespace-pre-line text-sm text-foreground">{nachricht}</p>
              </div>
            )}
            <StepNav onBack={() => setStep(1)} onNext={() => flow.validateStep(2)} nextStepLabel={tx('Entscheiden')} />
          </div>
        ) : (
          <StepNav onBack={() => setStep(1)} nextDisabled>
            {tx('Dieser Schritt braucht die Auswahl aus Schritt 1.')}
          </StepNav>
        )}
      </WizardStep>

      <WizardStep label={tx('Entscheiden')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            variants={flow.actions}
            whatHappensNext={tx('Beim Bestätigen wird geprüft, dass sich der Zeitraum nicht mit einer anderen Buchung des Hauses überschneidet.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          actions={{ copy: false, print: false }}
          next={[
            { label: tx('Weitere Anfrage bearbeiten'), onClick: () => flow.reset() },
            { label: tx('Buchung stornieren'), href: '#/intents/buchung-stornieren' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}

/**
 * Buchung stornieren — 2-Schritt-Wizard.
 * Steps: 1) Bestätigte Buchung auswählen → 2) Prüfen & stornieren (Zeitraum wird wieder frei).
 * Reads: buchungsanfragen (haus, anreise, abreise, gast_vorname, gast_nachname, status).
 * Writes: buchungsanfragen (status = storniert, update).
 * Composes: IntentWizardShell, EntitySelectStep, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldDate, fieldLookup } from '@/lib/journey';
import { useBuchungStornierenFlow } from '@/lib/journey/flows/BuchungStornieren';
import { tx } from '@/i18n';

function day(iso: string | null): string {
  return iso ? format(parseISO(iso), 'dd.MM.yyyy') : '?';
}

export default function BuchungStornierenPage() {
  const [step, setStep] = useState(1);
  const flow = useBuchungStornierenFlow({
    steps: { buchungsanfragen: 1 },
    where: {
      buchungsanfragen: r => fieldLookup(r, 'status')?.key === 'bestaetigt',
    },
    items: {
      buchungsanfragen: (r, ctx) => {
        const status = fieldLookup(r, 'status');
        const name = `${fieldText(r, 'gast_vorname')} ${fieldText(r, 'gast_nachname')}`.trim();
        const haus = ctx.ref('haus') ?? tx('Ohne Haus');
        return {
          id: r.id,
          title: name || tx('Ohne Namen'),
          subtitle: `${haus} · ${day(fieldDate(r, 'anreise'))} – ${day(fieldDate(r, 'abreise'))}`,
          status: status ?? undefined,
        };
      },
    },
  });

  return (
    <IntentWizardShell
      title={tx('Buchung stornieren')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine bestätigte Buchung stornieren und den Zeitraum wieder freigeben.'),
        needs: [tx('Name des Gastes oder Ferienhaus der Buchung')],
      }}
    >
      <WizardStep label={tx('Buchung')} description={tx('Welche bestätigte Buchung soll storniert werden?')}>
        <EntitySelectStep
          {...flow.picks.buchungsanfragen.select}
          {...flow.pick('buchungsanfragen')}
          avatar="initials"
          searchPlaceholder={tx('Gastname suchen …')}
          emptyText={tx('Es gibt keine bestätigte Buchung, die storniert werden könnte.')}
        />
      </WizardStep>
      <WizardStep label={tx('Prüfen')} description={tx('Stimmt die Buchung? Mit dem Storno wird der Zeitraum sofort wieder frei.')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            confirmLabel={tx('Buchung stornieren')}
            items={[{ key: 'neuer_status', label: tx('Neuer Status'), value: tx('Storniert') }]}
            whatHappensNext={tx('Der Zeitraum ist danach sofort wieder frei für andere Anfragen.')}
          />
        )}
      </WizardStep>
      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          verb="updated"
          title={tx('Buchung storniert')}
          whatHappensNext={tx('Der Zeitraum ist wieder frei und kann neu angefragt werden.')}
          actions={{ copy: false, print: false }}
          next={[
            { label: tx('Anfrage bestätigen oder ablehnen'), href: '#/intents/buchung-bestaetigen-oder-ablehnen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}

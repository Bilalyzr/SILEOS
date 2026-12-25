/** The five-step "Create your institution" wizard: header, stepper and footer stay put while the step scrolls. */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { provisioningApi } from "@/api/provisioning";
import { errorText } from "@/pages/superadmin/subscription/format";
import { useWizard } from "./useWizard";
import { ProvisionSuccess } from "./ProvisionSuccess";
import { StepAcademicCustomFields } from "./StepAcademicCustomFields";
import { StepIdentityBranding } from "./StepIdentityBranding";
import { StepOwnerAndSeeding } from "./StepOwnerAndSeeding";
import { StepPlanQuotasModules } from "./StepPlanQuotasModules";
import { StepReviewProvision } from "./StepReviewProvision";
import { STEPS, type ProvisioningConfig } from "./types";
import { WizardStepper } from "./WizardStepper";

const PRIMARY = "bg-[#EA580C] text-white hover:bg-[#C2410C]";

function Wizard({ config, reload, close, created }: Props & { config: ProvisioningConfig; reload: () => Promise<unknown> }) {
  const w = useWizard(config, created);
  const [leaving, setLeaving] = React.useState(false);
  const step = { form: w.form, set: w.set, errors: w.errors, config };
  const request = () => {
    if (w.pending) return;
    if (w.dirty && !w.result) setLeaving(true);
    else close();
  };
  const view = () => { if (w.result) void created(w.result.institution); close(); };
  const last = w.step === STEPS.length - 1;
  const actions = w.result ? <Button type="button" variant="outline" onClick={close}>Close</Button> : leaving ? (
    <>
      <span className="mr-auto self-center text-sm text-[#0F172A]">Discard what you have entered?</span>
      <Button type="button" variant="outline" onClick={() => setLeaving(false)}>Keep editing</Button>
      <Button type="button" className="bg-red-600 text-white hover:bg-red-700" onClick={close}>Discard</Button>
    </>
  ) : (
    <>
      <Button type="button" variant="outline" disabled={w.pending} onClick={request}>Cancel</Button>
      {w.step > 0 ? <Button type="button" variant="outline" disabled={w.pending} onClick={w.back}>Back</Button> : null}
      <Button type="button" className={PRIMARY} loading={w.pending} onClick={last ? () => void w.submit() : w.next}>{last ? "Create institution" : "Next"}</Button>
    </>
  );
  return (
    <GlassDialog open onOpenChange={(open) => { if (!open) request(); }} size="lg" eyebrow="SashaInfinity Campus" actions={actions}
      title={<span className="text-[#0F172A]">Create your institution</span>} description="Your institution. Connected learning.">
      {w.result ? <ProvisionSuccess result={w.result} onView={view} /> : (
        <form noValidate onSubmit={(e) => { e.preventDefault(); if (!last) w.next(); }}>
          <WizardStepper step={w.step} onJump={w.jump} />
          {w.failure ? <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{w.failure}</p> : null}
          {w.step === 0 ? <StepIdentityBranding {...step} slugState={w.slugState} />
            : w.step === 1 ? <StepAcademicCustomFields {...step} reload={reload} />
            : w.step === 2 ? <StepPlanQuotasModules {...step} />
            : w.step === 3 ? <StepOwnerAndSeeding {...step} />
            : <StepReviewProvision form={w.form} config={config} />}
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>
      )}
    </GlassDialog>
  );
}

interface Props { close: () => void; created: (institution: { id: number }) => unknown }

export function CreateInstitutionModal(props: Props) {
  const config = useQuery({ queryKey: ["provisioning", "config"], queryFn: provisioningApi.config, staleTime: 0 });
  if (config.data) return <Wizard {...props} config={config.data} reload={() => config.refetch()} />;
  return (
    <GlassDialog open onOpenChange={(open) => { if (!open) props.close(); }} size="lg" eyebrow="SashaInfinity Campus" title="Create your institution">
      {config.isError ? <p role="alert" className="text-sm text-red-600">{errorText(config.error, "The form could not be loaded.")}</p> : <p role="status">Loading…</p>}
    </GlassDialog>
  );
}

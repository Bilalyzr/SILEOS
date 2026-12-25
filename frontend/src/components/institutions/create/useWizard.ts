/** Wizard state: the form, which step, its errors, the live web-address check and the one submit. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { provisioningApi } from "@/api/provisioning";
import { errorText } from "@/pages/superadmin/subscription/format";
import { initialForm, toPayload, type Errors, type ProvisioningConfig, type ProvisionResponse, type WizardForm } from "./types";
import { validateStep, type SlugState } from "./validation";

export function useWizard(config: ProvisioningConfig, created: (institution: { id: number }) => unknown) {
  const cache = useQueryClient();
  const [form, setForm] = React.useState<WizardForm>(() => initialForm(config));
  const [dirty, setDirty] = React.useState(false);
  const [step, setStep] = React.useState(0);
  const [errors, setErrors] = React.useState<Errors>({});
  const [failure, setFailure] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [result, setResult] = React.useState<ProvisionResponse | null>(null);
  const [slug, setSlug] = React.useState("");
  React.useEffect(() => {
    const timer = setTimeout(() => setSlug(form.slug), 300);
    return () => clearTimeout(timer);
  }, [form.slug]);
  const check = useQuery({ queryKey: ["provisioning", "slug", slug], queryFn: () => provisioningApi.checkSlug(slug), enabled: slug.length >= 3 });
  const slugState: SlugState = form.slug.length < 3 ? "idle" : slug !== form.slug || check.isFetching ? "checking"
    : check.data && !check.data.available ? "taken" : check.data ? "free" : "idle";

  const set = React.useCallback((patch: Partial<WizardForm>) => {
    setDirty(true);
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
    setFailure("");
  }, []);
  const go = (to: number) => { setErrors({}); setFailure(""); setStep(to); };
  const next = () => {
    const found = validateStep(step, form, config, slugState);
    if (Object.keys(found).length) setErrors(found);
    else go(step + 1);
  };
  const submit = async () => {
    for (let i = 0; i < 4; i += 1) {
      const found = validateStep(i, form, config, i === 0 ? slugState : "free");
      if (Object.keys(found).length) { setStep(i); setErrors(found); return; }
    }
    setPending(true);
    setFailure("");
    try {
      setResult(await provisioningApi.create(toPayload(form, config)));
      // Listed at once, even if the success screen is simply closed.
      void cache.invalidateQueries({ queryKey: ["institutions"] });
      void cache.invalidateQueries({ queryKey: ["sileos"] });
    } catch (error) {
      const detail = errorText(error, "");
      setFailure(typeof detail === "string" && detail ? detail : "The institution was not created. Nothing was saved.");
    } finally {
      setPending(false);
    }
  };
  return { form, set, dirty, step, errors, failure, pending, result, slugState, next, back: () => go(step - 1), jump: go, submit, created };
}

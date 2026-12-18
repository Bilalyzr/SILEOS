/** Study materials: unit-wise course content, files shared with the batch, and registrar course materials. */
import { BatchResources } from "./BatchResources";
import { RegistrarMaterials } from "./RegistrarMaterials";
import { UnitMaterials } from "./UnitMaterials";

export function StudyMaterials({ institutionId }: { institutionId: number }) {
  return (
    <div className="space-y-8">
      <section aria-label="Unit-wise materials" className="space-y-3">
        <h3 className="font-semibold text-ink-900">Unit-wise materials</h3>
        <UnitMaterials institutionId={institutionId} />
      </section>
      <section aria-label="Shared with your batch" className="space-y-3">
        <h3 className="font-semibold text-ink-900">Shared with your batch</h3>
        <BatchResources institutionId={institutionId} />
      </section>
      <section aria-label="Registrar course materials" className="space-y-3">
        <h3 className="font-semibold text-ink-900">Registrar course materials</h3>
        <RegistrarMaterials institutionId={institutionId} />
      </section>
    </div>
  );
}

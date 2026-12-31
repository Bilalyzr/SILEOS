/** Hall tickets, bonafide and conduct certificates, gate passes, completion certificates. */
import { DocMetaGrid, DocSignatureBlock } from "./SileosDocBlocks";
import { SileosDocShell, type ShellProps } from "./SileosDocShell";

interface Props extends Omit<ShellProps, "children" | "docType"> {
  title: string;
  holder: string;
  statement: string;
  meta: [string, string][];
}

export const CredentialDocTemplate = ({ title, holder, statement, meta, ...shell }: Props) => (
  <SileosDocShell {...shell} docType="Credential" watermark={shell.watermark ?? "OFFICIAL"}>
    <div style={{ textAlign: "center" }}>
      <h1>{title}</h1>
      <p style={{ fontSize: 20, fontWeight: 700 }}>{holder}</p>
      <p>{statement}</p>
    </div>
    <DocMetaGrid items={meta} />
    <DocSignatureBlock provenance={shell.provenance} />
  </SileosDocShell>
);

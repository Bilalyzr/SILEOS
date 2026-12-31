/** Circulars, admission offer letters, parent progress summaries and proposals. */
import { DocCallout, DocSignatureBlock } from "./SileosDocBlocks";
import { SileosDocShell, type ShellProps } from "./SileosDocShell";

interface Props extends Omit<ShellProps, "children" | "docType"> {
  title: string;
  recipient: string;
  paragraphs: string[];
  notice?: string;
}

export const FormalCircularTemplate = ({ title, recipient, paragraphs, notice, ...shell }: Props) => (
  <SileosDocShell {...shell} docType="Circular">
    <h1>{title}</h1>
    <p>To: {recipient}</p>
    {paragraphs.map((text) => <p key={text}>{text}</p>)}
    {notice && <DocCallout provenance={shell.provenance}>{notice}</DocCallout>}
    <DocSignatureBlock provenance={shell.provenance} />
  </SileosDocShell>
);

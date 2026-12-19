/** Inline form to add a syllabus unit (title + one topic per line). */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { addUnit, keys } from "./courses-api";
import { Field } from "./Fields";

export function AddUnitForm({ iid, courseId }: { iid: number; courseId: number }) {
  const client = useQueryClient();
  const [title, setTitle] = useState("");
  const [topics, setTopics] = useState("");
  const add = useMutation({
    mutationFn: () => addUnit(iid, courseId, { title: title.trim(), topics: topics.split("\n").map((t) => t.trim()).filter(Boolean) }),
    onSuccess: () => {
      setTitle("");
      setTopics("");
      void client.invalidateQueries({ queryKey: keys.units(iid) });
      void client.invalidateQueries({ queryKey: keys.courses(iid) });
    },
  });
  return (
    <form
      className="space-y-3 rounded-xl border border-dashed border-ink-900/20 p-4"
      onSubmit={(e) => { e.preventDefault(); if (title.trim()) add.mutate(); }}
      aria-label="Add syllabus unit"
    >
      <Field label="New unit title"><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="e.g. Trees and graphs" /></Field>
      <Field label="Topics (one per line)"><Textarea rows={3} value={topics} onChange={(e) => setTopics(e.target.value)} /></Field>
      {add.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(add.error, "Could not add the unit.")}</p> : null}
      <Button type="submit" size="sm" disabled={add.isPending || !title.trim()}><Plus size={14} aria-hidden="true" /> {add.isPending ? "Adding…" : "Add unit"}</Button>
    </form>
  );
}

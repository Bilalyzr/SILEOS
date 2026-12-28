/** Book a meeting with the child's mentor or subject teacher, and see past and coming ones. */
import { parentService } from "@/api/parent";
import type { ParentChild } from "@/types/parent";
import { BookSlot } from "./BookSlot";
import { MyMeetings } from "./MyMeetings";

export function PtmTab({ child }: { child: ParentChild }) {
  return (
    <div className="space-y-4">
      <BookSlot child={child} contacts={parentService.contacts} />
      <MyMeetings child={child} />
    </div>
  );
}

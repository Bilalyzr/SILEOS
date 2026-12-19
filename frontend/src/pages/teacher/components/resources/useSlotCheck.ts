/** Debounced live conflict check for a booking window (calls GET /rooms/check ~300 ms after the inputs settle). */
import { useEffect, useState } from "react";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { checkRoom } from "./resources-api";
import type { BookedRange } from "./resources-types";
import type { Window } from "./resources-helpers";

export interface SlotState { checking: boolean; available: boolean | null; conflicts: BookedRange[]; error: string }
const IDLE: SlotState = { checking: false, available: null, conflicts: [], error: "" };

export function useSlotCheck(iid: number, roomId: number | null, window: Window | null, enabled: boolean): SlotState {
  const [state, setState] = useState<SlotState>(IDLE);
  const startsAt = window?.startsAt;
  const endsAt = window?.endsAt;
  useEffect(() => {
    if (!enabled || !roomId || !startsAt || !endsAt) { setState(IDLE); return; }
    let live = true;
    setState({ ...IDLE, checking: true });
    const timer = setTimeout(() => {
      checkRoom(iid, roomId, startsAt, endsAt)
        .then((r) => { if (live) setState({ checking: false, available: r.available, conflicts: r.conflicts, error: "" }); })
        .catch((e) => { if (live) setState({ ...IDLE, error: errorMessage(e, "Could not check availability.") }); });
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [iid, roomId, startsAt, endsAt, enabled]);
  return state;
}

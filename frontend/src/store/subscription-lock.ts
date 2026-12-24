/** Whether this account's campus is suspended by SILEOS. Set by PermissionSync; the server enforces it either way. */
import { create } from "zustand";

export const useSubscriptionLock = create<{ suspended: boolean; setSuspended: (suspended: boolean) => void }>((set) => ({
  suspended: false,
  setSuspended: (suspended) => set({ suspended }),
}));

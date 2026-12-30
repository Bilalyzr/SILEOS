import { createJSONStorage, type StateStorage } from "zustand/middleware"
import { PORTALS, activeProduct, migrateLegacySession } from "./product"

migrateLegacySession()

/** The auth store keeps one interface; its data lives under the active product's key. */
const storage: StateStorage = {
  getItem: () => localStorage.getItem(PORTALS[activeProduct()].storageKey),
  setItem: (_name, value) => localStorage.setItem(PORTALS[activeProduct()].storageKey, value),
  removeItem: () => localStorage.removeItem(PORTALS[activeProduct()].storageKey),
}

export const productStorage = createJSONStorage(() => storage)

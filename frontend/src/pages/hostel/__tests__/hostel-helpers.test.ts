import { describe, expect, it } from "vitest";
import type { HostelBlock, HostelRoom } from "@/api/campus-hostel";
import { bedCounts, freeBeds, genderFit, groupByFloor, roomsPayload } from "../hostel-helpers";

const room = (id: number, number: string, floor: string, extra: Partial<HostelRoom> = {}): HostelRoom => ({
  id, block_id: 1, number, floor, room_type: "double", capacity: 2, occupied: 0, active: true,
  ac_type: "ac", fee_plan_id: 9, amenities: ["wifi", "fan"],
  beds: [
    { id: id * 10 + 1, room_id: id, bed_code: "B1", status: "available", current_member_id: null, maintenance_complaint_id: null },
    { id: id * 10 + 2, room_id: id, bed_code: "B2", status: "occupied", current_member_id: 5, maintenance_complaint_id: null },
  ],
  ...extra,
});
const block = (rooms: HostelRoom[], gender: HostelBlock["gender"] = "any"): HostelBlock => ({
  id: 1, name: "A", warden_member_id: null, warden_name: null, gender, gender_type: "COED", curfew_time: null, total_floors: null,
  fee_amount: null, currency: "INR", fee_plan_id: null, active: true, capacity: 4, occupied: 1, rooms,
});

describe("roomsPayload", () => {
  it("round-trips every other room unchanged and every stored field, so a save cannot reset or delete them", () => {
    const b = block([room(1, "101", "1"), room(2, "102", "1", { ac_type: "non_ac", fee_plan_id: null, amenities: [] })]);
    const payload = roomsPayload(b, { edit: { roomId: 1, patch: { capacity: 3 } } });
    expect(payload).toHaveLength(2);
    expect(payload[0]).toMatchObject({ number: "101", capacity: 3, ac_type: "ac", fee_plan_id: 9, amenities: ["wifi", "fan"] });
    expect(payload[1]).toMatchObject({ number: "102", capacity: 2, ac_type: "non_ac", fee_plan_id: null, amenities: [] });
  });
  it("appends a new room without touching the rest", () => {
    const b = block([room(1, "101", "1")]);
    const payload = roomsPayload(b, { add: { number: "201", floor: "2", room_type: "single", capacity: 1, active: true } });
    expect(payload.map((r) => r.number)).toEqual(["101", "201"]);
    expect(payload[0].amenities).toEqual(["wifi", "fan"]);
  });
});

describe("groupByFloor", () => {
  it("orders floors numerically with unnamed floors last, and rooms by number", () => {
    const groups = groupByFloor([room(1, "1001", "10"), room(2, "201", "2"), room(3, "X", ""), room(4, "202", "2"), room(5, "101", "1")]);
    expect(groups.map((g) => g.floor)).toEqual(["1", "2", "10", ""]);
    expect(groups[1].rooms.map((r) => r.number)).toEqual(["201", "202"]);
  });
});

describe("genderFit", () => {
  it("is a hint that mirrors the server policy", () => {
    expect(genderFit({ gender: "any" }, null)).toBe("ok");
    expect(genderFit({ gender: "male" }, null)).toBe("needs");
    expect(genderFit({ gender: "male" }, "female")).toBe("mismatch");
    expect(genderFit({ gender: "female" }, "female")).toBe("ok");
    expect(genderFit({ gender: "staff" }, "male")).toBe("closed");
  });
});

describe("beds", () => {
  it("counts by state and lists only free beds of active, non-staff blocks", () => {
    const b = block([room(1, "101", "1"), room(2, "102", "1", { active: false })]);
    expect(bedCounts(b.rooms[0].beds)).toEqual({ available: 1, occupied: 1, reserved: 0, maintenance: 0 });
    expect(freeBeds([b, { ...block([room(3, "9", "1")], "staff") }]).map((x) => x.id)).toEqual([11]);
  });
});

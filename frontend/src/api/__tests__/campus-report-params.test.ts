import { beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ default: { get }, api: { get } }));

import { attendanceCsv } from "../campus-os";
import { transportApi } from "../campus-transport";

beforeEach(() => {
  get.mockReset();
  get.mockResolvedValue({ data: new Blob(["x"]) });
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-12T09:00:00Z"));
});

describe("report downloads follow the chosen period", () => {
  it("sends the period and the batch for attendance", async () => {
    await attendanceCsv(3, 7, 12);
    expect(get).toHaveBeenCalledWith("/institutions/3/attendance.csv", { params: { start: "2026-12-06", end: "2026-12-12", batch_id: 12 }, responseType: "blob" });
  });
  it("sends no batch when the whole campus is chosen", async () => {
    await attendanceCsv(3, 30);
    expect(get.mock.calls[0][1].params).toEqual({ start: "2026-11-13", end: "2026-12-12", batch_id: undefined });
  });
  it("sends the period for a boarding log", async () => {
    await transportApi.boardingCsv(3, 5, 90);
    expect(get.mock.calls[0][1].params).toEqual({ start: "2026-09-14", end: "2026-12-12" });
  });
  it("asks for Excel or PDF only when that is chosen", async () => {
    await attendanceCsv(3, 7, undefined, "xlsx");
    expect(get.mock.calls[0][1].params).toMatchObject({ format: "xlsx" });
    get.mockClear();
    await transportApi.rosterCsv(3, 5);
    expect(get.mock.calls[0][1].params).toEqual({});
    await transportApi.rosterCsv(3, 5, "pdf");
    expect(get.mock.calls[1][1].params).toEqual({ format: "pdf" });
  });
});

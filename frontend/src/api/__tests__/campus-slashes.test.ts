/** The server refuses a trailing slash it did not declare, so campus addresses must go out exactly as written. */
import { describe, expect, it } from "vitest";
import { api } from "../axios";
import { governanceApi } from "../governance";
import { subscriptionApi } from "../subscription";

const sent: string[] = [];
api.defaults.adapter = async (config) => {
  sent.push(config.url ?? "");
  return { data: {}, status: 200, statusText: "OK", headers: {}, config };
};

describe("campus request addresses", () => {
  it.each(["/administration/plan", "/administration/usage", "/administration/people-access/accounts", "/access/my-permissions",
    "/campus-growth/leads", "/superadmin/dashboard", "/institutions"])("leaves %s alone", async (url) => {
    sent.length = 0;
    await api.get(url);
    expect(sent).toEqual([url]);
  });

  it("adds no slash to any governance read", async () => {
    sent.length = 0;
    await Promise.all([governanceApi.dashboard("30d"), governanceApi.plan(1), governanceApi.sessions(), governanceApi.auditLogs({})]);
    expect(sent.length).toBe(4);
    expect(sent.filter((url) => url.split("?")[0].endsWith("/"))).toEqual([]);
  });

  it("adds no slash to any subscription call", async () => {
    sent.length = 0;
    await Promise.all([subscriptionApi.tenants(), subscriptionApi.dashboard(1), subscriptionApi.events(1), subscriptionApi.invoices(1),
      subscriptionApi.admins(1), subscriptionApi.setModule(1, "HOSTEL", false), subscriptionApi.resetAccess(1, 2), subscriptionApi.downloadInvoice(1, 3)]);
    expect(sent.length).toBe(8);
    expect(sent.filter((url) => url.split("?")[0].endsWith("/"))).toEqual([]);
  });
});

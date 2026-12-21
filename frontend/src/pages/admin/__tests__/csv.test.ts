import { describe, expect, it } from "vitest";
import { parseCsv, toStudents } from "../components/people/csv";

describe("student CSV reader", () => {
  it("reads quoted commas, CRLF and blank lines", () => {
    const t = parseCsv('name,email,batch\r\n"Rao, Asha",asha@example.com,CSE-A\r\n\r\nMeena,meena@example.com,\r\n');
    expect(t).toEqual([["name", "email", "batch"], ["Rao, Asha", "asha@example.com", "CSE-A"], ["Meena", "meena@example.com", ""]]);
  });
  it("accepts header aliases and an optional batch column", () => {
    expect(toStudents(parseCsv("Student Name,E-mail\nAsha,a@x.com")).error).toBeUndefined();
    expect(toStudents(parseCsv("student_name,email_address\nAsha,a@x.com")).rows).toEqual([{ full_name: "Asha", email: "a@x.com", batch: "" }]);
  });
  it("names the problem when a required column is missing", () => {
    expect(toStudents(parseCsv("email\na@x.com")).error).toMatch(/name, email/);
    expect(toStudents([]).error).toMatch(/empty/);
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Every company endpoint, compliance included, re-checks after 5 minutes (CH-Api#306).
describe("cache claims match the API", () => {
  it.each(["src/server.ts", "README.md"])("%s states no old cache time", (file) => {
    expect(readFileSync(file, "utf8")).not.toMatch(/cached for (7 days|24 hours)|24h\/7d|24h profiles/i);
  });
  it("never calls a compliance report 30 days old", () => {
    expect(readFileSync("src/server.ts", "utf8")).not.toMatch(/30 days old/);
  });
});

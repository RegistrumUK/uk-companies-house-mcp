import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The tools said "Cached for 24 hours" for compliance reports the API reuses for 30 days.
describe("cache claims match the API", () => {
  it.each(["src/server.ts", "README.md"])("%s states no old cache time", (file) => {
    expect(readFileSync(file, "utf8")).not.toMatch(/cached for (7 days|24 hours)|24h\/7d|24h profiles/i);
  });
  it("says a compliance report can be 30 days old", () => {
    expect(readFileSync("src/server.ts", "utf8")).toMatch(/up to 30 days old/);
  });
});

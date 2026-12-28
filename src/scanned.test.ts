/**
 * Reading accounts filed as a scan (CH-Api#250). It is a paid feature with a real
 * cost per read, so the hosted keyless endpoint must never pass it upstream on
 * the shared key: it says how to get a key instead.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { registerTools, API_BASE, type QuotaCheck } from "./server.js";

async function call(args: Record<string, unknown>, quota?: QuotaCheck) {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue({
    ok: true, status: 200, json: async () => ({ data: {} }), text: async () => "{}",
  } as Response);
  const server = new McpServer({ name: "registrum", version: "test" }, { capabilities: { tools: {} } });
  registerTools(server, { apiKey: "reg_test_key", baseUrl: API_BASE, quota });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  const client = new Client({ name: "t", version: "1" });
  await client.connect(a);
  const result = await client.callTool({ name: "get_financials", arguments: { company_number: "03863497", ...args } });
  return { fetch, text: JSON.stringify(result.content) };
}

beforeEach(() => vi.restoreAllMocks());

describe("get_financials scanned", () => {
  it("asks the API to read the scan when the caller has a key", async () => {
    const { fetch } = await call({ scanned: true });
    expect(fetch.mock.calls[0][0]).toBe(`${API_BASE}/company/03863497/financials?scanned=true`);
  });

  it.each([{}, { scanned: false }])("sends no parameter otherwise (%j)", async (args) => {
    const { fetch } = await call(args);
    expect(fetch.mock.calls[0][0]).toBe(`${API_BASE}/company/03863497/financials`);
  });

  it("never spends the shared key, or the caller's daily allowance, on a scan", async () => {
    const quota = vi.fn(async () => null);
    const { fetch, text } = await call({ scanned: true }, quota);
    expect(fetch).not.toHaveBeenCalled();
    expect(quota).not.toHaveBeenCalled();
    expect(text).toMatch(/own API key/);
    expect(text).toMatch(/14 days or 500 calls/);
    expect(text).toMatch(/Accounts, Pro and Enterprise plans/);
    expect(text).toMatch(/https:\/\/registrum\.co\.uk\/\?utm_source=mcp/);
  });
});

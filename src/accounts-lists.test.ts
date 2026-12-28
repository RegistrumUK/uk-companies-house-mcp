/**
 * Company lists (CH-Api#286): start one, collect it. They need the caller's own
 * key, so the hosted keyless endpoint does not offer them at all.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { API_BASE, KEY_ONLY_TOOL_NAMES, registerTools, TOOL_NAMES, type QuotaCheck } from "./server.js";

const row = (n: number) => ({
  company_number: String(n).padStart(8, "0"), status: "success",
  data: { company_number: String(n).padStart(8, "0"), turnover: n, tax: null, note: null },
});

async function connect(body: unknown, quota?: QuotaCheck) {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue({
    ok: true, status: 200, json: async () => body, text: async () => "",
  } as Response);
  const server = new McpServer({ name: "registrum", version: "test" }, { capabilities: { tools: {} } });
  registerTools(server, { apiKey: "reg_test_key", baseUrl: API_BASE, quota });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  const client = new Client({ name: "t", version: "1" });
  await client.connect(a);
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args });
    return (r.content as { text: string }[])[0].text;
  };
  return { fetch, client, call };
}

beforeEach(() => vi.restoreAllMocks());

describe("company lists", () => {
  it("are offered with your own key and not on the keyless endpoint", async () => {
    const names = async (quota?: QuotaCheck) =>
      (await (await connect({}, quota)).client.listTools()).tools.map((t) => t.name).sort();
    expect(await names()).toEqual([...TOOL_NAMES, ...KEY_ONLY_TOOL_NAMES].sort());
    expect(await names(async () => null)).toEqual([...TOOL_NAMES].sort());
  });

  it("posts the numbers and asks for accounts", async () => {
    const { fetch, call } = await connect({ batch_id: "b1", status: "queued" });
    expect(await call("start_accounts_list", { company_numbers: ["2770940"] })).toContain("b1");
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/batch`);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ company_numbers: ["2770940"], include: "accounts" });
  });

  it("returns one page of rows without the empty fields, and says where the next starts", async () => {
    const { fetch, call } = await connect({
      batch_id: "b1", status: "complete", total_companies: 120, completed_companies: 120, credits_charged: 120,
      results: Array.from({ length: 120 }, (_, i) => row(i + 1)), errors: { "Tesco PLC": "Not a company number." },
    });
    const id = "6e6f12f9-d9f4-4085-a43c-139dd73977cc";
    const first = JSON.parse(await call("get_accounts_list", { list_id: id }));
    expect(fetch.mock.calls[0][0]).toBe(`${API_BASE}/batch/${id}`);
    expect(first.companies).toHaveLength(50);
    expect(first.companies[0]).toEqual({ company_number: "00000001", turnover: 1 });
    expect(first.next_offset).toBe(50);
    expect(first.errors).toEqual({ "Tesco PLC": "Not a company number." });
    const last = JSON.parse(await call("get_accounts_list", { list_id: id, offset: 100 }));
    expect(last.companies).toHaveLength(20);
    expect(last.next_offset).toBeNull();
  });

  it("does not claim that starting a list only reads", async () => {
    const { tools } = await (await connect({})).client.listTools();
    expect(tools.find((t) => t.name === "start_accounts_list")?.annotations).toMatchObject({
      readOnlyHint: false, idempotentHint: false, destructiveHint: false,
    });
  });
});

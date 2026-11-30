import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, tokenStore, UNAUTHORIZED_EVENT } from "./api";

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue(new Response(body === null ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", fn);
  return fn;
}
afterEach(() => vi.unstubAllGlobals());

describe("api client", () => {
  it("sends the bearer token and JSON body", async () => {
    tokenStore.set("abc");
    const f = mockFetch(201, { id: 1 });
    await api.analyseText("hello", "post");
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api/v1/analysis/text");
    expect(init.headers.Authorization).toBe("Bearer abc");
    expect(JSON.parse(init.body)).toEqual({ text: "hello", source_type: "post" });
  });

  it("does not send a stored token to public endpoints", async () => {
    tokenStore.set("abc");
    const f = mockFetch(200, { metrics: null });
    await api.summary();
    expect(f.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it("turns a string detail into the error message", async () => {
    mockFetch(409, { detail: "An account with this email already exists." });
    await expect(api.register({ email: "a@b.co", full_name: "A", password: "x".repeat(10) })).rejects.toMatchObject({ status: 409, message: "An account with this email already exists." });
  });

  it("keeps the machine-readable code for an unavailable model", async () => {
    mockFetch(503, { detail: { code: "model_unavailable", message: "The meme model has not been trained yet." } });
    const err = await api.analyseText("x", "post").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("model_unavailable");
    expect(err.message).toBe("The meme model has not been trained yet.");
  });

  it("flattens FastAPI validation errors into one readable sentence", async () => {
    mockFetch(422, { detail: [{ loc: ["body", "password"], msg: "String should have at least 10 characters" }] });
    await expect(api.login({ email: "a@b.co", password: "x" })).rejects.toMatchObject({ code: "validation", message: "Password: String should have at least 10 characters" });
  });

  it("clears a rejected token and announces it", async () => {
    tokenStore.set("expired");
    const heard = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, heard);
    mockFetch(401, { detail: "Sign in to continue." });
    await expect(api.me()).rejects.toMatchObject({ status: 401 });
    expect(tokenStore.get()).toBeNull();
    expect(heard).toHaveBeenCalledOnce();
    window.removeEventListener(UNAUTHORIZED_EVENT, heard);
  });

  it("reports an unreachable server instead of throwing a raw TypeError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(api.overview()).rejects.toMatchObject({ status: 0, code: "network" });
  });
});

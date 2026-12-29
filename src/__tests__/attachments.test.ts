import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../api";
import { attachmentCacheSize, resolveImageSrc } from "../attachments";

afterEach(() => vi.restoreAllMocks());

describe("attachment picture cache", () => {
  it("reads a picture shown twice at the same moment only once", async () => {
    const read = vi.spyOn(api, "readAttachmentDataUrl").mockImplementation(async (n) => `data:image/png;base64,${n}`);
    const [a, b] = await Promise.all([resolveImageSrc("attachment://ayni.png"), resolveImageSrc("attachment://ayni.png")]);
    expect(a).toBe("data:image/png;base64,ayni.png");
    expect(b).toBe(a);
    expect(read).toHaveBeenCalledTimes(1);
    await resolveImageSrc("attachment://ayni.png");
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("stays under its size budget when many large pictures are shown", async () => {
    const big = "x".repeat(10 * 1024 * 1024);
    vi.spyOn(api, "readAttachmentDataUrl").mockImplementation(async (n) => `data:${n};${big}`);
    for (let i = 0; i < 30; i++) await resolveImageSrc(`attachment://foto${i}.jpg`);
    expect(attachmentCacheSize()).toBeLessThanOrEqual(96 * 1024 * 1024);
    expect(attachmentCacheSize()).toBeGreaterThan(50 * 1024 * 1024);
  });

  it("passes web addresses through and gives empty for missing files", async () => {
    vi.spyOn(api, "readAttachmentDataUrl").mockRejectedValue(new Error("yok"));
    expect(await resolveImageSrc("https://x.de/a.png")).toBe("https://x.de/a.png");
    expect(await resolveImageSrc("attachment://kayip.png")).toBe("");
  });
});

import { describe, expect, it } from "vitest";
import { urlBase64ToUint8Array } from "../../src/push/subscribe";

describe("urlBase64ToUint8Array", () => {
  it("decodes unpadded base64", () => {
    expect([...urlBase64ToUint8Array("AQID")]).toEqual([1, 2, 3]);
  });
  it("maps the URL-safe alphabet and restores padding", () => {
    // standard base64 "+/+/" = bytes 0xfb 0xff 0xbf ; URL-safe "-_-_"
    expect([...urlBase64ToUint8Array("-_-_")]).toEqual([0xfb, 0xff, 0xbf]);
    expect([...urlBase64ToUint8Array("AQI")]).toEqual([1, 2]);
  });
});

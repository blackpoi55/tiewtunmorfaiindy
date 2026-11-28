import { describe, expect, it } from "vitest";
import { optimisedUrl, parseCloudinaryUrl, signParams } from "./cloudinary";

describe("cloudinary helpers", () => {
  it("parses the dashboard environment variable", () => {
    expect(parseCloudinaryUrl("cloudinary://1234:s3cr%2Ft@demo-shop")).toEqual({ apiKey: "1234", apiSecret: "s3cr/t", cloudName: "demo-shop" });
    expect(parseCloudinaryUrl("CLOUDINARY_URL=cloudinary://1:2@x")).toEqual({ apiKey: "1", apiSecret: "2", cloudName: "x" });
    expect(parseCloudinaryUrl("https://example.com")).toBeNull();
    expect(parseCloudinaryUrl(undefined)).toBeNull();
  });

  it("signs params like Cloudinary's documented example", () => {
    const sig = signParams({ eager: "w_400,h_300,c_pad|w_260,h_200,c_crop", public_id: "sample_image", timestamp: 1315060510 }, "abcd");
    expect(sig).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e");
  });

  it("adds delivery optimisation", () => {
    expect(optimisedUrl("https://res.cloudinary.com/x/image/upload/v1/indy/menu/a.webp")).toBe(
      "https://res.cloudinary.com/x/image/upload/f_auto,q_auto,c_limit,w_1000/v1/indy/menu/a.webp",
    );
  });
});

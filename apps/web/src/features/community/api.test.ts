import { describe, expect, it } from "vitest";
import { resolveApiConfig } from "./api";

describe("resolveApiConfig", () => {
  it("空值时关闭 API", () => {
    expect(resolveApiConfig(undefined)).toEqual({ enabled: false, baseUrl: "" });
    expect(resolveApiConfig("   ")).toEqual({ enabled: false, baseUrl: "" });
  });

  it("传入 / 时启用同域相对路径模式", () => {
    expect(resolveApiConfig("/")).toEqual({ enabled: true, baseUrl: "" });
  });

  it("传入完整地址时去掉末尾斜杠", () => {
    expect(resolveApiConfig("http://localhost:8787/")).toEqual({
      enabled: true,
      baseUrl: "http://localhost:8787",
    });
    expect(resolveApiConfig("https://api.bugu-tunes.yixiaojiu.top///")).toEqual({
      enabled: true,
      baseUrl: "https://api.bugu-tunes.yixiaojiu.top",
    });
  });
});

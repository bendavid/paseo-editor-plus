import { describe, expect, it } from "vitest";
import { FILE_LANGUAGES, LANGUAGES, languageById, languageIdFor } from "../shared/languages";

describe("language profiles", () => {
  it("open CUDA sources and headers in the C/C++ profile, as cuda-cpp", () => {
    const cpp = LANGUAGES.find((language) => language.id === "cpp")!;
    expect(languageIdFor(cpp, "cu")).toBe("cuda-cpp");
    expect(languageIdFor(cpp, "CUH")).toBe("cuda-cpp");
    expect(languageIdFor(cpp, "cpp")).toBe("cpp");
  });

  it("claim each extension once", () => {
    const extensions = FILE_LANGUAGES.flatMap((language) => Object.keys(language.extensions));
    expect(new Set(extensions).size).toBe(extensions.length);
    expect(extensions).not.toContain("");
  });

  it("registers text extensions and exact filenames without creating a language server session", () => {
    const text = FILE_LANGUAGES.find((language) => language.id === "text")!;
    expect(Object.keys(text.extensions)).toEqual(["txt", "log", "csv", "ini", "conf", "env"]);
    expect(text.filenames).toEqual(expect.arrayContaining([".env", "README", "Makefile"]));
    expect(text.server).toBeNull();
    expect(languageById("text")).toBeNull();
  });
});

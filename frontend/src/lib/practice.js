import { createContext } from "react";
import { PROBLEMS, LANGUAGE_CONFIG } from "../data/problems.js";

export const PracticeContext = createContext(null);
const key = (user, id) => "talentiq:practice:1:" + user + ":" + id;
export function readDraft(user, id) {
  try {
    const data = JSON.parse(localStorage.getItem(key(user, id)));
    if (!data || !Object.hasOwn(LANGUAGE_CONFIG, data.language)) return null;
    const drafts = {};
    for (const lang of Object.keys(LANGUAGE_CONFIG)) {
      if (typeof data.drafts?.[lang] === "string") drafts[lang] = data.drafts[lang];
    }
    const matchedLanguages = Object.keys(drafts).filter(
      (lang) => Array.isArray(data.matchedLanguages) && data.matchedLanguages.includes(lang),
    );
    return {
      drafts,
      language: data.language,
      updated: Number(data.updated) || 0,
      matchedLanguages,
      passed: matchedLanguages.length > 0,
    };
  } catch {
    return null;
  }
}

export function saveDraft(user, id, draft) {
  try {
    localStorage.setItem(key(user, id), JSON.stringify({ ...draft, updated: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

export function checkExamples(id, language, output) {
  const lines = (s) =>
    s
      .trim()
      .split(/\r?\n/)
      .map((l) =>
        l
          .trim()
          .replace(/\[\s+/g, "[")
          .replace(/\s+\]/g, "]")
          .replace(/\s*,\s*/g, ","),
      );
  const expected = lines(PROBLEMS[id].expectedOutput[language]);
  const actual = lines(output);
  return (
    actual.length === expected.length &&
    expected.every((line, i) => {
      if (line === actual[i]) return true;
      if (id !== "two-sum") return false;
      const match = line.match(/^\[(\d+),(\d+)\]$/);
      return match && actual[i] === "[" + match[2] + "," + match[1] + "]";
    })
  );
}

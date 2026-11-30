import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { Highlighted } from "../../components/ui/data";
import type { TextResult } from "../../lib/types";
import { setPrefs } from "../../lib/util";
import ResultView from "./ResultView";

const TEXT = "They are the enemy of the people. The council meets on Tuesday.";
const result: TextResult = {
  kind: "text", verdict: "propaganda", confidence: 0.9, text: TEXT,
  sentences: [
    { index: 0, text: "They are the enemy of the people.", start: 0, end: 33, propaganda: true, confidence: 0.9, techniques: [{ name: "Loaded_Language", label: "Loaded language", score: 0.8 }], spans: [{ start: 13, end: 18, text: "enemy" }] },
    { index: 1, text: "The council meets on Tuesday.", start: 34, end: 63, propaganda: false, confidence: 0.02, techniques: [], spans: [] },
  ],
  spans: [{ start: 13, end: 18, text: "enemy" }],
  techniques: [{ name: "Loaded_Language", label: "Loaded language", score: 0.8, sentences: [0] }],
  stats: { characters: TEXT.length, sentences: 2, flagged: 1 },
  model: { name: "roberta-base", version: "roberta-base-test", thresholds: { binary: 0.1, tech: 0.65, span: 0.5 }, max_len: 160 },
  duration_ms: 12,
  indicators: { source: "rule_based", note: "", items: [] },
  explanation: { source: "template", note: "", lines: ["1 of 2 sentences scored at or above the 0.10 decision threshold."] },
  limitations: ["Trained on English news sentences.", "Rare techniques are missed.", "It flags technique, not truth.", "Sentences are read alone."],
};
const show = () => render(<MemoryRouter><ResultView result={result} /></MemoryRouter>);

describe("Highlighted", () => {
  it("marks exactly the fragments given by the model and keeps the rest of the text", () => {
    const { container } = render(<Highlighted text={TEXT} spans={result.spans} />);
    const marks = container.querySelectorAll("mark");
    expect(marks).toHaveLength(1);
    expect(marks[0]).toHaveTextContent("enemy");
    expect(container.textContent).toBe(TEXT);
  });

  it("tolerates overlapping spans without duplicating text", () => {
    const { container } = render(<Highlighted text={TEXT} spans={[{ start: 0, end: 18, text: "" }, { start: 13, end: 25, text: "" }]} />);
    expect(container.textContent).toBe(TEXT);
  });

  it("renders plain text when highlighting is switched off", () => {
    const { container } = render(<Highlighted text={TEXT} spans={result.spans} enabled={false} />);
    expect(container.querySelector("mark")).toBeNull();
  });
});

describe("ResultView", () => {
  it("shows the verdict, counts and technique score from the result", () => {
    show();
    expect(screen.getByTestId("verdict")).toHaveTextContent("Propaganda");
    expect(screen.getByText("Flagged 1 of 2 sentences")).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Loaded language" })).toHaveAttribute("aria-valuenow", "0.8");
    expect(screen.getByRole("img", { name: "Confidence: 90%" })).toBeInTheDocument();
  });

  it("labels the explanation as a template, not as model output", () => {
    show();
    expect(screen.getByText("Template · written from the scores")).toBeInTheDocument();
    expect(screen.getAllByText("Model output").length).toBeGreaterThan(0);
  });

  it("follows the display settings", () => {
    show();
    expect(screen.getByRole("heading", { name: "Sentence detail" })).toBeInTheDocument();
    act(() => setPrefs({ sentenceDetail: false, explainVerdict: false, highlightFragments: false }));
    expect(screen.queryByRole("heading", { name: "Sentence detail" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Analysis explanation" })).toBeNull();
    expect(document.querySelector("mark")).toBeNull();
    act(() => setPrefs({ sentenceDetail: true, explainVerdict: true, highlightFragments: true }));
  });
});

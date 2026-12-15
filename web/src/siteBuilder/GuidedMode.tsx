import type { Data } from "@puckeditor/core";
import { useState, type FormEvent } from "react";

import { aboutSectionDefaults } from "./config";

const aboutExample = "Add an About section to my homepage.";
const headlineExamples = ["Explore Miami with MiamiFiles.", "Welcome to MiamiFiles."];

export type GuidedChange =
  | { kind: "about" }
  | { kind: "headline"; id: string; current: string; text: string };

export function GuidedMode({ automatic, content, request, onRequestChange, onApprove, onUndo }: {
  automatic: boolean;
  content: Data["content"];
  request: string;
  onRequestChange: (request: string) => void;
  onApprove: (change: GuidedChange) => void;
  onUndo?: () => string;
}) {
  const [submittedRequest, setSubmittedRequest] = useState("");
  const [step, setStep] = useState(1);
  const [undoStatus, setUndoStatus] = useState("");
  const [error, setError] = useState("");
  const [change, setChange] = useState<GuidedChange>({ kind: "about" });

  const headline = content.find((block) => block.type === "HeadingBlock");
  const hasAbout = content.some((block) => block.type === "AboutSection");
  const exampleHeadline = headlineExamples.find((text) => text !== headline?.props.text);
  const examples = [
    ...(!hasAbout ? [aboutExample] : []),
    ...(headline ? [`Change my homepage headline to “${exampleHeadline}”`] : []),
  ];

  function apply(next: GuidedChange) {
    setChange(next);
    setError("");
    setSubmittedRequest(request);
    setUndoStatus("");
    onApprove(next);
    setStep(4);
  }

  function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = request.trim();
    const normalized = input.replace(/\s+/g, " ").replace(/[.!?]+$/, "");
    const headlineRequest = /^(?:change|update|set)\s+(?:(?:my|the)\s+)?(?:home\s*page\s+)?headline\s+to(?:\s+([\s\S]+))?$/i.exec(input);

    if (/^add (an? |the )?about section( to (my |the )?(home ?page))?$/i.test(normalized)) {
      if (hasAbout) {
        setError("Your homepage already has an About section. Open Manual to edit it.");
        return;
      }
      if (automatic) return apply({ kind: "about" });
      setChange({ kind: "about" });
    } else if (headlineRequest) {
      if (!headline) {
        setError("This draft has no headline to update. Add a Heading block in Manual mode first.");
        return;
      }

      const proposed = headlineRequest[1]?.trim() ?? "";
      const quoted = /^(?:"([\s\S]*)"|'([\s\S]*)'|“([\s\S]*)”|‘([\s\S]*)’)[.!?]?$/.exec(proposed);
      const text = (quoted ? quoted.slice(1).find((value) => value !== undefined) ?? "" : proposed).trim();
      if (!text) {
        setError("Enter the new headline text after “to.”");
        return;
      }

      if (text === headline.props.text) {
        setError("That text is already your homepage headline. Enter a different headline to continue.");
        return;
      }

      if (automatic) return apply({ kind: "headline", id: headline.props.id, current: headline.props.text ?? "", text });
      setChange({ kind: "headline", id: headline.props.id, current: headline.props.text ?? "", text });
    } else {
      setError("This mode supports adding an About section and changing the homepage headline. Use Manual for other edits.");
      return;
    }

    setError("");
    setSubmittedRequest(input);
    setStep(2);
  }

  function approve() {
    onApprove(change);
    onRequestChange("");
    setUndoStatus("");
    setStep(4);
  }

  function reset() {
    onRequestChange("");
    setError("");
    setStep(1);
  }

  return (
    <section className="assistant-panel" aria-labelledby="guided-title">
      <h2 id="guided-title">{automatic ? "Autopilot" : "Guided editing"}</h2>
      <p className="step-count">{automatic ? "Apply a headline or About edit directly to the draft." : `Step ${step} of 4`}</p>

      {step === 1 ? (
        <form className="guided-form" onSubmit={submitRequest}>
          <label htmlFor="guided-request">What would you like to change?</label>
          <textarea
            id="guided-request"
            rows={3}
            value={request}
            onChange={(event) => {
              onRequestChange(event.target.value);
              setError("");
            }}
            aria-describedby={error ? "guided-error" : undefined}
            aria-invalid={Boolean(error)}
            required
          />
          {error && <p id="guided-error" role="alert">{error}</p>}
          {examples.map((example) => (
            <button key={example} type="button" className="example-request" onClick={() => {
              onRequestChange(example);
              setError("");
            }}>
              {example}
            </button>
          ))}
          <div className="guided-actions">
            <button className="primary-button" type="submit">{automatic ? "Apply to draft" : "Review suggestion"}</button>
          </div>
        </form>
      ) : (
        <>
          <p className="request-message">{submittedRequest}</p>
          <div aria-live="polite">
            {step === 2 && (
              <div>
                <h3>{change.kind === "headline" ? "Update your homepage headline" : "Give visitors a quick introduction"}</h3>
                <p>{change.kind === "headline"
                  ? "I’ll replace the text in the first Heading block. It will stay in the same position on the page."
                  : "I can add an About section below your existing homepage content. It will give visitors a place to learn who you are and what you do."}</p>
              </div>
            )}
            {step === 3 && change.kind === "headline" && (
              <div>
                <h3>Review the headline change</h3>
                <div className="proposed-section">
                  <strong>Current headline</strong>
                  <p>{change.current || "Empty heading"}</p>
                  <strong>Proposed headline</strong>
                  <p>{change.text}</p>
                </div>
              </div>
            )}
            {step === 3 && change.kind === "about" && (
              <div>
                <h3>Review the proposed section</h3>
                <p>The heading makes the section easy to scan. The paragraph gives you starter copy you can edit in Manual mode.</p>
                <div className="proposed-section">
                  <strong>{aboutSectionDefaults.heading}</strong>
                  <p>{aboutSectionDefaults.body}</p>
                </div>
              </div>
            )}
            {step === 4 && (
              <div>
                <h3>{change.kind === "headline" ? "Your headline is updated in the draft" : "Your About section is in the draft"}</h3>
                <p>{change.kind === "headline"
                  ? "Check the new headline in the live preview. You can edit it again in Manual mode."
                  : "See it at the bottom of the live preview. Open Manual to revise the copy or move the section. Save Draft to keep your changes."}</p>
              </div>
            )}
          </div>

          <div className="guided-actions">
            {step < 4 && <button onClick={() => setStep(step - 1)}>Back</button>}
            {step === 2 && <button className="primary-button" onClick={() => setStep(3)}>Review copy</button>}
            {step === 3 && <button className="primary-button" onClick={approve}>{change.kind === "headline" ? "Approve headline change" : "Approve and add section"}</button>}
            {step === 4 && <button onClick={reset}>Start a new request</button>}
          </div>
        </>
      )}

      {onUndo && (
        <div className="guided-actions">
          <button onClick={() => {
            const reason = onUndo();
            if (!reason) reset();
            setUndoStatus(reason || "Last assistant change undone.");
          }}>
            Undo last assistant change
          </button>
        </div>
      )}
      {undoStatus && <p role="status">{undoStatus}</p>}
    </section>
  );
}

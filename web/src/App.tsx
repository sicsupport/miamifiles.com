import { useState, type ReactNode } from "react";
import { Puck, Render, type Data } from "@puckeditor/core";
import "@puckeditor/core/puck.css";
import "./Editor.css";

import { GuidedMode, type GuidedChange } from "./siteBuilder/GuidedMode";
import { aboutSectionDefaults, config } from "./siteBuilder/config";

const modes = ["Autopilot", "Guided", "Manual"] as const;
const editorOverrides = { headerActions: () => <></> };

type GuidedUndo =
  | { kind: "about"; id: string }
  | Extract<GuidedChange, { kind: "headline" }>;

interface EditorProps {
  data: Data;
  onChange: (draft: Data) => void;
  toolbar: ReactNode;
  blocked: boolean;
}

function App({ data, onChange, toolbar, blocked }: EditorProps) {
  const [lastGuidedChange, setLastGuidedChange] = useState<GuidedUndo | null>(null);
  const [mode, setMode] = useState<(typeof modes)[number]>("Guided");
  const [guidedRequest, setGuidedRequest] = useState("");
  const [manualPreview, setManualPreview] = useState(false);

  function replaceHeadline(id: string, text: string) {
    const content = data.content.map((block) =>
      block.type === "HeadingBlock" && block.props.id === id
        ? { ...block, props: { ...block.props, text } }
        : block
    );
    onChange({ ...data, content });
  }

  function applyGuidedChange(change: GuidedChange) {
    if (change.kind === "headline") {
      if (change.current !== change.text) {
        replaceHeadline(change.id, change.text);
        setLastGuidedChange(change);
      }
      return;
    }

    const section = {
      type: "AboutSection",
      props: { ...aboutSectionDefaults, id: `about-${crypto.randomUUID()}` },
    };
    const content = [...data.content];
    const footer = content.findIndex((block) => block.type === "Footer");
    content.splice(footer < 0 ? content.length : footer, 0, section);
    onChange({ ...data, content });
    setLastGuidedChange({ kind: "about", id: section.props.id });
  }

  function undoGuidedChange(): string {
    if (!lastGuidedChange) return "";

    setLastGuidedChange(null);
    const { id, kind } = lastGuidedChange;
    const block = data.content.find((item) => item.props.id === id);
    if (!block) {
      return "The block from your last assistant change has already been removed.";
    }

    if (kind === "headline" && block.type === "HeadingBlock" &&
        block.props.text === lastGuidedChange.text) {
      replaceHeadline(id, lastGuidedChange.current);
      return "";
    }

    if (kind === "about" && block.type === "AboutSection" &&
        block.props.heading === aboutSectionDefaults.heading &&
        block.props.body === aboutSectionDefaults.body) {
      onChange({ ...data, content: data.content.filter((item) => item !== block) });
      return "";
    }

    return "This block was edited after the Guided change. Your newer edits are still in the draft.";
  }

  return (
    <main className="sitebuilder">
      <header className="sitebuilder-header">
        <div>
          <p>MiamiFiles</p>
          <h1>SiteBuilder</h1>
        </div>

        <nav className="sitebuilder-actions" aria-label="Editing mode">
          {modes.map((option) => (
            <button
              key={option}
              aria-pressed={mode === option}
              onClick={() => {
                if (option === "Manual" && mode !== "Manual") setManualPreview(false);
                setMode(option);
              }}
            >
              {option}
            </button>
          ))}
        </nav>

        <div className="sitebuilder-actions">
          {mode === "Manual" && (
            <button
              aria-pressed={manualPreview}
              onClick={() => setManualPreview(!manualPreview)}
            >
              {manualPreview ? "Back to editor" : "Preview Draft"}
            </button>
          )}
        </div>
      </header>
      {toolbar}
      <section className="sitebuilder-workspace" inert={blocked}>
        {mode === "Manual" && !manualPreview ? (
          <Puck
            config={config}
            data={data}
            overrides={editorOverrides}
            onChange={onChange}
          />
        ) : (
          <div className={mode === "Manual" ? "preview-layout" : "assistant-layout"}>
            {mode !== "Manual" && (
              <GuidedMode
                automatic={mode === "Autopilot"} key={mode}
                content={data.content}
                request={guidedRequest}
                onRequestChange={setGuidedRequest}
                onApprove={applyGuidedChange}
                onUndo={lastGuidedChange ? undoGuidedChange : undefined}
              />
            )}
            <section className="preview-panel" aria-labelledby="preview-title">
              <header>
                <h2 id="preview-title">Live preview</h2>
                <span>Homepage draft</span>
              </header>
              <div className="page-preview">
                <Render config={config} data={data} />
              </div>
            </section>
          </div>
        )}
      </section>
    </main>
  );
}

export default App;

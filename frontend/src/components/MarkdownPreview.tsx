"use client";

import React from "react";

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-700">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function MarkdownPreview({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let listItems: React.ReactNode[] = [];
  let listType: "ul" | "ol" | null = null;
  let inCodeBlock = false;
  let codeLines: string[] = [];

  const flushList = (key: string) => {
    if (!listItems.length) return;
    if (listType === "ol") {
      elements.push(
        <ol
          key={key}
          className="my-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-slate-700"
        >
          {listItems}
        </ol>
      );
    } else {
      elements.push(
        <ul
          key={key}
          className="my-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-700"
        >
          {listItems}
        </ul>
      );
    }
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith("```")) {
      flushList(`list-${idx}`);
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLines = [];
      } else {
        inCodeBlock = false;
        elements.push(
          <pre
            key={`code-${idx}`}
            className="my-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 px-3.5 py-2.5 font-mono text-[11px] leading-relaxed text-slate-100"
          >
            {codeLines.join("\n")}
          </pre>
        );
        codeLines = [];
      }
      return;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      return;
    }

    const line = trimmed;
    if (!line) {
      flushList(`list-${idx}`);
      return;
    }

    if (/^[-*_]{3,}$/.test(line)) {
      flushList(`list-${idx}`);
      elements.push(<hr key={idx} className="my-3 border-slate-200" />);
      return;
    }

    if (line.startsWith("### ")) {
      flushList(`list-${idx}`);
      elements.push(
        <h3 key={idx} className="mt-4 mb-1.5 text-sm font-bold text-slate-900">
          {renderInline(line.slice(4))}
        </h3>
      );
      return;
    }

    if (line.startsWith("## ")) {
      flushList(`list-${idx}`);
      elements.push(
        <h2
          key={idx}
          className="mt-4 mb-1.5 border-b border-slate-100 pb-1 text-base font-bold text-slate-900"
        >
          {renderInline(line.slice(3))}
        </h2>
      );
      return;
    }

    if (line.startsWith("# ")) {
      flushList(`list-${idx}`);
      elements.push(
        <h1 key={idx} className="mb-2 text-lg font-extrabold tracking-tight text-slate-900">
          {renderInline(line.slice(2))}
        </h1>
      );
      return;
    }

    const bulletMatch = /^[-*]\s+(.*)$/.exec(line);
    if (bulletMatch) {
      if (listType === "ol") flushList(`list-${idx}`);
      listType = "ul";
      listItems.push(<li key={idx}>{renderInline(bulletMatch[1])}</li>);
      return;
    }

    const orderedMatch = /^\d+\.\s+(.*)$/.exec(line);
    if (orderedMatch) {
      if (listType === "ul") flushList(`list-${idx}`);
      listType = "ol";
      listItems.push(<li key={idx}>{renderInline(orderedMatch[1])}</li>);
      return;
    }

    flushList(`list-${idx}`);
    elements.push(
      <p key={idx} className="my-1.5 text-sm leading-relaxed text-slate-700">
        {renderInline(line)}
      </p>
    );
  });

  flushList("list-end");

  return (
    <div className="space-y-0.5 text-sm">
      {elements.length > 0 ? (
        elements
      ) : (
        <p className="text-sm text-slate-400">(Belum ada narasi.)</p>
      )}
    </div>
  );
}

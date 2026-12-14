import type { ReactNode } from 'react';

function renderInline(line: string): ReactNode[] {
  const parts = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-white/[0.08] font-mono text-[11px] text-slate-900 dark:text-slate-100"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function MarkdownPreview({ markdown }: { markdown: string }) {
  const lines = markdown.split('\n');
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={keyPrefix} className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInline(item)}</li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trimEnd();
    if (/^\s*[-*]\s+/.test(line)) {
      listItems.push(line.replace(/^\s*[-*]\s+/, ''));
      return;
    }
    flushList(`list-${idx}`);

    if (!line.trim()) {
      return;
    }
    if (line.startsWith('### ')) {
      blocks.push(
        <h4 key={idx} className="text-xs font-semibold text-slate-900 dark:text-white pt-2">
          {renderInline(line.slice(4))}
        </h4>,
      );
    } else if (line.startsWith('## ')) {
      blocks.push(
        <h3
          key={idx}
          className="font-display text-sm font-semibold text-slate-900 dark:text-white pt-2 border-b border-slate-200/70 dark:border-white/[0.08] pb-1"
        >
          {renderInline(line.slice(3))}
        </h3>,
      );
    } else if (line.startsWith('# ')) {
      blocks.push(
        <h2 key={idx} className="font-display text-base font-bold text-slate-900 dark:text-white">
          {renderInline(line.slice(2))}
        </h2>,
      );
    } else {
      blocks.push(
        <p key={idx} className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {renderInline(line)}
        </p>,
      );
    }
  });

  flushList('list-end');

  return <div className="space-y-2">{blocks}</div>;
}

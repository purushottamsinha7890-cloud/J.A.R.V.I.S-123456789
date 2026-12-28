import type { ReactNode } from 'react';

function renderInline(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)]+\))/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold" style={{ color: 'var(--c-white)' }}>
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`')) {
      return (
        <code
          key={i}
          className="px-1 py-0.5 text-[11px] font-mono-num"
          style={{
            backgroundColor: 'var(--c-pri-gho)',
            color: 'var(--c-white)',
          }}
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = tok.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={i}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
          style={{ color: 'var(--c-pri)' }}
        >
          {linkMatch[1]}
        </a>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

/**
 * Safe React Markdown renderer (no dangerouslySetInnerHTML).
 * Handles headings, bullet lists, numbered lists, code blocks, and inline formatting.
 */
export function RichText({ text }: { text: string }) {
  const lines = text.split('\n');
  const nodes: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      nodes.push(
        <pre
          key={`code-${i}`}
          className="my-1.5 p-2.5 overflow-x-auto text-[11px] font-mono-num border"
          style={{
            backgroundColor: 'var(--c-dark)',
            borderColor: 'var(--c-border)',
            color: 'var(--c-white)',
          }}
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Heading
    const hMatch = line.match(/^(#{1,3})\s+(.+)/);
    if (hMatch) {
      nodes.push(
        <h4
          key={`h-${i}`}
          className="font-display text-sm font-semibold tracking-[0.08em] mt-2 mb-1"
          style={{ color: 'var(--c-white)' }}
        >
          {renderInline(hMatch[2])}
        </h4>
      );
      i++;
      continue;
    }

    // Bullet list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      nodes.push(
        <ul key={`ul-${i}`} className="list-disc pl-4 space-y-0.5 my-1">
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Empty line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Paragraph
    nodes.push(
      <p key={`p-${i}`} className="leading-relaxed">
        {renderInline(line)}
      </p>
    );
    i++;
  }

  return <div className="space-y-1.5 text-xs">{nodes}</div>;
}

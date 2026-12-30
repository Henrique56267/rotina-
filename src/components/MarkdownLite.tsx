import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(<code key={key++}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={key++}>{token.slice(1, -1)}</em>);
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export const MarkdownLite: React.FC<{ content: string }> = ({ content }) => {
  // Hide raw aveniq-action fenced blocks since they render as real Approval Cards
  const cleaned = content.replace(/```aveniq-action[\s\S]*?```/g, '').trim();
  const lines = cleaned.split('\n');
  const nodes: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyBase: number) => {
    if (listItems.length === 0) return;
    nodes.push(
      <ul key={`ul-${keyBase}`}>
        {listItems.map((li, i) => (
          <li key={i}>{renderInline(li)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flushList(idx);
      return;
    }
    if (line.trim() === '---') {
      flushList(idx);
      nodes.push(<hr key={`hr-${idx}`} />);
      return;
    }
    if (line.startsWith('### ')) {
      flushList(idx);
      nodes.push(<h3 key={`h3-${idx}`}>{renderInline(line.slice(4))}</h3>);
      return;
    }
    if (line.startsWith('## ')) {
      flushList(idx);
      nodes.push(<h3 key={`h2-${idx}`}>{renderInline(line.slice(3))}</h3>);
      return;
    }
    if (/^[-*]\s+/.test(line.trim())) {
      listItems.push(line.trim().replace(/^[-*]\s+/, ''));
      return;
    }
    flushList(idx);
    nodes.push(<p key={`p-${idx}`}>{renderInline(line)}</p>);
  });

  flushList(lines.length);
  return <div className="md-body">{nodes}</div>;
};

import React from 'react';
import { resolveMediaUrl } from '../api/urls';
import { renderKatexCached } from '../utils/katexCache';

type Block =
  | { type: 'paragraph'; text: string }
  | { type: 'heading'; level: number; text: string }
  | { type: 'list'; ordered: boolean; items: Array<{ level: number; text: string }> }
  | { type: 'code'; text: string }
  | { type: 'quote'; text: string }
  | { type: 'image'; alt: string; url: string }
  | { type: 'table'; headers:string[]; rows:string[][] }
  | { type: 'rule' };

function isSafeMarkdownImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (trimmed.startsWith('/media/') || trimmed.startsWith('/kho/')) return !trimmed.includes('..');
  return trimmed.startsWith('https://');
}

// Ignore pipes inside inline code and escaped pipes in prose.
function tableCells(line: string) {
  const cells = [''];
  let code = false;
  const text = line.trim();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && text[i + 1] === '|') {
      cells[cells.length - 1] += '|';
      i++;
    } else if (ch === '|' && !code) {
      cells.push('');
    } else {
      if (ch === '`') code = !code;
      cells[cells.length - 1] += ch;
    }
  }
  if (text.startsWith('|')) cells.shift();
  if (cells.at(-1) === '') cells.pop();
  return cells.map(cell => cell.trim());
}

const divider = (s:string) => /^:?-{2,}:?$/.test(s);
function readTable(lines: string[], index: number) {
  if (!lines[index].includes('|')) return;
  let headers = tableCells(lines[index]);
  const rows: string[][] = [];
  let next = index + 1;
  // Some replies have every row joined with " | | ". Infer the width from
  // the divider instead of splitting on empty cells, which are valid headers.
  const marker = headers.findIndex(divider);
  if (marker >= 3 && headers[marker - 1] === '') {
    const width = marker - 1;
    const fields = headers;
    headers = fields.slice(0, width);
    const separators=fields.slice(marker, marker+width);
    if(separators.length!==width || !separators.every(divider))return;
    for(let pos=marker+width;pos<fields.length;pos+=width+1){
      if(fields[pos]!=='' || pos+width>=fields.length)return;
      rows.push(fields.slice(pos+1,pos+width+1));
    }
  } else {
    const rule = lines[next];
    if(headers.length < 2 || !rule?.includes('|') || !rule.includes('--'))return;
    const separators = tableCells(rule);
    if(separators.length!==headers.length || !separators.every(divider)) return;
    next++;
  }
  while(next<lines.length && lines[next].includes('|')){
    const fields=tableCells(lines[next]);
    if((fields.length+1)%(headers.length+1)!==0)break;
    let valid=true;
    for(let pos=headers.length;pos<fields.length;pos+=headers.length+1){
      if(fields[pos]!=='')valid=false;
    }
    if(!valid)break;
    for(let pos=0;pos<fields.length;pos+=headers.length+1){
      rows.push(fields.slice(pos,pos+headers.length));
    }
    next++;
  }
  return {headers,rows,next};
}

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let index = 0;

  const flushParagraph = () => {
    const text = paragraph.join(' ').trim();
    if (text) blocks.push({ type: 'paragraph', text });
    paragraph = [];
  };

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      flushParagraph();
      index += 1;
      continue;
    }

    const codeStart = line.match(/^\s*```/);
    if (codeStart) {
      flushParagraph();
      index += 1;
      const code: string[] = [];
      while (index < lines.length && !/^\s*```/.test(lines[index])) {
        code.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: 'code', text: code.join('\n') });
      continue;
    }

    const table=readTable(lines,index);
    if(table){
      flushParagraph();
      blocks.push({type:'table',headers:table.headers,rows:table.rows});
      index=table.next;
      continue;
    }

    const heading = line.match(/^\s*(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] });
      index += 1;
      continue;
    }

    if (/^\s*(?:[-*_]\s*){3,}$/.test(line)) {
      flushParagraph();
      blocks.push({ type: 'rule' });
      index += 1;
      continue;
    }

    const listItem = line.match(/^(\s*)(?:([-+*])\s+|(\d+)[.)]\s+)(.+)$/);
    if (listItem) {
      flushParagraph();
      const ordered = Boolean(listItem[3]);
      const items: Array<{ level: number; text: string }> = [];
      while (index < lines.length) {
        const item = lines[index].match(/^(\s*)(?:([-+*])\s+|(\d+)[.)]\s+)(.+)$/);
        if (!item || Boolean(item[3]) !== ordered) break;
        items.push({ level: Math.floor(item[1].length / 2), text: item[4] });
        index += 1;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    const quote = line.match(/^\s*&gt;\s?(.*)$/) || line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      blocks.push({ type: 'quote', text: quote[1] });
      index += 1;
      continue;
    }

    const imageLine = line.match(/^\s*!\[([^\]]*)\]\(([^)\s]+)\)\s*$/);
    if (imageLine && isSafeMarkdownImageUrl(imageLine[2])) {
      flushParagraph();
      blocks.push({ type: 'image', alt: imageLine[1].trim() || 'Hình minh họa', url: imageLine[2].trim() });
      index += 1;
      continue;
    }

    paragraph.push(line.trim());
    index += 1;
  }
  flushParagraph();
  return blocks;
}

function renderMath(formula: string): React.ReactNode {
  const normalized = formula.replace(/\\\\([a-zA-Z]+)/g, '\\$1').trim();
  const html = renderKatexCached(normalized, { strict: 'ignore' });
  return <span className="inline-block max-w-full overflow-x-auto align-middle" dangerouslySetInnerHTML={{ __html: html }} />;
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\$[^$\n]+?\$|`[^`\n]+`|\*\*.+?\*\*|__.+?__|\*[^*\n]+\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('$') && part.endsWith('$')) {
      return <React.Fragment key={index}>{renderMath(part.slice(1, -1))}</React.Fragment>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={index} className="rounded bg-slate-200/80 px-1 py-0.5 font-mono text-[0.92em] text-indigo-950">{part.slice(1, -1)}</code>;
    }
    if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) {
      return <strong key={index} className="font-semibold text-slate-950">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

function AnswerTable({headers,rows}:Extract<Block,{type:'table'}>){
  const [stacked,setStacked]=React.useState(false);
  return <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-[13px] leading-5">
    <div className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-500">
      <span>{rows.length} hàng · {headers.length} cột</span>
      <button type="button" className="min-h-8 cursor-pointer font-semibold text-blue-700" onClick={()=>setStacked(v=>!v)}>
        {stacked?'Xem bảng':'Xem từng hàng'}
      </button>
    </div>
    {stacked ? <div className="divide-y divide-slate-200">
      {rows.map((row,i)=><dl key={i} className="space-y-2 p-3">
        {row.map((cell,j)=><div key={j}>
          {headers[j]&&<dt className="text-xs font-semibold text-slate-500">{renderInline(headers[j])}</dt>}
          <dd className={j===0?'font-bold text-blue-800':''}>{renderInline(cell)}</dd>
        </div>)}
      </dl>)}
    </div> : <div className="overflow-x-auto overscroll-x-contain" tabIndex={0} role="region" aria-label="Bảng dữ liệu">
      <table className="w-full border-collapse text-left">
        <thead className="bg-blue-50 text-blue-950"><tr>
          {headers.map((title,i)=><th key={i} scope="col" className="px-3 py-2 font-bold">{renderInline(title)}</th>)}
        </tr></thead>
        <tbody>{rows.map((row,i)=><tr key={i} className="border-t border-slate-200 align-top even:bg-slate-50">
          {row.map((cell,j)=><td key={j} className="px-3 py-2 first:font-semibold first:text-blue-800" style={{minWidth:j===0 && cell.length<5?'3.5rem':cell.length>36?'11rem':'7rem'}}>{renderInline(cell)}</td>)}
        </tr>)}</tbody>
      </table>
    </div>}
  </div>;
}

export const MarkdownAnswer = React.memo(function MarkdownAnswer({ content }: { content: string }) {
  const blocks = parseBlocks(content);
  return <div className="space-y-2 leading-6 [overflow-wrap:anywhere]">
    {blocks.map((block, index) => {
      if (block.type === 'table') return <AnswerTable key={index} {...block} />;
      if (block.type === 'heading') {
        const Tag = block.level <= 2 ? 'h4' : 'h5';
        return <Tag key={index} className="pt-1 font-bold text-slate-950">{renderInline(block.text)}</Tag>;
      }
      if (block.type === 'list') {
        const Tag = block.ordered ? 'ol' : 'ul';
        return <Tag key={index} className={`${block.ordered ? 'list-decimal' : 'list-disc'} space-y-1 pl-5`}>
          {block.items.map((item, itemIndex) => <li key={itemIndex} style={{ marginLeft: Math.min(item.level * 0.75, 2.25) + 'rem' }}>
            {renderInline(item.text)}
          </li>)}
        </Tag>;
      }
      if (block.type === 'code') {
        return <pre key={index} className="overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-xs leading-5 text-slate-50"><code>{block.text}</code></pre>;
      }
      if (block.type === 'quote') {
        return <blockquote key={index} className="border-l-2 border-blue-300 pl-3 text-slate-700">{renderInline(block.text)}</blockquote>;
      }
      if (block.type === 'image') {
        return (
          <figure key={index} className="overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5">
            <img
              src={resolveMediaUrl(block.url)}
              alt={block.alt}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="block max-h-60 w-full rounded-lg object-contain"
            />
            {block.alt && block.alt !== 'Hình minh họa' && (
              <figcaption className="px-1.5 pt-1.5 text-[11px] text-slate-500">{block.alt}</figcaption>
            )}
          </figure>
        );
      }
      if (block.type === 'rule') return <hr key={index} className="border-slate-300" />;
      return <p key={index}>{renderInline(block.text)}</p>;
    })}
  </div>;
});

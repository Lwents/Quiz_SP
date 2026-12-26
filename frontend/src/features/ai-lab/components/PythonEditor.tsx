import { useLayoutEffect, useRef } from 'react';
import { EditorView, keymap, lineNumbers, placeholder } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { bracketMatching, HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { tags } from '@lezer/highlight';

const extensions = [
  python(), history(), bracketMatching(), closeBrackets(), lineNumbers(),
  EditorView.lineWrapping, indentUnit.of('    '), EditorState.tabSize.of(4),
  placeholder('# Nhập mã Python'),
  syntaxHighlighting(HighlightStyle.define([
    { tag: tags.keyword, color: '#753bbd' },
    { tag: [tags.string, tags.special(tags.string)], color: '#b13226' },
    { tag: tags.comment, color: '#277047', fontStyle: 'italic' },
    { tag: [tags.number, tags.bool], color: '#075bb9' },
    { tag: [tags.function(tags.variableName), tags.definition(tags.variableName), tags.className], color: '#1257ae' },
    { tag: tags.operator, color: '#924809' },
  ])),
];

type Props = { source: string; label: string; onChange: (source: string) => void; onRun: (advance: boolean) => void };

export function PythonEditor({ source, label, onChange, onRun }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const actions = useRef({ onChange, onRun, source, label });
  useLayoutEffect(() => {
    actions.current = { onChange, onRun, source, label };
    const editor=view.current;
    editor?.contentDOM.setAttribute('aria-label', label);
    // Programmatic edits join CodeMirror's own undo history.
    if(editor && editor.state.doc.toString()!==source){
      editor.dispatch({changes:{from:0,to:editor.state.doc.length,insert:source}});
    }
  }, [onChange, onRun, source, label]);

  useLayoutEffect(() => {
    const parent = host.current!;
    // Defer editor setup for cells far below the fold in long imported notebooks.
    const mount = () => {
      if (view.current) return;
      const run = (advance: boolean) => () => { actions.current.onRun(advance); return true; };
      view.current = new EditorView({
        parent, doc: actions.current.source,
        extensions: [
          extensions,
          EditorView.contentAttributes.of({
            'aria-label': actions.current.label, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
          }),
          keymap.of([{ key: 'Shift-Enter', run: run(true) }, { key: 'Mod-Enter', run: run(false) },
            ...closeBracketsKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
          EditorView.updateListener.of(update => {
            if (update.docChanged) actions.current.onChange(update.state.doc.toString());
          }),
        ],
      });
      parent.style.minHeight = '';
    };
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { mount(); observer?.disconnect(); }
    }, {rootMargin: '500px 0px'}) : null;
    if (observer) {
      parent.style.minHeight = (24 + actions.current.source.split('\n').length * 22) + 'px';
      observer.observe(parent);
    } else mount();
    parent.addEventListener('lab-focus', mount);
    return () => {
      parent.removeEventListener('lab-focus', mount);
      observer?.disconnect();
      view.current?.destroy();
      view.current = null;
    };
  }, []);

  return <div ref={host} className="lab-editor" />;
}

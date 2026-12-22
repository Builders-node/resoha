'use client';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import { useEffect, useRef } from 'react';
import Icon from '../Icon';

/**
 * Блоки, яких немає в звичайному тексті: фото з підписом і цитата експерта. Обидва — «атоми» (курсор не заходить
 * усередину), а поля всередині — звичайні input, тому підпис і автора цитати пишуть прямо в тексті, як у Medium.
 */

/** Поле, що росте разом з текстом. */
function Grow({ value, onChange, className, placeholder, ...rest }: {
  value: string; onChange: (v: string) => void; className: string; placeholder: string; 'aria-label'?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const fit = () => { const el = ref.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [value]);
  return <textarea ref={ref} rows={1} className={className} value={value} placeholder={placeholder}
    onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))} {...rest} />;
}

function FigureView({ node, updateAttributes, deleteNode, selected }: ReactNodeViewProps) {
  const a = node.attrs as { src: string; alt: string; caption: string; uploading?: boolean };
  return (
    <NodeViewWrapper className={`wed-fig ${selected ? 'is-sel' : ''}`} data-drag-handle>
      <div className="wed-fig__img" contentEditable={false}>
        <img src={a.src} alt={a.alt} />
        {a.uploading && <span className="wed-fig__busy">Uploading…</span>}
        <button type="button" className="wed-fig__x" title="Remove photo" aria-label="Remove photo" onClick={deleteNode}>
          <Icon name="trash" size={16} />
        </button>
      </div>
      <div contentEditable={false}>
        <Grow className="wed-fig__cap" value={a.caption} placeholder="Caption: what the photo shows and who took it"
          aria-label="Caption" onChange={(caption) => updateAttributes({ caption })} />
        <input className="wed-fig__alt" value={a.alt} placeholder="Describe the photo for Google and screen readers"
          aria-label="Alt text" onChange={(e) => updateAttributes({ alt: e.target.value })} />
      </div>
    </NodeViewWrapper>
  );
}

export const Figure = Node.create({
  name: 'figure',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: '' }, alt: { default: '' }, caption: { default: '' },
      width: { default: 1600 }, height: { default: 1067 },
      uploading: { default: false, rendered: false },
    };
  },
  parseHTML() {
    return [
      { tag: 'figure[data-figure]' },
      // фото, вставлене з іншого сайту чи документа, стає фото без підпису
      { tag: 'img[src]', getAttrs: (el) => ({ src: (el as HTMLElement).getAttribute('src'), alt: (el as HTMLElement).getAttribute('alt') ?? '' }) },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ['figure', mergeAttributes({ 'data-figure': '' }), ['img', { src: HTMLAttributes.src, alt: HTMLAttributes.alt }], ['figcaption', {}, HTMLAttributes.caption ?? '']];
  },
  addNodeView() {
    return ReactNodeViewRenderer(FigureView);
  },
});

function QuoteView({ node, updateAttributes, deleteNode, selected }: ReactNodeViewProps) {
  const a = node.attrs as { text: string; by: string; role: string; via: string; url: string };
  const set = (k: keyof typeof a) => (v: string) => updateAttributes({ [k]: v });
  return (
    <NodeViewWrapper className={`wed-quote ${selected ? 'is-sel' : ''}`} data-drag-handle>
      <div contentEditable={false}>
        <span className="wed-quote__mark"><Icon name="quotes" size={22} /></span>
        <button type="button" className="wed-fig__x" title="Remove quote" aria-label="Remove quote" onClick={deleteNode}>
          <Icon name="trash" size={16} />
        </button>
        <Grow className="wed-quote__text" value={a.text} placeholder="The quote, word for word" aria-label="Quote" onChange={set('text')} />
        <div className="wed-quote__by">
          <input value={a.by} placeholder="Name" aria-label="Name" onChange={(e) => set('by')(e.target.value)} />
          <input value={a.role} placeholder="Role, e.g. President of CICH" aria-label="Role" onChange={(e) => set('role')(e.target.value)} />
          <input value={a.via} placeholder="Where it was said, and when" aria-label="Outlet and date" onChange={(e) => set('via')(e.target.value)} />
          <input value={a.url} placeholder="https://… link to the original" aria-label="Link" onChange={(e) => set('url')(e.target.value)} />
        </div>
      </div>
    </NodeViewWrapper>
  );
}

export const ExpertQuote = Node.create({
  name: 'expertQuote',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { text: { default: '' }, by: { default: '' }, role: { default: '' }, via: { default: '' }, url: { default: '' } };
  },
  parseHTML() {
    return [{ tag: 'aside[data-expert-quote]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['aside', { 'data-expert-quote': '' }, HTMLAttributes.text ?? ''];
  },
  addNodeView() {
    return ReactNodeViewRenderer(QuoteView);
  },
});

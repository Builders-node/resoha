'use client';
import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import { BubbleMenu, FloatingMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extensions';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import Icon from '../Icon';
import { toast } from '../Toaster';
import { ExpertQuote, Figure } from './nodes';
import { uploadPhotos } from '@/lib/uploadPhotos';
import { textToSections } from '@/lib/content/bodyText';
import { sectionsToDoc, type RNode } from '@/lib/content/richDoc';

/**
 * Текст статті — як у Medium: пишеш прямо на сторінці. Виділив слово — зверху меню (жирний, посилання, заголовок,
 * врізка, списки); порожній рядок — «+» зліва (заголовок, фото, таблиця, цитата експерта, список).
 * Працюють і звичні скорочення: «## » — заголовок, «- » — список, «1. » — нумерований, «> » — врізка, **жирний**, ⌘B, ⌘K.
 */

const PHOTO_TYPES = /^image\/(jpeg|png|webp|avif|heic|heif)$/;

/** Розміри фото — для пропорцій на сайті (next/image). */
const sizeOf = (src: string) => new Promise<{ width: number; height: number }>((resolve) => {
  const img = new Image();
  img.onload = () => resolve({ width: img.naturalWidth || 1600, height: img.naturalHeight || 1067 });
  img.onerror = () => resolve({ width: 1600, height: 1067 });
  img.src = src;
});

async function insertPhotos(editor: Editor, files: File[], pos?: number) {
  const photos = files.filter((f) => PHOTO_TYPES.test(f.type));
  if (!photos.length) return;
  for (const file of photos) {
    const local = URL.createObjectURL(file);
    const { width, height } = await sizeOf(local);
    const node = { type: 'figure', attrs: { src: local, width, height, uploading: true } };
    if (pos != null) editor.chain().insertContentAt(pos, node).run();
    else editor.chain().focus().insertContent(node).run();
    const res = await uploadPhotos([file]);
    // фото могли прибрати, поки воно вантажилось
    let at = -1;
    editor.state.doc.descendants((n, p) => { if (n.type.name === 'figure' && n.attrs.src === local) at = p; });
    if ('error' in res) {
      toast(res.error);
      if (at >= 0) editor.chain().deleteRange({ from: at, to: at + 1 }).run();
    } else if (at >= 0) {
      const node2 = editor.state.doc.nodeAt(at);
      editor.view.dispatch(editor.state.tr.setNodeMarkup(at, undefined, { ...node2!.attrs, src: res.urls[0], uploading: false }));
    }
    URL.revokeObjectURL(local);
  }
}

function Tool({ on, label, icon, run, text }: { on?: boolean; label: string; icon?: string; run: () => void; text?: string }) {
  return (
    <button type="button" className={`wed-tool ${on ? 'is-on' : ''}`} title={label} aria-label={label} aria-pressed={on}
      onMouseDown={(e) => e.preventDefault()} onClick={run}>
      {icon ? <Icon name={icon} size={18} /> : text}
    </button>
  );
}

export default function RichBody({ value, docKey, onChange, onEditor, scrollEl, covered }: {
  /** документ мови, яку відкрили */
  value: RNode;
  /** зміна мови — новий документ у тому самому редакторі */
  docKey: string;
  onChange: (doc: RNode) => void;
  onEditor?: (e: Editor | null) => void;
  /** прокрутка вікна редактора: меню їдуть разом з текстом */
  scrollEl?: HTMLElement | null;
  /** поверх тексту відкрита панель — меню ховаються */
  covered?: boolean;
}) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState('');
  const [plus, setPlus] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // на телефоні зліва від тексту немає місця — «+» стоїть на самому порожньому рядку
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 860px)');
    const on = () => setNarrow(mq.matches);
    on(); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const editorRef = useRef<Editor | null>(null);
  const changeRef = useRef(onChange);
  useEffect(() => { changeRef.current = onChange; }, [onChange]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2] },
        code: false, codeBlock: false, italic: false, strike: false, underline: false, horizontalRule: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
      }),
      Placeholder.configure({
        showOnlyCurrent: false,
        placeholder: ({ node, editor: ed }) => {
          if (node.type.name === 'heading') return 'Section heading';
          return node.type.name === 'paragraph' && ed.state.doc.childCount <= 2 ? 'Start writing. Select text to format it; on an empty line press + to add a photo or table.' : '';
        },
      }),
      Table.configure({ resizable: false }), TableRow, TableHeader, TableCell,
      Figure, ExpertQuote,
    ],
    content: value,
    editorProps: {
      attributes: { class: 'wed-prose', 'aria-label': 'Text', spellcheck: 'true' },
      handlePaste: (view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        if (files.some((f) => PHOTO_TYPES.test(f.type))) { if (editorRef.current) insertPhotos(editorRef.current, files); return true; }
        // текст у старому форматі («## Розділ», **жирний**, - пункти) — одразу як розмітка
        const html = event.clipboardData?.getData('text/html');
        const text = event.clipboardData?.getData('text/plain') ?? '';
        if (!html && /^## \S/m.test(text)) {
          const s = textToSections(text);
          if (typeof s !== 'string' && editorRef.current) {
            editorRef.current.chain().focus().insertContent(sectionsToDoc(s).content ?? []).run();
            return true;
          }
        }
        return false;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (moved || !files.length || !editorRef.current) return false;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        insertPhotos(editorRef.current, files, at?.pos);
        return true;
      },
      handleKeyDown: (_view, e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          const ed = editorRef.current;
          if (ed && !ed.state.selection.empty) { setHref(ed.getAttributes('link').href ?? ''); setLinkOpen(true); }
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => changeRef.current(ed.getJSON() as RNode),
  });
  useEffect(() => { editorRef.current = editor; }, [editor]);

  useEffect(() => { onEditor?.(editor); return () => onEditor?.(null); }, [editor, onEditor]);

  // інша мова — інший документ, без запису в історію правок
  const loaded = useRef(docKey);
  useEffect(() => {
    if (!editor || loaded.current === docKey) return;
    loaded.current = docKey;
    editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, docKey, value]);

  const st = useEditorState({
    editor,
    selector: ({ editor: ed }) => ed ? {
      bold: ed.isActive('bold'), link: ed.isActive('link'), h: ed.isActive('heading'), note: ed.isActive('blockquote'),
      ul: ed.isActive('bulletList'), ol: ed.isActive('orderedList'), table: ed.isActive('table'),
    } : null,
  });

  if (!editor) return <div className="wed-prose wed-prose--sk" aria-hidden />;

  const applyLink = () => {
    const url = href.trim();
    const chain = editor.chain().focus().extendMarkRange('link');
    if (!url) chain.unsetLink().run();
    else chain.setLink({ href: /^(https?:\/\/|\/|mailto:)/.test(url) ? url : `https://${url}` }).run();
    setLinkOpen(false);
  };

  return (
    <>
      <BubbleMenu editor={editor} pluginKey="wedText" className={`wed-bubble ${covered ? 'is-hidden' : ''}`}
        shouldShow={({ editor: ed, state }) => ed.isEditable && !state.selection.empty && !ed.isActive('figure') && !ed.isActive('expertQuote')}
        options={{ placement: 'top', scrollTarget: scrollEl ?? undefined, onHide: () => setLinkOpen(false) }}>
        {linkOpen ? (
          <form className="wed-bubble__link" onSubmit={(e) => { e.preventDefault(); applyLink(); }}>
            <input autoFocus value={href} onChange={(e) => setHref(e.target.value)} placeholder="Paste a link: /guides/… or https://…"
              onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setLinkOpen(false); editor.commands.focus(); } }} />
            <button type="submit" className="wed-tool" title="Apply link" aria-label="Apply link"><Icon name="check" size={18} /></button>
            {st?.link && <button type="button" className="wed-tool" title="Remove link" aria-label="Remove link"
              onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setLinkOpen(false); }}><Icon name="close" size={18} /></button>}
          </form>
        ) : (
          <>
            <Tool on={st?.bold} label="Bold (⌘B)" icon="bold" run={() => editor.chain().focus().toggleBold().run()} />
            <Tool on={st?.link} label="Link (⌘K)" icon="link" run={() => { setHref(editor.getAttributes('link').href ?? ''); setLinkOpen(true); }} />
            {!st?.table && (
              <>
                <span className="wed-bubble__sep" />
                <Tool on={st?.h} label="Section heading" icon="heading" run={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} />
                <Tool on={st?.note} label="Note in a grey box" icon="quotes" run={() => editor.chain().focus().toggleBlockquote().run()} />
                <Tool on={st?.ul} label="Bulleted list" icon="list" run={() => editor.chain().focus().toggleBulletList().run()} />
                <Tool on={st?.ol} label="Numbered list" icon="listOl" run={() => editor.chain().focus().toggleOrderedList().run()} />
              </>
            )}
          </>
        )}
      </BubbleMenu>

      <BubbleMenu editor={editor} pluginKey="wedTable" className={`wed-bubble wed-bubble--table ${covered ? 'is-hidden' : ''}`}
        shouldShow={({ editor: ed, state }) => ed.isEditable && state.selection.empty && ed.isActive('table')}
        options={{ placement: 'top-start', scrollTarget: scrollEl ?? undefined }}>
        <Tool label="Add a row below" text="+ Row" run={() => editor.chain().focus().addRowAfter().run()} />
        <Tool label="Add a column to the right" text="+ Column" run={() => editor.chain().focus().addColumnAfter().run()} />
        <span className="wed-bubble__sep" />
        <Tool label="Delete this row" text="− Row" run={() => editor.chain().focus().deleteRow().run()} />
        <Tool label="Delete this column" text="− Column" run={() => editor.chain().focus().deleteColumn().run()} />
        <Tool label="Delete the table" icon="trash" run={() => editor.chain().focus().deleteTable().run()} />
      </BubbleMenu>

      <FloatingMenu editor={editor} pluginKey="wedPlus" className={`wed-plus ${plus ? 'is-open' : ''} ${covered ? 'is-hidden' : ''}`}
        options={{ placement: narrow ? 'right-start' : 'left', offset: narrow ? 0 : 12, scrollTarget: scrollEl ?? undefined, onHide: () => setPlus(false) }}>
        <button type="button" className="wed-plus__btn" aria-label={plus ? 'Close' : 'Add a block'} title="Add a block" aria-expanded={plus}
          onMouseDown={(e) => e.preventDefault()} onClick={() => setPlus(!plus)}>
          <Icon name="plus" size={20} />
        </button>
        {plus && (
          <span className="wed-plus__row">
            <Tool label="Section heading" icon="heading" run={() => { setPlus(false); editor.chain().focus().setHeading({ level: 2 }).run(); }} />
            <Tool label="Photo" icon="image" run={() => { setPlus(false); fileRef.current?.click(); }} />
            <Tool label="Table" icon="table" run={() => { setPlus(false); editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); }} />
            <Tool label="Expert quote" icon="quotes" run={() => { setPlus(false); editor.chain().focus().insertContent({ type: 'expertQuote' }).run(); }} />
            <Tool label="Bulleted list" icon="list" run={() => { setPlus(false); editor.chain().focus().toggleBulletList().run(); }} />
          </span>
        )}
      </FloatingMenu>

      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden
        onChange={(e) => { if (e.target.files) insertPhotos(editor, Array.from(e.target.files)); e.target.value = ''; }} />
      <EditorContent editor={editor} />
    </>
  );
}

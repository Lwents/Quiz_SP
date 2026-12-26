import { useState } from 'react';
import { BookOpen, Settings2, Trash2, FilePlus2, ArrowRight, X, ChevronRight, Pin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { extractDocument, library, type DocumentData, type Source } from './materials';
import type { NotebookTools } from './notebookTools';
import { cellText, defaults, type Preferences } from './agentContext';
import { useScreenStore } from './screenStore';

export function Sources({ items, close }: { items: Source[]; close: () => void }) {
  return (
    <div className="agent-sources">
      {items.map((s, i) => (
        <details key={i}>
          <summary>
            <BookOpen />[{s.ref ?? i + 1}] {s.title}
            <ChevronRight />
          </summary>
          <p>{s.excerpt}</p>
          {s.path && /^\/courses\/[\da-f-]+\/lessons\/[\da-f-]+$/i.test(s.path) && (
            <Link to={s.path} onClick={close}>
              Mở bài giảng <ArrowRight size={15} />
            </Link>
          )}
        </details>
      ))}
    </div>
  );
}

type Props = {
  user: string;
  prefs: Preferences;
  save: (p: Partial<Preferences>) => void;
  close: () => void;
  attach: (file: File) => void;
  notebook?: NotebookTools;
  onLab: boolean;
  exit: () => void;
  search: (query: string) => void;
};
export function AgentPanel({ user, prefs, save, close, attach, notebook, onLab, exit, search }: Props) {
  const [tab, setTab] = useState<'tools' | 'memory' | 'library'>('tools');
  const [query, setQuery] = useState('');
  const [docs, setDocs] = useState<DocumentData[]>([]);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<number[]>(notebook?.number ? [notebook.number - 1] : []);
  const [outputs, setOutputs] = useState(false);
  const diagram = useScreenStore((s) => s.diagram);
  const network = useScreenStore((s) => s.network);
  const cells = notebook?.cells() || [];
  async function update(file?: File, remove?: DocumentData) {
    setWorking(true);
    setError('');
    try {
      if (file && docs.length >= 10 && !docs.some((d) => d.name === file.name))
        throw Error('Thư viện đã đủ 10 tệp. Hãy xóa tệp cũ để thêm.');
      setDocs(
        await library(
          user,
          file ? 'put' : remove ? 'remove' : 'list',
          file ? await extractDocument(file) : remove,
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể đọc tài liệu.');
    } finally {
      setWorking(false);
    }
  }
  const sendCells = () => {
    const str = cells
      .map((c, i) => (selected.includes(i) ? cellText(c, i, outputs) : ''))
      .filter(Boolean)
      .join('\n\n');
    if (!str) return;
    if (str.length > 10000) {
      setError('Vượt 10.000 ký tự. Hãy chọn ít ô hơn.');
      return;
    }
    attach(new File([str], 'notebook.txt', { type: 'text/plain' }));
    close();
  };
  return (
    <section className="agent-panel">
      <nav>
        {(['tools', 'memory', 'library'] as const).map((t, i) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              setTab(t);
              setError('');
              if (t === 'library') void update();
            }}
          >
            {['Công cụ', 'Ghi nhớ', 'Tài liệu'][i]}
          </button>
        ))}
        <button aria-label="Đóng công cụ" onClick={close}>
          <X />
        </button>
      </nav>
      {tab === 'tools' && (
        <>
          {notebook && (
            <article>
              <h3>Ngữ cảnh notebook</h3>
              <p>
                Chọn nội dung đính kèm cho lần gửi tiếp theo. Kiểm tra và loại bỏ thông tin riêng trước khi
                gửi.
              </p>
              <div className="agent-cells">
                {cells.map((c, i) => (
                  <label key={c.id}>
                    <input
                      type="checkbox"
                      checked={selected.includes(i)}
                      onChange={() =>
                        setSelected(
                          selected.includes(i) ? selected.filter((n) => n !== i) : [...selected, i],
                        )
                      }
                    />
                    <span>
                      Ô {i + 1} · {c.status === 'error' ? 'Có lỗi · ' : ''}
                      {c.source.slice(0, 65) || 'Ô trống'}
                    </span>
                  </label>
                ))}
              </div>
              <label>
                <input type="checkbox" checked={outputs} onChange={(e) => setOutputs(e.target.checked)} />
                Kèm kết quả và lỗi gần nhất
              </label>
              <div className="agent-buttons">
                <button disabled={!selected.length} onClick={sendCells}>
                  Đính kèm {selected.length} ô
                </button>
                {notebook.read()?.kind === 'code' && (
                  <button
                    disabled={notebook.busy}
                    onClick={() => {
                      const cell = notebook.read();
                      if (cell) {
                        notebook.run(cell.id);
                        exit();
                      }
                    }}
                  >
                    Chạy ô {notebook.number}
                  </button>
                )}
              </div>
            </article>
          )}
          {onLab && (
            <article>
              <h3>Sơ đồ đang thực hành</h3>
              <p>
                Đọc tên thiết bị và kết nối mô phỏng, không lấy nội dung console. Chọn thiết bị để đưa vào
                giữa màn hình.
              </p>
              <div className="agent-buttons">
                <button disabled={!network} onClick={() => network?.('diagram')}>
                  Đọc sơ đồ
                </button>
                {diagram && (
                  <button
                    onClick={() => {
                      attach(new File([JSON.stringify(diagram)], 'so-do.json', { type: 'text/plain' }));
                      close();
                    }}
                  >
                    Đính kèm sơ đồ
                  </button>
                )}
              </div>
              {diagram && (
                <>
                  <div className="agent-buttons">
                    {diagram.devices.map((d) => (
                      <button
                        key={d.id}
                        onClick={() => {
                          network?.('highlight', d.id);
                          exit();
                        }}
                      >
                        {d.name}
                      </button>
                    ))}
                  </div>
                  <p>{diagram.links.join('\n') || 'Chưa có dây nối.'}</p>
                </>
              )}
            </article>
          )}
          <article>
            <h3>Đi tới</h3>
            <div className="agent-buttons">
              {[
                ['/courses', 'Khóa học'],
                ['/practice', 'Luyện tập'],
                ['/exam-schedule', 'Lịch thi'],
                ['/ai-lab', 'Colab'],
                ['/network-lab', 'Quản trị mạng'],
              ].map(([to, title]) => (
                <Link key={to} to={to} onClick={exit}>
                  {title}
                </Link>
              ))}
            </div>
          </article>
          <article>
            <h3>
              <Settings2 />
              Trợ lý
            </h3>
            <label>
              <input type="checkbox" checked={prefs.nudge} onChange={() => save({ nudge: !prefs.nudge })} />
              Chủ động gợi ý khi gặp khó
            </label>
            <p>
              Nhấn micro để nhập câu hỏi. Trình duyệt có thể dùng dịch vụ nhận giọng nói trực tuyến. Bạn xem
              lại trước khi gửi.
            </p>
          </article>
        </>
      )}
      {tab === 'memory' && (
        <article>
          <h3>
            <Pin />
            Điều Claude nên nhớ
          </h3>
          <p>
            Lưu riêng cho tài khoản này trên trình duyệt. Khi bật, ghi chú được gửi kèm câu hỏi. Không ghi
            mật khẩu hoặc thông tin nhạy cảm.
          </p>
          <textarea
            rows={6}
            maxLength={1000}
            aria-label="Ghi nhớ cá nhân"
            placeholder="Mình mới học Python, cần ví dụ ngắn và giải thích từng bước…"
            value={prefs.note}
            onChange={(e) => save({ note: e.target.value })}
          />
          <label>
            Cách trả lời{' '}
            <select value={prefs.style} onChange={(e) => save({ style: e.target.value })}>
              {['Tự nhiên', 'Thật ngắn gọn', 'Từng bước', 'Hỏi gợi mở'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={prefs.useNote}
              onChange={() => save({ useNote: !prefs.useNote })}
            />
            Dùng ghi nhớ khi trò chuyện
          </label>
          <div className="agent-buttons">
            <button onClick={() => save({ note: '', style: defaults.style })}>
              <Trash2 />
              Xóa ghi nhớ
            </button>
          </div>
        </article>
      )}
      {tab === 'library' && (
        <article>
          <h3>
            <BookOpen />
            Tra cứu có nguồn
          </h3>
          <label>
            <input
              type="checkbox"
              checked={prefs.retrieve}
              onChange={() => save({ retrieve: !prefs.retrieve })}
            />
            Tra bài giảng được phép xem
          </label>
          <label>
            <input
              type="checkbox"
              checked={prefs.library}
              onChange={() => save({ library: !prefs.library })}
            />
            Tra cả thư viện cá nhân
          </label>
          <p>
            Tệp lưu trên trình duyệt này. Khi bật, tối đa 3 đoạn liên quan được gửi cho AI. Tệp trùng tên sẽ
            thay thế bản cũ.
          </p>
          <div className="agent-buttons">
            <label className="agent-upload">
              <FilePlus2 />
              {working ? 'Đang đọc…' : 'Thêm tài liệu'}
              <input
                type="file"
                aria-label="Thêm tài liệu"
                accept=".pdf,.docx,.txt,.md,.csv"
                className="sr-only"
                disabled={working}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void update(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim()) search(query.trim());
            }}
          >
            <input
              type="search"
              maxLength={500}
              aria-label="Từ khóa tài liệu"
              placeholder="Từ khóa tài liệu"
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white p-2"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              type="submit"
              disabled={!query.trim()}
              className="rounded-lg bg-blue-600 px-3 text-white disabled:opacity-50"
            >
              Tìm nguồn
            </button>
          </form>
          <p>Chỉ tìm trong tài liệu. Để Claude giải thích, hãy gửi câu hỏi trong khung chat.</p>
          {docs.map((d) => (
            <div key={d.name} className="agent-doc">
              <span>
                {d.name} · {d.parts.length} đoạn
              </span>
              <button
                aria-label={'Xóa ' + d.name}
                disabled={working}
                onClick={() => void update(undefined, d)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </article>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

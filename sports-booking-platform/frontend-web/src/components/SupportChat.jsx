import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarSearch, LoaderCircle, MessageCircle, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { api, interpretQuestion, isDemo } from '../api/client';
import { answerQuestion } from '../api/support';
import './SupportChat.css';

const prompts = ['Tìm sân cầu lông ngày mai', 'Đặt sân thế nào?', 'Hủy có được hoàn cọc?', 'Tìm đồng đội', 'Đăng ký chủ sân'];

export default function SupportChat({ simulation, role, onRegisterOwner }) {
  const dialog = useRef(null);
  const log = useRef(null);
  const input = useRef(null);
  const pending = useRef(null);
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (open) {
      dialog.current.showModal();
      input.current.focus({ preventScroll: true });
    } else dialog.current.close();
  }, [open]);
  useEffect(() => {
    if (open) log.current.scrollTop = log.current.scrollHeight;
  }, [open, turns]);

  function clear() {
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setTurns([]);
    setDraft('');
    input.current.focus();
  }

  async function ask(value) {
    const question = value.trim();
    if (!question || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const history = turns.slice(-19);
    setTurns([...history, { question }]);
    setDraft('');
    setBusy(true);
    input.current.focus();
    try {
      const answer = await answerQuestion(question, history.at(-1)?.answer, {
        interpret: isDemo ? null : interpretQuestion,
        facilities: api.facilities, demo: isDemo, simulation, role,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
      });
      if (!controller.signal.aborted) setTurns([...history, { question, answer }]);
    } catch {
      if (!controller.signal.aborted) setTurns([...history, { question, answer: { text: 'Chưa nhận được kết quả. Bạn thử hỏi lại nhé.' } }]);
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className="support-launch" aria-label="Hỏi trợ lý Sân Nhà" aria-haspopup="dialog"
        aria-expanded={open} onClick={() => setOpen(true)}>
        <MessageCircle size={21} /><span>Hỏi Sân Nhà</span>
      </button>
      <dialog ref={dialog} className="support-chat" aria-labelledby="support-title"
        onCancel={close} onClick={event => { if (event.target === dialog.current) close(); }}>
        <div className="support-panel">
          <header>
            <span className="support-mark"><Sparkles size={21} /></span>
            <div>
              <h2 id="support-title">Trợ lý Sân Nhà</h2>
              <small>{isDemo ? 'Bản trải nghiệm · Dữ liệu mẫu' : 'Hỗ trợ người chơi và chủ sân'}</small>
            </div>
            <button type="button" aria-label="Xóa cuộc trò chuyện" title="Xóa cuộc trò chuyện" onClick={clear}><RotateCcw size={17} /></button>
            <button type="button" aria-label="Đóng trò chuyện" onClick={close}><X size={21} /></button>
          </header>
          <div className="support-log" ref={log} role="log" aria-label="Cuộc trò chuyện" aria-live="polite">
            <div className="support-reply">
              Chào bạn! Mình có thể tìm giờ trống, hướng dẫn đặt sân hoặc giúp bạn đăng ký làm chủ sân.
            </div>
            {!turns.length && (
              <div className="support-prompts">
                {prompts.map(prompt => <button key={prompt} type="button" onClick={() => ask(prompt)}>{prompt}<ArrowUpRight size={15} /></button>)}
              </div>
            )}
            {turns.map(({ question, answer }, index) => (
              <div key={index} className="support-turn">
                <p className="support-question">{question}</p>
                {answer ? (
                  <div className="support-reply">
                    {answer.text}
                    {answer.matches?.map(match => (
                      <Link key={match.to} className="support-match" to={match.to} onClick={close}>
                        <CalendarSearch size={18} />
                        <span><strong>{match.name}</strong><small>{match.detail}</small></span>
                        <ArrowUpRight size={16} />
                      </Link>
                    ))}
                    {answer.action?.type === 'registerOwner' && (
                      <button type="button" className="support-owner" onClick={() => { close(); onRegisterOwner(); }}>
                        {answer.action.label} <ArrowUpRight size={16} />
                      </button>
                    )}
                    {answer.action?.to && <Link className="support-link" to={answer.action.to} onClick={close}>{answer.action.label} <ArrowUpRight size={15} /></Link>}
                    {answer.mode && <small className="support-source">{answer.mode === 'ai' ? 'AI hỗ trợ hiểu câu hỏi' : 'Tra cứu tự động'}</small>}
                  </div>
                ) : <div className="support-reply"><LoaderCircle className="spin" size={16} /> Đang tra cứu…</div>}
              </div>
            ))}
          </div>
          <form onSubmit={e => { e.preventDefault(); ask(draft); }}>
            <div>
              <input ref={input} aria-label="Câu hỏi cho trợ lý" maxLength={500} autoComplete="off"
                value={draft} placeholder="Ví dụ, pickleball tối mai…" onChange={e => setDraft(e.target.value)} />
              <button type="submit" disabled={busy || !draft.trim()} aria-label="Gửi câu hỏi"><Send size={18} /></button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
}

import { useEffect, useState } from 'react';
import { request } from '../api/client';
import { useApp } from '../context';
import { Modal } from './ui';

export default function Recovery({back, onClose}) {
  const {notify} = useApp();
  const [email,setEmail] = useState('');
  const [sent,setSent] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [seconds,setSeconds] = useState(0);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds(s => s-1),1000);
    return () => clearTimeout(timer);
  },[seconds]);

  async function send() {
    setBusy(true);
    setError('');
    try {
      await request('/auth/forgot-password',{method:'POST',body:JSON.stringify({email:email.trim()})});
      setSeconds(60);
      setSent(true);
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function submit(event) {
    event.preventDefault();
    if (!sent) return send();
    const {code,password,repeat} = Object.fromEntries(new FormData(event.currentTarget));
    if (password !== repeat) return setError('Hai mật khẩu chưa khớp.');
    setBusy(true);
    setError('');
    try {
      await request('/auth/reset-password',{method:'POST',body:JSON.stringify({email:email.trim(),code,password})});
      back();
      notify('Đã cập nhật mật khẩu. Hãy đăng nhập lại.');
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <Modal title="Khôi phục mật khẩu" onClose={onClose}>
    <form className="form-stack" onSubmit={submit}>
      <label>Email đã đăng ký<input type="email" required autoComplete="email" maxLength={254} value={email}
        readOnly={sent || busy} onChange={e => setEmail(e.target.value)}/></label>
      {sent && <>
        <p className="notice">Nếu email thuộc tài khoản đang hoạt động, bạn sẽ nhận mã gồm 6 chữ số. Mã dùng một lần trong 5 phút, tối đa 5 lần thử.</p>
        <label>Mã OTP<input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="one-time-code" name="code"/></label>
        <label>Mật khẩu mới<input type="password" name="password" required minLength={8} maxLength={72} autoComplete="new-password"/></label>
        <label>Nhập lại mật khẩu<input type="password" name="repeat" required autoComplete="new-password"/></label>
        <div className="inline-actions">
          <button type="button" disabled={busy || seconds>0} className="text-button" onClick={send}>
            Gửi lại mã {seconds>0 && '('+seconds+'s)'}</button>
          <button type="button" disabled={busy} className="text-button" onClick={() => {setSent(false);setError('');}}>Đổi email</button>
        </div>
      </>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="button primary" disabled={busy}>{sent ? 'Lưu mật khẩu mới' : 'Gửi mã xác thực'}</button>
      <button type="button" className="text-button" onClick={back}>Quay lại đăng nhập</button>
    </form>
  </Modal>;
}

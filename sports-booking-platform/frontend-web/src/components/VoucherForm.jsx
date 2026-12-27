import { useState } from 'react';
import { request } from '../api/client';
import { today } from '../api/domain';
import { useApp } from '../context';
import { Modal } from './ui';

export default function VoucherForm({facilityId, onClose}) {
  const {notify, refresh} = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const platform = !facilityId;
  async function submit(event) {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      await request('/vouchers', {
        method:'POST',
        body: JSON.stringify({...v, facilityId:facilityId || null, issuerType: platform ? 'PLATFORM' : 'FACILITY',
          discountPercent:Number(v.discountPercent), maxDiscountAmount:Number(v.maxDiscountAmount), usageLimit:Number(v.usageLimit)})
      });
      notify('Đã phát hành mã ưu đãi.');
      refresh();
      onClose();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <Modal title={platform ? 'Phát hành mã toàn sàn' : 'Phát hành mã ưu đãi cụm sân'} onClose={onClose}>
    <form className="form-stack" onSubmit={submit}>
      <label>
        Mã ưu đãi
        <input name="code" maxLength={30} required placeholder="Ví dụ: CLBSANG15" />
      </label>
      <div className="form-row">
        <label>
          Mức giảm (%)
          <input name="discountPercent" type="number" min="1" max={platform ? 10 : 100} defaultValue="10" required />
        </label>
        <label>
          Giảm tối đa (đ)
          <input name="maxDiscountAmount" type="number" min="1000" step="1000" defaultValue="20000" required />
        </label>
      </div>
      <label>
        Thời hạn áp dụng
        <input name="validTo" type="datetime-local" min={`${today()}T00:00`} required />
      </label>
      <label>
        Giới hạn lượt dùng
        <input name="usageLimit" type="number" min="1" required defaultValue="100" />
      </label>

      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button primary" disabled={busy}>Phát hành mã</button>
    </form>
  </Modal>;
}

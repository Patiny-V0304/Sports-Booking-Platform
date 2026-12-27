import { useState } from 'react';
import { Check, Download, ExternalLink, MapPin, Maximize2, Navigation, Sun, MoonStar } from 'lucide-react';
import { money, SPORTS } from '../api/domain';
import { dayType, hours, layout, mapLinks } from '../api/venues';
import { isAndroid } from '../api/client';
import { Modal } from './ui';
import './VenueDetails.css';

export function VenueMap({ facility, venue }) {
  const links = mapLinks(facility);
  return (
    <div className="venue-location">
      {!isAndroid && <div className="map-panel">
        <iframe title={`Google Maps · ${facility.name}`} loading="lazy"
          referrerPolicy="no-referrer-when-downgrade" allowFullScreen src={links.embed} />
      </div>}
      <div className="venue-address">
        <MapPin size={19} />
        <div>
          <strong>{facility.name}</strong>
          <p>{facility.address}</p>
          {venue && <small>{venue.note}. Ghim ở khuôn viên, vị trí sân con chỉ là minh họa.</small>}
        </div>
      </div>
      <div className="venue-links">
        <a className="button primary compact" href={links.directions} target="_blank" rel="noopener noreferrer">
          <Navigation size={15} /> Chỉ đường
        </a>
        <a className="button secondary compact" href={links.search} target="_blank" rel="noopener noreferrer">
          Google Maps <ExternalLink size={14} />
        </a>
      </div>
      {venue && <div className="venue-sources">
        <a href={venue.source} target="_blank" rel="noopener noreferrer">
          {venue.source === venue.geo ? 'Nguồn địa chỉ và tọa độ' : 'Nguồn địa chỉ'}
        </a>
        {venue.source !== venue.geo && <> · <a href={venue.geo} target="_blank" rel="noopener noreferrer">Nguồn tọa độ</a></>}
      </div>}
    </div>
  );
}

export function VenuePlan({ venue, slots, activeCourt, onPick }) {
  const [zoom, setZoom] = useState(false);
  const { width, height, boxes } = layout(venue);
  const src = `/images/plans/${venue.slug}.svg`;
  const alt = `Sơ đồ minh họa ${venue.name} với ${boxes.length} vị trí, lối vào bên phải`;
  const free = slots.filter(s => s.courtName === activeCourt && s.status === 'AVAILABLE').length;
  return (
    <div className="venue-plan">
      <div className="plan-sheet" role="group" aria-label="Chọn vị trí trên sơ đồ">
        <img src={src} alt={alt} width={width} height={height} />
        {boxes.map(({ name, x, y, w, h }) => {
          const listed = slots.some(s => s.courtName === name);
          const active = activeCourt === name;
          return <button key={name} type="button" aria-pressed={active}
            aria-label={`Chọn ${name} trên sơ đồ`} disabled={!listed}
            style={{ left: x / width * 100 + '%', top: y / height * 100 + '%', width: w / width * 100 + '%', height: h / height * 100 + '%' }}
            onClick={() => onPick(name)}>
            {active && <Check size={19} strokeWidth={3} />}
          </button>;
        })}
      </div>
      <div className="plan-tools">
        <strong aria-live="polite">{activeCourt ? `${activeCourt} · ${free} ca trống` : 'Chưa mở lịch'}</strong>
        <button type="button" onClick={() => setZoom(true)}><Maximize2 size={14} /> Phóng to</button>
        {!isAndroid && <a href={src} download><Download size={15} /> Tải ảnh</a>}
      </div>
      {zoom && <Modal wide title="Sơ đồ sân" onClose={() => setZoom(false)}>
        <div className="plan-zoom"><img src={src} alt={alt} /></div>
      </Modal>}
    </div>
  );
}

export function VenueRates({ venue, date }) {
  const selected = dayType(date);
  return (
    <div className="venue-rates">
      <strong>{SPORTS[venue.sports[0]]} · Giá minh họa cho 60 phút</strong>
      <table aria-label="Giá ngày thường và cuối tuần">
        <thead><tr>
          <th scope="col">Khung giờ</th>
          <th scope="col" className={selected === 'weekday' ? 'applies' : ''}>T2–T6</th>
          <th scope="col" className={selected === 'weekend' ? 'applies' : ''}>T7–CN</th>
        </tr></thead>
        <tbody>
          {venue.weekday.map((price, i) => <tr key={hours[i]}>
            <th scope="row">
              {hours[i] < 19 ? <Sun size={16} color="#b35b00" /> : <MoonStar size={16} color="#1947e5" />}
              {' '}{String(hours[i]).padStart(2, '0')}:00–{hours[i + 1]}:00
            </th>
            <td className={selected === 'weekday' ? 'applies' : ''}>{money(price)}</td>
            <td className={selected === 'weekend' ? 'applies' : ''}>{money(venue.weekend[i])}</td>
          </tr>)}
        </tbody>
      </table>
      <small>Cột tô màu áp dụng cho ngày bạn chọn. Giá chính xác của từng ca hiển thị khi chọn giờ.</small>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { CarFront, CalendarDays, Phone, Search, ArrowLeft, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react';
import { supabase } from './supabaseClient';

const money = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? `$${n.toLocaleString('en-US')}` : 'Qiimaha nala xiriir';
};
const first = (obj, keys, fallback='') => {
  for (const key of keys) if (obj?.[key] !== undefined && obj[key] !== null && obj[key] !== '') return obj[key];
  return fallback;
};
const carName = (car) => first(car, ['name','car_name','title','model','make'], 'Baabuur');
const carPrice = (car) => first(car, ['daily_price','price_per_day','daily_rate','price','rent_price'], '');
const carImage = (car) => first(car, ['image_url','photo_url','image','picture','cover_image'], '');
const carStatus = (car) => String(first(car, ['status','availability','condition'], 'available')).toLowerCase();

export default function App() {
  const [cars, setCars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({name:'', phone:'', pickup:'', returnDate:'', location:'Hargeysa', note:''});
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let alive = true;
    async function loadCars() {
      if (!supabase) { setError('Supabase env variables lama gelin.'); setLoading(false); return; }
      const { data, error: err } = await supabase.from('cars').select('*');
      if (!alive) return;
      if (err) setError('Baabuurta lama soo qaadi karin: ' + err.message);
      else setCars(data || []);
      setLoading(false);
    }
    loadCars();
    return () => { alive = false; };
  }, []);

  const visibleCars = useMemo(() => cars.filter(car => {
    const text = `${carName(car)} ${first(car,['brand','make'],'')} ${first(car,['model','type'],'')}`.toLowerCase();
    const status = carStatus(car);
    const available = ['available','active','ready','la heli karo'].includes(status);
    return available && text.includes(search.toLowerCase());
  }), [cars, search]);

  async function submitBooking(e) {
    e.preventDefault();
    if (!selected || !form.name.trim() || !form.phone.trim() || !form.pickup || !form.returnDate) {
      setError('Fadlan buuxi magaca, telefoonka iyo taariikhaha kirada.'); return;
    }
    if (form.returnDate < form.pickup) { setError('Taariikhda soo celintu kama horrayn karto qaadashada.'); return; }
    if (!supabase) { setError('Supabase lama xirin.'); return; }
    setSending(true); setError(''); setSuccess('');
    const { error: err } = await supabase.from('rental_requests').insert({
      car_id: selected.id,
      customer_name: form.name.trim(),
      customer_phone: form.phone.trim(),
      pickup_date: form.pickup,
      return_date: form.returnDate,
      pickup_location: form.location.trim(),
      note: form.note.trim() || null
    });
    setSending(false);
    if (err) setError('Dalabka lama dirin: ' + err.message);
    else { setSuccess('Dalabkaaga waa la helay! Maamulka Ducaysane ayaa kula soo xiriiri doona.'); setSelected(null); setForm({name:'',phone:'',pickup:'',returnDate:'',location:'Hargeysa',note:''}); }
  }

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand-mark"><CarFront size={25}/></div>
      <div><strong>Ducaysane</strong><span>RENTAL CAR</span></div>
      <a className="call" href="tel:+252"><Phone size={17}/></a>
    </header>
    <main>
      <section className="hero">
        <div className="hero-copy"><small>KIRADA BAABUURTA</small><h1>Safarkaaga<br/>si fudud u bilow.</h1><p>Dooro baabuur ku habboon safarkaaga.</p><a href="#cars" className="hero-button">Baabuurta eeg <ArrowLeft size={17}/></a></div>
        <div className="hero-car"><CarFront size={96}/></div>
      </section>
      {success && <div className="notice success"><CheckCircle2 size={19}/>{success}</div>}
      {error && <div className="notice error">{error}</div>}
      <section id="cars" className="section">
        <div className="section-heading"><div><small>DUCAYSANE FLEET</small><h2>Baabuurta la heli karo</h2></div><span className="count">{visibleCars.length}</span></div>
        <label className="search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Raadi baabuur..." /></label>
        {loading ? <div className="loading">Baabuurta waa la soo rarayaa...</div> : visibleCars.length === 0 ? <div className="empty">Baabuur lama helin. Fadlan mar dambe isku day.</div> :
        <div className="car-grid">{visibleCars.map(car => <article className="car-card" key={car.id}>
          <div className="car-photo">{carImage(car) ? <img src={carImage(car)} alt={carName(car)}/> : <CarFront size={70}/>}<span className="available">La heli karo</span></div>
          <div className="car-info"><h3>{carName(car)}</h3><p>{first(car,['description','details'],'Baabuur nadiif ah oo diyaar u ah safarkaaga.')}</p><div className="price">{money(carPrice(car))}<small> / maalintii</small></div><button onClick={()=>{setSelected(car);setError('');setSuccess('');}}>Dalbo baabuurka <ArrowLeft size={17}/></button></div>
        </article>)}</div>}
      </section>
      <section className="trust"><ShieldCheck/><div><strong>Dalab ammaan ah</strong><p>Maamulka ayaa xaqiijinaya dalabkaaga kadib markaad dirto.</p></div></section>
    </main>
    {selected && <div className="modal-backdrop" onClick={()=>setSelected(null)}><div className="booking-modal" onClick={e=>e.stopPropagation()}>
      <button className="close" onClick={()=>setSelected(null)}>×</button><small>DALAB KIRADA</small><h2>{carName(selected)}</h2><div className="modal-price">{money(carPrice(selected))}<span> / maalintii</span></div>
      <form onSubmit={submitBooking}>
        <label>Magacaaga<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Magaca oo buuxa"/></label>
        <label>Telefoonka<input required type="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="+252 6X XXX XXXX"/></label>
        <div className="date-row"><label>Taariikhda qaadashada<input required type="date" min={new Date().toISOString().slice(0,10)} value={form.pickup} onChange={e=>setForm({...form,pickup:e.target.value})}/></label><label>Soo celinta<input required type="date" min={form.pickup || new Date().toISOString().slice(0,10)} value={form.returnDate} onChange={e=>setForm({...form,returnDate:e.target.value})}/></label></div>
        <label>Goobta baabuurka lagu keenayo<input value={form.location} onChange={e=>setForm({...form,location:e.target.value})} placeholder="Hargeysa"/></label>
        <label>Faahfaahin dheeraad ah<textarea value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="Wax kale oo aad rabto inaad sheegto..."/></label>
        <button className="submit" disabled={sending}>{sending ? 'Dalabka waa la dirayaa...' : 'Dir dalabka kirada'}</button>
      </form>
      <p className="privacy">Markaad dirto, maamulka Ducaysane ayaa kula soo xiriiraya si uu u xaqiijiyo kirada.</p>
    </div></div>}
    <nav className="bottom-nav"><a href="#cars"><CarFront/><span>Baabuurta</span></a><a href="#cars"><CalendarDays/><span>Dalbo</span></a><a href="https://wa.me/252" target="_blank" rel="noreferrer"><Phone/><span>Nala xiriir</span></a></nav>
    <footer>© {new Date().getFullYear()} Ducaysane Rental Car</footer>
  </div>;
}

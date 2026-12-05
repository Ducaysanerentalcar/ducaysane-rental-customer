
import React, { useEffect, useMemo, useState } from 'react';
import {
  CarFront, CalendarDays, Phone, Search, ArrowLeft,
  CheckCircle2, ShieldCheck, Clock, MapPin
} from 'lucide-react';
import { supabase } from './supabaseClient';

const TIME_ZONE = 'Africa/Mogadishu';

const money = value => {
  const n = Number(value);
  return Number.isFinite(n) ? `$${n.toLocaleString('en-US')}` : 'Qiimaha lama hayo';
};

const first = (obj, keys, fallback = '') => {
  for (const key of keys) {
    if (obj?.[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return obj[key];
    }
  }
  return fallback;
};

// Waqtiga hadda ee Hargeysa (UTC+3)
function hargeisaNowInput() {
  const now = new Date();
  const hargeisa = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  return hargeisa.toISOString().slice(0, 16);
}

// datetime-local waxaa loo fasirayaa UTC+3
function toHargeisaISO(value) {
  if (!value) return null;
  return new Date(`${value}:00+03:00`).toISOString();
}

function rentalCalculation(pickup, returnAt, dailyRate) {
  if (!pickup || !returnAt) return null;

  const start = new Date(toHargeisaISO(pickup)).getTime();
  const end = new Date(toHargeisaISO(returnAt)).getTime();
  const hours = (end - start) / (1000 * 60 * 60);

  if (!Number.isFinite(hours) || hours <= 0) return null;

  const days = Math.ceil(hours / 24);
  const rate = Number(dailyRate);

  return {
    hours,
    days,
    total: Number.isFinite(rate) ? days * rate : 0
  };
}

function carName(car) {
  const make = first(car, ['make', 'brand'], '');
  const model = first(car, ['model'], '');
  const plate = first(car, ['plate'], '');

  return [make, model, plate].filter(Boolean).join(' • ') || 'Baabuur';
}

function carPrice(car) {
  return first(car, ['daily_rate', 'daily_price', 'price_per_day', 'price'], 0);
}

function carStatus(car) {
  return String(first(car, ['status', 'availability'], 'available')).toLowerCase();
}

function carImage(car) {
  return first(car, ['image_url', 'photo_url', 'image', 'picture'], '');
}

export default function App() {
  const [cars, setCars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    pickup: '',
    returnAt: '',
    location: 'Hargeysa',
    note: ''
  });

  const [termsAccepted, setTermsAccepted] = useState(false);
  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState(null);
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let alive = true;

    async function loadCars() {
      if (!supabase) {
        setError('Supabase env variables lama gelin.');
        setLoading(false);
        return;
      }

      const { data, error: err } = await supabase
        .from('cars')
        .select('*')
        .order('created_at', { ascending: false });

      if (!alive) return;

      if (err) {
        setError('Baabuurta lama soo qaadi karin: ' + err.message);
      } else {
        setCars(data || []);
      }

      setLoading(false);
    }

    loadCars();

    return () => {
      alive = false;
    };
  }, []);

  const visibleCars = useMemo(() => {
    return cars.filter(car => {
      const status = carStatus(car);
      const available = ['available', 'active', 'ready', 'la heli karo'].includes(status);
      const text = `${carName(car)} ${car.description || ''}`.toLowerCase();

      return available && text.includes(search.toLowerCase());
    });
  }, [cars, search]);

  const calculation = rentalCalculation(
    form.pickup,
    form.returnAt,
    selected ? carPrice(selected) : 0
  );

  function updateForm(field, value) {
    setForm(previous => ({ ...previous, [field]: value }));
    setAvailability(null);
    setError('');
  }

  function openBooking(car) {
    setSelected(car);
    setError('');
    setSuccess('');
    setAvailability(null);
    setTermsAccepted(false);

    const now = hargeisaNowInput();

    setForm({
      name: '',
      phone: '',
      pickup: now,
      returnAt: '',
      location: 'Hargeysa',
      note: ''
    });
  }

  function closeBooking() {
    setSelected(null);
    setAvailability(null);
    setError('');
  }

  async function checkAvailability(e) {
    e.preventDefault();
    setError('');
    setAvailability(null);

    if (!selected) return;

    if (!form.name.trim() || !form.phone.trim() || !form.pickup || !form.returnAt) {
      setError('Fadlan buuxi magaca, telefoonka iyo waqtiga kirada.');
      return;
    }

    const phone = form.phone.replace(/[\s-]/g, '');

    if (!/^(\+252)?63\d{7}$/.test(phone)) {
      setError('Telefoonka geli 9 lambar oo ka bilaabma 63, ama +252 ku dar.');
      return;
    }

    const start = new Date(toHargeisaISO(form.pickup));
    const end = new Date(toHargeisaISO(form.returnAt));

    if (start <= new Date()) {
      setError('Waqtiga qaadashadu waa inuu ka dambeeyaa waqtiga hadda.');
      return;
    }

    if (end <= start) {
      setError('Waqtiga soo celintu waa inuu ka dambeeyaa waqtiga qaadashada.');
      return;
    }

    if (!calculation || calculation.hours <= 0) {
      setError('Waqtiga kirada sax ma aha.');
      return;
    }

    if (!supabase) {
      setError('Supabase lama xirin.');
      return;
    }

    setChecking(true);

    const { data, error: rpcError } = await supabase.rpc(
      'check_car_availability',
      {
        p_car_id: selected.id,
        p_pickup_at: toHargeisaISO(form.pickup),
        p_return_at: toHargeisaISO(form.returnAt)
      }
    );

    setChecking(false);

    if (rpcError) {
      setError('Hubinta baabuurka way fashilantay: ' + rpcError.message);
      return;
    }

    const result = Array.isArray(data) ? data[0] : data;

    if (!result?.available) {
      setAvailability({
        available: false,
        reason: result?.reason || 'Baabuurka muddadan lama heli karo.'
      });
      return;
    }

    setAvailability({
      available: true,
      reason: result.reason || 'Baabuurka waa la heli karaa.'
    });
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-mark"><CarFront size={25} /></div>
        <div>
          <strong>Ducaysane</strong>
          <span>RENTAL CAR</span>
        </div>
        <a className="call" href="tel:+252">
          <Phone size={17} />
        </a>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <small>KIRADA BAABUURTA</small>
            <h1>Safarkaaga<br />si fudud u bilow.</h1>
            <p>Dooro baabuur ku habboon safarkaaga.</p>
            <a href="#cars" className="hero-button">
              Baabuurta eeg <ArrowLeft size={17} />
            </a>
          </div>
          <div className="hero-car"><CarFront size={96} /></div>
        </section>

        {success && (
          <div className="notice success">
            <CheckCircle2 size={19} />{success}
          </div>
        )}

        {error && <div className="notice error">{error}</div>}

        <section id="cars" className="section">
          <div className="section-heading">
            <div>
              <small>DUCAYSANE FLEET</small>
              <h2>Baabuurta la heli karo</h2>
            </div>
            <span className="count">{visibleCars.length}</span>
          </div>

          <label className="search">
            <Search size={18} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Raadi taarikada baabuurka..."
            />
          </label>

          {loading ? (
            <div className="loading">Baabuurta waa la soo rarayaa...</div>
          ) : visibleCars.length === 0 ? (
            <div className="empty">
              Baabuur lama helin. Fadlan mar dambe isku day.
            </div>
          ) : (
            <div className="car-grid">
              {visibleCars.map(car => (
                <article className="car-card" key={car.id}>
                  <div className="car-photo">
                    {carImage(car) ? (
                      <img src={carImage(car)} alt={carName(car)} />
                    ) : (
                      <CarFront size={70} />
                    )}
                    <span className="available">La heli karo</span>
                  </div>

                  <div className="car-info">
                    <h3>{carName(car)}</h3>
                    <p>
                      {first(
                        car,
                        ['description', 'details'],
                        'Baabuur diyaar u ah safarkaaga.'
                      )}
                    </p>

                    <div className="price">
                      {money(carPrice(car))}
                      <small> / maalintii</small>
                    </div>

                    <button onClick={() => openBooking(car)}>
                      Dalbo baabuurka <ArrowLeft size={17} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="trust">
          <ShieldCheck />
          <div>
            <strong>Dalab ammaan ah</strong>
            <p>Helitaanka baabuurka waa la hubinayaa ka hor lacag-bixinta.</p>
          </div>
        </section>
      </main>

      {selected && (
        <div className="modal-backdrop" onClick={closeBooking}>
          <div className="booking-modal" onClick={e => e.stopPropagation()}>
            <button className="close" onClick={closeBooking}>×</button>

            <small>DALAB KIRADA</small>
            <h2>{carName(selected)}</h2>

            <div className="modal-price">
              {money(carPrice(selected))}
              <span> / maalintii</span>
            </div>

            <form onSubmit={checkAvailability}>
              <label>
                Magacaaga
                <input
                  required
                  value={form.name}
                  onChange={e => updateForm('name', e.target.value)}
                  placeholder="Magaca oo buuxa"
                />
              </label>

              <label>
                Telefoonka
                <input
                  required
                  type="tel"
                  value={form.phone}
                  onChange={e => updateForm('phone', e.target.value)}
                  placeholder="634266292 ama +252634266292"
                />
              </label>

              <label>
                <Clock size={15} /> Waqtiga qaadashada (Hargeysa)
                <input
                  required
                  type="datetime-local"
                  min={hargeisaNowInput()}
                  value={form.pickup}
                  onChange={e => updateForm('pickup', e.target.value)}
                />
              </label>

              <label>
                <CalendarDays size={15} /> Waqtiga soo celinta (Hargeysa)
                <input
                  required
                  type="datetime-local"
                  min={form.pickup || hargeisaNowInput()}
                  value={form.returnAt}
                  onChange={e => updateForm('returnAt', e.target.value)}
                />
              </label>

              <label>
                <MapPin size={15} /> Goobta baabuurka lagu keenayo
                <input
                  value={form.location}
                  onChange={e => updateForm('location', e.target.value)}
                  placeholder="Hargeysa"
                />
              </label>

              <label>
                Faahfaahin dheeraad ah
                <textarea
                  value={form.note}
                  onChange={e => updateForm('note', e.target.value)}
                  placeholder="Wax kale oo aad rabto inaad sheegto..."
                />
              </label>

              {calculation && (
                <div className="rental-summary">
                  <h3>Faahfaahinta kirada</h3>
                  <p>Muddada dhabta ah: <strong>{calculation.hours.toFixed(2)} saac</strong></p>
                  <p>Maalmaha lacagta: <strong>{calculation.days} maalmood</strong></p>
                  <p>Qiimaha maalintii: <strong>{money(carPrice(selected))}</strong></p>
                  <p className="total-price">
                    Wadarta: <strong>{money(calculation.total)}</strong>
                  </p>
                  <small>24 saac kasta waa hal maalin. Saacad dheeraad ahi waxay noqonaysaa maalin kale.</small>
                </div>
              )}

              <div className="rental-terms">
                <strong>Shuruudaha kirada</strong>
                <ul>
                  <li>Lacagta kirada oo dhan waa in la bixiyo ka hor gudbinta dalabka.</li>
                  <li>24 saac kasta waxaa loo xisaabinayaa hal maalin.</li>
                  <li>Baabuurka waa in lagu soo celiyaa waqtiga lagu heshiiyey.</li>
                  <li>Macmiilku waa inuu ilaaliyaa baabuurka.</li>
                  <li>Dalabka waxaa ansixinaya maamulka Ducaysane.</li>
                </ul>

                <label className="terms-check">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={e => {
                      setTermsAccepted(e.target.checked);
                      setAvailability(null);
                    }}
                  />
                  Waan akhriyey, waana aqbalay shuruudaha kirada.
                </label>
              </div>

              <button className="submit" type="submit" disabled={checking}>
                {checking ? 'Baabuurka waa la hubinayaa...' : 'Hubi helitaanka baabuurka'}
              </button>

              {availability && (
                <div className={availability.available ? 'notice success' : 'notice error'}>
                  {availability.available
                    ? <CheckCircle2 size={18} />
                    : <ShieldCheck size={18} />}
                  {availability.reason}
                </div>
              )}

              {availability?.available && (
                <div className="payment-pending">
                  <strong>Hubinta waa guulaysatay.</strong>
                  <p>
                    Wadarta kiradaadu waa {money(calculation?.total)}.
                    Si aad u dirto dalabka, waxaa loo baahan yahay in
                    Zaad ama E-Dahab Merchant Payment lagu xiro.
                  </p>
                  <button type="button" disabled={!termsAccepted}>
                    Lacag-bixinta weli lama xirin
                  </button>
                  <small>
                    Lacag lagama jarayo, dalabna lama dirayo ilaa nidaamka
                    lacag-bixinta rasmiga ah la isku xiro.
                  </small>
                </div>
              )}
            </form>

            <p className="privacy">
              Waqtiga kirada waxaa lagu xisaabinayaa waqtiga Hargeysa (UTC+3).
            </p>
          </div>
        </div>
      )}

      <nav className="bottom-nav">
        <a href="#cars"><CarFront /><span>Baabuurta</span></a>
        <a href="#cars"><CalendarDays /><span>Dalbo</span></a>
        <a href="https://wa.me/252" target="_blank" rel="noreferrer">
          <Phone /><span>Nala xiriir</span>
        </a>
      </nav>

      <footer>© {new Date().getFullYear()} Ducaysane Rental Car</footer>
    </div>
  );
}

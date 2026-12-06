
import React, { useEffect, useMemo, useState } from 'react';
import {
  CarFront, CalendarDays, Phone, Search, ArrowLeft,
  CheckCircle2, ShieldCheck, Clock, MapPin, XCircle
} from 'lucide-react';
import { supabase } from './supabaseClient';

const OFFICE_PHONE = '634445057';

const money = value => {
  const n = Number(value);
  return Number.isFinite(n)
    ? `$${n.toLocaleString('en-US')}`
    : 'Qiimaha lama hayo';
};

const first = (obj, keys, fallback = '') => {
  for (const key of keys) {
    if (
      obj?.[key] !== undefined &&
      obj[key] !== null &&
      obj[key] !== ''
    ) return obj[key];
  }
  return fallback;
};

// Waqtiga Hargeysa UTC+3
function hargeisaNowInput(extraMinutes = 10) {
  const now = new Date();
  const hargeisa = new Date(
    now.getTime() + 3 * 60 * 60 * 1000 +
    extraMinutes * 60 * 1000
  );
  return hargeisa.toISOString().slice(0, 16);
}

function toHargeisaISO(value) {
  if (!value) return null;
  const date = new Date(`${value}:00+03:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function rentalCalculation(pickup, returnAt, dailyRate) {
  if (!pickup || !returnAt) return null;

  const start = new Date(toHargeisaISO(pickup)).getTime();
  const end = new Date(toHargeisaISO(returnAt)).getTime();
  const hours = (end - start) / 3600000;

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
  const plate = first(car, ['plate'], '');
  return plate
    ? `Toyota Mark II • ${plate}`
    : 'Toyota Mark II';
}

function carPrice(car) {
  return first(
    car,
    ['daily_rate', 'daily_price', 'price_per_day', 'price'],
    0
  );
}

function carStatus(car) {
  return String(
    first(car, ['status', 'availability'], 'available')
  ).toLowerCase().trim();
}

function carImage(car) {
  return first(
    car,
    ['image_url', 'photo_url', 'image', 'picture'],
    ''
  );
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

  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState(null);
  const [success, setSuccess] = useState('');

  // La socodka codsiyada macmiilka
  const [trackName, setTrackName] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [trackingRequests, setTrackingRequests] = useState([]);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');

  // Baajinta codsiga
  const [cancellingId, setCancellingId] = useState(null);

  // Soo qaad baabuurta
  useEffect(() => {
    let alive = true;

    async function loadCars() {
      if (!supabase) {
        setError('Supabase lama xirin. Hubi settings-ka app-ka.');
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

      const available = [
        'available',
        'active',
        'ready',
        'la heli karo'
      ].includes(status);

      const text = `${carName(car)} ${car.description || ''}`
        .toLowerCase();

      return available && text.includes(search.toLowerCase());
    });
  }, [cars, search]);

  const calculation = rentalCalculation(
    form.pickup,
    form.returnAt,
    selected ? carPrice(selected) : 0
  );

  function updateForm(field, value) {
    setForm(previous => ({
      ...previous,
      [field]: value
    }));
    setAvailability(null);
    setError('');
  }

  function openBooking(car) {
    setSelected(car);
    setError('');
    setSuccess('');
    setAvailability(null);

    setForm({
      name: '',
      phone: '',
      pickup: hargeisaNowInput(10),
      returnAt: '',
      location: 'Hargeysa',
      note: ''
    });
  }

  function closeBooking() {
    if (checking) return;
    setSelected(null);
    setAvailability(null);
    setError('');
  }

  // Soo qaad codsiyada macmiilka
  async function loadMyRequests(name, phone) {
    if (!name?.trim() || !phone?.trim()) return;

    if (!supabase) {
      setTrackingError('Supabase lama xirin.');
      return;
    }

    setTrackingLoading(true);
    setTrackingError('');

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'get_customer_rental_requests',
        {
          p_customer_name: name.trim(),
          p_customer_phone: phone.trim()
        }
      );

      if (rpcError) throw rpcError;

      setTrackingRequests(data || []);

      if (!data || data.length === 0) {
        setTrackingError(
          'Weli wax codsi ah lagama helin xogtaada.'
        );
      }
    } catch (err) {
      setTrackingError(
        'Codsiyada lama soo qaadi karin: ' + err.message
      );
    } finally {
      setTrackingLoading(false);
    }
  }

  // Soo celi xogta macmiilka marka app-ka la furo
  useEffect(() => {
    const savedName = localStorage.getItem(
      'ducaysane_customer_name'
    );

    const savedPhone = localStorage.getItem(
      'ducaysane_customer_phone'
    );

    if (!savedName || !savedPhone) return;

    setTrackName(savedName);
    setTrackPhone(savedPhone);

    loadMyRequests(savedName, savedPhone);

    const timer = setInterval(() => {
      loadMyRequests(savedName, savedPhone);
    }, 15000);

    return () => clearInterval(timer);
  }, []);

  function requestStatus(status) {
    const currentStatus = String(status || '').toLowerCase();

    if (currentStatus === 'approved') {
      return {
        title: 'Codsigaaga waa la aqbalay!',
        message:
          'Hambalyo! Maamulka Ducaysane Rental Car ayaa aqbalay codsigaaga. Fadlan kala xiriir xafiiska si aad u xaqiijiso faahfaahinta kirada.',
        color: '#15803d',
        background: '#dcfce7'
      };
    }

    if (currentStatus === 'rejected') {
      return {
        title: 'Codsigaaga waa la diiday',
        message:
          'Waan ka xunnahay. Maamulka Ducaysane Rental Car ma aqbalin codsigaaga.',
        color: '#b91c1c',
        background: '#fee2e2'
      };
    }

    if (currentStatus === 'cancelled') {
      return {
        title: 'Codsiga waa la baajiyey',
        message:
          'Adiga ayaa ka noqday codsigan. Codsigaagu hadda ma shaqaynayo.',
        color: '#64748b',
        background: '#f1f5f9'
      };
    }

    return {
      title: 'Codsigaagu weli wuu sugayaa',
      message:
        'Codsigaaga waa la helay. Weli wuxuu sugayaa go’aanka maamulka.',
      color: '#a16207',
      background: '#fef3c7'
    };
  }

  // Macmiilka oo baajinaya codsi pending ah
  async function cancelRequest(request) {
    if (cancellingId || !request?.id) return;

    const status = String(request.status || '').toLowerCase();

    if (status !== 'pending') {
      alert('Codsigan lama baajin karo. Waxa la baajin karaa oo keliya codsiyada sugaya.');
      return;
    }

    const confirmed = window.confirm(
      'Ma hubtaa inaad ka noqonayso codsigan? Ficilkan lama soo celin karo.'
    );

    if (!confirmed) return;

    setCancellingId(request.id);
    setTrackingError('');

    try {
      // Update-ku wuxuu aqbalayaa oo keliya codsi weli pending ah.
      const { data, error: cancelError } = await supabase
        .from('rental_requests')
        .update({ status: 'cancelled' })
        .eq('id', request.id)
        .eq('status', 'pending')
        .select('id, status')
        .maybeSingle();

      if (cancelError) throw cancelError;

      if (!data) {
        throw new Error(
          'Codsigan hadda ma aha pending. Waxaa laga yaabaa in maamulka hore u aqbalay ama u beddelay xaaladdiisa. Dib u hubi codsiyadaada.'
        );
      }

      // Cusboonaysii shaashadda isla markiiba
      setTrackingRequests(previous =>
        previous.map(item =>
          item.id === request.id
            ? { ...item, status: 'cancelled' }
            : item
        )
      );

      alert('Codsigaaga si guul leh ayaa loo baajiyey.');

      // Dib uga soo qaad xogta Supabase
      await loadMyRequests(trackName, trackPhone);

    } catch (err) {
      alert(
        'Baajinta codsiga way fashilantay: ' + err.message
      );

      await loadMyRequests(trackName, trackPhone);
    } finally {
      setCancellingId(null);
    }
  }

  // Hubi baabuurka + dir codsiga Admin-ka
  async function checkAvailability(e) {
    e.preventDefault();

    if (checking) return;

    setError('');
    setAvailability(null);

    if (!selected) return;

    if (
      !form.name.trim() ||
      !form.phone.trim() ||
      !form.pickup ||
      !form.returnAt
    ) {
      setError(
        'Fadlan buuxi magaca, telefoonka iyo waqtiga kirada.'
      );
      return;
    }

    const phone = form.phone.replace(/[\s-]/g, '');

    if (!/^(\+252)?63\d{7}$/.test(phone)) {
      setError(
        'Telefoonka geli 9 lambar oo ka bilaabma 63, ama +252 ku dar.'
      );
      return;
    }

    const pickupISO = toHargeisaISO(form.pickup);
    const returnISO = toHargeisaISO(form.returnAt);

    if (!pickupISO || !returnISO) {
      setError('Waqtiga aad gelisay sax ma aha.');
      return;
    }

    const start = new Date(pickupISO);
    const end = new Date(returnISO);

    if (start <= new Date()) {
      setError(
        'Waqtiga qaadashadu waa inuu ka dambeeyaa waqtiga hadda.'
      );
      return;
    }

    if (end <= start) {
      setError(
        'Waqtiga soo celintu waa inuu ka dambeeyaa waqtiga qaadashada.'
      );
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

    try {
      // 1. Hubi in baabuurku bannaan yahay
      const { data, error: rpcError } = await supabase.rpc(
        'check_car_availability',
        {
          p_car_id: selected.id,
          p_pickup_at: pickupISO,
          p_return_at: returnISO
        }
      );

      if (rpcError) {
        throw new Error(
          'Hubinta baabuurka way fashilantay: ' +
          rpcError.message
        );
      }

      const result = Array.isArray(data) ? data[0] : data;

      if (!result?.available) {
        setAvailability({
          available: false,
          reason:
            result?.reason ||
            'Baabuurka muddadan lama heli karo.'
        });
        return;
      }

      // 2. Diyaari codsiga macmiilka
      const customerName = form.name.trim();
      const customerPhone = phone.replace(/^\+252/, '');

      const requestData = {
        car_id: selected.id,
        customer_name: customerName,
        customer_phone: customerPhone,
        pickup_date: form.pickup.slice(0, 10),
        return_date: form.returnAt.slice(0, 10),
        pickup_at: pickupISO,
        return_at: returnISO,
        duration_hours: Math.ceil(calculation.hours),
        billable_days: calculation.days,
        daily_rate: Number(carPrice(selected)),
        total_amount: calculation.total,
        pickup_location: form.location.trim() || 'Hargeysa',
        note: form.note.trim(),
        status: 'pending',
        payment_status: 'unpaid'
      };

      // 3. U dir Supabase
      const { error: insertError } = await supabase
        .from('rental_requests')
        .insert(requestData);

      if (insertError) {
        throw new Error(
          'Dalabka lama dirin: ' + insertError.message
        );
      }

      // 4. Kaydi xogta macmiilka
      localStorage.setItem(
        'ducaysane_customer_name',
        customerName
      );

      localStorage.setItem(
        'ducaysane_customer_phone',
        customerPhone
      );

      setTrackName(customerName);
      setTrackPhone(customerPhone);
      setTrackingRequests([]);
      setTrackingError('');

      setSuccess(
        'Dalabkaaga si guul leh ayaa loo diray! Maamulka Ducaysane ayaa kula soo xiriiri doona.'
      );

      setSelected(null);

      setForm({
        name: '',
        phone: '',
        pickup: '',
        returnAt: '',
        location: 'Hargeysa',
        note: ''
      });

      await loadMyRequests(customerName, customerPhone);

      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });

    } catch (err) {
      setError(
        err.message ||
        'Cilad ayaa dhacday. Fadlan mar kale isku day.'
      );
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="app-shell">

      <header className="topbar">
        <div className="brand-mark">
          <CarFront size={25} />
        </div>

        <div>
          <strong>Ducaysane</strong>
          <span>RENTAL CAR</span>
        </div>

        <a className="call" href={`tel:${OFFICE_PHONE}`}>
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

          <div className="hero-car">
            <CarFront size={96} />
          </div>
        </section>

        {success && (
          <div className="notice success">
            <CheckCircle2 size={21} />
            <span>{success}</span>
          </div>
        )}

        {error && (
          <div className="notice error">{error}</div>
        )}

        {/* LA SOCO CODSIGAYGA */}

        <section
          id="my-requests"
          style={{
            margin: '24px 0',
            padding: 18,
            background: '#fff',
            border: '1px solid #e2e8f0',
            borderRadius: 14
          }}
        >
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            marginBottom: 15
          }}>
            <div>
              <h2 style={{
                margin: 0,
                color: '#142b42',
                fontSize: 20
              }}>
                Codsiyadayda
              </h2>

              <p style={{
                color: '#64748b',
                fontSize: 13,
                marginBottom: 0
              }}>
                Xaaladda codsiyadaada si toos ah ula soco.
              </p>
            </div>

            {trackName && trackPhone && (
              <button
                type="button"
                onClick={() =>
                  loadMyRequests(trackName, trackPhone)
                }
                disabled={trackingLoading}
                style={{
                  padding: '9px 12px',
                  border: 0,
                  borderRadius: 8,
                  background: '#142b42',
                  color: '#fff',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                {trackingLoading ? 'Sug...' : 'Dib u hubi'}
              </button>
            )}
          </div>

          {!trackName || !trackPhone ? (
            <div style={{
              padding: 16,
              borderRadius: 10,
              background: '#f1f5f9',
              color: '#475569',
              fontSize: 14,
              lineHeight: 1.7
            }}>
              <ShieldCheck size={23} color="#167b78" />

              <p style={{ marginBottom: 0 }}>
                Halkan waxaa si toos ah uga muuqan doona
                codsiyadaada marka aad baabuur dalbato.
                Uma baahnid inaad mar kale geliso magacaaga
                iyo telefoonkaaga.
              </p>
            </div>
          ) : (
            <>
              {trackingLoading && trackingRequests.length === 0 && (
                <p style={{
                  color: '#64748b',
                  fontSize: 14
                }}>
                  <Clock size={16} /> Codsiyadaada waa la soo qaadayaa...
                </p>
              )}

              {trackingError && (
                <p style={{
                  color: trackingRequests.length
                    ? '#64748b'
                    : '#b91c1c',
                  fontSize: 14,
                  lineHeight: 1.6
                }}>
                  {trackingError}
                </p>
              )}

              {trackingRequests.map(request => {
                const info = requestStatus(request.status);
                const car = cars.find(
                  c => c.id === request.car_id
                );

                const status = String(
                  request.status || ''
                ).toLowerCase();

                const approved = status === 'approved';
                const pending = status === 'pending';
                const cancelled = status === 'cancelled';
                const rejected = status === 'rejected';

                return (
                  <div
                    key={request.id}
                    style={{
                      marginTop: 16,
                      padding: 15,
                      borderRadius: 12,
                      background: info.background,
                      border: `1px solid ${info.color}`
                    }}
                  >
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      color: info.color,
                      fontWeight: 800,
                      fontSize: 17
                    }}>
                      {approved ? (
                        <CheckCircle2 size={21} />
                      ) : rejected || cancelled ? (
                        <ShieldCheck size={21} />
                      ) : (
                        <Clock size={21} />
                      )}

                      {info.title}
                    </div>

                    <p style={{
                      color: '#334155',
                      fontSize: 14,
                      lineHeight: 1.6
                    }}>
                      {info.message}
                    </p>

                    <div style={{
                      fontSize: 13,
                      color: '#334155',
                      lineHeight: 1.5
                    }}>
                      <p>
                        <strong>Baabuurka:</strong>{' '}
                        {car
                          ? carName(car)
                          : 'Toyota Mark II'}
                      </p>

                      <p>
                        <strong>Qaadashada:</strong>{' '}
                        {request.pickup_date || '—'}
                      </p>

                      <p>
                        <strong>Soo celinta:</strong>{' '}
                        {request.return_date || '—'}
                      </p>

                      <p>
                        <strong>Goobta:</strong>{' '}
                        {request.pickup_location || '—'}
                      </p>

                      {request.total_amount != null && (
                        <p>
                          <strong>Wadarta kirada:</strong>{' '}
                          {money(request.total_amount)}
                        </p>
                      )}

                      {request.payment_status && (
                        <p>
                          <strong>Lacag-bixinta:</strong>{' '}
                          {request.payment_status === 'paid'
                            ? 'Waa la bixiyey'
                            : 'Weli lama bixin'}
                        </p>
                      )}
                    </div>

                    {/* BAJINTA: PENDING KELIYA */}

                    {pending && (
                      <button
                        type="button"
                        disabled={cancellingId === request.id}
                        onClick={() => cancelRequest(request)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          width: '100%',
                          marginTop: 14,
                          padding: '13px 15px',
                          border: 'none',
                          borderRadius: 9,
                          background: cancellingId === request.id
                            ? '#94a3b8'
                            : '#b91c1c',
                          color: '#fff',
                          fontWeight: 800,
                          fontSize: 14,
                          cursor: cancellingId === request.id
                            ? 'not-allowed'
                            : 'pointer'
                        }}
                      >
                        <XCircle size={19} />
                        {cancellingId === request.id
                          ? 'Waa la baajinayaa...'
                          : 'Ka Noqo Codsiga'}
                      </button>
                    )}

                    {/* APPROVED: MA JIRO BADHAN BAJIN */}

                    {approved && (
                      <a
                        href={`tel:${OFFICE_PHONE}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          marginTop: 8,
                          padding: '12px 15px',
                          borderRadius: 9,
                          background: '#15803d',
                          color: '#fff',
                          textDecoration: 'none',
                          fontWeight: 800,
                          fontSize: 14
                        }}
                      >
                        <Phone size={18} />
                        Wac Xafiiska: 63-4445057
                      </a>
                    )}

                    {cancelled && (
                      <div style={{
                        marginTop: 10,
                        padding: 10,
                        background: '#fff',
                        borderRadius: 8,
                        color: '#64748b',
                        fontSize: 13,
                        fontWeight: 700
                      }}>
                        Codsigan waa la baajiyey. Dib loogama noqon karo.
                      </div>
                    )}

                    {!cancelled && (
                      <div style={{
                        marginTop: 10,
                        padding: 10,
                        borderRadius: 8,
                        background: '#ffffffa8',
                        color: info.color,
                        fontSize: 12,
                        fontWeight: 600
                      }}>
                        Xaaladdan si otomaatig ah ayaa loo
                        cusboonaysiinayaa.
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </section>

        {/* BAABUURTA */}

        <section id="cars" className="section">
          <div className="section-heading">
            <div>
              <small>DUCAYSANE FLEET</small>
              <h2>Baabuurta la heli karo</h2>
            </div>

            <span className="count">
              {visibleCars.length}
            </span>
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
            <div className="loading">
              Baabuurta waa la soo rarayaa...
            </div>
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
                      <img
                        src={carImage(car)}
                        alt={carName(car)}
                      />
                    ) : (
                      <CarFront size={70} />
                    )}

                    <span className="available">
                      La heli karo
                    </span>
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
            <p>
              Helitaanka baabuurka waa la hubinayaa ka hor
              inta codsiga la dirin.
            </p>
          </div>
        </section>

      </main>

      {/* BOOKING MODAL */}

      {selected && (
        <div
          className="modal-backdrop"
          onClick={closeBooking}
        >
          <div
            className="booking-modal"
            onClick={e => e.stopPropagation()}
          >
            <button
              className="close"
              type="button"
              onClick={closeBooking}
              disabled={checking}
            >
              ×
            </button>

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
                  onChange={e =>
                    updateForm('name', e.target.value)
                  }
                  placeholder="Magaca oo buuxa"
                />
              </label>

              <label>
                Telefoonka

                <input
                  required
                  type="tel"
                  value={form.phone}
                  onChange={e =>
                    updateForm('phone', e.target.value)
                  }
                  placeholder="634266292 ama +252634266292"
                />
              </label>

              <label>
                <Clock size={15} />
                Waqtiga qaadashada (Hargeysa)

                <input
                  required
                  type="datetime-local"
                  min={hargeisaNowInput(0)}
                  value={form.pickup}
                  onChange={e =>
                    updateForm('pickup', e.target.value)
                  }
                />
              </label>

              <label>
                <CalendarDays size={15} />
                Waqtiga soo celinta (Hargeysa)

                <input
                  required
                  type="datetime-local"
                  min={form.pickup || hargeisaNowInput(0)}
                  value={form.returnAt}
                  onChange={e =>
                    updateForm('returnAt', e.target.value)
                  }
                />
              </label>

              <label>
                <MapPin size={15} />
                Goobta baabuurka lagu keenayo

                <input
                  value={form.location}
                  onChange={e =>
                    updateForm('location', e.target.value)
                  }
                  placeholder="Hargeysa"
                />
              </label>

              <label>
                Faahfaahin dheeraad ah

                <textarea
                  value={form.note}
                  onChange={e =>
                    updateForm('note', e.target.value)
                  }
                  placeholder="Wax kale oo aad rabto inaad sheegto..."
                />
              </label>

              {calculation && (
                <div className="rental-summary">
                  <h3>Faahfaahinta kirada</h3>

                  <p>
                    Muddada dhabta ah:{' '}
                    <strong>
                      {calculation.hours.toFixed(2)} saac
                    </strong>
                  </p>

                  <p>
                    Maalmaha lacagta:{' '}
                    <strong>
                      {calculation.days} maalmood
                    </strong>
                  </p>

                  <p>
                    Qiimaha maalintii:{' '}
                    <strong>
                      {money(carPrice(selected))}
                    </strong>
                  </p>

                  <p className="total-price">
                    Wadarta:{' '}
                    <strong>
                      {money(calculation.total)}
                    </strong>
                  </p>

                  <small>
                    24 saac kasta waa hal maalin. Saacad
                    dheeraad ahi waxay noqonaysaa maalin kale.
                  </small>
                </div>
              )}

              <details className="rental-terms">
                <summary>Akhriso shuruudaha kirada (ikhtiyaari)</summary>

                <ul>
                  <li>
                    24 saac kasta waxaa loo xisaabinayaa hal maalin.
                  </li>
                  <li>
                    Baabuurka waa in lagu soo celiyaa waqtiga lagu heshiiyey.
                  </li>
                  <li>
                    Macmiilku waa inuu ilaaliyaa baabuurka.
                  </li>
                  <li>
                    Dalabka waxaa ansixinaya maamulka Ducaysane.
                  </li>
                  <li>
                    Lacag-bixinta waxaa lagu xaqiijinayaa nidaamka rasmiga ah.
                  </li>
                </ul>
              </details>

              <button
                className="submit"
                type="submit"
                disabled={checking}
              >
                {checking
                  ? 'Fadlan sug, codsiga waa la dirayaa...'
                  : 'Hubi & Dir Dalabka'}
              </button>

              {checking && (
                <p className="privacy">
                  Baabuurka ayaa la hubinayaa, kadibna
                  codsigaaga ayaa la dirayaa.
                </p>
              )}

              {availability && !availability.available && (
                <div className="notice error">
                  <ShieldCheck size={18} />
                  {availability.reason}
                </div>
              )}
            </form>

            <p className="privacy">
              Waqtiga kirada waxaa lagu xisaabinayaa
              waqtiga Hargeysa (UTC+3).
            </p>
          </div>
        </div>
      )}

      {/* BOTTOM NAVIGATION */}

      <nav className="bottom-nav">
        <a href="#cars">
          <CarFront />
          <span>Baabuurta</span>
        </a>

        <a href="#cars">
          <CalendarDays />
          <span>Dalbo</span>
        </a>

        <a href={`tel:${OFFICE_PHONE}`}>
          <Phone />
          <span>Nala xiriir</span>
        </a>
      </nav>

      <footer>
        © {new Date().getFullYear()} Ducaysane Rental Car
      </footer>

    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import {
  CarFront, CalendarDays, Phone, Search, ArrowLeft,
  CheckCircle2, ShieldCheck, Clock, MapPin, XCircle,
  User, Lock, LogOut, Menu, X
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
    if (obj?.[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return obj[key];
    }
  }
  return fallback;
};

function normalizePhone(value) {
  let phone = String(value || '').replace(/[\s-]/g, '');
  phone = phone.replace(/^\+252/, '').replace(/^252/, '');
  return phone;
}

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
  return plate ? `Toyota Mark II • ${plate}` : 'Toyota Mark II';
}

function carPrice(car) {
  return first(car, ['daily_rate', 'daily_price', 'price_per_day', 'price'], 0);
}

function carStatus(car) {
  return String(first(car, ['status', 'availability'], 'available'))
    .toLowerCase().trim();
}

function carImage(car) {
  return first(car, ['image_url', 'photo_url', 'image', 'picture'], '');
}

function unwrapResult(data) {
  if (Array.isArray(data)) return data[0] ?? null;
  return data;
}

export default function App() {
  const [cars, setCars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [form, setForm] = useState({
    pickup: '',
    returnAt: '',
    location: 'Hargeysa',
    note: ''
  });

  const [customer, setCustomer] = useState(null);
  const [customerPin, setCustomerPin] = useState('');

  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({
    name: '',
    phone: '',
    pin: '',
    confirmPin: ''
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');

  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState(null);
  const [success, setSuccess] = useState('');

  const [trackingRequests, setTrackingRequests] = useState([]);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [cancellingId, setCancellingId] = useState(null);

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

      const text = `${carName(car)} ${car.description || ''}`.toLowerCase();

      return available && text.includes(search.toLowerCase());
    });
  }, [cars, search]);

  const calculation = rentalCalculation(
    form.pickup,
    form.returnAt,
    selected ? carPrice(selected) : 0
  );

  function goToSection(id) {
    setSidebarOpen(false);

    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }, 150);
  }

  function updateForm(field, value) {
    setForm(previous => ({ ...previous, [field]: value }));
    setAvailability(null);
    setError('');
  }

  function updateAuth(field, value) {
    setAuthForm(previous => ({ ...previous, [field]: value }));
    setAuthError('');
    setAuthSuccess('');
  }

  async function registerCustomer(e) {
    e.preventDefault();

    if (authLoading) return;

    const name = authForm.name.trim();
    const phone = normalizePhone(authForm.phone);
    const pin = authForm.pin.trim();
    const confirmPin = authForm.confirmPin.trim();

    if (name.length < 2) {
      setAuthError('Fadlan geli magacaaga oo buuxa.');
      return;
    }

    if (!/^63\d{7}$/.test(phone)) {
      setAuthError('Telefoonka geli 9 lambar oo ka bilaabma 63.');
      return;
    }

    if (!/^\d{4}$/.test(pin)) {
      setAuthError('PIN-ku waa inuu ka koobnaadaa 4 lambar.');
      return;
    }

    if (pin !== confirmPin) {
      setAuthError('Labada PIN isma laha. Dib u hubi.');
      return;
    }

    setAuthLoading(true);
    setAuthError('');

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'register_customer_with_pin',
        {
          p_name: name,
          p_phone: phone,
          p_pin: pin
        }
      );

      if (rpcError) throw rpcError;

      const result = unwrapResult(data);

      if (result?.success === false) {
        throw new Error(result.message || 'Diiwaangelintu way fashilantay.');
      }

      const { data: loginData, error: loginError } = await supabase.rpc(
        'customer_login_with_pin',
        {
          p_phone: phone,
          p_pin: pin
        }
      );

      if (loginError) throw loginError;

      const account = unwrapResult(loginData);

      if (!account) {
        throw new Error(
          'Diiwaangelintu way dhacday, laakiin gelitaanku ma suurtagelin. Isku day inaad gasho.'
        );
      }

      if (account.success === false) {
        throw new Error(account.message || 'Gelitaanku wuu fashilmay.');
      }

      const loggedCustomer = {
        id: account.id,
        name: account.full_name || account.name || name,
        phone: account.phone || phone
      };

      setCustomer(loggedCustomer);
      setCustomerPin(pin);

      setAuthSuccess('Diiwaangelintaadu way guulaysatay.');
      setAuthForm({
        name: '',
        phone: '',
        pin: '',
        confirmPin: ''
      });

      setTrackingRequests([]);
      setTrackingError('');
      setSidebarOpen(false);
    } catch (err) {
      setAuthError(err.message || 'Diiwaangelintu way fashilantay.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function loginCustomer(e) {
    e.preventDefault();

    if (authLoading) return;

    const phone = normalizePhone(authForm.phone);
    const pin = authForm.pin.trim();

    if (!/^63\d{7}$/.test(phone)) {
      setAuthError('Telefoonka geli 9 lambar oo ka bilaabma 63.');
      return;
    }

    if (!/^\d{4}$/.test(pin)) {
      setAuthError('Geli PIN-kaaga 4-ta lambar ah.');
      return;
    }

    setAuthLoading(true);
    setAuthError('');

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'customer_login_with_pin',
        {
          p_phone: phone,
          p_pin: pin
        }
      );

      if (rpcError) throw rpcError;

      const account = unwrapResult(data);

      if (!account || account.success === false) {
        throw new Error(
          account?.message || 'Telefoonka ama PIN-ka waa khaldan yahay.'
        );
      }

      const loggedCustomer = {
        id: account.id,
        name: account.full_name || account.name,
        phone: account.phone || phone
      };

      if (!loggedCustomer.name) {
        throw new Error('Xogta macmiilka si sax ah looma helin.');
      }

      setCustomer(loggedCustomer);
      setCustomerPin(pin);

      setAuthSuccess('Si guul leh ayaad u gashay.');
      setAuthForm({
        name: '',
        phone: '',
        pin: '',
        confirmPin: ''
      });

      setTrackingRequests([]);
      setTrackingError('');
      setSidebarOpen(false);
    } catch (err) {
      setAuthError(err.message || 'Gelitaanku wuu fashilmay.');
    } finally {
      setAuthLoading(false);
    }
  }

  function logoutCustomer() {
    setCustomer(null);
    setCustomerPin('');
    setTrackingRequests([]);
    setTrackingError('');

    setAuthForm({
      name: '',
      phone: '',
      pin: '',
      confirmPin: ''
    });

    setAuthMode('login');
    setAuthError('');
    setAuthSuccess('Waad ka baxday akoonkaaga.');
    setSidebarOpen(true);
  }

  async function loadMyRequests() {
    if (!customer?.phone || !customerPin) return;

    setTrackingLoading(true);
    setTrackingError('');

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'get_customer_rental_requests_with_pin',
        {
          p_customer_phone: customer.phone,
          p_pin: customerPin
        }
      );

      if (rpcError) throw rpcError;

      setTrackingRequests(data || []);

      if (!data || data.length === 0) {
        setTrackingError('Weli wax codsi ah lagama helin akoonkaaga.');
      }
    } catch (err) {
      setTrackingError('Codsiyada lama soo qaadi karin: ' + err.message);
    } finally {
      setTrackingLoading(false);
    }
  }

  useEffect(() => {
    if (!customer?.phone || !customerPin) return;

    loadMyRequests();

    const timer = setInterval(() => {
      loadMyRequests();
    }, 15000);

    return () => clearInterval(timer);
  }, [customer?.phone, customerPin]);

  function openBooking(car) {
    setSelected(car);
    setError('');
    setSuccess('');
    setAvailability(null);

    setForm({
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

  function requestStatus(status) {
    const currentStatus = String(status || '').toLowerCase();

    if (currentStatus === 'approved') {
      return {
        title: 'Codsigaaga waa la aqbalay!',
        message: 'Hambalyo! Maamulka Ducaysane Rental Car ayaa aqbalay codsigaaga. Fadlan kala xiriir xafiiska si aad u xaqiijiso faahfaahinta kirada.',
        color: '#15803d',
        background: '#dcfce7'
      };
    }

    if (currentStatus === 'rejected') {
      return {
        title: 'Codsigaaga waa la diiday',
        message: 'Waan ka xunnahay. Maamulka Ducaysane Rental Car ma aqbalin codsigaaga.',
        color: '#b91c1c',
        background: '#fee2e2'
      };
    }

    if (currentStatus === 'cancelled') {
      return {
        title: 'Codsiga waa la baajiyey',
        message: 'Codsigan hadda ma shaqaynayo.',
        color: '#64748b',
        background: '#f1f5f9'
      };
    }

    return {
      title: 'Codsigaagu weli wuu sugayaa',
      message: 'Codsigaaga waa la helay. Weli wuxuu sugayaa go’aanka maamulka.',
      color: '#a16207',
      background: '#fef3c7'
    };
  }

  async function cancelRequest(request) {
    if (cancellingId || !request?.id || !customer || !customerPin) return;

    if (String(request.status || '').toLowerCase() !== 'pending') {
      alert('Waxa la baajin karaa oo keliya codsiyada sugaya.');
      return;
    }

    const confirmed = window.confirm(
      'Ma hubtaa inaad ka noqonayso codsigan?'
    );

    if (!confirmed) return;

    setCancellingId(request.id);
    setTrackingError('');

    try {
      const { data, error: cancelError } = await supabase.rpc(
        'cancel_customer_rental_request_with_pin',
        {
          p_request_id: request.id,
          p_customer_phone: customer.phone,
          p_pin: customerPin
        }
      );

      if (cancelError) throw cancelError;

      if (data === false || data === null) {
        throw new Error(
          'Codsigan lama baajin karin. Waxaa laga yaabaa inuusan pending ahayn.'
        );
      }

      setTrackingRequests(previous =>
        previous.map(item =>
          item.id === request.id
            ? { ...item, status: 'cancelled' }
            : item
        )
      );

      alert('Codsigaaga si guul leh ayaa loo baajiyey.');
      await loadMyRequests();
    } catch (err) {
      alert('Baajinta codsiga way fashilantay: ' + err.message);
      await loadMyRequests();
    } finally {
      setCancellingId(null);
    }
  }

  async function checkAvailability(e) {
    e.preventDefault();

    if (checking || !selected) return;

    setError('');
    setAvailability(null);

    if (!customer || !customerPin) {
      setError('Marka hore gal akoonkaaga ama is diiwaangeli.');
      return;
    }

    const pickupISO = toHargeisaISO(form.pickup);
    const returnISO = toHargeisaISO(form.returnAt);

    if (!pickupISO || !returnISO) {
      setError('Fadlan geli waqtiga qaadashada iyo soo celinta.');
      return;
    }

    const start = new Date(pickupISO);
    const end = new Date(returnISO);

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

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'check_car_availability',
        {
          p_car_id: selected.id,
          p_pickup_at: pickupISO,
          p_return_at: returnISO
        }
      );

      if (rpcError) {
        throw new Error('Hubinta baabuurka way fashilantay: ' + rpcError.message);
      }

      const result = Array.isArray(data) ? data[0] : data;

      if (!result?.available) {
        setAvailability({
          available: false,
          reason: result?.reason || 'Baabuurka muddadan lama heli karo.'
        });
        return;
      }

      const { data: submitData, error: submitError } = await supabase.rpc(
        'submit_customer_rental_request_with_pin',
        {
          p_car_id: selected.id,
          p_customer_phone: customer.phone,
          p_pin: customerPin,
          p_pickup_at: pickupISO,
          p_return_at: returnISO,
          p_pickup_location: form.location.trim() || 'Hargeysa',
          p_note: form.note.trim(),
          p_duration_hours: Math.ceil(calculation.hours),
          p_billable_days: calculation.days,
          p_daily_rate: Number(carPrice(selected)),
          p_total_amount: calculation.total
        }
      );

      if (submitError) throw submitError;

      if (submitData === false || submitData === null) {
        throw new Error('Dalabka lama xaqiijin. Fadlan mar kale isku day.');
      }

      setSuccess(
        'Dalabkaaga si guul leh ayaa loo diray! Maamulka Ducaysane ayaa kula soo xiriiri doona.'
      );

      setSelected(null);
      setForm({
        pickup: '',
        returnAt: '',
        location: 'Hargeysa',
        note: ''
      });

      await loadMyRequests();

      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(
        err.message || 'Cilad ayaa dhacday. Fadlan mar kale isku day.'
      );
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="app-shell">

      <style>{`
        .side-overlay {
          position: fixed;
          inset: 0;
          background: rgba(15,23,42,.58);
          z-index: 9998;
        }

        .side-menu {
          position: fixed;
          top: 0;
          left: 0;
          bottom: 0;
          width: 340px;
          max-width: 88vw;
          background: #fff;
          color: #142b42;
          z-index: 9999;
          padding: 20px 17px;
          box-sizing: border-box;
          transform: translateX(-105%);
          transition: transform .25s ease;
          overflow-y: auto;
          box-shadow: 8px 0 30px rgba(0,0,0,.15);
        }

        .side-menu.open {
          transform: translateX(0);
        }

        .side-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 13px 8px 23px;
          border-bottom: 1px solid #e2e8f0;
        }

        .side-brand-icon {
          width: 46px;
          height: 46px;
          background: #167b78;
          color: white;
          border-radius: 13px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .side-brand strong {
          display: block;
          font-size: 17px;
        }

        .side-brand small {
          color: #167b78;
          font-size: 11px;
          letter-spacing: 1.5px;
        }

        .side-close {
          margin-left: auto;
          border: 0;
          background: #f1f5f9;
          color: #142b42;
          width: 36px;
          height: 36px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }

        .side-label {
          margin: 23px 10px 10px;
          color: #64748b;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1px;
        }

        .side-link {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 13px;
          padding: 14px 12px;
          margin: 5px 0;
          border: 0;
          border-radius: 10px;
          background: transparent;
          color: #334155;
          text-align: left;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
        }

        .side-link:hover,
        .side-link.active {
          background: #e6f5f3;
          color: #167b78;
        }

        .side-footer {
          margin-top: 25px;
          padding: 15px 10px;
          border-top: 1px solid #e2e8f0;
          color: #64748b;
          font-size: 12px;
          line-height: 1.7;
        }

        .menu-button {
          width: 42px;
          height: 42px;
          border: 0;
          border-radius: 11px;
          background: #142b42;
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }

        .topbar {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .topbar > div:nth-child(2) {
          flex: 1;
        }

        .account-card,
        #cars,
        #my-requests {
          scroll-margin-top: 20px;
        }

        .sidebar-auth {
          margin-top: 20px;
          padding: 15px 12px;
          border-radius: 13px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
        }

        .sidebar-auth input {
          width: 100%;
          box-sizing: border-box;
          padding: 12px;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          font-size: 15px;
          outline-color: #167b78;
        }

        .sidebar-auth button {
          cursor: pointer;
        }

        .sidebar-auth-label {
          display: flex;
          flex-direction: column;
          gap: 7px;
          margin-bottom: 13px;
          color: #334155;
          font-size: 13px;
          font-weight: 700;
        }

        .side-profile {
          margin-top: 20px;
          padding: 15px;
          border-radius: 12px;
          background: #e6f5f3;
          color: #142b42;
        }

        .side-profile button {
          width: 100%;
          padding: 12px;
          margin-top: 12px;
          border: 0;
          border-radius: 9px;
          background: #142b42;
          color: white;
          font-weight: 800;
        }
      `}</style>

      {/* SIDEBAR OVERLAY */}
      {sidebarOpen && (
        <div
          className="side-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside className={`side-menu ${sidebarOpen ? 'open' : ''}`}>
        <div className="side-brand">
          <div className="side-brand-icon">
            <CarFront size={26} />
          </div>

          <div>
            <strong>Ducaysane</strong>
            <small>RENTAL CAR</small>
          </div>

          <button
            className="side-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Xir menu"
          >
            <X size={20} />
          </button>
        </div>

        <div className="side-label">MENU-GA</div>

        <button
          className="side-link"
          onClick={() => goToSection('cars')}
        >
          <CarFront size={20} />
          Baabuurta
        </button>

        <button
          className="side-link"
          onClick={() => {
            setSidebarOpen(true);
            setAuthError('');
            setAuthSuccess('');
          }}
        >
          <User size={20} />
          Akoonkayga
        </button>

        <button
          className="side-link"
          onClick={() => goToSection('my-requests')}
        >
          <CalendarDays size={20} />
          Codsiyadayda
        </button>

        <button
          className="side-link"
          onClick={() => {
            setSidebarOpen(false);
            window.location.href = `tel:${OFFICE_PHONE}`;
          }}
        >
          <Phone size={20} />
          Nala xiriir
        </button>

        {/* ACCOUNT LOGIN / REGISTER IN SIDEBAR ONLY */}
        <div className="side-label">
          {customer ? 'AKOONKAAGA' : 'GELITAAN / DIWAANGELIN'}
        </div>

        {customer ? (
          <div className="side-profile">
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              fontWeight: 800
            }}>
              <User size={20} color="#167b78" />
              {customer.name}
            </div>

            <div style={{
              marginTop: 8,
              color: '#475569',
              fontSize: 14
            }}>
              <Phone size={15} /> {customer.phone}
            </div>

            <p style={{
              margin: '10px 0 0',
              color: '#64748b',
              fontSize: 12
            }}>
              Telefoonka akoonkaaga lama beddeli karo.
            </p>

            <button onClick={() => {
              setSidebarOpen(false);
              goToSection('my-requests');
            }}>
              <CalendarDays size={16} /> Codsiyadayda eeg
            </button>

            <button
              onClick={logoutCustomer}
              style={{
                background: '#b91c1c',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                gap: 8
              }}
            >
              <LogOut size={17} /> Ka bax akoonka
            </button>
          </div>
        ) : (
          <div className="sidebar-auth">
            <h3 style={{
              margin: '0 0 8px',
              color: '#142b42',
              fontSize: 17
            }}>
              {authMode === 'login' ? 'Gal akoonkaaga' : 'Samee akoon cusub'}
            </h3>

            <p style={{
              margin: '0 0 15px',
              color: '#64748b',
              fontSize: 12,
              lineHeight: 1.6
            }}>
              Telefoonkaaga iyo PIN-kaaga ayaa lagu ilaalinayaa codsiyadaada.
            </p>

            <div style={{
              display: 'flex',
              gap: 7,
              marginBottom: 15
            }}>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                  setAuthSuccess('');
                }}
                style={{
                  flex: 1,
                  padding: 10,
                  border: 0,
                  borderRadius: 8,
                  background: authMode === 'login' ? '#142b42' : '#e2e8f0',
                  color: authMode === 'login' ? '#fff' : '#334155',
                  fontWeight: 700
                }}
              >
                Gelitaan
              </button>

              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                  setAuthSuccess('');
                }}
                style={{
                  flex: 1,
                  padding: 10,
                  border: 0,
                  borderRadius: 8,
                  background: authMode === 'register' ? '#142b42' : '#e2e8f0',
                  color: authMode === 'register' ? '#fff' : '#334155',
                  fontWeight: 700
                }}
              >
                Isdiiwaangeli
              </button>
            </div>

            <form onSubmit={authMode === 'register' ? registerCustomer : loginCustomer}>
              {authMode === 'register' && (
                <label className="sidebar-auth-label">
                  <User size={16} /> Magaca oo buuxa
                  <input
                    required
                    value={authForm.name}
                    onChange={e => updateAuth('name', e.target.value)}
                    placeholder="Magacaaga"
                    autoComplete="name"
                  />
                </label>
              )}

              <label className="sidebar-auth-label">
                <Phone size={16} /> Telefoonka
                <input
                  required
                  type="tel"
                  value={authForm.phone}
                  onChange={e => updateAuth('phone', e.target.value)}
                  placeholder="634266292"
                  autoComplete="tel"
                />
              </label>

              <label className="sidebar-auth-label">
                <Lock size={16} /> PIN-ka 4-ta lambar ah
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  pattern="[0-9]{4}"
                  value={authForm.pin}
                  onChange={e => updateAuth(
                    'pin',
                    e.target.value.replace(/\D/g, '').slice(0, 4)
                  )}
                  placeholder="••••"
                  autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                />
              </label>

              {authMode === 'register' && (
                <label className="sidebar-auth-label">
                  <Lock size={16} /> Xaqiiji PIN-ka
                  <input
                    required
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    pattern="[0-9]{4}"
                    value={authForm.confirmPin}
                    onChange={e => updateAuth(
                      'confirmPin',
                      e.target.value.replace(/\D/g, '').slice(0, 4)
                    )}
                    placeholder="Ku celi PIN-ka"
                    autoComplete="new-password"
                  />
                </label>
              )}

              {authError && (
                <div className="notice error" style={{ marginTop: 12 }}>
                  {authError}
                </div>
              )}

              {authSuccess && (
                <div className="notice success" style={{ marginTop: 12 }}>
                  {authSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                style={{
                  width: '100%',
                  marginTop: 8,
                  padding: 13,
                  border: 0,
                  borderRadius: 9,
                  background: '#167b78',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: 14
                }}
              >
                {authLoading
                  ? 'Fadlan sug...'
                  : authMode === 'register'
                    ? 'Samee Akoon'
                    : 'Gal Akoonkayga'}
              </button>
            </form>

            <div style={{
              marginTop: 13,
              padding: 11,
              background: '#f1f5f9',
              borderRadius: 9,
              color: '#475569',
              fontSize: 11,
              lineHeight: 1.6
            }}>
              <ShieldCheck size={18} color="#167b78" />
              <br />
              PIN-kaaga ha la wadaagin qof kale. Telefoonka aad diiwaangeliso lama beddeli karo.
            </div>
          </div>
        )}

        <div className="side-footer">
          <ShieldCheck size={18} color="#167b78" />
          <br />
          Kirada baabuurta si fudud oo ammaan ah.
          <br />
          © {new Date().getFullYear()} Ducaysane Rental Car
        </div>
      </aside>

      {/* HEADER - LOGIN / NAME / PIN KUMA JIRAAN */}
      <header className="topbar">
        <button
          className="menu-button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Fur menu"
        >
          <Menu size={23} />
        </button>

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
        {/* HERO */}
        <section className="hero">
          <div className="hero-copy">
            <small>KIRADA BAABUURTA</small>
            <h1>Safarkaaga<br />si fudud u bilow.</h1>
            <p>Dooro baabuur ku habboon safarkaaga.</p>

            <a
              href="#cars"
              className="hero-button"
              onClick={() => setSidebarOpen(false)}
            >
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

        {/* AKOONKA: MACLUUMAADKA IYO CODSIYADA KELIYA */}
        {customer && (
          <section
            id="account"
            className="account-card"
            style={{
              margin: '24px 0',
              padding: 18,
              background: '#fff',
              border: '1px solid #e2e8f0',
              borderRadius: 14
            }}
          >
            <div style={{ marginBottom: 15 }}>
              <h2 style={{
                margin: 0,
                color: '#142b42',
                fontSize: 20
              }}>
                Akoonkayga
              </h2>

              <p style={{
                color: '#64748b',
                fontSize: 13,
                marginBottom: 0
              }}>
                Waxaad halkan ka arki kartaa codsiyadaada kirada.
              </p>
            </div>

            <div style={{
              padding: 14,
              background: '#f0fdfa',
              border: '1px solid #99f6e4',
              borderRadius: 10
            }}>
              <div style={{
                display: 'flex',
                gap: 9,
                alignItems: 'center'
              }}>
                <User color="#167b78" size={20} />
                <strong>{customer.name}</strong>
              </div>

              <div style={{
                marginTop: 7,
                color: '#475569',
                fontSize: 14
              }}>
                <Phone size={15} /> {customer.phone}
              </div>

              <p style={{
                margin: '9px 0 0',
                color: '#64748b',
                fontSize: 12
              }}>
                Telefoonkan ayaa ku xiran akoonkaaga, mana beddeli kartid.
              </p>
            </div>

            <div style={{
              display: 'flex',
              gap: 8,
              marginTop: 12,
              flexWrap: 'wrap'
            }}>
              <button
                type="button"
                onClick={loadMyRequests}
                disabled={trackingLoading}
                style={{
                  padding: '10px 13px',
                  border: 0,
                  borderRadius: 8,
                  background: '#142b42',
                  color: '#fff',
                  fontWeight: 700
                }}
              >
                {trackingLoading ? 'Sug...' : 'Dib u hubi codsiyada'}
              </button>

              <button
                type="button"
                onClick={logoutCustomer}
                style={{
                  padding: '10px 13px',
                  border: '1px solid #cbd5e1',
                  borderRadius: 8,
                  background: '#fff',
                  color: '#b91c1c',
                  fontWeight: 700
                }}
              >
                <LogOut size={15} /> Ka bax
              </button>
            </div>
          </section>
        )}

        {/* CODSIYADA */}
        {customer && (
          <section id="my-requests" className="section">
            <div className="section-heading">
              <div>
                <small>AKOONKA MACMIILKA</small>
                <h2>Codsiyadayda</h2>
              </div>
            </div>

            {trackingLoading && trackingRequests.length === 0 && (
              <p style={{ color: '#64748b', fontSize: 14 }}>
                Codsiyadaada waa la soo qaadayaa...
              </p>
            )}

            {trackingError && (
              <p style={{
                color: trackingRequests.length ? '#64748b' : '#b91c1c',
                fontSize: 14,
                lineHeight: 1.6
              }}>
                {trackingError}
              </p>
            )}

            {trackingRequests.map(request => {
              const info = requestStatus(request.status);
              const car = cars.find(c => c.id === request.car_id);
              const status = String(request.status || '').toLowerCase();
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
                      {car ? carName(car) : 'Toyota Mark II'}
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
                        fontSize: 14
                      }}
                    >
                      <XCircle size={19} />
                      {cancellingId === request.id
                        ? 'Waa la baajinayaa...'
                        : 'Ka Noqo Codsiga'}
                    </button>
                  )}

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
                      Codsigan waa la baajiyey.
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* BAABUURTA */}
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

                    <button
                      onClick={() => {
                        if (!customer) {
                          setSidebarOpen(true);
                          setAuthError(
                            'Marka hore gal akoonkaaga ama is diiwaangeli.'
                          );
                          return;
                        }
                        openBooking(car);
                      }}
                    >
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
              PIN-ka macmiilka iyo helitaanka baabuurka waxaa hubinaya Supabase.
            </p>
          </div>
        </section>
      </main>

      {/* BOOKING MODAL */}
      {selected && (
        <div className="modal-backdrop" onClick={closeBooking}>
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

            <div style={{
              padding: 12,
              background: '#f0fdfa',
              borderRadius: 9,
              marginBottom: 15,
              color: '#142b42',
              fontSize: 14
            }}>
              <strong>{customer?.name}</strong>
              <br />
              <Phone size={14} /> {customer?.phone}
              <br />
              <small>Dalabkan wuxuu ku xiran yahay akoonkaaga.</small>
            </div>

            <form onSubmit={checkAvailability}>
              <label>
                <Clock size={15} />
                Waqtiga qaadashada (Hargeysa)
                <input
                  required
                  type="datetime-local"
                  min={hargeisaNowInput(0)}
                  value={form.pickup}
                  onChange={e => updateForm('pickup', e.target.value)}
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
                  onChange={e => updateForm('returnAt', e.target.value)}
                />
              </label>

              <label>
                <MapPin size={15} />
                Goobta baabuurka lagu keenayo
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

                  <p>
                    Muddada dhabta ah:{' '}
                    <strong>{calculation.hours.toFixed(2)} saac</strong>
                  </p>

                  <p>
                    Maalmaha lacagta:{' '}
                    <strong>{calculation.days} maalmood</strong>
                  </p>

                  <p>
                    Qiimaha maalintii:{' '}
                    <strong>{money(carPrice(selected))}</strong>
                  </p>

                  <p className="total-price">
                    Wadarta:{' '}
                    <strong>{money(calculation.total)}</strong>
                  </p>

                  <small>
                    24 saac kasta waa hal maalin. Saacad dheeraad ahi waxay noqonaysaa maalin kale.
                  </small>
                </div>
              )}

              <details className="rental-terms">
                <summary>Akhriso shuruudaha kirada (ikhtiyaari)</summary>
                <ul>
                  <li>24 saac kasta waxaa loo xisaabinayaa hal maalin.</li>
                  <li>Baabuurka waa in lagu soo celiyaa waqtiga lagu heshiiyey.</li>
                  <li>Macmiilku waa inuu ilaaliyaa baabuurka.</li>
                  <li>Dalabka waxaa ansixinaya maamulka Ducaysane.</li>
                  <li>Lacag-bixinta waxaa lagu xaqiijinayaa nidaamka rasmiga ah.</li>
                </ul>
              </details>

              {error && (
                <div className="notice error">{error}</div>
              )}

              <button className="submit" type="submit" disabled={checking}>
                {checking
                  ? 'Fadlan sug, codsiga waa la dirayaa...'
                  : 'Hubi & Dir Dalabka'}
              </button>

              {checking && (
                <p className="privacy">
                  Baabuurka iyo PIN-ka ayaa la hubinayaa.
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
              Waqtiga kirada waxaa lagu xisaabinayaa waqtiga Hargeysa (UTC+3).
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

        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          style={{
            border: 0,
            background: 'transparent',
            color: 'inherit',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 5
          }}
        >
          <User />
          <span>Akoonkayga</span>
        </button>

        <a href="#my-requests">
          <CalendarDays />
          <span>Codsiyadayda</span>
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

const fieldStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 7,
  marginBottom: 13,
  color: '#334155',
  fontSize: 14,
  fontWeight: 700
};

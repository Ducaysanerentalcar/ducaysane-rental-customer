import React, { useEffect, useMemo, useState } from 'react';
import {
  CarFront, CalendarDays, Phone, Search, ArrowLeft,
  CheckCircle2, ShieldCheck, Clock, MapPin, XCircle,
  User, Lock, LogOut, Menu, X, Eye, EyeOff
} from 'lucide-react';
import { supabase } from './supabaseClient';

const OFFICE_PHONE = '634445057';
const SESSION_KEY = 'ducaysane_customer_session';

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

function normalizePhone(value) {
  let phone = String(value || '').replace(/[\s-]/g, '');
  phone = phone.replace(/^\+252/, '').replace(/^252/, '');
  return phone;
}

function hargeisaNowInput(extraMinutes = 10) {
  const now = new Date();
  const hargeisa = new Date(
    now.getTime() + 3 * 60 * 60 * 1000 + extraMinutes * 60 * 1000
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

const fieldStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 9,
  marginBottom: 18,
  color: '#26384b',
  fontSize: 14,
  fontWeight: 700
};

export default function App() {
  const [cars, setCars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sessionLoading, setSessionLoading] = useState(true);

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
  const [showPin, setShowPin] = useState(false);

  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState(null);
  const [success, setSuccess] = useState('');

  const [trackingRequests, setTrackingRequests] = useState([]);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [cancellingId, setCancellingId] = useState(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);

      if (saved) {
        const session = JSON.parse(saved);

        if (session?.customer && session?.pin) {
          setCustomer(session.customer);
          setCustomerPin(session.pin);
        }
      }
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
    } finally {
      setSessionLoading(false);
    }
  }, []);

  function saveSession(account, pin) {
    setCustomer(account);
    setCustomerPin(pin);

    try {
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ customer: account, pin })
      );
    } catch {
      // Login-ku wuxuu shaqaynayaa inta boggu furan yahay.
    }
  }

  // Baabuurta xogtooda waxaa la soo qaadaa, laakiin qof aan login
  // samayn ma arki karo qaybta baabuurta.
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

      if (!account || account.success === false) {
        throw new Error(
          account?.message ||
          'Diiwaangelintu way dhacday, laakiin gelitaanku ma suurtagelin.'
        );
      }

      const loggedCustomer = {
        id: account.id,
        name: account.full_name || account.name || name,
        phone: account.phone || phone
      };

      saveSession(loggedCustomer, pin);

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

      saveSession(loggedCustomer, pin);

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

      setTimeout(() => {
        document.getElementById('cars')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }, 300);
    } catch (err) {
      setAuthError(err.message || 'Gelitaanku wuu fashilmay.');
    } finally {
      setAuthLoading(false);
    }
  }

  function logoutCustomer() {
    sessionStorage.removeItem(SESSION_KEY);

    setCustomer(null);
    setCustomerPin('');
    setTrackingRequests([]);
    setTrackingError('');
    setSelected(null);
    setSidebarOpen(false);

    setAuthForm({
      name: '',
      phone: '',
      pin: '',
      confirmPin: ''
    });

    setAuthMode('login');
    setAuthSuccess('Waad ka baxday akoonkaaga.');

    setTimeout(() => {
      document.getElementById('account')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }, 150);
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

      // Codsiyada hore lama tirtirayo; xogta server-ka ayaa la cusboonaysiinayaa.
      setTrackingRequests(Array.isArray(data) ? data : []);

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
    if (!customer) {
      goToSection('account');
      setAuthError('Marka hore gal akoonkaaga.');
      return;
    }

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
        message: 'Maamulka Ducaysane Rental Car ayaa aqbalay codsigaaga. Kala xiriir xafiiska si aad u xaqiijiso faahfaahinta kirada.',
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

    if (!window.confirm('Ma hubtaa inaad ka noqonayso codsigan?')) return;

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
        throw new Error('Codsigan lama baajin karin.');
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

      setTimeout(() => {
        document.getElementById('my-requests')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }, 250);
    } catch (err) {
      setError(err.message || 'Cilad ayaa dhacday. Fadlan mar kale isku day.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="app-shell">
      <style>{`
        * { box-sizing: border-box; }
        html { scroll-behavior: smooth; }
        body { margin: 0; background: #f5f7fb; }
        .app-shell { color: #142b42; padding-bottom: 85px; }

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
          width: 300px;
          max-width: 85vw;
          background: #142b42;
          color: white;
          z-index: 9999;
          padding: 22px 17px;
          transform: translateX(-105%);
          transition: transform .25s ease;
          overflow-y: auto;
          box-shadow: 8px 0 30px rgba(0,0,0,.2);
        }

        .side-menu.open { transform: translateX(0); }

        .side-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 8px 25px;
          border-bottom: 1px solid rgba(255,255,255,.12);
        }

        .side-brand-icon {
          width: 50px;
          height: 50px;
          background: #167b78;
          border-radius: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .side-brand strong { display: block; font-size: 18px; }
        .side-brand small { color: #a7c4d4; font-size: 11px; letter-spacing: 1.5px; }

        .side-close {
          margin-left: auto;
          border: 0;
          background: rgba(255,255,255,.1);
          color: white;
          width: 38px;
          height: 38px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .side-label {
          margin: 26px 10px 12px;
          color: #91b1c4;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 1px;
        }

        .side-link {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 15px 12px;
          margin: 5px 0;
          border: 0;
          border-radius: 11px;
          background: transparent;
          color: #e5eef5;
          text-align: left;
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
        }

        .side-link:hover { background: #167b78; }

        .side-footer {
          margin-top: 35px;
          padding: 18px 10px;
          border-top: 1px solid rgba(255,255,255,.12);
          color: #a7c4d4;
          font-size: 13px;
          line-height: 1.7;
        }

        .topbar {
          position: sticky;
          top: 0;
          z-index: 100;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 13px 16px;
          background: #142b42;
          color: white;
          min-height: 82px;
          box-shadow: 0 4px 18px rgba(20,43,66,.12);
        }

        .menu-button {
          width: 42px;
          height: 42px;
          border: 0;
          border-radius: 11px;
          background: rgba(255,255,255,.05);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }

        .brand-mark {
          width: 52px;
          height: 52px;
          background: #167b78;
          border-radius: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .brand-name strong {
          display: block;
          font-size: 19px;
          line-height: 1.2;
        }

        .brand-name span {
          display: block;
          color: #36c4ad;
          font-size: 10px;
          letter-spacing: 2px;
          font-weight: 800;
          margin-top: 4px;
        }

        .header-login {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 11px 12px;
          border: 1px solid rgba(255,255,255,.2);
          border-radius: 10px;
          background: #167b78;
          color: white;
          font-weight: 800;
          font-size: 13px;
          cursor: pointer;
          white-space: nowrap;
        }

        .call {
          width: 43px;
          height: 43px;
          border: 1px solid rgba(255,255,255,.15);
          border-radius: 12px;
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        main { max-width: 1100px; margin: auto; padding: 18px; }

        .hero {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          padding: 35px 25px;
          border-radius: 25px;
          background: linear-gradient(130deg,#142b42,#075b70,#167b78);
          color: white;
          overflow: hidden;
          position: relative;
        }

        .hero-copy { position: relative; z-index: 1; max-width: 600px; }
        .hero-copy small { color: #69e0cf; font-weight: 800; letter-spacing: 2px; }
        .hero-copy h1 { font-size: clamp(30px,7vw,48px); line-height: 1.12; margin: 15px 0; }
        .hero-copy p { color: #d5e8ef; font-size: 16px; line-height: 1.6; }

        .hero-button {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          padding: 14px 20px;
          border-radius: 12px;
          background: #13a69a;
          color: white;
          text-decoration: none;
          font-weight: 800;
          margin-top: 12px;
        }

        .hero-car { color: rgba(255,255,255,.13); flex-shrink: 0; }

        .notice {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 14px;
          border-radius: 12px;
          margin: 15px 0;
          line-height: 1.6;
        }

        .notice.success { background: #dcfce7; color: #166534; }
        .notice.error { background: #fee2e2; color: #991b1b; }

        .account-card {
          margin: 22px 0;
          padding: 22px;
          background: white;
          border: 1px solid #e2e8f0;
          border-radius: 20px;
          box-shadow: 0 5px 22px rgba(20,43,66,.04);
          scroll-margin-top: 100px;
        }

        .account-card h2 { color: #142b42; font-size: 24px; margin: 0; }
        .account-subtitle { color: #7b8797; font-size: 15px; line-height: 1.6; }

        .auth-tabs {
          display: flex;
          gap: 8px;
          background: #eef2f7;
          padding: 5px;
          border-radius: 13px;
          margin: 20px 0;
        }

        .auth-tab {
          flex: 1;
          padding: 13px 8px;
          border: 0;
          border-radius: 10px;
          background: transparent;
          color: #64748b;
          font-weight: 800;
          font-size: 15px;
          cursor: pointer;
        }

        .auth-tab.active {
          background: #142b42;
          color: white;
          box-shadow: 0 4px 12px rgba(20,43,66,.15);
        }

        .auth-input-wrap { position: relative; }

        .auth-input {
          width: 100%;
          min-height: 53px;
          padding: 14px 15px;
          border: 1px solid #dbe3ec;
          border-radius: 12px;
          background: #f8fafc;
          color: #142b42;
          font-size: 16px;
          outline: none;
        }

        .auth-input:focus {
          border-color: #167b78;
          background: white;
          box-shadow: 0 0 0 3px rgba(22,123,120,.1);
        }

        .pin-input { padding-right: 50px; }

        .pin-toggle {
          position: absolute;
          right: 12px;
          top: 50%;
          transform: translateY(-50%);
          border: 0;
          background: transparent;
          color: #64748b;
          padding: 5px;
        }

        .auth-submit {
          width: 100%;
          min-height: 58px;
          margin-top: 10px;
          border: 0;
          border-radius: 13px;
          background: linear-gradient(110deg,#167b78,#0b9389);
          color: white;
          font-size: 17px;
          font-weight: 900;
          box-shadow: 0 7px 18px rgba(22,123,120,.18);
          cursor: pointer;
        }

        .auth-submit:disabled { opacity: .65; }

        .auth-security {
          margin-top: 17px;
          padding: 16px;
          background: #f0f4f9;
          border-radius: 13px;
          color: #64748b;
          font-size: 13px;
          line-height: 1.7;
        }

        .profile-box {
          padding: 16px;
          background: #f0fdfa;
          border: 1px solid #b9ece4;
          border-radius: 14px;
          line-height: 1.6;
        }

        .profile-box strong { font-size: 17px; }
        .profile-box p { color: #64748b; font-size: 13px; margin-bottom: 0; }

        .account-actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 14px; }

        .action-button {
          padding: 12px 15px;
          border: 0;
          border-radius: 10px;
          background: #142b42;
          color: white;
          font-weight: 800;
          cursor: pointer;
        }

        .logout-button {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 12px 15px;
          border: 0;
          border-radius: 10px;
          background: #b91c1c;
          color: white;
          font-weight: 800;
          cursor: pointer;
        }

        .section { margin: 30px 0; scroll-margin-top: 100px; }
        .section-heading { display: flex; align-items: center; justify-content: space-between; gap: 15px; }
        .section-heading small { color: #167b78; font-weight: 900; letter-spacing: 2px; }
        .section-heading h2 { font-size: 25px; margin: 10px 0 18px; }
        .count { background: #d9f5f0; color: #167b78; padding: 12px 16px; border-radius: 15px; font-weight: 900; }

        .search {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 13px 15px;
          background: white;
          border: 1px solid #e2e8f0;
          border-radius: 13px;
          margin: 15px 0;
          color: #64748b;
        }

        .search input { border: 0; outline: 0; width: 100%; font-size: 16px; background: transparent; }

        .car-grid { display: grid; grid-template-columns: 1fr; gap: 15px; }
        .car-card { display: flex; overflow: hidden; background: white; border: 1px solid #e2e8f0; border-radius: 17px; }
        .car-photo { position: relative; width: 40%; min-width: 130px; background: #e7eef4; display: flex; align-items: center; justify-content: center; }
        .car-photo img { width: 100%; height: 100%; min-height: 190px; object-fit: cover; }
        .available { position: absolute; top: 12px; left: 9px; padding: 6px 9px; border-radius: 20px; background: #d9f5e9; color: #15803d; font-size: 11px; font-weight: 900; }
        .car-info { flex: 1; padding: 16px; min-width: 0; }
        .car-info h3 { margin: 0; font-size: 19px; }
        .car-info p { color: #7b8797; font-size: 13px; line-height: 1.5; }
        .price { color: #167b78; font-size: 22px; font-weight: 900; }
        .price small { color: #7b8797; font-size: 13px; font-weight: 500; }
        .car-info button { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; margin-top: 13px; padding: 12px; border: 0; border-radius: 10px; background: #167b78; color: white; font-weight: 800; cursor: pointer; }

        .request-card { margin-top: 16px; padding: 17px; border-radius: 14px; border: 1px solid; }
        .request-title { display: flex; align-items: center; gap: 9px; font-size: 17px; font-weight: 900; }
        .request-info { color: #334155; font-size: 14px; line-height: 1.7; }
        .request-info p { margin: 7px 0; }

        .request-cancel { width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 14px; padding: 13px; border: 0; border-radius: 10px; background: #b91c1c; color: white; font-weight: 800; cursor: pointer; }

        .trust { display: flex; align-items: center; gap: 14px; padding: 18px; margin: 20px 0; background: white; border-radius: 15px; color: #167b78; }
        .trust p { margin-bottom: 0; color: #64748b; font-size: 13px; }

        .modal-backdrop { position: fixed; inset: 0; z-index: 1000; background: rgba(15,23,42,.65); display: flex; align-items: center; justify-content: center; padding: 15px; overflow-y: auto; }
        .booking-modal { position: relative; background: white; width: 100%; max-width: 550px; max-height: 92vh; overflow-y: auto; border-radius: 20px; padding: 23px; }
        .booking-modal h2 { margin-top: 8px; }
        .close { position: absolute; top: 12px; right: 13px; border: 0; background: #eef2f7; border-radius: 10px; width: 36px; height: 36px; font-size: 25px; color: #142b42; }
        .modal-price { font-size: 22px; font-weight: 900; color: #167b78; margin-bottom: 15px; }
        .modal-price span { font-size: 13px; color: #64748b; }
        .booking-modal label { display: flex; flex-direction: column; gap: 8px; margin: 15px 0; color: #334155; font-weight: 700; font-size: 14px; }
        .booking-modal input, .booking-modal textarea { width: 100%; padding: 13px; border: 1px solid #dbe3ec; border-radius: 10px; font-size: 15px; }
        .booking-modal textarea { min-height: 80px; }
        .rental-summary { padding: 15px; margin: 15px 0; background: #f0fdfa; border-radius: 12px; line-height: 1.6; }
        .rental-summary h3 { margin-top: 0; }
        .rental-summary p { margin: 8px 0; }
        .total-price { color: #167b78; font-size: 18px; }
        .rental-terms { margin: 15px 0; padding: 12px; background: #f8fafc; border-radius: 10px; color: #475569; font-size: 13px; }
        .submit { width: 100%; padding: 15px; border: 0; border-radius: 11px; background: #167b78; color: white; font-weight: 900; font-size: 16px; }
        .privacy { color: #64748b; font-size: 12px; line-height: 1.6; }

        .bottom-nav { position: fixed; bottom: 0; left: 0; right: 0; z-index: 90; display: flex; justify-content: space-around; background: white; border-top: 1px solid #e2e8f0; padding: 10px 4px 8px; }
        .bottom-nav a { display: flex; flex-direction: column; align-items: center; gap: 5px; color: #167b78; text-decoration: none; font-size: 11px; font-weight: 800; }
        .bottom-nav a span { color: #64748b; }
        .bottom-nav svg { width: 22px; height: 22px; }
        footer { text-align: center; color: #94a3b8; padding: 20px; font-size: 12px; }

        @media (min-width: 750px) {
          .car-grid { grid-template-columns: 1fr 1fr; }
          .hero { padding: 45px; }
          .car-card { flex-direction: column; }
          .car-photo { width: 100%; height: 220px; }
          .car-photo img { min-height: 220px; }
        }

        @media (max-width: 390px) {
          .topbar { gap: 8px; padding: 11px 10px; }
          .brand-mark { width: 42px; height: 46px; }
          .brand-name strong { font-size: 16px; }
          .brand-name span { font-size: 9px; }
          .header-login { padding: 10px 8px; font-size: 12px; }
          .call { width: 38px; height: 40px; }
          main { padding: 12px; }
          .hero { padding: 27px 18px; }
          .hero-car { display: none; }
          .account-card { padding: 17px; }
        }
      `}</style>

      {sidebarOpen && (
        <div
          className="side-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`side-menu ${sidebarOpen ? 'open' : ''}`}>
        <div className="side-brand">
          <div className="side-brand-icon">
            <CarFront size={27} />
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

        <button className="side-link" onClick={() => goToSection('cars')}>
          <CarFront size={21} /> Baabuurta
        </button>

        <button className="side-link" onClick={() => goToSection('account')}>
          <User size={21} /> Akoonkayga
        </button>

        {customer && (
          <button className="side-link" onClick={() => goToSection('my-requests')}>
            <CalendarDays size={21} /> Codsiyadayda
          </button>
        )}

        <button
          className="side-link"
          onClick={() => {
            setSidebarOpen(false);
            window.location.href = `tel:${OFFICE_PHONE}`;
          }}
        >
          <Phone size={21} /> Nala xiriir
        </button>

        {customer && (
          <>
            <div className="side-label">AKOONKA</div>
            <button
              className="side-link"
              onClick={logoutCustomer}
              style={{ color: '#fca5a5' }}
            >
              <LogOut size={21} /> Ka Bax Akoonka
            </button>
          </>
        )}

        <div className="side-footer">
          <ShieldCheck size={19} color="#36c4ad" />
          <br />
          Kirada baabuurta si fudud oo ammaan ah.
          <br />
          © {new Date().getFullYear()} Ducaysane Rental Car
        </div>
      </aside>

      {/* HEADER: Gelitaan oo keliya marka macmiilku aanu login ahayn */}
      <header className="topbar">
        <button
          className="menu-button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Fur menu"
        >
          <Menu size={24} />
        </button>

        <div className="brand-mark">
          <CarFront size={26} />
        </div>

        <div className="brand-name">
          <strong>Ducaysane</strong>
          <span>RENTAL CAR</span>
        </div>

        {!sessionLoading && !customer && (
          <button
            className="header-login"
            onClick={() => goToSection('account')}
          >
            <User size={17} />
            Gelitaan
          </button>
        )}

        <a className="call" href={`tel:${OFFICE_PHONE}`}>
          <Phone size={18} />
        </a>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <small>KIRADA BAABUURTA</small>
            <h1>Safarkaaga<br />si fudud u bilow.</h1>
            <p>
              {customer
                ? 'Dooro baabuur ku habboon safarkaaga.'
                : 'Gal akoonkaaga si aad u aragto baabuurta oo aad kiraysato.'}
            </p>

            <button
              className="hero-button"
              onClick={() => goToSection(customer ? 'cars' : 'account')}
              style={{ border: 0, cursor: 'pointer' }}
            >
              {customer ? 'Baabuurta eeg' : 'Gal Akoonkayga'}
              <ArrowLeft size={17} />
            </button>
          </div>

          <div className="hero-car">
            <CarFront size={100} />
          </div>
        </section>

        {success && (
          <div className="notice success">
            <CheckCircle2 size={21} />
            <span>{success}</span>
          </div>
        )}

        {error && <div className="notice error">{error}</div>}

        {/* ACCOUNT */}
        <section id="account" className="account-card">
          {sessionLoading ? (
            <p className="account-subtitle">Akoonka waa la hubinayaa...</p>
          ) : customer ? (
            <>
              <h2>Akoonkayga</h2>
              <p className="account-subtitle">
                Si guul leh ayaad u gashay akoonkaaga.
              </p>

              <div className="profile-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <User color="#167b78" size={22} />
                  <strong>{customer.name}</strong>
                </div>

                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginTop: 8,
                  color: '#475569'
                }}>
                  <Phone size={17} />
                  {customer.phone}
                </div>

                <p>
                  Telefoonkan ayaa ku xiran akoonkaaga, mana beddeli kartid.
                </p>
              </div>

              <div className="account-actions">
                <button
                  type="button"
                  className="action-button"
                  onClick={loadMyRequests}
                  disabled={trackingLoading}
                >
                  {trackingLoading ? 'Codsiyada waa la hubinayaa...' : 'Dib u hubi codsiyada'}
                </button>

                <button
                  type="button"
                  className="logout-button"
                  onClick={logoutCustomer}
                >
                  <LogOut size={17} />
                  Ka Bax Akoonka
                </button>
              </div>

              <h3 id="my-requests" style={{
                marginTop: 25,
                fontSize: 22,
                scrollMarginTop: 100
              }}>
                Codsiyadayda
              </h3>

              {trackingLoading && trackingRequests.length === 0 && (
                <p className="account-subtitle">Codsiyadaada waa la soo qaadayaa...</p>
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
                    className="request-card"
                    style={{
                      background: info.background,
                      borderColor: info.color
                    }}
                  >
                    <div className="request-title" style={{ color: info.color }}>
                      {approved ? (
                        <CheckCircle2 size={22} />
                      ) : rejected || cancelled ? (
                        <ShieldCheck size={22} />
                      ) : (
                        <Clock size={22} />
                      )}
                      {info.title}
                    </div>

                    <p style={{
                      color: '#334155',
                      fontSize: 14,
                      lineHeight: 1.7
                    }}>
                      {info.message}
                    </p>

                    <div className="request-info">
                      <p><strong>Baabuurka:</strong> {car ? carName(car) : 'Toyota Mark II'}</p>
                      <p><strong>Qaadashada:</strong> {request.pickup_date || '—'}</p>
                      <p><strong>Soo celinta:</strong> {request.return_date || '—'}</p>
                      <p><strong>Goobta:</strong> {request.pickup_location || '—'}</p>

                      {request.total_amount != null && (
                        <p><strong>Wadarta kirada:</strong> {money(request.total_amount)}</p>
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
                        className="request-cancel"
                        disabled={cancellingId === request.id}
                        onClick={() => cancelRequest(request)}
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
                          gap: 8,
                          marginTop: 12,
                          padding: 12,
                          borderRadius: 10,
                          background: '#15803d',
                          color: '#fff',
                          textDecoration: 'none',
                          fontWeight: 800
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
            </>
          ) : (
            <>
              <h2>Diiwaangelin / Gelitaan</h2>
              <p className="account-subtitle">
                Marka hore gal akoonkaaga si aad u aragto baabuurta,
                u dalbato kirada, una hubiso codsiyadaada.
              </p>

              <div className="auth-tabs">
                <button
                  type="button"
                  className={`auth-tab ${authMode === 'login' ? 'active' : ''}`}
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                    setAuthSuccess('');
                  }}
                >
                  Gelitaan
                </button>

                <button
                  type="button"
                  className={`auth-tab ${authMode === 'register' ? 'active' : ''}`}
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError('');
                    setAuthSuccess('');
                  }}
                >
                  Isdiiwaangeli
                </button>
              </div>

              <form onSubmit={authMode === 'register' ? registerCustomer : loginCustomer}>
                {authMode === 'register' && (
                  <label style={fieldStyle}>
                    <User size={18} />
                    Magaca oo buuxa
                    <input
                      className="auth-input"
                      required
                      value={authForm.name}
                      onChange={e => updateAuth('name', e.target.value)}
                      placeholder="Geli magacaaga oo buuxa"
                      autoComplete="name"
                    />
                  </label>
                )}

                <label style={fieldStyle}>
                  <Phone size={18} />
                  Telefoonka
                  <input
                    className="auth-input"
                    required
                    type="tel"
                    inputMode="numeric"
                    value={authForm.phone}
                    onChange={e => updateAuth('phone', e.target.value)}
                    placeholder="634266292"
                    autoComplete="tel"
                  />
                  <small style={{ color: '#94a3b8', fontWeight: 500 }}>
                    Geli lambarkaaga telefoonka ee Soomaaliya.
                  </small>
                </label>

                <label style={fieldStyle}>
                  <Lock size={18} />
                  PIN-ka 4-ta lambar ah

                  <div className="auth-input-wrap">
                    <input
                      className="auth-input pin-input"
                      required
                      type={showPin ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={4}
                      pattern="[0-9]{4}"
                      value={authForm.pin}
                      onChange={e => updateAuth(
                        'pin',
                        e.target.value.replace(/\D/g, '').slice(0, 4)
                      )}
                      placeholder="Geli PIN-kaaga"
                      autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                    />

                    <button
                      type="button"
                      className="pin-toggle"
                      onClick={() => setShowPin(v => !v)}
                      aria-label="Muuji ama qari PIN"
                    >
                      {showPin ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                  </div>
                </label>

                {authMode === 'register' && (
                  <label style={fieldStyle}>
                    <Lock size={18} />
                    Xaqiiji PIN-ka

                    <input
                      className="auth-input"
                      required
                      type={showPin ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={4}
                      pattern="[0-9]{4}"
                      value={authForm.confirmPin}
                      onChange={e => updateAuth(
                        'confirmPin',
                        e.target.value.replace(/\D/g, '').slice(0, 4)
                      )}
                      placeholder="Ku celi PIN-kaaga"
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
                  className="auth-submit"
                  type="submit"
                  disabled={authLoading}
                >
                  {authLoading
                    ? 'Fadlan sug...'
                    : authMode === 'register'
                      ? 'Samee Akoon'
                      : 'Gal Akoonkayga'}
                </button>
              </form>

              <div className="auth-security">
                <ShieldCheck size={21} color="#167b78" />
                <br />
                PIN-kaaga ha la wadaagin qof kale. Telefoonka aad
                diiwaangeliso lama beddeli karo. Xogta akoonkaaga
                waxaa loo isticmaalaa ilaalinta codsiyada kirada.
              </div>
            </>
          )}
        </section>

        {/* Baabuurta iyo dalabka waxay muuqdaan marka macmiilku login yahay */}
        {customer && (
          <>
            <section id="cars" className="section">
              <div className="section-heading">
                <div>
                  <small>DUCAYSANE FLEET</small>
                  <h2>Baabuurta la heli karo</h2>
                </div>

                <span className="count">{visibleCars.length}</span>
              </div>

              <label className="search">
                <Search size={19} />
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
                          {first(car, ['description', 'details'], 'Baabuur diyaar u ah safarkaaga.')}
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
              </section>

              <section className="trust">
                <ShieldCheck size={27} />
                <div>
                  <strong>Dalab ammaan ah</strong>
                  <p>PIN-ka macmiilka iyo helitaanka baabuurka waxaa hubinaya Supabase.</p>
                </div>
              </section>
            </>
          )}
      </main>

      {/* BOOKING MODAL */}
      {selected && customer && (
        <div className="modal-backdrop" onClick={closeBooking}>
          <div className="booking-modal" onClick={e => e.stopPropagation()}>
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
              <strong>{customer.name}</strong>
              <br />
              <Phone size={14} /> {customer.phone}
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
                    24 saac kasta waa hal maalin. Saacad dheeraad ahi waxay
                    noqonaysaa maalin kale.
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

              {error && <div className="notice error">{error}</div>}

              <button className="submit" type="submit" disabled={checking}>
                {checking ? 'Fadlan sug, codsiga waa la dirayaa...' : 'Hubi & Dir Dalabka'}
              </button>

              {checking && (
                <p className="privacy">Baabuurka iyo PIN-ka ayaa la hubinayaa.</p>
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

      <nav className="bottom-nav">
        {customer && (
          <>
            <a href="#cars">
              <CarFront />
              <span>Baabuurta</span>
            </a>

            <a href="#account">
              <User />
              <span>Akoonkayga</span>
            </a>

            <a href="#my-requests">
              <CalendarDays />
              <span>Codsiyadayda</span>
            </a>
          </>
        )}

        {!customer && (
          <a href="#account">
            <User />
            <span>Gelitaan</span>
          </a>
        )}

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

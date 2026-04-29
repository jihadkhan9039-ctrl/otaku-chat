    // ================================
// MARKET PAGE
// ================================
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const WHATSAPP = process.env.REACT_APP_WHATSAPP || '+8801XXXXXXXXX';

export default function MarketPage() {
  const { user, refreshUser } = useAuth();
  const [paymentRequests, setPaymentRequests] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [txId, setTxId] = useState('');
  const [userNote, setUserNote] = useState('');
  const [lastDigits, setLastDigits] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [buyingWithStones, setBuyingWithStones] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      try {
        const res = await axios.get(`${API}/payment/my-requests`);
        setPaymentRequests(res.data);
      } catch {}
    };
    loadData();
  }, []);

  const openPaymentModal = (type, label, taka) => {
    setSelectedPlan({ type, label, taka });
    setTxId('');
    setUserNote('');
    setLastDigits('');
    setModalOpen(true);
  };

  const submitPayment = async () => {
    if (!txId.trim()) return toast.error('Transaction ID দাও');
    setSubmitting(true);
    try {
      const res = await axios.post(`${API}/payment/request`, {
        requestType: selectedPlan.type,
        whatsappTxId: txId,
        userNote: lastDigits ? `Last 3 digits: ${lastDigits}${userNote ? ' | ' + userNote : ''}` : userNote,
      });
      toast.success(res.data.message);
      setModalOpen(false);
      const req = await axios.get(`${API}/payment/my-requests`);
      setPaymentRequests(req.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit');
    } finally {
      setSubmitting(false);
    }
  };

  const buyPremiumWithStones = async () => {
    setBuyingWithStones(true);
    try {
      const res = await axios.post(`${API}/shop/buy-premium-stones`);
      toast.success(res.data.message + ' 👑');
      refreshUser();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    } finally {
      setBuyingWithStones(false);
    }
  };

  const statusColor = { pending: '#fbbf24', approved: 'var(--green)', rejected: 'var(--red)' };
  const statusIcon  = { pending: '⏳', approved: '✅', rejected: '❌' };

  const premiumPlans = [
    { type: 'premium_7days',  days: 7,  taka: 20,  label: '7 Days Premium',  icon: '⚡', popular: false },
    { type: 'premium_30days', days: 30, taka: 200, label: '30 Days Premium', icon: '🌟', popular: true  },
  ];

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: '20px 16px' }}>

      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <h1 style={{
          fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 900,
          background: 'var(--gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          marginBottom: 4,
        }}>💎 Market</h1>
        <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>Buy premium membership and magical stones</p>
      </div>

      {/* Balance */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
        <div className="card" style={{ padding: '12px 18px', flex: 1, minWidth: 130 }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Your Stones</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, color: 'var(--purple-glow)' }}>✨ {user?.magicalStones || 0}</div>
        </div>
        <div className="card" style={{ padding: '12px 18px', flex: 1, minWidth: 130 }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Premium Status</div>
          {user?.isPremium ? (
            <div>
              <span className="badge badge-premium">★ Premium Otaku</span>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                Expires: {new Date(user.premiumExpiresAt).toLocaleDateString()}
              </div>
            </div>
          ) : (
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 14, color: 'var(--text-muted)' }}>Not Premium</div>
          )}
        </div>
      </div>

      {/* Premium Plans */}
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 15, marginBottom: 12, color: 'var(--purple-glow)' }}>
        👑 Premium Plans
      </h2>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
        {premiumPlans.map(plan => (
          <div key={plan.type} className="card" style={{
            border: plan.popular ? '1px solid var(--border-glow)' : '1px solid var(--border)',
            boxShadow: plan.popular ? '0 0 20px rgba(124,58,237,0.12)' : 'none',
            padding: '16px 18px',
            position: 'relative',
          }}>
            {plan.popular && (
              <div style={{
                position: 'absolute', top: -10, left: 16,
                background: 'var(--gradient)', color: 'white',
                padding: '2px 12px', borderRadius: 100, fontSize: 10, fontWeight: 700,
              }}>BEST VALUE</div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 28 }}>{plan.icon}</span>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, color: 'var(--text)', marginBottom: 2 }}>{plan.label}</div>
                  <div style={{ fontSize: 18, fontWeight: 900, color: 'var(--purple-glow)' }}>৳{plan.taka}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Pay via bKash</div>
                </div>
              </div>
              <button className="btn btn-primary btn-sm" onClick={() => openPaymentModal(plan.type, plan.label, plan.taka)}>
                Buy Now
              </button>
            </div>
            <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
              {['Premium Otaku badge', 'VIP avatars', 'Unlimited custom avatars'].map(b => (
                <span key={b} style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                  <span style={{ color: 'var(--green)' }}>✓</span> {b}
                </span>
              ))}
            </div>
          </div>
        ))}

        {/* Stones with premium */}
        <div className="card" style={{ padding: '16px 18px', borderColor: 'rgba(251,191,36,0.25)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 28 }}>✨</span>
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, color: 'var(--text)', marginBottom: 2 }}>30 Days with Stones</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: 'var(--gold)' }}>250 ✨</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>You have: {user?.magicalStones || 0} stones</div>
              </div>
            </div>
            <button
              className="btn btn-sm"
              style={{ background: 'linear-gradient(135deg, #b45309, #d97706)', color: 'white', border: 'none' }}
              onClick={buyPremiumWithStones}
              disabled={buyingWithStones || (user?.magicalStones || 0) < 250}
            >
              {buyingWithStones ? '...' : (user?.magicalStones || 0) >= 250 ? '⚡ Activate' : `Need ${250 - (user?.magicalStones || 0)} more`}
            </button>
          </div>
        </div>

        {/* Stone Pack */}
        <div className="card" style={{ padding: '16px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 28 }}>💎</span>
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, color: 'var(--text)', marginBottom: 2 }}>100 Magical Stones</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: 'var(--purple-glow)' }}>৳65</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Pay via bKash</div>
              </div>
            </div>
            <button className="btn btn-outline btn-sm" onClick={() => openPaymentModal('stones_pack', '100 Magical Stones', 65)}>
              Buy Stones
            </button>
          </div>
        </div>
      </div>

      {/* Daily reminder */}
      <div className="card" style={{ background: 'rgba(124,58,237,0.05)', marginBottom: 20, padding: '14px 16px' }}>
        <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>
          💡 <strong style={{ color: 'var(--purple-light)' }}>Free tip:</strong> Daily claim করো <strong style={{ color: 'var(--neon)' }}>+3 Magical Stones</strong> free!
        </p>
      </div>

      {/* My Payment Requests */}
      {paymentRequests.length > 0 && (
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 15, marginBottom: 12, color: 'var(--purple-glow)' }}>
            📋 My Payment Requests
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {paymentRequests.map(req => (
              <div key={req._id} className="card" style={{ padding: '12px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 2 }}>
                      {req.requestType.replace(/_/g, ' ').toUpperCase()}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      ৳{req.amountTaka} · {new Date(req.createdAt).toLocaleDateString()}
                    </div>
                    {req.adminNote && (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Admin: {req.adminNote}</div>
                    )}
                  </div>
                  <div style={{ color: statusColor[req.status], fontWeight: 700, fontSize: 13 }}>
                    {statusIcon[req.status]} {req.status.toUpperCase()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Payment Modal — bottom sheet */}
      {modalOpen && selectedPlan && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.88)',
          display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
          zIndex: 1000,
        }} onClick={() => setModalOpen(false)}>
          <div
            className="card"
            style={{
              width: '100%', maxWidth: 560,
              borderRadius: '20px 20px 0 0',
              padding: '20px 18px 32px',
              maxHeight: '85vh',
              overflowY: 'auto',
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Handle bar */}
            <div style={{ width: 36, height: 4, background: 'var(--border)', borderRadius: 10, margin: '0 auto 16px' }} />

            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, marginBottom: 14, color: 'var(--purple-glow)' }}>
              💳 Payment Instructions
            </h3>

            {/* Order info */}
            <div style={{ background: 'rgba(124,58,237,0.08)', borderRadius: 12, border: '1px solid var(--border)', padding: 14, marginBottom: 14 }}>
              <p style={{ fontWeight: 700, fontSize: 12, marginBottom: 4 }}>📦 Order: {selectedPlan.label}</p>
              <p style={{ color: 'var(--purple-glow)', fontWeight: 900, fontSize: 20, marginBottom: 10 }}>৳{selectedPlan.taka}</p>
              <div style={{ fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.8 }}>
                <p>1. Send <strong style={{ color: 'var(--neon)' }}>৳{selectedPlan.taka}</strong> to our bKash:</p>
                <p style={{ fontWeight: 700, color: 'var(--green)', fontSize: 15, margin: '4px 0', letterSpacing: 1 }}>
                  {WHATSAPP}
                </p>
                <p>2. Screenshot the payment confirmation</p>
                <p>3. Enter the Transaction ID below</p>
                <p>4. Admin will verify within 24 hours</p>
              </div>
            </div>

            {/* Buttons — উপরে */}
            <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
              <button
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={submitPayment}
                disabled={submitting || !txId.trim()}
              >
                {submitting ? '...' : '📤 Submit Request'}
              </button>
              <button className="btn btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
            </div>

            {/* Transaction ID */}
            <div style={{ marginBottom: 10 }}>
              <label>Transaction ID / Reference *</label>
              <input
                value={txId}
                onChange={e => setTxId(e.target.value)}
                placeholder="e.g. TXN123456789"
                style={{ marginTop: 6 }}
              />
            </div>

            {/* Last 3 digits */}
            <div style={{ marginBottom: 10 }}>
              <label>Your Last 3 Digit Number</label>
              <input
                value={lastDigits}
                onChange={e => setLastDigits(e.target.value.slice(0, 3))}
                placeholder="e.g. 500"
                maxLength={3}
                style={{ marginTop: 6 }}
              />
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                যে নম্বর থেকে টাকা পাঠিয়েছ তার শেষ ৩ সংখ্যা
              </p>
            </div>

            {/* Optional note */}
            <div style={{ marginBottom: 8 }}>
              <label>Note (Optional)</label>
              <input
                value={userNote}
                onChange={e => setUserNote(e.target.value)}
                placeholder="Any additional info for the admin..."
                style={{ marginTop: 6 }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}            

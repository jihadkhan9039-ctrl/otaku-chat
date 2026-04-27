// ================================
// MARKET PAGE
// ================================
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

export default function MarketPage() {
  const { user, refreshUser } = useAuth();
  const [plans, setPlans] = useState([]);
  const [paymentRequests, setPaymentRequests] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [txId, setTxId] = useState('');
  const [userNote, setUserNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [buyingWithStones, setBuyingWithStones] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      try {
        const [plansRes, myReqs] = await Promise.all([
          axios.get(`${API}/payment/plans`),
          axios.get(`${API}/payment/my-requests`),
        ]);
        setPlans(plansRes.data);
        setPaymentRequests(myReqs.data);
      } catch {}
    };
    loadData();
  }, []);

  const openPaymentModal = (type, label, taka) => {
    setSelectedPlan({ type, label, taka });
    setTxId('');
    setUserNote('');
    setModalOpen(true);
  };

  const submitPayment = async () => {
    if (!txId.trim()) return toast.error('Please enter your WhatsApp transaction ID');
    setSubmitting(true);
    try {
      const res = await axios.post(`${API}/payment/request`, {
        requestType: selectedPlan.type,
        whatsappTxId: txId,
        userNote,
      });
      toast.success(res.data.message);
      setModalOpen(false);
      const req = await axios.get(`${API}/payment/my-requests`);
      setPaymentRequests(req.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit request');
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
      toast.error(err.response?.data?.message || 'Failed to purchase premium');
    } finally {
      setBuyingWithStones(false);
    }
  };

  const statusColor = { pending: '#fbbf24', approved: 'var(--green)', rejected: 'var(--red)' };
  const statusIcon = { pending: '⏳', approved: '✅', rejected: '❌' };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '32px 24px' }}>
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <h1 style={{
          fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 900,
          background: 'var(--gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          marginBottom: 8,
        }}>💎 Market</h1>
        <p style={{ color: 'var(--text-dim)' }}>Buy premium membership and magical stones</p>
      </div>

      {/* Balance */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 32, flexWrap: 'wrap' }}>
        <div className="card" style={{ padding: '16px 24px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Your Stones</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, color: 'var(--purple-glow)' }}>✨ {user?.magicalStones || 0}</div>
        </div>
        <div className="card" style={{ padding: '16px 24px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Premium Status</div>
          {user?.isPremium ? (
            <div>
              <span className="badge badge-premium">★ Premium Otaku</span>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
                Expires: {new Date(user.premiumExpiresAt).toLocaleDateString()}
              </div>
            </div>
          ) : (
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, color: 'var(--text-muted)' }}>Not Premium</div>
          )}
        </div>
      </div>

      {/* Premium Plans */}
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 16, color: 'var(--purple-glow)' }}>
        👑 Premium Plans
      </h2>
      
      <div className="grid-2" style={{ marginBottom: 32 }}>
        {/* Taka plans */}
        {[
          { type: 'premium_7days', days: 7, taka: 15, label: '7 Days Premium', icon: '⚡', popular: false },
          { type: 'premium_30days', days: 30, taka: 50, label: '30 Days Premium', icon: '🌟', popular: true },
        ].map(plan => (
          <div key={plan.type} className="card" style={{
            border: plan.popular ? '1px solid var(--border-glow)' : '1px solid var(--border)',
            boxShadow: plan.popular ? '0 0 25px rgba(124,58,237,0.15)' : 'none',
            position: 'relative',
            padding: 28,
            textAlign: 'center',
          }}>
            {plan.popular && (
              <div style={{
                position: 'absolute', top: -12, left: '50%', transform: 'translateX(-50%)',
                background: 'var(--gradient)', color: 'white',
                padding: '4px 16px', borderRadius: 100, fontSize: 12, fontWeight: 700,
              }}>BEST VALUE</div>
            )}
            <div style={{ fontSize: 40, marginBottom: 12 }}>{plan.icon}</div>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 8 }}>{plan.label}</h3>
            <div style={{ fontSize: 32, fontWeight: 900, color: 'var(--purple-glow)', marginBottom: 4 }}>
              ৳{plan.taka}
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 20 }}>
              Pay via WhatsApp
            </div>
            <ul style={{ listStyle: 'none', marginBottom: 24, textAlign: 'left' }}>
              {['Premium Otaku badge', 'Access to VIP avatars', 'Unlimited custom avatars', 'Support the platform'].map(b => (
                <li key={b} style={{ padding: '4px 0', fontSize: 14, color: 'var(--text-dim)', display: 'flex', gap: 8 }}>
                  <span style={{ color: 'var(--green)' }}>✓</span> {b}
                </li>
              ))}
            </ul>
            <button className="btn btn-primary w-full" onClick={() => openPaymentModal(plan.type, plan.label, plan.taka)}>
              Buy via WhatsApp
            </button>
          </div>
        ))}

        {/* Stones plan */}
        <div className="card" style={{ padding: 28, textAlign: 'center', borderColor: 'rgba(251,191,36,0.2)' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>✨</div>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 8 }}>30 Days with Stones</h3>
          <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--purple-glow)', marginBottom: 4 }}>250 ✨</div>
          <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 20 }}>Magical Stones</div>
          <div style={{ color: 'var(--text-dim)', fontSize: 13, marginBottom: 24 }}>
            You have: <strong style={{ color: 'var(--purple-glow)' }}>{user?.magicalStones || 0} stones</strong>
          </div>
          <button
            className="btn w-full"
            style={{
              background: 'linear-gradient(135deg, #b45309, #d97706)',
              color: 'white', border: 'none',
            }}
            onClick={buyPremiumWithStones}
            disabled={buyingWithStones || (user?.magicalStones || 0) < 250}
          >
            {buyingWithStones ? '...' : (user?.magicalStones || 0) >= 250 ? '⚡ Activate Premium' : `Need ${250 - (user?.magicalStones || 0)} more stones`}
          </button>
        </div>

        {/* Stone Pack */}
        <div className="card" style={{ padding: 28, textAlign: 'center' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>💎</div>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 8 }}>100 Magical Stones</h3>
          <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--purple-glow)', marginBottom: 4 }}>৳20</div>
          <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 20 }}>Pay via WhatsApp</div>
          <div style={{ color: 'var(--text-dim)', fontSize: 13, marginBottom: 24 }}>
            Spend in the avatar shop or save for premium!
          </div>
          <button
            className="btn btn-outline w-full"
            onClick={() => openPaymentModal('stones_pack', '100 Magical Stones', 20)}
          >
            Buy Stones
          </button>
        </div>
      </div>

      {/* Daily Reward Reminder */}
      <div className="card" style={{ background: 'rgba(124,58,237,0.05)', marginBottom: 32, textAlign: 'center', padding: 24 }}>
        <p style={{ color: 'var(--text-dim)', fontSize: 15 }}>
          💡 <strong style={{ color: 'var(--purple-light)' }}>Free tip:</strong> Visit the home page daily to claim your free <strong style={{ color: 'var(--neon)' }}>+3 Magical Stones</strong>!
        </p>
      </div>

      {/* My Payment Requests */}
      {paymentRequests.length > 0 && (
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 16, color: 'var(--purple-glow)' }}>
            📋 My Payment Requests
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {paymentRequests.map(req => (
              <div key={req._id} className="card" style={{ padding: '14px 20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>
                      {req.requestType.replace(/_/g, ' ').toUpperCase()}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                      ৳{req.amountTaka} · {new Date(req.createdAt).toLocaleDateString()}
                    </div>
                    {req.adminNote && (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                        Admin: {req.adminNote}
                      </div>
                    )}
                  </div>
                  <div style={{ color: statusColor[req.status], fontWeight: 700 }}>
                    {statusIcon[req.status]} {req.status.toUpperCase()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {modalOpen && selectedPlan && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 1000, padding: 20,
        }}
          onClick={() => setModalOpen(false)}
        >
          <div className="card card-glow" style={{ maxWidth: 480, width: '100%', padding: 32 }}
            onClick={e => e.stopPropagation()}
          >
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 20, marginBottom: 20, color: 'var(--purple-glow)' }}>
              💳 Payment Instructions
            </h3>

            <div className="card" style={{ background: 'rgba(124,58,237,0.1)', marginBottom: 20, padding: 20 }}>
              <p style={{ fontWeight: 700, marginBottom: 8 }}>📦 Order: {selectedPlan.label}</p>
              <p style={{ color: 'var(--purple-glow)', fontWeight: 900, fontSize: 24, marginBottom: 12 }}>৳{selectedPlan.taka}</p>
              <div style={{ fontSize: 14, color: 'var(--text-dim)', lineHeight: 1.8 }}>
                <p>1. Send <strong style={{ color: 'var(--neon)' }}>৳{selectedPlan.taka}</strong> to our WhatsApp:</p>
                <p style={{ fontFamily: 'var(--font-display)', color: 'var(--green)', fontSize: 18, margin: '8px 0' }}>
                  {process.env.REACT_APP_WHATSAPP || '+880XXXXXXXXXX'}
                </p>
                <p>2. Screenshot the payment confirmation</p>
                <p>3. Enter the Transaction ID below</p>
                <p>4. Admin will verify and credit your account within 24 hours</p>
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label>Transaction ID / Reference *</label>
              <input
                value={txId}
                onChange={e => setTxId(e.target.value)}
                placeholder="e.g. TXN123456789"
                style={{ marginTop: 6 }}
              />
            </div>

            <div style={{ marginBottom: 24 }}>
              <label>Note (optional)</label>
              <input
                value={userNote}
                onChange={e => setUserNote(e.target.value)}
                placeholder="Any additional info for the admin..."
                style={{ marginTop: 6 }}
              />
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={submitPayment} disabled={submitting || !txId.trim()}>
                {submitting ? '...' : '📤 Submit Request'}
              </button>
              <button className="btn btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ================================
// ADMIN PANEL - Full Control Center
// ================================
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// Helper: set admin auth header
const adminAxios = () => {
  const token = localStorage.getItem('otaku_admin_token');
  return axios.create({ headers: { Authorization: `Bearer ${token}` } });
};

// ─── Admin Login Screen ────────────────────────────────────
function AdminLogin({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await axios.post(`${API}/admin/login`, { username, password });
      localStorage.setItem('otaku_admin_token', res.data.token);
      onLogin();
      toast.success('Welcome, Admin! 🔐');
    } catch {
      toast.error('Invalid admin credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', background: 'var(--black)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }}>
      <div className="card card-glow" style={{ maxWidth: 400, width: '100%', padding: 40, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🔐</div>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 22, marginBottom: 8, color: 'var(--purple-glow)' }}>
          ADMIN PANEL
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 32 }}>Otaku Chat Control Center</p>
        <form onSubmit={handleLogin}>
          <div style={{ marginBottom: 16, textAlign: 'left' }}>
            <label>Username</label>
            <input value={username} onChange={e => setUsername(e.target.value)} placeholder="admin" style={{ marginTop: 6 }} />
          </div>
          <div style={{ marginBottom: 24, textAlign: 'left' }}>
            <label>Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" style={{ marginTop: 6 }} />
          </div>
          <button type="submit" className="btn btn-primary w-full" disabled={loading} style={{ justifyContent: 'center' }}>
            {loading ? 'Logging in...' : '🔓 Login'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Stats Dashboard ───────────────────────────────────────
function Dashboard() {
  const [stats, setStats] = useState(null);
  useEffect(() => {
    adminAxios().get(`${API}/admin/stats`).then(r => setStats(r.data)).catch(() => {});
  }, []);

  if (!stats) return <div className="flex-center" style={{ padding: 40 }}><div className="spinner" /></div>;

  const cards = [
    { icon: '👥', label: 'Total Users', value: stats.totalUsers, color: 'var(--purple-light)' },
    { icon: '👑', label: 'Premium Users', value: stats.premiumUsers, color: 'var(--gold)' },
    { icon: '🚫', label: 'Banned Users', value: stats.bannedUsers, color: 'var(--red)' },
    { icon: '💳', label: 'Pending Payments', value: stats.pendingPayments, color: '#fbbf24' },
    { icon: '🚩', label: 'Pending Reports', value: stats.totalReports, color: 'var(--red)' },
    { icon: '🛒', label: 'Shop Items', value: stats.totalItems, color: 'var(--neon-cyan)' },
  ];

  return (
    <div>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, marginBottom: 24, color: 'var(--purple-glow)' }}>
        📊 Dashboard
      </h2>
      <div className="grid-3" style={{ marginBottom: 32 }}>
        {cards.map(({ icon, label, value, color }) => (
          <div key={label} className="card" style={{ textAlign: 'center', padding: 24 }}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>{icon}</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, color, marginBottom: 4 }}>{value}</div>
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{label}</div>
          </div>
        ))}
      </div>

      <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 16, marginBottom: 16, color: 'var(--purple-glow)' }}>
        Recent Transactions
      </h3>
      <div className="card">
        {stats.recentTransactions.map(tx => (
          <div key={tx._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{tx.user?.name || 'Unknown'}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{tx.description}</div>
            </div>
            <div style={{ fontWeight: 700, color: tx.amount > 0 ? 'var(--green)' : 'var(--red)' }}>
              {tx.amount > 0 ? '+' : ''}{tx.amount} ✨
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── User Management ───────────────────────────────────────
function UserManagement() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [stonesAmount, setStonesAmount] = useState('');
  const [stonesReason, setStonesReason] = useState('');
  const [premiumDays, setPremiumDays] = useState('30');
  const [banReason, setBanReason] = useState('');

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await adminAxios().get(`${API}/admin/users?search=${search}&limit=30`);
      setUsers(res.data.users);
    } catch { toast.error('Failed to load users'); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadUsers(); }, []);

  const handleBanToggle = async (user) => {
    const newBanned = !user.isBanned;
    try {
      await adminAxios().put(`${API}/admin/users/${user._id}`, {
        isBanned: newBanned,
        banReason: newBanned ? (banReason || 'Banned by admin') : '',
      });
      toast.success(newBanned ? 'User banned' : 'User unbanned');
      loadUsers();
      if (selectedUser?._id === user._id) setSelectedUser({ ...selectedUser, isBanned: newBanned });
    } catch { toast.error('Failed to update ban'); }
  };

  const handleAddStones = async () => {
    if (!stonesAmount || !selectedUser) return;
    try {
      const res = await adminAxios().post(`${API}/admin/users/${selectedUser._id}/stones`, {
        amount: parseInt(stonesAmount), reason: stonesReason
      });
      toast.success(res.data.message);
      setStonesAmount(''); setStonesReason('');
      loadUsers();
    } catch { toast.error('Failed to update stones'); }
  };

  const handleGrantPremium = async () => {
    if (!selectedUser) return;
    try {
      const res = await adminAxios().post(`${API}/admin/users/${selectedUser._id}/premium`, { days: parseInt(premiumDays) });
      toast.success(res.data.message);
      loadUsers();
    } catch { toast.error('Failed to grant premium'); }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: selectedUser ? '1fr 360px' : '1fr', gap: 20 }}>
      <div>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, marginBottom: 20, color: 'var(--purple-glow)' }}>
          👥 User Management
        </h2>
        <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or email..." style={{ flex: 1 }} />
          <button className="btn btn-primary btn-sm" onClick={loadUsers}>Search</button>
        </div>
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--dark3)' }}>
                {['User', 'Stones', 'Premium', 'Status', 'Actions'].map(h => (
                  <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40 }}><div className="spinner" style={{ margin: '0 auto' }} /></td></tr>
              ) : users.map(u => (
                <tr key={u._id} style={{ borderBottom: '1px solid var(--border)', background: selectedUser?._id === u._id ? 'rgba(124,58,237,0.05)' : 'none' }}>
                  <td style={{ padding: '10px 14px' }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{u.name}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{u.email}</div>
                  </td>
                  <td style={{ padding: '10px 14px', color: 'var(--purple-glow)', fontWeight: 700 }}>✨ {u.magicalStones}</td>
                  <td style={{ padding: '10px 14px' }}>
                    {u.isPremium ? <span className="badge badge-premium" style={{ fontSize: 10 }}>★ ON</span>
                      : <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>}
                  </td>
                  <td style={{ padding: '10px 14px' }}>
                    <span style={{ color: u.isBanned ? 'var(--red)' : 'var(--green)', fontSize: 12, fontWeight: 600 }}>
                      {u.isBanned ? '🚫 Banned' : '✅ Active'}
                    </span>
                  </td>
                  <td style={{ padding: '10px 14px' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-outline btn-sm" onClick={() => setSelectedUser(u)} style={{ fontSize: 11 }}>Edit</button>
                      <button
                        className={`btn btn-sm ${u.isBanned ? 'btn-success' : 'btn-danger'}`}
                        style={{ fontSize: 11 }}
                        onClick={() => handleBanToggle(u)}
                      >
                        {u.isBanned ? 'Unban' : 'Ban'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Detail Panel */}
      {selectedUser && (
        <div>
          <div className="card card-glow" style={{ position: 'sticky', top: 80 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 16, color: 'var(--purple-glow)' }}>User Details</h3>
              <button onClick={() => setSelectedUser(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 18 }}>✕</button>
            </div>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>{selectedUser.name}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{selectedUser.email}</div>
              <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="stones-display" style={{ fontSize: 12 }}>✨ {selectedUser.magicalStones}</span>
                {selectedUser.isPremium && <span className="badge badge-premium" style={{ fontSize: 10 }}>★ Premium</span>}
                {selectedUser.isBanned && <span style={{ color: 'var(--red)', fontSize: 12 }}>🚫 Banned</span>}
              </div>
            </div>

            {/* Add/Remove Stones */}
            <div style={{ marginBottom: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
              <label style={{ marginBottom: 8, display: 'block' }}>✨ Add/Remove Stones</label>
              <input type="number" value={stonesAmount} onChange={e => setStonesAmount(e.target.value)}
                placeholder="Amount (+50 or -50)" style={{ marginBottom: 8 }} />
              <input value={stonesReason} onChange={e => setStonesReason(e.target.value)}
                placeholder="Reason" style={{ marginBottom: 10 }} />
              <button className="btn btn-primary btn-sm w-full" onClick={handleAddStones} style={{ justifyContent: 'center' }}>
                Apply Stones
              </button>
            </div>

            {/* Grant Premium */}
            <div style={{ marginBottom: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
              <label style={{ marginBottom: 8, display: 'block' }}>👑 Grant Premium</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="number" value={premiumDays} onChange={e => setPremiumDays(e.target.value)}
                  placeholder="Days" style={{ flex: 1 }} />
                <button className="btn btn-sm" style={{ background: 'var(--gold)', color: '#1a1000', border: 'none' }} onClick={handleGrantPremium}>
                  Grant
                </button>
              </div>
            </div>

            {/* Ban/Unban */}
            <div style={{ paddingTop: 16, borderTop: '1px solid var(--border)' }}>
              {!selectedUser.isBanned && (
                <input value={banReason} onChange={e => setBanReason(e.target.value)}
                  placeholder="Ban reason..." style={{ marginBottom: 10 }} />
              )}
              <button
                className={`btn btn-sm w-full ${selectedUser.isBanned ? 'btn-success' : 'btn-danger'}`}
                style={{ justifyContent: 'center' }}
                onClick={() => handleBanToggle(selectedUser)}
              >
                {selectedUser.isBanned ? '✅ Unban User' : '🚫 Ban User'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Shop Management ───────────────────────────────────────
function ShopManagement() {
  const [items, setItems] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', price: '', category: 'anime', isPremiumOnly: false, imageUrl: '' });
  const [saving, setSaving] = useState(false);

  const loadItems = () => adminAxios().get(`${API}/admin/shop`).then(r => setItems(r.data));
  useEffect(() => { loadItems(); }, []);

  const handleSubmit = async () => {
    if (!form.name || !form.price || !form.imageUrl) return toast.error('Name, price, and image URL required');
    setSaving(true);
    try {
      if (editItem) {
        await adminAxios().put(`${API}/admin/shop/${editItem._id}`, form);
        toast.success('Item updated!');
      } else {
        await adminAxios().post(`${API}/admin/shop`, form);
        toast.success('Item created!');
      }
      loadItems();
      setShowForm(false);
      setEditItem(null);
      setForm({ name: '', description: '', price: '', category: 'anime', isPremiumOnly: false, imageUrl: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save item');
    } finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this item?')) return;
    try {
      await adminAxios().delete(`${API}/admin/shop/${id}`);
      toast.success('Item deleted');
      loadItems();
    } catch { toast.error('Failed to delete'); }
  };

  const toggleActive = async (item) => {
    await adminAxios().put(`${API}/admin/shop/${item._id}`, { ...item, isActive: !item.isActive });
    loadItems();
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, color: 'var(--purple-glow)' }}>🛒 Shop Management</h2>
        <button className="btn btn-primary btn-sm" onClick={() => { setShowForm(true); setEditItem(null); setForm({ name: '', description: '', price: '', category: 'anime', isPremiumOnly: false, imageUrl: '' }); }}>
          + Add Item
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <div className="card card-glow" style={{ marginBottom: 24 }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 16, marginBottom: 20, color: 'var(--purple-glow)' }}>
            {editItem ? '✏️ Edit Item' : '➕ New Shop Item'}
          </h3>
          <div className="grid-2">
            <div>
              <label>Item Name *</label>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Nezuko Avatar" style={{ marginTop: 6, marginBottom: 16 }} />
              <label>Image URL *</label>
              <input value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://example.com/avatar.png" style={{ marginTop: 6, marginBottom: 16 }} />
              <label>Description</label>
              <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Item description..." style={{ marginTop: 6, marginBottom: 16 }} />
            </div>
            <div>
              <label>Price (Magical Stones) *</label>
              <input type="number" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} placeholder="e.g. 50" style={{ marginTop: 6, marginBottom: 16 }} />
              <label>Category</label>
              <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} style={{ marginTop: 6, marginBottom: 16 }}>
                {['anime', 'cool', 'vip', 'rare', 'premium', 'general'].map(c => (
                  <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
                ))}
              </select>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textTransform: 'none', marginTop: 8 }}>
                <input type="checkbox" checked={form.isPremiumOnly} onChange={e => setForm({ ...form, isPremiumOnly: e.target.checked })} style={{ width: 'auto' }} />
                <span style={{ color: 'var(--gold)', fontSize: 14 }}>👑 Premium Only</span>
              </label>
              {form.imageUrl && (
                <img src={form.imageUrl} alt="Preview" style={{ width: 80, height: 80, borderRadius: 10, objectFit: 'cover', marginTop: 16, border: '2px solid var(--border)' }} onError={e => e.target.style.display = 'none'} />
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            <button className="btn btn-primary" onClick={handleSubmit} disabled={saving}>{saving ? '...' : editItem ? '💾 Update' : '➕ Create'}</button>
            <button className="btn btn-outline" onClick={() => { setShowForm(false); setEditItem(null); }}>Cancel</button>
          </div>
        </div>
      )}

      {/* Items Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--dark3)' }}>
              {['Preview', 'Name', 'Price', 'Category', 'Premium', 'Status', 'Actions'].map(h => (
                <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map(item => (
              <tr key={item._id} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: '10px 14px' }}>
                  <img src={item.imageUrl} alt={item.name} style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover' }} />
                </td>
                <td style={{ padding: '10px 14px', fontWeight: 600, fontSize: 14 }}>{item.name}</td>
                <td style={{ padding: '10px 14px', color: 'var(--purple-glow)', fontWeight: 700 }}>✨ {item.price}</td>
                <td style={{ padding: '10px 14px', textTransform: 'capitalize', color: 'var(--text-dim)', fontSize: 13 }}>{item.category}</td>
                <td style={{ padding: '10px 14px' }}>{item.isPremiumOnly ? <span style={{ color: 'var(--gold)' }}>👑</span> : '—'}</td>
                <td style={{ padding: '10px 14px' }}>
                  <span style={{ color: item.isActive ? 'var(--green)' : 'var(--red)', fontSize: 12, fontWeight: 600 }}>
                    {item.isActive ? '✅ Active' : '❌ Hidden'}
                  </span>
                </td>
                <td style={{ padding: '10px 14px' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-outline btn-sm" style={{ fontSize: 11 }} onClick={() => { setEditItem(item); setForm({ name: item.name, description: item.description, price: item.price, category: item.category, isPremiumOnly: item.isPremiumOnly, imageUrl: item.imageUrl }); setShowForm(true); }}>Edit</button>
                    <button className="btn btn-sm" style={{ fontSize: 11, background: item.isActive ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)', color: item.isActive ? 'var(--red)' : 'var(--green)', border: `1px solid ${item.isActive ? 'rgba(239,68,68,0.3)' : 'rgba(16,185,129,0.3)'}` }} onClick={() => toggleActive(item)}>{item.isActive ? 'Hide' : 'Show'}</button>
                    <button className="btn btn-danger btn-sm" style={{ fontSize: 11 }} onClick={() => handleDelete(item._id)}>Del</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Payment Management ────────────────────────────────────
function PaymentManagement() {
  const [payments, setPayments] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [note, setNote] = useState('');

  const load = () => adminAxios().get(`${API}/admin/payments?status=${filter}`).then(r => setPayments(r.data));
  useEffect(() => { load(); }, [filter]);

  const approve = async (id) => {
    try {
      await adminAxios().post(`${API}/admin/payments/${id}/approve`, { adminNote: note || 'Approved' });
      toast.success('Payment approved!');
      setNote('');
      load();
    } catch { toast.error('Failed to approve'); }
  };

  const reject = async (id) => {
    try {
      await adminAxios().post(`${API}/admin/payments/${id}/reject`, { adminNote: note || 'Rejected' });
      toast.success('Payment rejected');
      setNote('');
      load();
    } catch { toast.error('Failed to reject'); }
  };

  return (
    <div>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, marginBottom: 20, color: 'var(--purple-glow)' }}>💳 Payment Requests</h2>
      <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        {['pending', 'approved', 'rejected', 'all'].map(s => (
          <button key={s} className={filter === s ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'} onClick={() => setFilter(s)} style={{ textTransform: 'capitalize' }}>{s}</button>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {payments.length === 0 && <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>No {filter} payments</div>}
        {payments.map(p => (
          <div key={p._id} className="card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>{p.user?.name} <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: 13 }}>({p.user?.email})</span></div>
                <div style={{ fontSize: 13, color: 'var(--text-dim)', marginBottom: 4 }}>
                  <strong>Type:</strong> {p.requestType} · <strong>Amount:</strong> ৳{p.amountTaka}
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-dim)', marginBottom: 4 }}>
                  <strong>Grant:</strong> {p.grantStones > 0 ? `+${p.grantStones} stones` : ''} {p.grantPremiumDays > 0 ? `+${p.grantPremiumDays} days premium` : ''}
                </div>
                {p.whatsappTxId && <div style={{ fontSize: 13, color: 'var(--neon-cyan)' }}>TX ID: {p.whatsappTxId}</div>}
                {p.userNote && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>Note: {p.userNote}</div>}
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>{new Date(p.createdAt).toLocaleString()}</div>
              </div>
              {p.status === 'pending' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 200 }}>
                  <input value={note} onChange={e => setNote(e.target.value)} placeholder="Admin note..." style={{ fontSize: 13 }} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-success btn-sm" style={{ flex: 1, justifyContent: 'center' }} onClick={() => approve(p._id)}>✅ Approve</button>
                    <button className="btn btn-danger btn-sm" style={{ flex: 1, justifyContent: 'center' }} onClick={() => reject(p._id)}>❌ Reject</button>
                  </div>
                </div>
              )}
              {p.status !== 'pending' && (
                <div style={{ color: p.status === 'approved' ? 'var(--green)' : 'var(--red)', fontWeight: 700 }}>
                  {p.status === 'approved' ? '✅ Approved' : '❌ Rejected'}
                  {p.adminNote && <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 400 }}>{p.adminNote}</div>}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Reports Management ────────────────────────────────────
function ReportsManagement() {
  const [reports, setReports] = useState([]);
  const [filter, setFilter] = useState('pending');

  const load = () => adminAxios().get(`${API}/admin/reports?status=${filter}`).then(r => setReports(r.data));
  useEffect(() => { load(); }, [filter]);

  const updateReport = async (id, status) => {
    try {
      await adminAxios().put(`${API}/admin/reports/${id}`, { status, adminNote: 'Reviewed by admin' });
      toast.success('Report updated');
      load();
    } catch { toast.error('Failed to update'); }
  };

  const banReportedUser = async (userId) => {
    try {
      await adminAxios().put(`${API}/admin/users/${userId}`, { isBanned: true, banReason: 'Banned after report review' });
      toast.success('User banned');
      load();
    } catch { toast.error('Failed to ban user'); }
  };

  return (
    <div>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, marginBottom: 20, color: 'var(--purple-glow)' }}>🚩 Reports</h2>
      <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        {['pending', 'reviewed', 'action_taken', 'dismissed', 'all'].map(s => (
          <button key={s} className={filter === s ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'} onClick={() => setFilter(s)} style={{ textTransform: 'capitalize', fontSize: 11 }}>{s.replace('_', ' ')}</button>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {reports.length === 0 && <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>No reports</div>}
        {reports.map(r => (
          <div key={r._id} className="card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div style={{ fontWeight: 600, marginBottom: 4, fontSize: 14 }}>
                  <span style={{ color: 'var(--text-dim)' }}>Reporter:</span> {r.reporter?.name} &nbsp;
                  <span style={{ color: 'var(--red)' }}>→ Reported:</span> {r.reported?.name}
                  {r.reported?.isBanned && <span style={{ color: 'var(--red)', marginLeft: 8, fontSize: 12 }}>🚫 Banned</span>}
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>Reason: <strong>{r.reason}</strong></div>
                {r.description && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{r.description}</div>}
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>{new Date(r.createdAt).toLocaleString()}</div>
              </div>
              {r.status === 'pending' && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button className="btn btn-danger btn-sm" style={{ fontSize: 11 }} onClick={() => banReportedUser(r.reported?._id)}>🚫 Ban User</button>
                  <button className="btn btn-sm btn-success" style={{ fontSize: 11 }} onClick={() => updateReport(r._id, 'dismissed')}>Dismiss</button>
                  <button className="btn btn-outline btn-sm" style={{ fontSize: 11 }} onClick={() => updateReport(r._id, 'reviewed')}>Mark Reviewed</button>
                </div>
              )}
              {r.status !== 'pending' && <div style={{ color: 'var(--text-muted)', fontSize: 13, fontStyle: 'italic' }}>{r.status}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── MAIN ADMIN PAGE ───────────────────────────────────────
export default function AdminPage() {
  const [isLoggedIn, setIsLoggedIn] = useState(!!localStorage.getItem('otaku_admin_token'));
  const [activeTab, setActiveTab] = useState('dashboard');

  if (!isLoggedIn) return <AdminLogin onLogin={() => setIsLoggedIn(true)} />;

  const tabs = [
    { id: 'dashboard', label: '📊 Dashboard' },
    { id: 'users', label: '👥 Users' },
    { id: 'shop', label: '🛒 Shop' },
    { id: 'payments', label: '💳 Payments' },
    { id: 'reports', label: '🚩 Reports' },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--black)', display: 'flex' }}>
      {/* Sidebar */}
      <div style={{
        width: 220, background: 'var(--dark)',
        borderRight: '1px solid var(--border)',
        padding: '24px 0',
        flexShrink: 0,
        position: 'sticky',
        top: 0,
        height: '100vh',
        overflowY: 'auto',
      }}>
        <div style={{ padding: '0 20px 24px', borderBottom: '1px solid var(--border)', marginBottom: 16 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 14, color: 'var(--purple-glow)', fontWeight: 900, letterSpacing: 1 }}>
            ⛩️ OTAKU ADMIN
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Control Center</div>
        </div>
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              width: '100%', textAlign: 'left',
              padding: '12px 20px',
              background: activeTab === tab.id ? 'rgba(124,58,237,0.15)' : 'none',
              border: 'none',
              borderLeft: activeTab === tab.id ? '3px solid var(--purple-light)' : '3px solid transparent',
              color: activeTab === tab.id ? 'var(--purple-light)' : 'var(--text-dim)',
              cursor: 'pointer',
              fontSize: 14,
              fontWeight: activeTab === tab.id ? 700 : 400,
              fontFamily: 'var(--font-body)',
              transition: 'all 0.2s',
            }}
          >
            {tab.label}
          </button>
        ))}
        <div style={{ padding: '24px 20px 0', borderTop: '1px solid var(--border)', marginTop: 24 }}>
          <button
            className="btn btn-danger btn-sm w-full"
            style={{ justifyContent: 'center' }}
            onClick={() => { localStorage.removeItem('otaku_admin_token'); setIsLoggedIn(false); }}
          >
            🚪 Logout
          </button>
          <a href="/" style={{ display: 'block', textAlign: 'center', color: 'var(--text-muted)', fontSize: 12, marginTop: 12, textDecoration: 'none' }}>
            ← Back to site
          </a>
        </div>
      </div>

      {/* Content */}
      <div style={{ flex: 1, padding: 32, overflowY: 'auto', maxHeight: '100vh' }}>
        {activeTab === 'dashboard' && <Dashboard />}
        {activeTab === 'users' && <UserManagement />}
        {activeTab === 'shop' && <ShopManagement />}
        {activeTab === 'payments' && <PaymentManagement />}
        {activeTab === 'reports' && <ReportsManagement />}
      </div>
    </div>
  );
}

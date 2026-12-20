// ================================
// ADMIN PANEL - with Quiz Management
// ================================
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { resolveMediaUrl } from '../utils/media';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const adminAxios = () => {
  const token = localStorage.getItem('otaku_admin_token');
  return axios.create({ headers: { Authorization: `Bearer ${token}` } });
};

// ─── Admin Login ───────────────────────────────────────────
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
    } catch { toast.error('Invalid admin credentials'); }
    finally { setLoading(false); }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div className="card card-glow" style={{ maxWidth: 380, width: '100%', padding: 32, textAlign: 'center' }}>
        <div style={{ fontSize: 44, marginBottom: 10 }}>🔐</div>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 20, marginBottom: 6, color: 'var(--purple-glow)' }}>ADMIN PANEL</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 28 }}>Otaku Chat Control Center</p>
        <form onSubmit={handleLogin}>
          <div style={{ marginBottom: 14, textAlign: 'left' }}>
            <label>Username</label>
            <input value={username} onChange={e => setUsername(e.target.value)} placeholder="admin" style={{ marginTop: 6 }} />
          </div>
          <div style={{ marginBottom: 20, textAlign: 'left' }}>
            <label>Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" style={{ marginTop: 6 }} />
          </div>
          <button type="submit" className="btn btn-primary w-full" disabled={loading} style={{ justifyContent: 'center' }}>
            {loading ? '...' : '🔓 Login'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Dashboard ─────────────────────────────────────────────
function Dashboard() {
  const [stats, setStats] = useState(null);
  useEffect(() => { adminAxios().get(`${API}/admin/stats`).then(r => setStats(r.data)).catch(() => {}); }, []);
  if (!stats) return <div className="flex-center" style={{ padding: 40 }}><div className="spinner" /></div>;
  const cards = [
    { icon: '👥', label: 'Total Users', value: stats.totalUsers, color: 'var(--purple-light)' },
    { icon: '👑', label: 'Premium', value: stats.premiumUsers, color: 'var(--gold)' },
    { icon: '🚫', label: 'Banned', value: stats.bannedUsers, color: 'var(--red)' },
    { icon: '💳', label: 'Pending Pay', value: stats.pendingPayments, color: '#fbbf24' },
    { icon: '🚩', label: 'Reports', value: stats.totalReports, color: 'var(--red)' },
    { icon: '🛒', label: 'Shop Items', value: stats.totalItems, color: 'var(--neon-cyan)' },
  ];
  return (
    <div>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 16, color: 'var(--purple-glow)' }}>📊 Dashboard</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 24 }}>
        {cards.map(({ icon, label, value, color }) => (
          <div key={label} className="card" style={{ textAlign: 'center', padding: '14px 8px' }}>
            <div style={{ fontSize: 22, marginBottom: 4 }}>{icon}</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, color, marginBottom: 2 }}>{value}</div>
            <div style={{ color: 'var(--text-muted)', fontSize: 10 }}>{label}</div>
          </div>
        ))}
      </div>
      <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 14, marginBottom: 12, color: 'var(--purple-glow)' }}>Recent Transactions</h3>
      <div className="card" style={{ padding: '8px 14px' }}>
        {stats.recentTransactions.map(tx => (
          <div key={tx._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{tx.user?.name || 'Unknown'}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{tx.description}</div>
            </div>
            <div style={{ fontWeight: 700, fontSize: 13, color: tx.amount > 0 ? 'var(--green)' : 'var(--red)' }}>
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
  const [tempBanHours, setTempBanHours] = useState('1');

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
    try {
      await adminAxios().put(`${API}/admin/users/${user._id}`, { isBanned: !user.isBanned, banReason: !user.isBanned ? (banReason || 'Banned by admin') : '' });
      toast.success(!user.isBanned ? 'User banned' : 'User unbanned');
      loadUsers();
    } catch { toast.error('Failed'); }
  };

  const handleTempBan = async () => {
    if (!selectedUser) return;
    try {
      await adminAxios().post(`${API}/admin/users/${selectedUser._id}/temp-ban`, { hours: parseInt(tempBanHours), reason: banReason || `Temporary ban for ${tempBanHours} hours` });
      toast.success(`Temp banned for ${tempBanHours}h`);
      loadUsers();
    } catch { toast.error('Failed'); }
  };

  const handleAddStones = async () => {
    if (!stonesAmount || !selectedUser) return;
    try {
      const res = await adminAxios().post(`${API}/admin/users/${selectedUser._id}/stones`, { amount: parseInt(stonesAmount), reason: stonesReason });
      toast.success(res.data.message);
      setStonesAmount(''); setStonesReason('');
      loadUsers();
    } catch { toast.error('Failed'); }
  };

  const handleGrantPremium = async () => {
    if (!selectedUser) return;
    try {
      const res = await adminAxios().post(`${API}/admin/users/${selectedUser._id}/premium`, { days: parseInt(premiumDays) });
      toast.success(res.data.message);
      loadUsers();
    } catch { toast.error('Failed'); }
  };

  return (
    <div>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 16, color: 'var(--purple-glow)' }}>👥 Users</h2>
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search..." style={{ flex: 1 }} />
        <button className="btn btn-primary btn-sm" onClick={loadUsers}>🔍</button>
      </div>
      {loading ? <div className="flex-center" style={{ padding: 40 }}><div className="spinner" /></div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {users.map(u => (
            <div key={u._id} className="card" style={{ padding: '12px 14px', cursor: 'pointer', border: selectedUser?._id === u._id ? '1px solid var(--border-glow)' : '1px solid var(--border)' }}
              onClick={() => setSelectedUser(selectedUser?._id === u._id ? null : u)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{u.name}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{u.email}</div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, color: 'var(--purple-glow)' }}>✨ {u.magicalStones}</span>
                    {u.isPremium && <span className="badge badge-premium" style={{ fontSize: 9 }}>★ Premium</span>}
                    <span style={{ fontSize: 11, color: u.isBanned ? 'var(--red)' : 'var(--green)' }}>{u.isBanned ? '🚫 Banned' : '✅ Active'}</span>
                  </div>
                </div>
                <span style={{ color: 'var(--text-muted)', fontSize: 18 }}>{selectedUser?._id === u._id ? '▲' : '▼'}</span>
              </div>
              {selectedUser?._id === u._id && (
                <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }} onClick={e => e.stopPropagation()}>
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 11 }}>✨ Add/Remove Stones</label>
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <input type="number" value={stonesAmount} onChange={e => setStonesAmount(e.target.value)} placeholder="+50 or -50" style={{ flex: 1, fontSize: 13 }} />
                      <button className="btn btn-primary btn-sm" onClick={handleAddStones}>Apply</button>
                    </div>
                    <input value={stonesReason} onChange={e => setStonesReason(e.target.value)} placeholder="Reason..." style={{ marginTop: 6, fontSize: 13 }} />
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 11 }}>👑 Grant Premium</label>
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <input type="number" value={premiumDays} onChange={e => setPremiumDays(e.target.value)} placeholder="Days" style={{ flex: 1, fontSize: 13 }} />
                      <button className="btn btn-sm" style={{ background: 'var(--gold)', color: '#1a1000', border: 'none' }} onClick={handleGrantPremium}>Grant</button>
                    </div>
                  </div>
                  <div style={{ marginBottom: 10 }}>
                    <label style={{ fontSize: 11 }}>🚫 Ban</label>
                    <input value={banReason} onChange={e => setBanReason(e.target.value)} placeholder="Ban reason..." style={{ marginTop: 6, marginBottom: 8, fontSize: 13 }} />
                    <button className="btn btn-sm" style={{ background: 'rgba(239,68,68,0.15)', color: 'var(--red)', border: '1px solid rgba(239,68,68,0.3)', fontSize: 12 }} onClick={() => handleBanToggle(u)}>
                      {u.isBanned ? '✅ Unban' : '🚫 Permanent Ban'}
                    </button>
                  </div>
                  <div>
                    <label style={{ fontSize: 11 }}>⏱ Temporary Ban</label>
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <select value={tempBanHours} onChange={e => setTempBanHours(e.target.value)} style={{ flex: 1, fontSize: 13 }}>
                        {['1', '2', '6', '12', '24', '48'].map(h => <option key={h} value={h}>{h} Hour{h > 1 ? 's' : ''}</option>)}
                      </select>
                      <button className="btn btn-sm" style={{ background: 'rgba(251,191,36,0.15)', color: 'var(--gold)', border: '1px solid rgba(251,191,36,0.3)', fontSize: 12 }} onClick={handleTempBan}>Temp Ban</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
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

  const loadItems = () => adminAxios().get(`${API}/admin/shop`).then(r => setItems(r.data)).catch(() => toast.error('Failed to load shop'));
  useEffect(() => { loadItems(); }, []);

  const handleSubmit = async () => {
    if (!form.name || !form.price || !form.imageUrl) return toast.error('Name, price, image required');
    setSaving(true);
    try {
      if (editItem) { await adminAxios().put(`${API}/admin/shop/${editItem._id}`, form); toast.success('Updated!'); }
      else { await adminAxios().post(`${API}/admin/shop`, form); toast.success('Created!'); }
      loadItems(); setShowForm(false); setEditItem(null);
      setForm({ name: '', description: '', price: '', category: 'anime', isPremiumOnly: false, imageUrl: '' });
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete?')) return;
    try {
      await adminAxios().delete(`${API}/admin/shop/${id}`);
      toast.success('Deleted');
      loadItems();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--purple-glow)' }}>🛒 Shop</h2>
        <button className="btn btn-primary btn-sm" onClick={() => { setShowForm(!showForm); setEditItem(null); }}>+ Add</button>
      </div>
      {showForm && (
        <div className="card card-glow" style={{ marginBottom: 16, padding: 16 }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 14, marginBottom: 14, color: 'var(--purple-glow)' }}>{editItem ? 'Edit Item' : 'New Item'}</h3>
          <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Item name *" style={{ marginBottom: 10 }} />
          <input value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })} placeholder="Image URL *" style={{ marginBottom: 10 }} />
          <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Description" style={{ marginBottom: 10 }} />
          <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
            <input type="number" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} placeholder="Price (stones) *" style={{ flex: 1 }} />
            <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} style={{ flex: 1 }}>
              {['anime', 'cool', 'vip', 'rare', 'premium', 'general'].map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, textTransform: 'none', cursor: 'pointer' }}>
            <input type="checkbox" checked={form.isPremiumOnly} onChange={e => setForm({ ...form, isPremiumOnly: e.target.checked })} style={{ width: 'auto' }} />
            <span style={{ color: 'var(--gold)', fontSize: 13 }}>👑 Premium Only</span>
          </label>
          {form.imageUrl && <img src={resolveMediaUrl(form.imageUrl)} alt="Preview" style={{ width: 60, height: 60, borderRadius: 8, objectFit: 'cover', marginBottom: 12 }} onError={e => e.target.style.display = 'none'} />}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={handleSubmit} disabled={saving}>{saving ? '...' : editItem ? 'Update' : 'Create'}</button>
            <button className="btn btn-outline btn-sm" onClick={() => { setShowForm(false); setEditItem(null); }}>Cancel</button>
          </div>
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {items.map(item => (
          <div key={item._id} className="card" style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src={resolveMediaUrl(item.imageUrl)} alt={item.name} style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{item.name}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>✨ {item.price} · {item.category} {item.isPremiumOnly ? '· 👑' : ''}</div>
              <div style={{ fontSize: 11, color: item.isActive ? 'var(--green)' : 'var(--red)' }}>{item.isActive ? '✅ Active' : '❌ Hidden'}</div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button className="btn btn-outline btn-sm" style={{ fontSize: 11 }} onClick={() => { setEditItem(item); setForm({ name: item.name, description: item.description || '', price: item.price, category: item.category, isPremiumOnly: item.isPremiumOnly, imageUrl: item.imageUrl }); setShowForm(true); }}>✏️</button>
              <button className="btn btn-sm" style={{ fontSize: 11, background: 'rgba(239,68,68,0.1)', color: 'var(--red)', border: '1px solid rgba(239,68,68,0.3)' }} onClick={() => handleDelete(item._id)}>🗑</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Payment Management ────────────────────────────────────
function PaymentManagement() {
  const [payments, setPayments] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [notes, setNotes] = useState({});
  const load = () => adminAxios().get(`${API}/admin/payments?status=${filter}`).then(r => setPayments(r.data)).catch(() => toast.error('Failed to load payments'));
  useEffect(() => { load(); }, [filter]);
  const clearNote = (id) => setNotes(prev => { const next = { ...prev }; delete next[id]; return next; });
  const approve = async (id) => {
    try {
      await adminAxios().post(`${API}/admin/payments/${id}/approve`, { adminNote: notes[id] || 'Approved' });
      toast.success('Approved!');
      clearNote(id);
      load();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };
  const reject = async (id) => {
    try {
      await adminAxios().post(`${API}/admin/payments/${id}/reject`, { adminNote: notes[id] || 'Rejected' });
      toast.success('Rejected');
      clearNote(id);
      load();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };
  return (
    <div>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 16, color: 'var(--purple-glow)' }}>💳 Payments</h2>
      <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
        {['pending', 'approved', 'rejected', 'all'].map(s => (
          <button key={s} className={filter === s ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'} onClick={() => setFilter(s)} style={{ textTransform: 'capitalize', fontSize: 12 }}>{s}</button>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {payments.length === 0 && <div className="card" style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)' }}>No {filter} payments</div>}
        {payments.map(p => (
          <div key={p._id} className="card" style={{ padding: 14 }}>
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>{p.user?.name}</div>
            <div style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 4 }}>{p.requestType} · ৳{p.amountTaka}{p.grantStones > 0 && ` · +${p.grantStones} stones`}{p.grantPremiumDays > 0 && ` · +${p.grantPremiumDays}d premium`}</div>
            {p.whatsappTxId && <div style={{ fontSize: 12, color: 'var(--neon-cyan)', marginBottom: 4 }}>TX: {p.whatsappTxId}</div>}
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 10 }}>{new Date(p.createdAt).toLocaleString()}</div>
            {p.status === 'pending' && (
              <div>
                <input value={notes[p._id] || ''} onChange={e => setNotes(prev => ({ ...prev, [p._id]: e.target.value }))} placeholder="Admin note..." style={{ marginBottom: 8, fontSize: 13 }} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-sm" style={{ flex: 1, justifyContent: 'center', background: 'rgba(16,185,129,0.15)', color: 'var(--green)', border: '1px solid rgba(16,185,129,0.3)' }} onClick={() => approve(p._id)}>✅ Approve</button>
                  <button className="btn btn-sm" style={{ flex: 1, justifyContent: 'center', background: 'rgba(239,68,68,0.15)', color: 'var(--red)', border: '1px solid rgba(239,68,68,0.3)' }} onClick={() => reject(p._id)}>❌ Reject</button>
                </div>
              </div>
            )}
            {p.status !== 'pending' && <div style={{ color: p.status === 'approved' ? 'var(--green)' : 'var(--red)', fontWeight: 700, fontSize: 13 }}>{p.status === 'approved' ? '✅ Approved' : '❌ Rejected'}{p.adminNote && <span style={{ color: 'var(--text-muted)', fontWeight: 400, marginLeft: 8 }}>{p.adminNote}</span>}</div>}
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
  const load = () => adminAxios().get(`${API}/admin/reports?status=${filter}`).then(r => setReports(r.data)).catch(() => toast.error('Failed to load reports'));
  useEffect(() => { load(); }, [filter]);
  const updateReport = async (id, status, adminNote) => {
    try {
      await adminAxios().put(`${API}/admin/reports/${id}`, { status, adminNote: adminNote || 'Reviewed by admin' });
      toast.success('Updated');
      load();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };
  const handleBan = async (report, hours) => {
    const userId = report.reported?._id;
    if (!userId) return toast.error('Reported user not found');
    try {
      if (hours) {
        await adminAxios().post(`${API}/admin/users/${userId}/temp-ban`, { hours, reason: 'Banned after report review' });
        toast.success(`Temp banned ${hours}h`);
      } else {
        await adminAxios().put(`${API}/admin/users/${userId}`, { isBanned: true, banReason: 'Banned after report review' });
        toast.success('Perm banned');
      }
      // Mark the report as action taken (ban already applied even if this fails)
      try {
        await adminAxios().put(`${API}/admin/reports/${report._id}`, {
          status: 'action_taken',
          adminNote: hours ? `Temp banned for ${hours}h` : 'Permanently banned',
        });
      } catch {}
      load();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };
  return (
    <div>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 16, color: 'var(--purple-glow)' }}>🚩 Reports</h2>
      <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
        {['pending', 'reviewed', 'action_taken', 'dismissed', 'all'].map(s => (
          <button key={s} className={filter === s ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'} onClick={() => setFilter(s)} style={{ textTransform: 'capitalize', fontSize: 11 }}>{s.replace('_', ' ')}</button>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {reports.length === 0 && <div className="card" style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)' }}>No reports</div>}
        {reports.map(r => (
          <div key={r._id} className="card" style={{ padding: 14 }}>
            <div style={{ fontSize: 13, marginBottom: 4 }}><span style={{ color: 'var(--text-dim)' }}>By:</span> <strong>{r.reporter?.name || 'Guest'}</strong><span style={{ color: 'var(--red)', margin: '0 6px' }}>→</span><strong>{r.reported?.name || 'Unknown'}</strong></div>
            <div style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 8 }}>Reason: <strong>{r.reason}</strong></div>
            {r.description && (
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 4 }}>Details: {r.description}</div>
            )}
            {r.reportedMessage && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8, fontStyle: 'italic' }}>Message: "{r.reportedMessage}"</div>
            )}
            {r.status === 'pending' && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className="btn btn-sm" style={{ fontSize: 11, background: 'rgba(239,68,68,0.15)', color: 'var(--red)', border: '1px solid rgba(239,68,68,0.3)' }} onClick={() => handleBan(r, null)}>🚫 Perm Ban</button>
                <button className="btn btn-sm" style={{ fontSize: 11, background: 'rgba(251,191,36,0.15)', color: 'var(--gold)', border: '1px solid rgba(251,191,36,0.3)' }} onClick={() => handleBan(r, 1)}>⏱ 1h</button>
                <button className="btn btn-sm" style={{ fontSize: 11, background: 'rgba(251,191,36,0.15)', color: 'var(--gold)', border: '1px solid rgba(251,191,36,0.3)' }} onClick={() => handleBan(r, 24)}>⏱ 24h</button>
                <button className="btn btn-sm" style={{ fontSize: 11, background: 'rgba(16,185,129,0.15)', color: 'var(--green)', border: '1px solid rgba(16,185,129,0.3)' }} onClick={() => updateReport(r._id, 'dismissed')}>Dismiss</button>
              </div>
            )}
            {r.status !== 'pending' && <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{r.status}{r.adminNote ? ` — ${r.adminNote}` : ''}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Word Filter ───────────────────────────────────────────
function WordFilter() {
  const [words, setWords] = useState([]);
  const [newWord, setNewWord] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => { adminAxios().get(`${API}/admin/blocked-words`).then(r => setWords(r.data.words || [])).catch(() => {}); }, []);
  const addWord = () => { const w = newWord.trim().toLowerCase(); if (!w || words.includes(w)) { setNewWord(''); return; } setWords([...words, w]); setNewWord(''); };
  const removeWord = (word) => setWords(words.filter(w => w !== word));
  const saveWords = async () => { setSaving(true); try { await adminAxios().post(`${API}/admin/blocked-words`, { words }); toast.success('Saved! ✅'); } catch { toast.error('Failed'); } finally { setSaving(false); } };
  return (
    <div>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 8, color: 'var(--purple-glow)' }}>🔤 Word Filter</h2>
      <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 16 }}>এই words গুলো chat এ use হলে partner এর কাছে <strong style={{ color: 'var(--neon)' }}>***</strong> দেখাবে।</p>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input value={newWord} onChange={e => setNewWord(e.target.value)} onKeyDown={e => e.key === 'Enter' && addWord()} placeholder="Word add করো..." style={{ flex: 1 }} />
        <button className="btn btn-primary btn-sm" onClick={addWord}>Add</button>
      </div>
      {words.length === 0 ? <div className="card" style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)', marginBottom: 16 }}>কোনো blocked word নেই</div> : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {words.map(word => (
            <div key={word} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 20, padding: '4px 10px' }}>
              <span style={{ fontSize: 13, color: 'var(--text)' }}>{word}</span>
              <button onClick={() => removeWord(word)} style={{ background: 'none', border: 'none', color: 'var(--red)', cursor: 'pointer', fontSize: 14, padding: 0 }}>✕</button>
            </div>
          ))}
        </div>
      )}
      <button className="btn btn-primary w-full" onClick={saveWords} disabled={saving} style={{ justifyContent: 'center' }}>{saving ? '...' : '💾 Save Word Filter'}</button>
    </div>
  );
}

// ─── Quiz Management ───────────────────────────────────────
function QuizManagement() {
  const [quizTab, setQuizTab] = useState('daily');
  return (
    <div>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 16, color: 'var(--purple-glow)' }}>🎯 Quiz Management</h2>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button className={quizTab === 'daily' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'} onClick={() => setQuizTab('daily')}>📅 Daily Quiz</button>
        <button className={quizTab === 'zone' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'} onClick={() => setQuizTab('zone')}>🎯 Quiz Zone</button>
      </div>
      {quizTab === 'daily' && <DailyQuizAdmin />}
      {quizTab === 'zone' && <QuizZoneAdmin />}
    </div>
  );
}

// ── Daily Quiz Admin ─────────────────────────────────────
function DailyQuizAdmin() {
  const [quizzes, setQuizzes] = useState([]);
  const bdDate = () => { const now = new Date(); const bd = new Date(now.getTime() + 6 * 60 * 60 * 1000); return bd.toISOString().split('T')[0]; };
const [date, setDate] = useState(bdDate());
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ question: '', options: { A: '', B: '', C: '', D: '' }, correctAnswer: 'A', stoneReward: 3 });
  const [saving, setSaving] = useState(false);

  const load = () => adminAxios().get(`${API}/admin/quiz/daily?date=${date}`).then(r => setQuizzes(r.data)).catch(() => {});
  useEffect(() => { load(); }, [date]);

  const handleCreate = async () => {
    if (!form.question || !form.options.A || !form.options.B || !form.options.C || !form.options.D) return toast.error('সব field fill করো!');
    setSaving(true);
    try {
      await adminAxios().post(`${API}/admin/quiz/daily`, { ...form, quizDate: date });
      toast.success('Quiz created! 🎉');
      setShowForm(false);
      setForm({ question: '', options: { A: '', B: '', C: '', D: '' }, correctAnswer: 'A', stoneReward: 3 });
      load();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete?')) return;
    try {
      await adminAxios().delete(`${API}/admin/quiz/daily/${id}`);
      toast.success('Deleted');
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete');
    }
  };

  const handleToggle = async (quiz) => {
    try {
      await adminAxios().put(`${API}/admin/quiz/daily/${quiz._id}`, { isActive: !quiz.isActive });
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, alignItems: 'center' }}>
        <input type="date" value={date} onChange={e => setDate(e.target.value)} style={{ flex: 1 }} />
        <button className="btn btn-primary btn-sm" onClick={() => setShowForm(!showForm)}>+ Add</button>
      </div>

      {showForm && (
        <div className="card card-glow" style={{ padding: 16, marginBottom: 16 }}>
          <h4 style={{ color: 'var(--purple-glow)', marginBottom: 12, fontSize: 14 }}>নতুন Quiz ({date})</h4>
          <textarea value={form.question} onChange={e => setForm({ ...form, question: e.target.value })} placeholder="প্রশ্ন লিখো *" rows={2} style={{ marginBottom: 10, resize: 'vertical', fontFamily: 'var(--font-body)', fontSize: 13 }} />
          {['A', 'B', 'C', 'D'].map(opt => (
            <div key={opt} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: form.correctAnswer === opt ? 'var(--green)' : 'var(--text-muted)', minWidth: 20 }}>{opt}.</span>
              <input value={form.options[opt]} onChange={e => setForm({ ...form, options: { ...form.options, [opt]: e.target.value } })} placeholder={`Option ${opt} *`} style={{ flex: 1, fontSize: 13 }} />
              <button onClick={() => setForm({ ...form, correctAnswer: opt })} style={{
                padding: '4px 8px', borderRadius: 6, fontSize: 11, border: 'none', cursor: 'pointer',
                background: form.correctAnswer === opt ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.05)',
                color: form.correctAnswer === opt ? 'var(--green)' : 'var(--text-muted)',
              }}>✅</button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 10, marginBottom: 12, alignItems: 'center' }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>Stone Reward:</label>
            <input type="number" value={form.stoneReward} onChange={e => setForm({ ...form, stoneReward: parseInt(e.target.value) })} style={{ width: 80, fontSize: 13 }} />
            <span style={{ fontSize: 12, color: 'var(--gold)' }}>✨ stones</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={handleCreate} disabled={saving}>{saving ? '...' : 'Create Quiz'}</button>
            <button className="btn btn-outline btn-sm" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </div>
      )}

      {quizzes.length === 0 && <div className="card" style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>এই তারিখে কোনো quiz নেই</div>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {quizzes.map((q, i) => (
          <div key={q._id} className="card" style={{ padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--purple-light)', fontWeight: 700 }}>Q{i + 1}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <span style={{ fontSize: 11, color: 'var(--gold)' }}>+{q.stoneReward}✨</span>
                <button onClick={() => handleToggle(q)} style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, border: 'none', cursor: 'pointer', background: q.isActive ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)', color: q.isActive ? 'var(--green)' : 'var(--red)' }}>
                  {q.isActive ? 'Active' : 'Hidden'}
                </button>
                <button onClick={() => handleDelete(q._id)} style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, border: 'none', cursor: 'pointer', background: 'rgba(239,68,68,0.15)', color: 'var(--red)' }}>🗑</button>
              </div>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text)', marginBottom: 8 }}>{q.question}</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
              {['A', 'B', 'C', 'D'].map(opt => (
                <div key={opt} style={{ fontSize: 11, padding: '4px 8px', borderRadius: 6, background: q.correctAnswer === opt ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.04)', border: q.correctAnswer === opt ? '1px solid rgba(16,185,129,0.3)' : '1px solid var(--border)', color: q.correctAnswer === opt ? 'var(--green)' : 'var(--text-muted)' }}>
                  {opt}. {q.options[opt]}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Quiz Zone Admin ──────────────────────────────────────
function QuizZoneAdmin() {
  const [zones, setZones] = useState([]);
  const [selectedZone, setSelectedZone] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [showZoneForm, setShowZoneForm] = useState(false);
  const [showQForm, setShowQForm] = useState(false);
  const [zoneForm, setZoneForm] = useState({ title: '', description: '', prize: 'Crunchyroll Premium', prizePremiumDays: 30, startTime: '', status: 'inactive' });
  const [qForm, setQForm] = useState({ question: '', options: { A: '', B: '', C: '', D: '' }, correctAnswer: 'A' });
  const [saving, setSaving] = useState(false);

  const loadZones = () => adminAxios().get(`${API}/admin/quiz/zone`).then(r => setZones(r.data)).catch(() => {});
  const loadQuestions = (zoneId) => adminAxios().get(`${API}/admin/quiz/zone/${zoneId}/questions`).then(r => setQuestions(r.data)).catch(() => {});

  useEffect(() => { loadZones(); }, []);
  useEffect(() => { if (selectedZone) loadQuestions(selectedZone._id); }, [selectedZone]);

  const createZone = async () => {
    if (!zoneForm.title) return toast.error('Title দাও!');
    setSaving(true);
    try {
      await adminAxios().post(`${API}/admin/quiz/zone`, zoneForm);
      toast.success('Zone created!');
      setShowZoneForm(false);
      setZoneForm({ title: '', description: '', prize: 'Crunchyroll Premium', prizePremiumDays: 30, startTime: '', status: 'inactive' });
      loadZones();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const updateZoneStatus = async (zone, status) => {
    try {
      const res = await adminAxios().put(`${API}/admin/quiz/zone/${zone._id}`, { status });
      toast.success(`Status: ${status}`);
      loadZones();
      if (selectedZone?._id === zone._id) setSelectedZone({ ...zone, status, ...(res.data?.zone || {}) });
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };

  const addQuestion = async () => {
    if (!selectedZone) return;
    if (!qForm.question || !qForm.options.A || !qForm.options.B || !qForm.options.C || !qForm.options.D) return toast.error('সব field fill করো!');
    setSaving(true);
    try {
      await adminAxios().post(`${API}/admin/quiz/zone/${selectedZone._id}/questions`, qForm);
      toast.success('Question added!');
      setShowQForm(false);
      setQForm({ question: '', options: { A: '', B: '', C: '', D: '' }, correctAnswer: 'A' });
      loadQuestions(selectedZone._id);
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const deleteQuestion = async (qId) => {
    if (!window.confirm('Delete?')) return;
    try {
      await adminAxios().delete(`${API}/admin/quiz/zone/${selectedZone._id}/questions/${qId}`);
      toast.success('Deleted');
      loadQuestions(selectedZone._id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete');
    }
  };

  const statusColors = { inactive: 'var(--text-muted)', scheduled: '#fbbf24', active: 'var(--green)', ended: 'var(--red)' };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
        <span style={{ fontSize: 13, color: 'var(--text-dim)' }}>Quiz Zone Events</span>
        <button className="btn btn-primary btn-sm" onClick={() => setShowZoneForm(!showZoneForm)}>+ New Event</button>
      </div>

      {showZoneForm && (
        <div className="card card-glow" style={{ padding: 16, marginBottom: 16 }}>
          <h4 style={{ color: 'var(--purple-glow)', marginBottom: 12, fontSize: 14 }}>নতুন Quiz Zone Event</h4>
          <input value={zoneForm.title} onChange={e => setZoneForm({ ...zoneForm, title: e.target.value })} placeholder="Event title *" style={{ marginBottom: 10 }} />
          <input value={zoneForm.description} onChange={e => setZoneForm({ ...zoneForm, description: e.target.value })} placeholder="Description" style={{ marginBottom: 10 }} />
          <input value={zoneForm.prize} onChange={e => setZoneForm({ ...zoneForm, prize: e.target.value })} placeholder="Prize name" style={{ marginBottom: 10 }} />
          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <input type="number" value={zoneForm.prizePremiumDays} onChange={e => setZoneForm({ ...zoneForm, prizePremiumDays: parseInt(e.target.value) })} placeholder="Premium days" style={{ flex: 1 }} />
            <select value={zoneForm.status} onChange={e => setZoneForm({ ...zoneForm, status: e.target.value })} style={{ flex: 1 }}>
              {['inactive', 'scheduled', 'active'].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div style={{ marginBottom: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4, display: 'block' }}>Start Time (scheduled হলে)</label>
            <input type="datetime-local" value={zoneForm.startTime} onChange={e => setZoneForm({ ...zoneForm, startTime: e.target.value })} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={createZone} disabled={saving}>{saving ? '...' : 'Create'}</button>
            <button className="btn btn-outline btn-sm" onClick={() => setShowZoneForm(false)}>Cancel</button>
          </div>
        </div>
      )}

      {/* Zone list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
        {zones.map(zone => (
          <div key={zone._id} className="card" style={{ padding: 14, border: selectedZone?._id === zone._id ? '1px solid var(--border-glow)' : '1px solid var(--border)', cursor: 'pointer' }}
            onClick={() => setSelectedZone(selectedZone?._id === zone._id ? null : zone)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{zone.title}</div>
                <div style={{ fontSize: 11, color: statusColors[zone.status] || 'var(--text-muted)', marginTop: 2 }}>● {zone.status} | 🏆 {zone.prize}</div>
              </div>
              <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>{selectedZone?._id === zone._id ? '▲' : '▼'}</span>
            </div>

            {selectedZone?._id === zone._id && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }} onClick={e => e.stopPropagation()}>
                {/* Status controls */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                  {['inactive', 'scheduled', 'active', 'ended'].map(s => (
                    <button key={s} onClick={() => updateZoneStatus(zone, s)} style={{
                      fontSize: 11, padding: '4px 10px', borderRadius: 6, border: 'none', cursor: 'pointer',
                      background: zone.status === s ? 'rgba(56,189,248,0.3)' : 'rgba(255,255,255,0.05)',
                      color: zone.status === s ? 'var(--purple-light)' : 'var(--text-muted)',
                    }}>{s}</button>
                  ))}
                </div>

                {/* Questions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>Questions ({questions.length})</span>
                  <button className="btn btn-primary btn-sm" style={{ fontSize: 11 }} onClick={() => setShowQForm(!showQForm)}>+ Add Q</button>
                </div>

                {showQForm && (
                  <div className="card" style={{ padding: 12, marginBottom: 10 }}>
                    <textarea value={qForm.question} onChange={e => setQForm({ ...qForm, question: e.target.value })} placeholder="প্রশ্ন *" rows={2} style={{ marginBottom: 8, resize: 'vertical', fontSize: 13, fontFamily: 'var(--font-body)' }} />
                    {['A', 'B', 'C', 'D'].map(opt => (
                      <div key={opt} style={{ display: 'flex', gap: 6, marginBottom: 6, alignItems: 'center' }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: qForm.correctAnswer === opt ? 'var(--green)' : 'var(--text-muted)', minWidth: 18 }}>{opt}.</span>
                        <input value={qForm.options[opt]} onChange={e => setQForm({ ...qForm, options: { ...qForm.options, [opt]: e.target.value } })} placeholder={`Option ${opt}`} style={{ flex: 1, fontSize: 12 }} />
                        <button onClick={() => setQForm({ ...qForm, correctAnswer: opt })} style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, border: 'none', cursor: 'pointer', background: qForm.correctAnswer === opt ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.05)', color: qForm.correctAnswer === opt ? 'var(--green)' : 'var(--text-muted)' }}>✅</button>
                      </div>
                    ))}
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <button className="btn btn-primary btn-sm" onClick={addQuestion} disabled={saving}>{saving ? '...' : 'Add'}</button>
                      <button className="btn btn-outline btn-sm" onClick={() => setShowQForm(false)}>Cancel</button>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {questions.map((q, i) => (
                    <div key={q._id} style={{ padding: '8px 10px', background: 'rgba(255,255,255,0.03)', borderRadius: 8, border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={{ fontSize: 11, color: 'var(--purple-light)' }}>Q{i + 1}</span>
                        <button onClick={() => deleteQuestion(q._id)} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, border: 'none', cursor: 'pointer', background: 'rgba(239,68,68,0.15)', color: 'var(--red)' }}>🗑</button>
                      </div>
                      <p style={{ fontSize: 12, color: 'var(--text)', margin: 0 }}>{q.question}</p>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3, marginTop: 6 }}>
                        {['A', 'B', 'C', 'D'].map(opt => (
                          <div key={opt} style={{ fontSize: 10, padding: '3px 6px', borderRadius: 4, background: q.correctAnswer === opt ? 'rgba(16,185,129,0.12)' : 'rgba(255,255,255,0.03)', border: q.correctAnswer === opt ? '1px solid rgba(16,185,129,0.25)' : '1px solid var(--border)', color: q.correctAnswer === opt ? 'var(--green)' : 'var(--text-muted)' }}>
                            {opt}. {q.options[opt]}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Leaderboard */}
                {zone.leaderboard?.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <p style={{ fontSize: 12, color: 'var(--gold)', marginBottom: 6 }}>🏆 Leaderboard</p>
                    {zone.leaderboard.map((e, i) => (
                      <div key={i} style={{ fontSize: 12, padding: '4px 0', color: 'var(--text-dim)' }}>
                        {['🥇', '🥈', '🥉'][i]} {e.name} — Score: {e.score} | Time: {e.timeTaken}s
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        {zones.length === 0 && <div className="card" style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>কোনো Quiz Zone event নেই</div>}
      </div>
    </div>
  );
}

// ─── MAIN ADMIN PAGE ───────────────────────────────────────
export default function AdminPage() {
  const [isLoggedIn, setIsLoggedIn] = useState(!!localStorage.getItem('otaku_admin_token'));
  const [activeTab, setActiveTab] = useState('dashboard');
  const [menuOpen, setMenuOpen] = useState(false);

  if (!isLoggedIn) return <AdminLogin onLogin={() => setIsLoggedIn(true)} />;

  const tabs = [
    { id: 'dashboard', label: '📊 Dashboard' },
    { id: 'users', label: '👥 Users' },
    { id: 'shop', label: '🛒 Shop' },
    { id: 'payments', label: '💳 Payments' },
    { id: 'reports', label: '🚩 Reports' },
    { id: 'wordfilter', label: '🔤 Word Filter' },
    { id: 'quiz', label: '🎯 Quiz' },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-gradient)' }}>
      <div style={{ background: 'var(--dark2)', borderBottom: '1px solid var(--border)', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'sticky', top: 0, zIndex: 100 }}>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 14, color: 'var(--purple-glow)', fontWeight: 900 }}>⛩️ OTAKU ADMIN</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <a href="/" style={{ color: 'var(--text-muted)', fontSize: 12, textDecoration: 'none' }}>← Site</a>
          <button onClick={() => setMenuOpen(!menuOpen)} style={{ background: 'rgba(56,189,248,0.15)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)', cursor: 'pointer', padding: '6px 10px', fontSize: 16 }}>☰</button>
        </div>
      </div>

      {menuOpen && (
        <div style={{ position: 'fixed', top: 58, left: 0, right: 0, zIndex: 200, background: 'rgba(8,22,42,0.98)', backdropFilter: 'blur(20px)', borderBottom: '1px solid var(--border)', padding: '8px 0' }}>
          {tabs.map(tab => (
            <button key={tab.id} onClick={() => { setActiveTab(tab.id); setMenuOpen(false); }} style={{ width: '100%', textAlign: 'left', padding: '12px 20px', background: activeTab === tab.id ? 'rgba(56,189,248,0.15)' : 'none', border: 'none', borderLeft: activeTab === tab.id ? '3px solid var(--purple-light)' : '3px solid transparent', color: activeTab === tab.id ? 'var(--purple-light)' : 'var(--text-dim)', cursor: 'pointer', fontSize: 14, fontFamily: 'var(--font-body)' }}>{tab.label}</button>
          ))}
          <button onClick={() => { localStorage.removeItem('otaku_admin_token'); setIsLoggedIn(false); }} style={{ width: '100%', textAlign: 'left', padding: '12px 20px', background: 'none', border: 'none', borderLeft: '3px solid transparent', color: 'var(--red)', cursor: 'pointer', fontSize: 14, fontFamily: 'var(--font-body)' }}>🚪 Logout</button>
        </div>
      )}
      {menuOpen && <div style={{ position: 'fixed', inset: 0, zIndex: 150 }} onClick={() => setMenuOpen(false)} />}

      <div style={{ display: 'flex', gap: 0, overflowX: 'auto', borderBottom: '1px solid var(--border)', background: 'var(--dark2)' }}>
        {tabs.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{ flexShrink: 0, padding: '10px 14px', background: 'none', border: 'none', borderBottom: activeTab === tab.id ? '2px solid var(--purple-light)' : '2px solid transparent', color: activeTab === tab.id ? 'var(--purple-light)' : 'var(--text-muted)', cursor: 'pointer', fontSize: 12, fontFamily: 'var(--font-body)', fontWeight: activeTab === tab.id ? 700 : 400, whiteSpace: 'nowrap' }}>{tab.label}</button>
        ))}
      </div>

      <div style={{ padding: '20px 16px', maxWidth: 800, margin: '0 auto' }}>
        {activeTab === 'dashboard' && <Dashboard />}
        {activeTab === 'users' && <UserManagement />}
        {activeTab === 'shop' && <ShopManagement />}
        {activeTab === 'payments' && <PaymentManagement />}
        {activeTab === 'reports' && <ReportsManagement />}
        {activeTab === 'wordfilter' && <WordFilter />}
        {activeTab === 'quiz' && <QuizManagement />}
      </div>
    </div>
  );
}

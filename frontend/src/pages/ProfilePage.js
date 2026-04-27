// ================================
// PROFILE PAGE
// ================================
import React, { useState, useRef } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const DefaultAvatar = ({ name, size = 100 }) => (
  <div className="avatar-default" style={{
    width: size, height: size, fontSize: size * 0.4,
    border: '3px solid var(--border-glow)',
  }}>
    {name?.[0]?.toUpperCase() || '?'}
  </div>
);

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef(null);

  const avatarUrl = user?.customAvatarUrl
    || (user?.equippedAvatar && typeof user.equippedAvatar === 'object'
      ? user.equippedAvatar.imageUrl
      : null);

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      await axios.put(`${API}/auth/profile`, { name, bio });
      toast.success('Profile updated!');
      await refreshUser();
      setEditing(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update');
    } finally {
      setSaving(false);
    }
  };

  // Premium users can upload custom avatar
  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!user?.isPremium) {
      return toast.error('Custom avatar upload requires Premium membership!');
    }
    if (file.size > 5 * 1024 * 1024) {
      return toast.error('Image must be under 5MB');
    }

    setUploadingAvatar(true);
    const formData = new FormData();
    formData.append('avatar', file);

    try {
      // In a full implementation, you'd have a dedicated upload endpoint
      // For now we convert to base64 and store (or use a cloud service)
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          // This would call a real upload endpoint in production
          // await axios.post(`${API}/auth/upload-avatar`, formData);
          toast.success('Avatar uploaded! (Requires upload endpoint in production)');
        } catch {}
        setUploadingAvatar(false);
      };
      reader.readAsDataURL(file);
    } catch {
      toast.error('Upload failed');
      setUploadingAvatar(false);
    }
  };

  const premiumDaysLeft = user?.isPremium && user?.premiumExpiresAt
    ? Math.ceil((new Date(user.premiumExpiresAt) - Date.now()) / 86400000)
    : 0;

  return (
    <div style={{ maxWidth: 700, margin: '0 auto', padding: '32px 24px' }}>
      <h1 style={{
        fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 900,
        background: 'var(--gradient)', WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent', marginBottom: 32,
      }}>
        👤 My Profile
      </h1>

      {/* Profile Card */}
      <div className="card card-glow" style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {/* Avatar */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={user?.name}
                style={{
                  width: 100, height: 100, borderRadius: '50%', objectFit: 'cover',
                  border: user?.isPremium ? '3px solid var(--gold)' : '3px solid var(--border-glow)',
                  boxShadow: user?.isPremium ? '0 0 20px rgba(251,191,36,0.4)' : 'none',
                }}
              />
            ) : (
              <DefaultAvatar name={user?.name} />
            )}

            {/* Upload button (premium only) */}
            {user?.isPremium && (
              <>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  style={{
                    position: 'absolute', bottom: 0, right: 0,
                    width: 30, height: 30, borderRadius: '50%',
                    background: 'var(--purple)', border: '2px solid var(--dark)',
                    color: 'white', cursor: 'pointer', fontSize: 14,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  {uploadingAvatar ? '...' : '📷'}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleAvatarUpload}
                />
              </>
            )}
          </div>

          {/* Info */}
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: 22, fontWeight: 700 }}>{user?.name}</h2>
              {user?.isPremium && (
                <span className="badge badge-premium">★ Premium Otaku</span>
              )}
              {user?.isGuest && (
                <span className="badge" style={{ background: 'rgba(148,163,184,0.1)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>
                  👻 Guest
                </span>
              )}
            </div>
            <p style={{ color: 'var(--text-dim)', fontSize: 14, marginBottom: 12 }}>
              {user?.bio || <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>No bio yet</span>}
            </p>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, color: 'var(--text-muted)' }}>
              <span>✉️ {user?.email}</span>
              <span>💬 {user?.totalChats || 0} chats</span>
              <span>📅 Joined {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}</span>
            </div>
          </div>

          <button
            className="btn btn-outline btn-sm"
            onClick={() => { setEditing(!editing); setName(user?.name || ''); setBio(user?.bio || ''); }}
            style={{ flexShrink: 0 }}
          >
            {editing ? '✕ Cancel' : '✏️ Edit'}
          </button>
        </div>

        {/* Edit Form */}
        {editing && (
          <div style={{ marginTop: 24, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
            <div style={{ marginBottom: 16 }}>
              <label>Display Name</label>
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                maxLength={50}
                placeholder="Your name"
                style={{ marginTop: 6 }}
              />
            </div>
            <div style={{ marginBottom: 20 }}>
              <label>Bio</label>
              <textarea
                value={bio}
                onChange={e => setBio(e.target.value)}
                maxLength={200}
                rows={3}
                placeholder="Tell strangers about yourself..."
                style={{ marginTop: 6, resize: 'vertical' }}
              />
              <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'right', marginTop: 4 }}>
                {bio.length}/200
              </div>
            </div>
            <button
              className="btn btn-primary"
              onClick={handleSaveProfile}
              disabled={saving || !name.trim()}
            >
              {saving ? 'Saving...' : '💾 Save Changes'}
            </button>
          </div>
        )}
      </div>

      {/* Economy Stats */}
      <div className="grid-2" style={{ marginBottom: 24 }}>
        <div className="card" style={{ textAlign: 'center', padding: 24 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>✨</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, color: 'var(--purple-glow)', marginBottom: 4 }}>
            {user?.magicalStones || 0}
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Magical Stones</div>
        </div>

        <div className="card" style={{ textAlign: 'center', padding: 24 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>👑</div>
          {user?.isPremium ? (
            <>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, color: 'var(--gold)', marginBottom: 4 }}>
                PREMIUM
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                {premiumDaysLeft} days remaining
              </div>
            </>
          ) : (
            <>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, color: 'var(--text-muted)', marginBottom: 4 }}>
                Not Premium
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Visit Market to upgrade</div>
            </>
          )}
        </div>
      </div>

      {/* Purchased Avatars */}
      {user?.purchasedItems?.length > 0 && (
        <div className="card" style={{ marginBottom: 24 }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 16, marginBottom: 16, color: 'var(--purple-glow)' }}>
            🎭 My Avatars ({user.purchasedItems.length})
          </h3>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {user.purchasedItems.map(item => {
              const isEquipped = user.equippedAvatar &&
                (typeof user.equippedAvatar === 'object' ? user.equippedAvatar._id : user.equippedAvatar)
                === (typeof item === 'object' ? item._id : item);
              const imgUrl = typeof item === 'object' ? item.imageUrl : null;
              if (!imgUrl) return null;
              return (
                <div key={typeof item === 'object' ? item._id : item} style={{ position: 'relative' }}>
                  <img
                    src={imgUrl}
                    alt={typeof item === 'object' ? item.name : 'Avatar'}
                    style={{
                      width: 60, height: 60, borderRadius: 10, objectFit: 'cover',
                      border: isEquipped ? '2px solid var(--gold)' : '2px solid var(--border)',
                      cursor: 'pointer',
                    }}
                    title={typeof item === 'object' ? item.name : 'Avatar'}
                    onClick={async () => {
                      if (!isEquipped) {
                        const id = typeof item === 'object' ? item._id : item;
                        try {
                          await axios.post(`${API}/shop/equip/${id}`);
                          toast.success('Avatar equipped!');
                          refreshUser();
                        } catch { toast.error('Failed to equip'); }
                      }
                    }}
                  />
                  {isEquipped && (
                    <div style={{
                      position: 'absolute', bottom: -4, right: -4,
                      background: 'var(--gold)', color: '#1a1000',
                      fontSize: 10, width: 18, height: 18,
                      borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700,
                    }}>✓</div>
                  )}
                </div>
              );
            })}
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10 }}>
            Click an avatar to equip it
          </p>
        </div>
      )}

      {/* Account Info */}
      <div className="card">
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 16, marginBottom: 16, color: 'var(--purple-glow)' }}>
          ℹ️ Account Info
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[
            { label: 'Account Type', value: user?.isGuest ? 'Guest' : user?.googleId ? 'Google Account' : 'Email Account' },
            { label: 'Member Since', value: user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A' },
            { label: 'Total Chats', value: user?.totalChats || 0 },
            { label: 'Last Daily Reward', value: user?.lastDailyReward ? new Date(user.lastDailyReward).toLocaleDateString() : 'Never claimed' },
          ].map(({ label, value }) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>{label}</span>
              <span style={{ fontWeight: 600, fontSize: 14 }}>{value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

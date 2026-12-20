// ================================
// SHOP PAGE - Avatar Shop
// ================================
import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { resolveMediaUrl } from '../utils/media';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const CATEGORIES = ['all', 'anime', 'cool', 'vip', 'rare', 'premium', 'general'];

const FALLBACK_IMG = 'https://via.placeholder.com/150/1a1a2e/a855f7?text=Avatar';

export default function ShopPage() {
  const { user, refreshUser } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [purchasing, setPurchasing] = useState(null);
  const [equipping, setEquipping] = useState(null);
  const [preview, setPreview] = useState(null);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/shop?category=${selectedCategory}`);
      setItems(res.data);
    } catch {
      toast.error('Failed to load shop');
    } finally {
      setLoading(false);
    }
  }, [selectedCategory]);

  useEffect(() => { loadItems(); }, [loadItems]);

  const isOwned = (itemId) => user?.purchasedItems?.some(p =>
    (typeof p === 'object' ? p._id : p) === itemId
  );

  const isEquipped = (itemId) => {
    const equipped = user?.equippedAvatar;
    return equipped && (typeof equipped === 'object' ? equipped._id : equipped) === itemId;
  };

  const handleBuy = async (item) => {
    setPurchasing(item._id);
    try {
      const res = await axios.post(`${API}/shop/buy/${item._id}`);
      toast.success(res.data.message);
      await refreshUser();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Purchase failed');
    } finally {
      setPurchasing(null);
    }
  };

  const handleEquip = async (itemId) => {
    setEquipping(itemId);
    try {
      await axios.post(`${API}/shop/equip/${itemId}`);
      toast.success('Avatar equipped! ✨');
      await refreshUser();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to equip');
    } finally {
      setEquipping(null);
    }
  };

  const handleUnequip = async () => {
    try {
      await axios.post(`${API}/shop/unequip`);
      toast.success('Now using default avatar');
      await refreshUser();
    } catch {
      toast.error('Failed to unequip');
    }
  };

  const categoryEmoji = {
    all: '🌟', anime: '🎌', cool: '😎', vip: '💎', rare: '🌙', premium: '👑', general: '🖼️'
  };

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '24px 16px' }}>

      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontSize: 22,
          fontWeight: 900,
          background: 'var(--gradient)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          marginBottom: 6,
        }}>
          🛒 Avatar Shop
        </h1>
        <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>
          Buy unique anime avatars using Magical Stones ✨
        </p>
      </div>

      {/* Balance + Equipped */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px' }}>
          <span style={{ fontSize: 20 }}>✨</span>
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Your Stones</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--purple-glow)' }}>
              {user?.magicalStones || 0}
            </div>
          </div>
        </div>

        {(user?.equippedAvatar || user?.customAvatarUrl) && (
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px' }}>
            <img
              src={resolveMediaUrl(user.customAvatarUrl || (typeof user.equippedAvatar === 'object' ? user.equippedAvatar?.imageUrl : null))}
              alt="Equipped"
              onError={e => { e.target.src = FALLBACK_IMG; }}
              style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--purple-light)' }}
            />
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Equipped</div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>
                {typeof user.equippedAvatar === 'object' ? user.equippedAvatar?.name : 'Custom Avatar'}
              </div>
            </div>
            <button className="btn btn-outline btn-sm" onClick={handleUnequip}>Remove</button>
          </div>
        )}
      </div>

      {/* Category Filter */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={selectedCategory === cat ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
            style={{ textTransform: 'capitalize' }}
          >
            {categoryEmoji[cat]} {cat}
          </button>
        ))}
      </div>

      {/* Items Grid */}
      {loading ? (
        <div className="flex-center" style={{ padding: '60px 0' }}>
          <div className="spinner" style={{ width: 40, height: 40, borderWidth: 3 }} />
        </div>
      ) : items.length === 0 ? (
        <div className="flex-center" style={{ flexDirection: 'column', padding: '60px 0', gap: 12 }}>
          <div style={{ fontSize: 48 }}>🛒</div>
          <p style={{ color: 'var(--text-dim)' }}>No items in this category yet!</p>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Admin will add items soon.</p>
        </div>
      ) : (
        <div className="grid-4">
          {items.map(item => {
            const owned = isOwned(item._id);
            const equipped = isEquipped(item._id);
            const canAfford = (user?.magicalStones || 0) >= item.price;
            const isPremiumLocked = item.isPremiumOnly && !user?.isPremium;

            return (
              <div
                key={item._id}
                className="card"
                style={{
                  padding: 0,
                  overflow: 'hidden',
                  transition: 'all 0.3s',
                  border: equipped ? '2px solid var(--gold)' : '1px solid var(--border)',
                  boxShadow: equipped ? '0 0 20px rgba(251,191,36,0.3)' : 'none',
                  cursor: 'pointer',
                  position: 'relative',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.transform = 'translateY(-4px)';
                  if (!equipped) e.currentTarget.style.borderColor = 'var(--border-glow)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.transform = 'none';
                  if (!equipped) e.currentTarget.style.borderColor = 'var(--border)';
                }}
                onClick={() => setPreview(item)}
              >
                {/* Image */}
                <div style={{
                  width: '100%', paddingTop: '100%',
                  position: 'relative', background: 'var(--dark3)', overflow: 'hidden',
                }}>
                  <img
                    src={resolveMediaUrl(item.imageUrl)}
                    alt={item.name}
                    onError={e => { e.target.src = FALLBACK_IMG; }}
                    style={{
                      position: 'absolute', inset: 0,
                      width: '100%', height: '100%', objectFit: 'cover',
                      filter: isPremiumLocked ? 'grayscale(80%) blur(2px)' : 'none',
                    }}
                  />
                  {isPremiumLocked && (
                    <div style={{
                      position: 'absolute', inset: 0,
                      background: 'rgba(0,0,0,0.5)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      flexDirection: 'column', gap: 4,
                    }}>
                      <span style={{ fontSize: 24 }}>👑</span>
                      <span style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 700 }}>PREMIUM</span>
                    </div>
                  )}
                  {equipped && (
                    <div style={{
                      position: 'absolute', top: 8, right: 8,
                      background: 'var(--gold)', color: '#1a1000',
                      fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 100,
                    }}>✓ ON</div>
                  )}
                  {item.category === 'rare' && (
                    <div style={{
                      position: 'absolute', top: 8, left: 8,
                      background: 'linear-gradient(135deg, #7c3aed, #e879f9)',
                      color: 'white', fontSize: 10, fontWeight: 700,
                      padding: '3px 8px', borderRadius: 100,
                    }}>✦ RARE</div>
                  )}
                </div>

                {/* Info */}
                <div style={{ padding: '12px 12px 10px' }}>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.name}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <span style={{ color: 'var(--purple-glow)', fontWeight: 700, fontSize: 14 }}>✨ {item.price}</span>
                    <span style={{
                      fontSize: 11, color: 'var(--text-muted)',
                      background: 'rgba(255,255,255,0.05)', padding: '2px 8px', borderRadius: 100,
                      textTransform: 'capitalize',
                    }}>{item.category}</span>
                  </div>

                  {owned ? (
                    <button
                      className={`btn btn-sm w-full ${equipped ? '' : 'btn-outline'}`}
                      style={equipped ? { background: 'linear-gradient(135deg, #b45309, #d97706)', color: 'white', border: 'none' } : {}}
                      onClick={(e) => { e.stopPropagation(); if (!equipped) handleEquip(item._id); }}
                      disabled={equipping === item._id}
                    >
                      {equipping === item._id ? '...' : equipped ? '✓ Equipped' : '🎭 Equip'}
                    </button>
                  ) : isPremiumLocked ? (
                    <button className="btn btn-sm w-full" style={{
                      background: 'rgba(251,191,36,0.1)', color: 'var(--gold)',
                      border: '1px solid rgba(251,191,36,0.3)',
                    }}>👑 Premium Only</button>
                  ) : (
                    <button
                      className="btn btn-primary btn-sm w-full"
                      disabled={!canAfford || purchasing === item._id}
                      onClick={(e) => { e.stopPropagation(); handleBuy(item); }}
                      style={{ opacity: canAfford ? 1 : 0.5 }}
                    >
                      {purchasing === item._id ? '...' : canAfford ? '🛒 Buy' : '💸 Need ' + item.price}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {preview && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 1000, padding: 20,
          }}
          onClick={() => setPreview(null)}
        >
          <div
            className="card card-glow"
            style={{ maxWidth: 360, width: '100%', padding: 28, textAlign: 'center' }}
            onClick={e => e.stopPropagation()}
          >
            <img
              src={resolveMediaUrl(preview.imageUrl)}
              alt={preview.name}
              onError={e => { e.target.src = FALLBACK_IMG; }}
              style={{ width: 140, height: 140, borderRadius: 14, objectFit: 'cover', margin: '0 auto 16px', display: 'block', border: '2px solid var(--border-glow)' }}
            />
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 8 }}>{preview.name}</h3>
            {preview.description && (
              <p style={{ color: 'var(--text-dim)', fontSize: 13, marginBottom: 14 }}>{preview.description}</p>
            )}
            <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 18 }}>
              <span style={{ color: 'var(--purple-glow)', fontWeight: 700 }}>✨ {preview.price} stones</span>
              <span style={{ color: 'var(--text-muted)', textTransform: 'capitalize' }}>{preview.category}</span>
              {preview.isPremiumOnly && <span style={{ color: 'var(--gold)' }}>👑 Premium</span>}
            </div>
            <button className="btn btn-outline w-full" onClick={() => setPreview(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

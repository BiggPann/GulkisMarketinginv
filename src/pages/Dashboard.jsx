import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInventory } from '../context/InventoryContext';
import { Package, AlertTriangle, Archive, TrendingUp, Activity, CheckCircle, ChevronDown, ChevronRight } from 'lucide-react';

export default function Dashboard() {
  const { items, events } = useInventory();
  const navigate = useNavigate();
  const [expandedCategories, setExpandedCategories] = useState({});

  const totalItems = items.reduce((sum, item) => sum + Number(item.quantity), 0);
  const lowStockItems = items.filter(item => Number(item.quantity) < 10 && Number(item.quantity) > 0);
  
  const itemsByCategory = items.reduce((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category].push(item);
    return acc;
  }, {});

  const toggleCategory = (category) => {
    setExpandedCategories(prev => ({
      ...prev,
      [category]: !prev[category]
    }));
  };

  return (
    <div className="animate-fade-in" style={{ paddingBottom: '2rem' }}>
      
      {/* Premium Hero Banner */}
      <div style={{
        background: 'var(--surface-color)',
        border: '1px solid rgba(0, 132, 200, 0.2)',
        borderRadius: 'var(--radius-xl)',
        padding: '2.5rem',
        marginBottom: '2.5rem',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 10px 30px -10px rgba(0, 132, 200, 0.1)'
      }}>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h1 style={{ 
            fontSize: '2.5rem', 
            fontWeight: 800, 
            marginBottom: '0.5rem', 
            background: 'linear-gradient(to right, #0084c8, #7fbc20)', 
            WebkitBackgroundClip: 'text', 
            WebkitTextFillColor: 'transparent',
            letterSpacing: '-0.02em'
          }}>
            Inventory Overview
          </h1>
          <p style={{ fontSize: '1.1rem', color: 'var(--text-secondary)', maxWidth: '600px', margin: 0, lineHeight: 1.6 }}>
            Welcome back to the Gulkis Marketing dashboard. Here is what is happening with your stock levels and upcoming events today.
          </p>
        </div>
        
        {/* Decorative Glow */}
        <div style={{
          position: 'absolute',
          right: '-5%',
          top: '-30%',
          width: '400px',
          height: '400px',
          background: 'radial-gradient(circle, rgba(0,132,200,0.25) 0%, rgba(0,0,0,0) 70%)',
          borderRadius: '50%',
          filter: 'blur(40px)',
          pointerEvents: 'none'
        }} />
      </div>
      
      {/* Metric Cards Grid */}
      <div className="grid grid-cols-3 gap-6 mb-8">
        
        {/* Total Items Card */}
        <div className="card" style={{ 
          display: 'flex', 
          flexDirection: 'column',
          borderTop: '3px solid var(--primary-color)',
          padding: '1.75rem'
        }}>
          <div className="flex items-center justify-between mb-6">
            <div style={{ padding: '0.85rem', background: 'rgba(0, 132, 200, 0.1)', borderRadius: 'var(--radius-lg)', color: 'var(--primary-color)' }}>
              <Package size={28} strokeWidth={2.5} />
            </div>
            <Activity size={24} color="var(--text-secondary)" opacity={0.3} />
          </div>
          <p style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Total Units in Stock</p>
          <h2 style={{ margin: '0.5rem 0 0 0', fontSize: '3rem', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)' }}>{totalItems}</h2>
        </div>

        {/* Low Stock Card */}
        <div className="card" style={{ 
          display: 'flex', 
          flexDirection: 'column',
          borderTop: '3px solid var(--accent-perishable)',
          padding: '1.75rem'
        }}>
          <div className="flex items-center justify-between mb-6">
            <div style={{ padding: '0.85rem', background: 'rgba(244, 63, 94, 0.1)', borderRadius: 'var(--radius-lg)', color: 'var(--accent-perishable)' }}>
              <AlertTriangle size={28} strokeWidth={2.5} />
            </div>
            <TrendingUp size={24} color="var(--text-secondary)" opacity={0.3} />
          </div>
          <p style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Low Stock Alerts</p>
          <h2 style={{ margin: '0.5rem 0 0 0', fontSize: '3rem', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)' }}>{lowStockItems.length}</h2>
        </div>

        {/* Active Events Card */}
        <div className="card" style={{ 
          display: 'flex', 
          flexDirection: 'column',
          borderTop: '3px solid var(--accent-booth)',
          padding: '1.75rem'
        }}>
          <div className="flex items-center justify-between mb-6">
            <div style={{ padding: '0.85rem', background: 'rgba(0, 132, 200, 0.1)', borderRadius: 'var(--radius-lg)', color: 'var(--accent-booth)' }}>
              <Archive size={28} strokeWidth={2.5} />
            </div>
            <Activity size={24} color="var(--text-secondary)" opacity={0.3} />
          </div>
          <p style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Active Deployments</p>
          <h2 style={{ margin: '0.5rem 0 0 0', fontSize: '3rem', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)' }}>{events.length}</h2>
        </div>
      </div>

      {/* Marketing Assets Section */}
      <div style={{ marginTop: '2rem' }}>
        <div className="flex items-center gap-3 mb-6" style={{ paddingLeft: '0.5rem' }}>
          <Package color="var(--primary-color)" size={26} strokeWidth={2.5} />
          <h3 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.01em' }}>Marketing Inventory</h3>
        </div>
        
        {Object.keys(itemsByCategory).length === 0 ? (
          <div className="card" style={{ padding: '4rem 2rem', textAlign: 'center', background: 'var(--surface-color)', borderRadius: 'var(--radius-xl)', border: '1px dashed var(--border-color)' }}>
            <h3 style={{ fontSize: '1.5rem', marginBottom: '0.75rem', fontWeight: 600 }}>No Inventory Found</h3>
            <p style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-secondary)' }}>You currently have no items in your inventory.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {Object.keys(itemsByCategory).map(category => (
              <div key={category} className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div 
                  onClick={() => toggleCategory(category)}
                  style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center', 
                    padding: '1.25rem 2rem', 
                    borderLeft: '4px solid var(--primary-color)',
                    cursor: 'pointer',
                    background: expandedCategories[category] ? 'rgba(0,0,0,0.02)' : 'transparent'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    {expandedCategories[category] ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                    <h4 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {category}
                    </h4>
                  </div>
                  <div style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                    {itemsByCategory[category].length} item(s)
                  </div>
                </div>
                
                {expandedCategories[category] && (
                  <div style={{ padding: '0 2rem 1.25rem 2rem' }}>
                    <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {itemsByCategory[category].map(item => (
                        <div 
                          key={item.id} 
                          onClick={() => navigate('/inventory', { state: { searchItem: item.name, filterCategory: category } })}
                          style={{ 
                            display: 'flex', 
                            justifyContent: 'space-between', 
                            alignItems: 'center', 
                            padding: '0.75rem', 
                            background: 'var(--bg-color)', 
                            borderRadius: 'var(--radius-sm)',
                            cursor: 'pointer',
                            border: '1px solid transparent',
                            transition: 'all 0.2s ease'
                          }}
                          onMouseOver={(e) => e.currentTarget.style.borderColor = 'var(--primary-color)'}
                          onMouseOut={(e) => e.currentTarget.style.borderColor = 'transparent'}
                        >
                          <span style={{ fontWeight: 500 }}>{item.name}</span>
                          <span style={{ color: Number(item.quantity) < 10 && Number(item.quantity) > 0 ? 'var(--accent-perishable)' : 'var(--text-primary)', fontWeight: 600 }}>{item.quantity} {item.unit}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

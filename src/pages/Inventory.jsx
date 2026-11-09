import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useInventory } from '../context/InventoryContext';
import { Plus, Search, Edit2, Trash2, Eye } from 'lucide-react';

export default function Inventory({ userRole }) {
  const { items, events, addItem, updateItem, deleteItem, categories, addCategory, deleteCategory } = useInventory();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [zoomedImage, setZoomedImage] = useState(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [editingItem, setEditingItem] = useState(null);
  const [onHoldModalItem, setOnHoldModalItem] = useState(null);
  const DEFAULT_CATEGORIES = ['Event Assets', 'Gifts and Giveaways', 'Point of Sale (POS items)', 'Promotional Merchandise', 'Games and Play Structures'];
  
  const location = useLocation();
  useEffect(() => {
    if (location.state) {
      if (location.state.searchItem) setSearchTerm(location.state.searchItem);
      if (location.state.filterCategory) setFilterCategory(location.state.filterCategory);
      // Clear the state so it doesn't re-trigger on refresh
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    category: 'Event Assets',
    quantity: '',
    unit: 'units',
    status: 'Available',
    expiryDate: '',
    image: ''
  });

  const safeArray = (arr) => Array.isArray(arr) ? arr : [];

  const filteredItems = items.map(item => {
    const onHold = (events || []).reduce((sum, event) => {
      const today = new Date().toISOString().split('T')[0];
      if (event.type === 'Sales Promotion') {
        if (event.holdFromDate && today < event.holdFromDate) return sum;
        if (event.holdToDate && event.holdToDate < today) return sum;
      } else {
        if (event.toDate && event.toDate < today) return sum;
      }
      const deployed = safeArray(event.deployedItems).filter(di => di && di.itemId === item.id);
      return sum + deployed.reduce((acc, di) => acc + Number(di.quantity || 0), 0);
    }, 0);
    
    return {
      ...item,
      onHold,
      available: Number(item.quantity) - onHold
    };
  }).filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = filterCategory === 'All' || item.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  const handleOpenModal = (item = null) => {
    if (item) {
      setEditingItem(item);
      setFormData({ ...item });
    } else {
      setEditingItem(null);
      setFormData({ name: '', category: 'Event Assets', quantity: '', unit: 'units', status: 'Available', expiryDate: '', image: '' });
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editingItem) {
      updateItem({ ...formData, id: editingItem.id });
    } else {
      addItem(formData);
    }
    handleCloseModal();
  };

  const getBadgeClass = (category) => {
    switch (category) {
      case 'Event Assets': return 'badge-event-assets';
      case 'Gifts and Giveaways': return 'badge-partial';
      case 'Games and Play Structures': return 'badge-play';
      case 'Point of Sale (POS items)': return 'badge-pos';
      case 'Promotional Merchandise': return 'badge-marketing';
      default: return 'badge-event-assets';
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 350;
        const MAX_HEIGHT = 350;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        
        const base64Str = canvas.toDataURL('image/jpeg', 0.6);
        setFormData(prev => ({ ...prev, image: base64Str }));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <>
      <div className="animate-fade-in">
        <div className="flex justify-between items-center mb-6" style={{ flexWrap: 'wrap', gap: '1rem' }}>
        <h1 style={{ margin: 0 }}>Inventory</h1>
        {userRole === 'admin' && (
          <div className="flex gap-2">
            <button className="btn btn-secondary" onClick={() => setIsCategoryModalOpen(true)}>
              Manage Categories
            </button>
            <button className="btn btn-primary" onClick={() => handleOpenModal()}>
              <Plus size={18} /> Add Item
            </button>
          </div>
        )}
      </div>

      <div className="card mb-6 flex" style={{ gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '200px', position: 'relative' }}>
          <Search size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
          <input 
            type="text" 
            className="form-input" 
            placeholder="Search inventory..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ paddingLeft: '2.5rem' }}
          />
        </div>
        <select 
          className="form-select" 
          style={{ width: 'auto', minWidth: '150px' }}
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
        >
          <option value="All">All Categories</option>
          {categories.map(cat => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
      </div>

      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>Item Name</th>
              <th>Category</th>
              <th>Total</th>
              <th>On Hold</th>
              <th>Available</th>
              <th>Status</th>
              {userRole === 'admin' && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '2rem' }}>No items found.</td>
              </tr>
            ) : (
              filteredItems.map(item => (
                <tr key={item.id}>
                  <td>
                    <div className="flex items-center gap-2">
                      <div>
                        <div style={{ fontWeight: 500 }}>{item.name}</div>
                        {item.category === 'Gifts and Giveaways' && item.expiryDate && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                            Note: {item.expiryDate}
                          </div>
                        )}
                      </div>
                      {item.image && (
                        <div className="image-tooltip-container">
                          <div className="image-tooltip-trigger" onClick={() => { setZoomedImage(item.image); setZoomLevel(1); }} style={{ cursor: 'pointer' }}>
                            <Eye size={14} />
                          </div>
                          <div className="image-tooltip-content">
                            <img src={item.image} alt={item.name} style={{ width: '150px', height: '150px', objectFit: 'cover', borderRadius: 'var(--radius-sm)' }} />
                          </div>
                        </div>
                      )}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${getBadgeClass(item.category)}`}>
                      {item.category}
                    </span>
                  </td>
                  <td>{item.quantity} {item.unit}</td>
                  <td style={{ color: item.onHold > 0 ? 'var(--accent-booth)' : 'inherit' }}>
                    <div className="flex items-center gap-2">
                      <span>{item.onHold} {item.unit}</span>
                      {item.onHold > 0 && (
                        <button 
                          className="btn btn-secondary" 
                          style={{ padding: '0.15rem', border: 'none', background: 'transparent' }}
                          onClick={() => setOnHoldModalItem(item)}
                          title="View Deployment Details"
                        >
                          <Eye size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                  <td style={{ fontWeight: 600, color: item.available <= 0 ? 'var(--accent-perishable)' : 'var(--secondary-color)' }}>
                    {item.available} {item.unit}
                  </td>
                  <td>
                    <span style={{ 
                      color: item.status === 'Available' ? 'var(--secondary-color)' : 
                             item.status === 'Out of Stock' ? 'var(--accent-perishable)' : 'var(--text-secondary)'
                    }}>
                      {item.status}
                    </span>
                  </td>
                  {userRole === 'admin' && (
                    <td>
                      <div className="flex gap-2">
                        <button className="btn btn-secondary" onClick={() => handleOpenModal(item)} style={{ padding: '0.35rem' }}>
                          <Edit2 size={16} />
                        </button>
                        <button className="btn btn-danger" onClick={() => deleteItem(item.id)} style={{ padding: '0.35rem' }}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      </div>

      {/* Simple Modal */}
      {isModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '1rem'
        }}>
          <div className="card animate-fade-in" style={{ width: '100%', maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto' }}>
            <h2 className="mb-4">{editingItem ? 'Edit Item' : 'Add New Item'}</h2>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Item Name</label>
                <input autoFocus required type="text" className="form-input" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <select className="form-select" value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})}>
                    {categories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select className="form-select" value={formData.status} onChange={e => setFormData({...formData, status: e.target.value})}>
                    <option value="Available">Available</option>
                    <option value="Low Stock">Low Stock</option>
                    <option value="Out of Stock">Out of Stock</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="form-group">
                  <label className="form-label">Quantity</label>
                  <input required type="number" min="0" className="form-input" value={formData.quantity} onChange={e => setFormData({...formData, quantity: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label">Unit</label>
                  <input required type="text" className="form-input" placeholder="e.g., units, boxes, kg" value={formData.unit} onChange={e => setFormData({...formData, unit: e.target.value})} />
                </div>
              </div>

              {formData.category === 'Gifts and Giveaways' && (
                <div className="form-group">
                  <label className="form-label">Expiry / Restock Note</label>
                  <input type="text" className="form-input" placeholder="Optional details..." value={formData.expiryDate} onChange={e => setFormData({...formData, expiryDate: e.target.value})} />
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Item Picture</label>
                <div className="flex items-center gap-4">
                  {formData.image && (
                    <div className="relative" style={{ width: '60px', height: '60px', borderRadius: 'var(--radius-sm)', overflow: 'hidden', border: '1px solid var(--border-color)', flexShrink: 0 }}>
                      <img src={formData.image} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <button 
                        type="button" 
                        onClick={() => setFormData({...formData, image: ''})}
                        style={{ position: 'absolute', top: 0, right: 0, background: 'rgba(255,0,0,0.8)', color: 'white', border: 'none', cursor: 'pointer', padding: '2px 4px', fontSize: '10px' }}
                      >
                        ✕
                      </button>
                    </div>
                  )}
                  <input type="file" accept="image/*" className="form-input" onChange={handleImageUpload} />
                </div>
              </div>

              <div className="flex justify-between mt-6 pt-4" style={{ borderTop: '1px solid var(--border-color)' }}>
                <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingItem ? 'Save Changes' : 'Add Item'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* On Hold Details Modal */}
      {onHoldModalItem && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '1rem'
        }}>
          <div className="card animate-fade-in" style={{ width: '100%', maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto' }}>
            <h2 className="mb-4">Deployment Details</h2>
            <p className="mb-4 text-secondary">
              <strong>{onHoldModalItem.name}</strong> is currently deployed to the following events:
            </p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
              {(events || [])
                .filter(e => safeArray(e.deployedItems).some(di => di && di.itemId === onHoldModalItem.id))
                .map(event => {
                  const di = safeArray(event.deployedItems).find(di => di && di.itemId === onHoldModalItem.id);
                  if (!di) return null;
                  return (
                    <div key={event.id} style={{ background: 'var(--bg-color)', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                      <div className="flex justify-between items-start mb-2">
                        <strong style={{ color: 'var(--text-color)' }}>{event.name}</strong>
                        <span className="badge badge-event-assets">{di.quantity} {onHoldModalItem.unit}</span>
                      </div>
                      <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                        {event.type === 'Sales Promotion' 
                          ? event.location 
                          : `${event.fromDate ? `${event.fromDate} to ${event.toDate} • ` : ''}${event.location}`}
                      </div>
                    </div>
                  );
                })}
            </div>
            
            <div className="flex justify-end pt-4" style={{ borderTop: '1px solid var(--border-color)' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setOnHoldModalItem(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Category Management Modal */}
      {isCategoryModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '1rem'
        }}>
          <div className="card animate-fade-in" style={{ width: '100%', maxWidth: '400px' }}>
            <h2 className="mb-4">Manage Categories</h2>
            <div className="mb-4">
              <div className="flex gap-2">
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="New Category Name" 
                  value={newCategoryName}
                  onChange={e => setNewCategoryName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && newCategoryName.trim()) {
                      addCategory(newCategoryName.trim());
                      setNewCategoryName('');
                    }
                  }}
                />
                <button 
                  className="btn btn-primary"
                  onClick={() => {
                    if (newCategoryName.trim()) {
                      addCategory(newCategoryName.trim());
                      setNewCategoryName('');
                    }
                  }}
                >
                  Add
                </button>
              </div>
            </div>
            <div style={{ maxHeight: '300px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
              {categories.map(cat => (
                <div key={cat} className="flex justify-between items-center" style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-color)' }}>
                  <span>{cat}</span>
                  {!DEFAULT_CATEGORIES.includes(cat) && (
                    <button className="btn btn-danger" style={{ padding: '0.25rem' }} onClick={() => deleteCategory(cat)}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-end mt-6">
              <button className="btn btn-secondary" onClick={() => setIsCategoryModalOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Zoomable Image Modal */}
      {zoomedImage && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
          <div className="flex gap-4 mb-4">
            <button className="btn btn-secondary" onClick={() => setZoomLevel(z => Math.max(0.5, z - 0.25))}>Zoom Out (-)</button>
            <button className="btn btn-secondary" onClick={() => setZoomLevel(z => Math.min(3, z + 0.25))}>Zoom In (+)</button>
            <button className="btn btn-danger" onClick={() => setZoomedImage(null)}>Close</button>
          </div>
          <div style={{ overflow: 'auto', maxWidth: '90vw', maxHeight: '80vh', border: '2px solid rgba(255,255,255,0.1)', borderRadius: 'var(--radius-md)' }}>
            <img 
              src={zoomedImage} 
              alt="Zoomed item" 
              style={{ 
                transform: `scale(${zoomLevel})`, 
                transformOrigin: 'top center',
                transition: 'transform 0.2s ease-in-out',
                display: 'block',
                margin: '0 auto'
              }} 
            />
          </div>
        </div>
      )}
    </>
  );
}

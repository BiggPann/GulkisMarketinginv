import { useState } from 'react';
import { useInventory } from '../context/InventoryContext';
import { CalendarDays, MapPin, Plus, PackagePlus, Edit2, Trash2 } from 'lucide-react';

export default function Events({ userRole }) {
  const { events, addEvent, updateEvent, deleteEvent, items } = useInventory();
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [formData, setFormData] = useState({
    type: 'Events and Activation',
    name: '',
    fromDate: '',
    toDate: '',
    holdFromDate: '',
    holdToDate: '',
    location: ''
  });

  const [isDeployModalOpen, setIsDeployModalOpen] = useState(false);
  const [activeEvent, setActiveEvent] = useState(null);
  const [error, setError] = useState('');
  const [deployData, setDeployData] = useState({
    itemId: '',
    quantity: 1,
    editIndex: null
  });

  const safeArray = (arr) => Array.isArray(arr) ? arr : [];

  const itemsWithAvailability = items.map(item => {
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
    return { ...item, available: Number(item.quantity) - onHold };
  });

  const handleOpenModal = (event = null) => {
    if (event) {
      setEditingEvent(event);
      setFormData({ type: event.type || 'Events and Activation', name: event.name, fromDate: event.fromDate, toDate: event.toDate, holdFromDate: event.holdFromDate, holdToDate: event.holdToDate, location: event.location });
    } else {
      setEditingEvent(null);
      setFormData({ type: 'Events and Activation', name: '', fromDate: '', toDate: '', holdFromDate: '', holdToDate: '', location: '' });
    }
    setIsModalOpen(true);
  };
  
  const handleCloseModal = () => setIsModalOpen(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editingEvent) {
      updateEvent({ ...editingEvent, ...formData });
    } else {
      addEvent({ ...formData, deployedItems: [], consumedItems: [] });
    }
    handleCloseModal();
    setFormData({ type: 'Events and Activation', name: '', fromDate: '', toDate: '', holdFromDate: '', holdToDate: '', location: '' });
  };

  const handleOpenDeployModal = (event) => {
    setActiveEvent(event);
    setDeployData({ itemId: itemsWithAvailability.length > 0 ? itemsWithAvailability[0].id : '', quantity: 1, editIndex: null });
    setError('');
    setIsDeployModalOpen(true);
  };

  const handleEditDeployedItem = (event, index) => {
    const deployedItems = safeArray(event.deployedItems);
    const item = deployedItems[index];
    if (!item) return;
    setActiveEvent(event);
    setDeployData({ itemId: item.itemId, quantity: item.quantity, editIndex: index });
    setError('');
    setIsDeployModalOpen(true);
  };

  const handleRemoveDeployedItem = (event, index) => {
    const deployedItems = safeArray(event.deployedItems);
    const newDeployed = deployedItems.filter((_, i) => i !== index);
    updateEvent({ ...event, deployedItems: newDeployed });
  };

  const handleCloseDeployModal = () => {
    setIsDeployModalOpen(false);
    setActiveEvent(null);
    setError('');
  };

  const handleDeploySubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!activeEvent || !deployData.itemId) return;

    const selectedItem = itemsWithAvailability.find(i => i.id === deployData.itemId);
    if (!selectedItem) return;

    const deployedItems = safeArray(activeEvent.deployedItems);

    // If editing, the currently assigned amount is already "on hold", so we can reuse it
    let currentAssigned = 0;
    if (deployData.editIndex !== null && deployedItems[deployData.editIndex]) {
      currentAssigned = Number(deployedItems[deployData.editIndex].quantity || 0);
      if (deployedItems[deployData.editIndex].itemId !== deployData.itemId) {
        currentAssigned = 0;
      }
    }

    const maxAllowed = selectedItem.available + currentAssigned;

    if (Number(deployData.quantity) > maxAllowed) {
      setError(`Error: Cannot deploy ${deployData.quantity}. Only ${maxAllowed} ${selectedItem.unit} available. (Including the ${currentAssigned} already assigned)`);
      return;
    }

    const newItem = {
      itemId: selectedItem.id,
      itemName: selectedItem.name,
      quantity: Number(deployData.quantity)
    };

    let newDeployedItems;
    if (deployData.editIndex !== null) {
      newDeployedItems = [...deployedItems];
      newDeployedItems[deployData.editIndex] = newItem;
    } else {
      // Check if item already exists in the event to prevent duplicates
      const existingIndex = deployedItems.findIndex(i => i && i.itemId === newItem.itemId);
      if (existingIndex >= 0) {
        newDeployedItems = [...deployedItems];
        newDeployedItems[existingIndex].quantity += newItem.quantity;
      } else {
        newDeployedItems = [...deployedItems, newItem];
      }
    }

    const updatedEvent = {
      ...activeEvent,
      deployedItems: newDeployedItems
    };

    updateEvent(updatedEvent);
    handleCloseDeployModal();
  };

  return (
    <div className="animate-fade-in">
      <div className="flex justify-between items-center mb-6">
        <h1 style={{ margin: 0 }}>Events & Deployment</h1>
        {userRole === 'admin' && (
          <button className="btn btn-primary" onClick={() => handleOpenModal()}>
            <Plus size={18} /> New Event
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4">
        {events.length === 0 ? (
          <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem' }}>
            <CalendarDays size={48} style={{ color: 'var(--text-secondary)', margin: '0 auto 1rem', opacity: 0.5 }} />
            <h3>No Active Events</h3>
            <p>Create an event to start tracking deployed inventory.</p>
          </div>
        ) : (
          events.map(event => (
            <div key={event.id} className="card flex" style={{ flexDirection: 'column' }}>
              <div className="flex justify-between items-start mb-4">
                <h3 style={{ margin: 0 }}>
                  {event.type === 'Sales Promotion' ? `${event.name} - ${event.location} (${event.fromDate})` : event.name}
                  <div style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
                    <span className={event.type === 'Sales Promotion' ? 'badge badge-pos' : 'badge badge-event-assets'}>
                      {event.type || 'Events and Activation'}
                    </span>
                  </div>
                </h3>
                <div className="flex gap-2">
                  {(() => {
                    const today = new Date().toISOString().split('T')[0];
                    const isCompleted = event.type === 'Sales Promotion' 
                      ? (event.holdToDate && event.holdToDate < today)
                      : (event.toDate && event.toDate < today);
                    return isCompleted ? (
                      <span className="badge badge-partial">Completed</span>
                    ) : (
                      <span className="badge badge-booth">Active</span>
                    );
                  })()}
                  {userRole === 'admin' && (
                    <>
                      <button className="btn btn-secondary" onClick={() => handleOpenModal(event)} style={{ padding: '0.25rem' }}>
                        <Edit2 size={14} />
                      </button>
                      <button className="btn btn-danger" onClick={() => deleteEvent(event.id)} style={{ padding: '0.25rem' }}>
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 mb-2 text-secondary" style={{ fontSize: '0.875rem' }}>
                <CalendarDays size={16} /> 
                {event.fromDate || '?'} to {event.toDate || '?'}
              </div>
              {event.type === 'Sales Promotion' && (
                <div className="flex items-center gap-2 mb-2 text-secondary" style={{ fontSize: '0.875rem', color: 'var(--accent-marketing)' }}>
                  <PackagePlus size={16} /> 
                  Hold: {event.holdFromDate || '?'} to {event.holdToDate || '?'}
                </div>
              )}
              <div className="flex items-center gap-2 mb-4 text-secondary" style={{ fontSize: '0.875rem' }}>
                <MapPin size={16} /> {event.location}
              </div>
              
              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                {(() => {
                  const deployedItems = safeArray(event.deployedItems);
                  const consumedItems = safeArray(event.consumedItems);
                  return (
                    <>
                      <h4 style={{ fontSize: '0.875rem', marginBottom: '0.5rem' }}>Deployed Items ({deployedItems.length})</h4>
                      <div style={{ flex: 1 }}>
                        {deployedItems.length === 0 ? (
                          <p style={{ fontSize: '0.875rem', fontStyle: 'italic', color: 'var(--text-secondary)' }}>No items assigned yet.</p>
                        ) : (
                          <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '0.875rem' }}>
                            {deployedItems.map((di, idx) => (
                              <li key={idx} className="flex justify-between items-center" style={{ marginBottom: '0.5rem', background: 'var(--bg-color)', padding: '0.35rem 0.5rem', borderRadius: 'var(--radius-sm)' }}>
                                <span>{di.quantity}x {di.itemName}</span>
                                {userRole === 'admin' && (
                                  <div className="flex gap-2">
                                    <button 
                                      className="btn btn-secondary" 
                                      style={{ padding: '0.15rem 0.35rem', background: 'transparent', border: 'none', color: 'var(--text-secondary)' }}
                                      onClick={() => handleEditDeployedItem(event, idx)}
                                    >
                                      <Edit2 size={12} />
                                    </button>
                                    <button 
                                      className="btn btn-danger" 
                                      style={{ padding: '0.15rem 0.35rem', background: 'transparent', border: 'none', color: 'var(--accent-perishable)' }}
                                      onClick={() => handleRemoveDeployedItem(event, idx)}
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {consumedItems.length > 0 && (
                        <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px dashed var(--border-color)' }}>
                          <h4 style={{ fontSize: '0.875rem', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Given Away / Consumed ({consumedItems.length})</h4>
                          <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '0.875rem' }}>
                            {consumedItems.map((ci, idx) => (
                              <li key={idx} className="flex justify-between items-center" style={{ marginBottom: '0.5rem', background: 'rgba(0,0,0,0.1)', padding: '0.35rem 0.5rem', borderRadius: 'var(--radius-sm)', color: 'var(--text-secondary)' }}>
                                <span>{ci.quantity}x {ci.itemName}</span>
                                <span style={{ fontSize: '0.75rem', opacity: 0.7 }}>{ci.consumedDate}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  );
                })()}
                
                {userRole === 'admin' && (
                  <button 
                    className="btn btn-secondary mt-4" 
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={() => handleOpenDeployModal(event)}
                  >
                    <PackagePlus size={16} /> Assign Items
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* New Event Modal */}
      {isModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '1rem'
        }}>
          <div className="card animate-fade-in" style={{ width: '100%', maxWidth: '500px' }}>
            <h2 className="mb-4">{editingEvent ? 'Edit Event' : 'Create New Event'}</h2>
            <form onSubmit={handleSubmit}>
              <div className="form-group mb-4">
                <label className="form-label">Event Type</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input 
                      type="radio" 
                      name="eventType" 
                      value="Events and Activation"
                      checked={formData.type === 'Events and Activation'}
                      onChange={e => setFormData({...formData, type: e.target.value})}
                    />
                    Events and Activation
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input 
                      type="radio" 
                      name="eventType" 
                      value="Sales Promotion"
                      checked={formData.type === 'Sales Promotion'}
                      onChange={e => setFormData({...formData, type: e.target.value})}
                    />
                    Sales Promotion
                  </label>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">{formData.type === 'Sales Promotion' ? 'Sales Promotion Manager' : 'Event Name'}</label>
                <input required type="text" className="form-input" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="form-group">
                  <label className="form-label">Event Start Date</label>
                  <input required type="date" className="form-input" value={formData.fromDate} onChange={e => setFormData({...formData, fromDate: e.target.value})} />
                </div>
                
                <div className="form-group">
                  <label className="form-label">Event End Date</label>
                  <input required type="date" className="form-input" value={formData.toDate} onChange={e => setFormData({...formData, toDate: e.target.value})} />
                </div>
              </div>

              {formData.type === 'Sales Promotion' && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="form-group">
                    <label className="form-label" style={{ color: 'var(--accent-marketing)' }}>Hold Start Date</label>
                    <input required type="date" className="form-input" value={formData.holdFromDate} onChange={e => setFormData({...formData, holdFromDate: e.target.value})} />
                  </div>
                  
                  <div className="form-group">
                    <label className="form-label" style={{ color: 'var(--accent-marketing)' }}>Hold End Date</label>
                    <input required type="date" className="form-input" value={formData.holdToDate} onChange={e => setFormData({...formData, holdToDate: e.target.value})} />
                  </div>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">{formData.type === 'Sales Promotion' ? 'Province Name' : 'Location'}</label>
                <input required type="text" className="form-input" placeholder={formData.type === 'Sales Promotion' ? 'e.g., Ontario' : 'e.g., Moscone Center'} value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} />
              </div>

              <div className="flex justify-between mt-6 pt-4" style={{ borderTop: '1px solid var(--border-color)' }}>
                <button type="button" className="btn btn-secondary" onClick={handleCloseModal}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingEvent ? 'Save Changes' : 'Create Event'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deploy Items Modal */}
      {isDeployModalOpen && activeEvent && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '1rem'
        }}>
          <div className="card animate-fade-in" style={{ width: '100%', maxWidth: '500px' }}>
            <h2 className="mb-2">Assign Items</h2>
            <p className="mb-4 text-secondary" style={{ fontSize: '0.875rem' }}>Deploying to: {activeEvent.name}</p>
            
            {itemsWithAvailability.length === 0 ? (
              <p>No inventory items available to assign. Please add items to the inventory first.</p>
            ) : (
              <form onSubmit={handleDeploySubmit}>
                <div className="form-group">
                  <label className="form-label">Select Item</label>
                  <select 
                    required 
                    className="form-select" 
                    value={deployData.itemId} 
                    onChange={e => {
                      setError('');
                      setDeployData({...deployData, itemId: e.target.value});
                    }}
                  >
                    {itemsWithAvailability.map(item => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.available} {item.unit} available)
                      </option>
                    ))}
                  </select>
                </div>
                
                <div className="form-group">
                  <label className="form-label">Quantity to Deploy</label>
                  <input 
                    required 
                    type="number" 
                    min="1" 
                    className="form-input" 
                    value={deployData.quantity} 
                    onChange={e => {
                      setError('');
                      setDeployData({...deployData, quantity: e.target.value});
                    }} 
                  />
                </div>

                {error && (
                  <div style={{ color: 'var(--accent-perishable)', fontSize: '0.875rem', marginBottom: '1rem', padding: '0.5rem', background: 'rgba(244, 63, 94, 0.1)', borderRadius: 'var(--radius-md)' }}>
                    {error}
                  </div>
                )}

                <div className="flex justify-between mt-6 pt-4" style={{ borderTop: '1px solid var(--border-color)' }}>
                  <button type="button" className="btn btn-secondary" onClick={handleCloseDeployModal}>Cancel</button>
                  <button type="submit" className="btn btn-primary">Assign Item</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

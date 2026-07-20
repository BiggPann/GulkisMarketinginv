import { createContext, useState, useEffect, useContext } from 'react';

const InventoryContext = createContext();

export function InventoryProvider({ children }) {
  const [items, setItems] = useState([]);
  const [events, setEvents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Fetch initial data
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [itemsRes, eventsRes, categoriesRes] = await Promise.all([
          fetch('/api/items'),
          fetch('/api/events'),
          fetch('/api/categories')
        ]);
        
        if (itemsRes.ok && eventsRes.ok && categoriesRes.ok) {
          const fetchedItems = await itemsRes.json();
          const fetchedEvents = await eventsRes.json();
          const fetchedCategories = await categoriesRes.json();
          setItems(fetchedItems);
          setEvents(fetchedEvents);
          setCategories(fetchedCategories);
        } else {
          console.error("Failed to fetch from backend API");
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    };
    
    fetchData();
    
    // Optional: basic polling for "real-time" feel without WebSockets
    const intervalId = setInterval(fetchData, 5000);
    return () => clearInterval(intervalId);
  }, []);

  const addItem = async (item) => {
    try {
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item)
      });
      if (res.ok) {
        const savedItem = await res.json();
        setItems(prev => [...prev, savedItem]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const updateItem = async (updatedItem) => {
    try {
      const res = await fetch(`/api/items/${updatedItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedItem)
      });
      if (res.ok) {
        setItems(prev => prev.map(item => item.id === updatedItem.id ? updatedItem : item));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const deleteItem = async (id) => {
    try {
      const res = await fetch(`/api/items/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setItems(prev => prev.filter(item => item.id !== id));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const addEvent = async (event) => {
    try {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event)
      });
      if (res.ok) {
        const savedEvent = await res.json();
        setEvents(prev => [...prev, savedEvent]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const updateEvent = async (updatedEvent) => {
    try {
      const res = await fetch(`/api/events/${updatedEvent.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedEvent)
      });
      if (res.ok) {
        setEvents(prev => prev.map(event => event.id === updatedEvent.id ? updatedEvent : event));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const deleteEvent = async (id) => {
    try {
      const res = await fetch(`/api/events/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setEvents(prev => prev.filter(event => event.id !== id));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const addCategory = async (name) => {
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name })
      });
      if (res.ok) {
        setCategories(prev => [...prev, name].sort());
      }
    } catch (e) {
      console.error(e);
    }
  };

  const deleteCategory = async (name) => {
    try {
      const res = await fetch(`/api/categories/${encodeURIComponent(name)}`, { method: 'DELETE' });
      if (res.ok) {
        setCategories(prev => prev.filter(c => c !== name));
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <InventoryContext.Provider value={{ items, setItems, addItem, updateItem, deleteItem, events, setEvents, addEvent, updateEvent, deleteEvent, categories, addCategory, deleteCategory, loading }}>
      {children}
    </InventoryContext.Provider>
  );
}

export function useInventory() {
  return useContext(InventoryContext);
}

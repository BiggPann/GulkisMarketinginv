const xlsx = require('xlsx');
const sqlite3 = require('sqlite3').verbose();

const db = new sqlite3.Database('inventory.sqlite');

const workbook = xlsx.readFile('CONTROLE DE STOCK (2).xlsx');
const sheetName = workbook.SheetNames[0];
const sheet = workbook.Sheets[sheetName];

// Skip first 2 rows which are headers in this specific sheet layout
const data = xlsx.utils.sheet_to_json(sheet, { range: 1 });

db.serialize(() => {
  db.all("SELECT name FROM items", [], (err, rows) => {
    if (err) {
      console.error(err);
      return;
    }
    
    const existingNames = new Set(rows.map(r => r.name.toLowerCase().trim()));
    
    let added = 0;
    let skipped = 0;
    
    data.forEach(row => {
      // row.__EMPTY_1 is 'Descreva o Produto' (Item Name)
      // row.__EMPTY_5 is 'Estoque atual' (Current Stock / Quantity)
      
      const itemName = row.__EMPTY_1;
      const quantity = row.__EMPTY_5;
      
      if (itemName && typeof itemName === 'string' && itemName.trim() !== '') {
        const cleanName = itemName.trim();
        
        if (!existingNames.has(cleanName.toLowerCase())) {
          const id = Date.now().toString() + Math.random().toString(36).substring(2, 9);
          const category = 'Event Assets';
          const unit = 'units';
          const status = 'Available';
          
          db.run(
            "INSERT INTO items (id, name, category, quantity, unit, status, expiryDate, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [id, cleanName, category, quantity || 0, unit, status, null, null]
          );
          
          existingNames.add(cleanName.toLowerCase());
          added++;
        } else {
          skipped++;
        }
      }
    });
    
    console.log(`Import complete! Added ${added} new items. Skipped ${skipped} items that were already in the database.`);
  });
});

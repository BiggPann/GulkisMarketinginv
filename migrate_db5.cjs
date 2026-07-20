const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('inventory.sqlite');

db.serialize(() => {
  // Try to rename date to fromDate
  db.run(`ALTER TABLE events RENAME COLUMN date TO fromDate`, function(err) {
    if (err) {
      console.log("Could not rename column (maybe old sqlite or already renamed):", err.message);
      // If it fails, maybe we need to create a new table and copy data, but Node 18/20 sqlite3 usually supports it.
    } else {
      console.log("Renamed 'date' to 'fromDate'.");
    }
  });
  
  db.run(`ALTER TABLE events ADD COLUMN toDate TEXT`, function(err) {
    if (err) console.log("Add toDate:", err.message);
  });
  
  db.run(`ALTER TABLE events ADD COLUMN consumedItems TEXT`, function(err) {
    if (err) console.log("Add consumedItems:", err.message);
  });
  
  // Update T-shirts and Hats to Marketing Material
  db.run(`UPDATE items SET category = 'Marketing Material' WHERE name LIKE '%T-shirt%' OR name LIKE '%T-Shirt%' OR name LIKE '%Tshirt%' OR name LIKE '%hat%' OR name LIKE '%Hat%'`, function(err) {
    if (err) console.error("Update categories error:", err.message);
    else console.log(`Categories updated: ${this.changes} rows`);
  });
});

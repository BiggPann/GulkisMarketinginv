const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('inventory.sqlite');

db.run(`UPDATE items SET category = 'Point of Sale (POS Assets)' WHERE name LIKE '%T-shirt%' OR name LIKE '%T-Shirt%' OR name LIKE '%Tshirt%' OR name LIKE '%Cap%' OR name LIKE '%Counter%'`, function(err) {
  if (err) {
    return console.error(err.message);
  }
  console.log(`Row(s) updated: ${this.changes}`);
});

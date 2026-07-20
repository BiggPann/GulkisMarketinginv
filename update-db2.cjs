const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('inventory.sqlite');

db.run(`UPDATE items SET category = 'Point of Sale (POS Assets)' WHERE name IN ('T-shirts', 'Caps', 'Display Counter')`, function(err) {
  if (err) {
    return console.error(err.message);
  }
  console.log(`Row(s) updated: ${this.changes}`);
});

const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('inventory.sqlite');

db.run("UPDATE items SET category = 'Event Assets' WHERE category = 'Permanent Items'", function(err) {
  if (err) {
    return console.error(err.message);
  }
  console.log(`Row(s) updated: ${this.changes}`);
});

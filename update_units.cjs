const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('inventory.sqlite');

db.serialize(() => {
  db.run("UPDATE items SET unit = 'units' WHERE unit = 'pcs'", (err) => {
    if (err) console.error(err);
    else console.log('Updated unit for items in db.');
  });
});
db.close();

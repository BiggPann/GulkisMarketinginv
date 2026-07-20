const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('inventory.sqlite');

db.serialize(() => {
  db.run(`ALTER TABLE events ADD COLUMN holdFromDate TEXT`, function(err) {
    if (err) console.log("Add holdFromDate error:", err.message);
    else console.log("Added holdFromDate column to events.");
  });
  db.run(`ALTER TABLE events ADD COLUMN holdToDate TEXT`, function(err) {
    if (err) console.log("Add holdToDate error:", err.message);
    else console.log("Added holdToDate column to events.");
  });
});

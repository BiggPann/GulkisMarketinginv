const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('inventory.sqlite');

db.serialize(() => {
  db.run(`ALTER TABLE events ADD COLUMN type TEXT DEFAULT 'Events and Actionables'`, function(err) {
    if (err) console.log("Add type error:", err.message);
    else console.log("Added type column to events.");
  });
});

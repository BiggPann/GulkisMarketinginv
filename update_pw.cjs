const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('inventory.sqlite');

db.run(`UPDATE users SET password = ? WHERE username = ?`, ['Gulkis@4405', 'admin'], function(err) {
  if (err) {
    return console.error(err.message);
  }
  console.log(`Row(s) updated: ${this.changes}`);
});

db.close();

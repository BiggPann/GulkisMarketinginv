const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('inventory.sqlite');

db.serialize(() => {
  db.run("UPDATE events SET type = 'Sales Promotion' WHERE type = 'Sales'", (err) => {
    if (err) console.error(err);
    else console.log('Updated Sales');
  });
  db.run("UPDATE events SET type = 'Events and Activation' WHERE type = 'Events and Actionables'", (err) => {
    if (err) console.error(err);
    else console.log('Updated Actionables');
  });
});
db.close();

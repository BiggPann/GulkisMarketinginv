const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('inventory.sqlite');

const flyerImgPath = 'C:/Users/User/.gemini/antigravity/brain/1471f52e-fde8-4eea-a1cb-21b361edfae6/media__1782813394541.png';
const bagImgPath = 'C:/Users/User/.gemini/antigravity/brain/1471f52e-fde8-4eea-a1cb-21b361edfae6/media__1782813405951.png';

const getBase64 = (path) => {
  if (fs.existsSync(path)) {
    const bitmap = fs.readFileSync(path);
    return `data:image/png;base64,${bitmap.toString('base64')}`;
  }
  return null;
};

const flyerBase64 = getBase64(flyerImgPath);
const bagBase64 = getBase64(bagImgPath);

db.serialize(() => {
  if (flyerBase64) {
    db.run(`UPDATE items SET image = ? WHERE name LIKE '%Flyer%'`, [flyerBase64], function(err) {
      if (err) console.error("Error updating flyers:", err);
      else console.log(`Flyers updated. Rows affected: ${this.changes}`);
    });
  } else {
    console.log("Flyer image not found");
  }

  if (bagBase64) {
    db.get(`SELECT id FROM items WHERE name LIKE '%Bag%'`, (err, row) => {
      if (row) {
        db.run(`UPDATE items SET image = ? WHERE id = ?`, [bagBase64, row.id], function(err) {
          if (err) console.error("Error updating bags:", err);
          else console.log(`Bags updated. Rows affected: ${this.changes}`);
        });
      } else {
        // Create new item 'Bags'
        const id = Date.now().toString();
        db.run(`INSERT INTO items (id, name, category, quantity, unit, status, image) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [id, 'Bags', 'Marketing Material', 0, 'pcs', 'Out of Stock', bagBase64], function(err) {
            if (err) console.error("Error creating bags:", err);
            else console.log("Created Bags item with image.");
          }
        );
      }
    });
  } else {
    console.log("Bag image not found");
  }
});

setTimeout(() => {
  db.close();
  console.log("Done.");
}, 1000);

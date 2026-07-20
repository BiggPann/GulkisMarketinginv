const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('inventory.sqlite');

const translations = {
  "TOTEN MILK": "Milk Totem",
  "DISPLAY COUNTER KID": "Kids Display Counter",
  "CARROSSEL": "Carousel",
  "GANGORRA DE PLASTICO": "Plastic Seesaw",
  "LABIRINTO": "Maze",
  "GABGORRA DE FERRO": "Iron Seesaw",
  "ESCORREGA COM CASA DE PLASTICO": "Slide with Plastic House",
  "GANGORRA DE 4 LUGARES": "4-Seater Seesaw",
  "JOGO DE ADIVINHA EM FERRO": "Iron Guessing Game",
  "BACKDROOP  GULKIS INFANTIL": "Gulkis Kids Backdrop",
  "TRAMPOLIM PEQUENO": "Small Trampoline",
  "FATO DE MASCOTE GULKIS": "Gulkis Mascot Suit",
  "LEGOS GRANDES": "Large Legos",
  "ROLAP UAMI INFANTIL": "Uami Kids Roll-up Banner",
  "VACA DE GESSO DE PÉ": "Standing Plaster Cow",
  "VACA DE GESSO DEITADA": "Lying Plaster Cow",
  "VACA DE GESSO COM PLACA": "Plaster Cow with Sign",
  "ESCORREGA COM BALOIÇO DE FERRO": "Slide with Iron Swing",
  "ROLAP GULKIS INFANTIL": "Gulkis Kids Roll-up Banner",
  "ARCO INSUFLAVEL PARA ENTRADA": "Inflatable Entrance Arch",
  "Expositor": "Display Counter",
  "Pula Pula M": "Medium Trampoline",
  "Grand Pula Pula": "Large Trampoline",
  "Trampoline": "Large Trampoline"
};

const mergeGroups = {
  "Medium Trampoline": ["PULA PULA MEDIO", "Pula Pula M"],
  "Large Trampoline": ["TRAMPOLIM GRANDE", "Grand Pula Pula", "Trampoline"],
  "Slides": ["ESCORREGA", "Slides"],
  "Tent": ["TENDA", "Tent"],
  "Large Climbing Net": ["TREPO GRANDE", "Climbing Net"],
  "Prize Roulette": ["ROLETA DE PREMIOS", "Rollata"]
};

db.serialize(() => {
  db.all("SELECT id, name, quantity FROM items", [], (err, rows) => {
    if (err) return console.error(err);
    
    const dbOperations = [];
    
    // Process merges first
    for (const [targetName, sourceNames] of Object.entries(mergeGroups)) {
      const itemsToMerge = rows.filter(r => sourceNames.includes(r.name));
      if (itemsToMerge.length > 0) {
        const totalQuantity = itemsToMerge.reduce((sum, item) => sum + Number(item.quantity), 0);
        const keeper = itemsToMerge[0];
        
        // Update keeper
        dbOperations.push({
          sql: "UPDATE items SET name = ?, quantity = ? WHERE id = ?",
          params: [targetName, totalQuantity, keeper.id]
        });
        
        // Delete others
        for (let i = 1; i < itemsToMerge.length; i++) {
          dbOperations.push({
            sql: "DELETE FROM items WHERE id = ?",
            params: [itemsToMerge[i].id]
          });
        }
      }
    }
    
    // Refresh rows after logical merges to avoid translating deleted items
    const deletedIds = dbOperations.filter(op => op.sql.startsWith("DELETE")).map(op => op.params[0]);
    const remainingRows = rows.filter(r => !deletedIds.includes(r.id));
    
    // Process simple translations
    const mergedNames = Object.keys(mergeGroups);
    for (const row of remainingRows) {
      if (translations[row.name] && !mergedNames.includes(translations[row.name])) {
        dbOperations.push({
          sql: "UPDATE items SET name = ? WHERE id = ?",
          params: [translations[row.name], row.id]
        });
      }
    }
    
    // Execute all operations
    db.serialize(() => {
      db.run("BEGIN TRANSACTION");
      for (const op of dbOperations) {
        db.run(op.sql, op.params);
      }
      db.run("COMMIT", (err) => {
        if (err) console.error("Transaction failed:", err);
        else console.log("Translation and merge completed successfully!");
      });
    });
  });
});

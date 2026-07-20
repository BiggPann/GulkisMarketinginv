const xlsx = require('xlsx');
const fs = require('fs');

try {
  const workbook = xlsx.readFile('CONTROLE DE STOCK.xlsx');
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const data = xlsx.utils.sheet_to_json(worksheet, { header: 1 });
  
  const items = [];
  
  // Data starts at row index 5
  for (let i = 5; i < data.length; i++) {
    const row = data[i];
    if (row && row[1]) {
      const name = String(row[1]).trim();
      const quantity = row[5] !== undefined ? Number(row[5]) : (row[4] !== undefined ? Number(row[4]) : 0);
      
      if (name) {
        items.push({
          id: `excel_${i}`,
          name: name,
          category: 'Marketing', // default category
          quantity: quantity,
          unit: 'pcs',
          status: quantity > 0 ? 'Available' : 'Out of Stock'
        });
      }
    }
  }

  fs.writeFileSync('src/context/initialInventory.json', JSON.stringify(items, null, 2));
  console.log(`Extracted ${items.length} items to src/context/initialInventory.json`);

} catch (error) {
  console.error("Error extracting data:", error);
}

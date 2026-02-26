function generateMockData(count) {
  var groups = ['IT_PERIPHERALS', 'IT_COMPONENTS', 'IT_NETWORKING', 'IT_STORAGE', 'IT_DISPLAYS'];
  var items = [
    'Wireless Mouse', 'Mechanical Keyboard', '27" Monitor', 'DDR5 RAM 16GB',
    'USB-C Hub', 'Webcam 1080p', 'Laptop Charger 65W', 'SSD 1TB NVMe',
    'Ethernet Cable Cat6', 'Docking Station', 'Headset Wireless', 'Graphics Card',
    'Power Supply 750W', 'CPU Cooler', 'Motherboard ATX', 'Network Switch 24-Port',
    'UPS Battery Backup', 'External HDD 2TB', 'Thermal Paste', 'DisplayPort Cable',
    'Surge Protector', 'Cable Management Kit', 'Monitor Stand', 'Keyboard Wrist Rest',
    'Laptop Stand', 'HDMI Adapter', 'Wireless Router', 'USB Flash Drive 64GB',
    'Desk Lamp LED', 'Printer Toner Cartridge'
  ];

  var data = [];
  for (var i = 0; i < count; i++) {
    var onHand = Math.floor(Math.random() * 80) + 5;
    var unitCost = Math.round((Math.random() * 500 + 10) * 100) / 100;

    // Simulate FIFO allocation
    var qtyCurrent = Math.floor(onHand * Math.random() * 0.7);
    var remaining = onHand - qtyCurrent;
    var qty3to4 = Math.floor(remaining * Math.random());
    remaining -= qty3to4;
    var qty4to5 = Math.floor(remaining * Math.random());
    var qty5plus = remaining - qty4to5;

    var agingQty = qty3to4 + qty4to5 + qty5plus;
    if (agingQty <= 0) { qty3to4 = 1; agingQty = 1; }

    var prov3to4 = qty3to4 * unitCost * 0.1;
    var prov4to5 = qty4to5 * unitCost * 0.4;
    var prov5plus = qty5plus * unitCost * 1.0;
    var stockValue = onHand * unitCost;
    var provisionAmount = prov3to4 + prov4to5 + prov5plus;

    data.push({
      itemId: 'ITEM-' + String(1000 + i),
      description: items[i % items.length],
      itemGroup: groups[i % groups.length],
      onHandQty: onHand,
      unitCost: unitCost,
      stockValue: Math.round(stockValue * 100) / 100,
      qtyCurrent: qtyCurrent,
      qty3to4: qty3to4,
      qty4to5: qty4to5,
      qty5plus: qty5plus,
      agingQty: agingQty,
      agingStockValue: Math.round(agingQty * unitCost * 100) / 100,
      prov3to4: Math.round(prov3to4 * 100) / 100,
      prov4to5: Math.round(prov4to5 * 100) / 100,
      prov5plus: Math.round(prov5plus * 100) / 100,
      provisionAmount: Math.round(provisionAmount * 100) / 100,
      effectiveValue: Math.round((stockValue - provisionAmount) * 100) / 100,
    });
  }
  return data;
}

module.exports = { generateMockData };

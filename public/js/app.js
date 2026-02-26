// ============================================================
// Item Provisioning Dashboard - FIFO Aging
// ============================================================

(function () {
  'use strict';

  // ============================================================
  // Chart.js global defaults
  // ============================================================
  Chart.defaults.font.family = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
  Chart.defaults.font.size = 12;
  Chart.defaults.color = '#64748b';

  // ============================================================
  // Column definitions for the detail table
  // ============================================================
  var COLUMNS = [
    { key: 'itemId',          header: 'Item ID',             type: 'string',   align: 'left' },
    { key: 'description',     header: 'Description',         type: 'string',   align: 'left' },
    { key: 'itemGroup',       header: 'Item Group',          type: 'string',   align: 'center' },
    { key: 'onHandQty',       header: 'Total On Hand',       type: 'number',   align: 'right' },
    { key: 'qtyCurrent',      header: 'Qty Current',         type: 'number',   align: 'right',  cssClass: 'col-current' },
    { key: 'qty3to4',         header: 'Qty 3-4yr',           type: 'number',   align: 'right',  cssClass: 'col-bracket-10' },
    { key: 'qty4to5',         header: 'Qty 4-5yr',           type: 'number',   align: 'right',  cssClass: 'col-bracket-40' },
    { key: 'qty5plus',        header: 'Qty 5yr+',            type: 'number',   align: 'right',  cssClass: 'col-bracket-100' },
    { key: 'agingQty',        header: 'Aging Qty',           type: 'number',   align: 'right',  cssClass: 'col-aging' },
    { key: 'unitCost',        header: 'Unit Cost (S$)',      type: 'currency', align: 'right' },
    { key: 'stockValue',      header: 'Total Value (S$)',    type: 'currency', align: 'right' },
    { key: 'agingStockValue', header: 'Aging Value (S$)',    type: 'currency', align: 'right',  cssClass: 'col-aging' },
    { key: 'prov3to4',        header: 'Prov 10% (S$)',       type: 'currency', align: 'right',  cssClass: 'col-bracket-10' },
    { key: 'prov4to5',        header: 'Prov 40% (S$)',       type: 'currency', align: 'right',  cssClass: 'col-bracket-40' },
    { key: 'prov5plus',       header: 'Prov 100% (S$)',      type: 'currency', align: 'right',  cssClass: 'col-bracket-100' },
    { key: 'provisionAmount', header: 'Total Provision (S$)',type: 'currency', align: 'right',  cssClass: 'col-provision' },
    { key: 'effectiveValue',  header: 'Effective Value (S$)',type: 'currency', align: 'right',  cssClass: 'col-effective' }
  ];

  // ============================================================
  // State
  // ============================================================
  var state = {
    rawData: [],
    filteredData: [],
    sortColumn: null,
    sortDirection: 'asc',
    activeTab: 'dashboard',
    chartInstances: {}
  };

  // ============================================================
  // DOM references
  // ============================================================
  var dom = {};

  function cacheDom() {
    dom.headerRow     = document.getElementById('headerRow');
    dom.dataBody      = document.getElementById('dataBody');
    dom.btnLoad       = document.getElementById('btnLoadData');
    dom.btnExport     = document.getElementById('btnExport');
    dom.rowCount      = document.getElementById('rowCount');
    dom.dataSource    = document.getElementById('dataSource');
    dom.loadingOverlay = document.getElementById('loadingOverlay');
    dom.filterItemGroup = document.getElementById('filterItemGroup');
    dom.filterBracket = document.getElementById('filterBracket');
    dom.filterSearch  = document.getElementById('filterSearch');
    dom.tabs          = document.querySelectorAll('.tab-nav .tab');
    dom.dashboardView = document.getElementById('dashboardView');
    dom.tableView     = document.getElementById('tableView');
    dom.guideView     = document.getElementById('guideView');
    dom.kpiContainer  = document.getElementById('kpiContainer');
  }

  // ============================================================
  // Formatting helpers
  // ============================================================
  function fmtCurrency(v) {
    if (v == null || isNaN(v)) return '-';
    return Number(v).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtNumber(v) {
    if (v == null || isNaN(v)) return '-';
    return Number(v).toLocaleString('en-SG');
  }

  function fmtCellValue(col, value) {
    if (value == null) return '-';
    switch (col.type) {
      case 'currency': return fmtCurrency(value);
      case 'number':   return fmtNumber(value);
      default:         return String(value);
    }
  }

  function compactCurrency(v) {
    if (v >= 1e6) return 'S$ ' + (v / 1e6).toFixed(1) + 'M';
    if (v >= 1e3) return 'S$ ' + (v / 1e3).toFixed(1) + 'K';
    return 'S$ ' + fmtCurrency(v);
  }

  // ============================================================
  // Data fetching
  // ============================================================
  async function loadData() {
    dom.loadingOverlay.classList.remove('hidden');
    dom.btnLoad.disabled = true;

    try {
      var resp = await fetch('/api/aging-items');
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      var json = await resp.json();

      state.rawData = json.data || [];
      populateFilters();
      applyFilters();

      dom.btnExport.disabled = false;

      var meta = json.metadata || {};
      dom.dataSource.textContent =
        meta.source === 'mock' ? 'Mock Data' :
        'Fabric Live (' + meta.queryTimeSeconds + 's)';

    } catch (err) {
      alert('Failed to load data: ' + err.message);
      console.error(err);
    } finally {
      dom.loadingOverlay.classList.add('hidden');
      dom.btnLoad.disabled = false;
    }
  }

  // ============================================================
  // Filters
  // ============================================================
  function populateFilters() {
    var groups = {};
    state.rawData.forEach(function (r) {
      if (r.itemGroup) groups[r.itemGroup] = true;
    });
    populateSelect(dom.filterItemGroup, Object.keys(groups).sort());
  }

  function populateSelect(el, options) {
    var current = el.value;
    el.innerHTML = '<option value="">All</option>';
    options.forEach(function (opt) {
      var o = document.createElement('option');
      o.value = opt;
      o.textContent = opt;
      el.appendChild(o);
    });
    el.value = current;
  }

  function applyFilters() {
    var ig = dom.filterItemGroup.value;
    var br = dom.filterBracket.value;
    var search = (dom.filterSearch.value || '').toLowerCase().trim();

    state.filteredData = state.rawData.filter(function (r) {
      if (ig && r.itemGroup !== ig) return false;
      if (br === '10' && r.qty3to4 <= 0) return false;
      if (br === '40' && r.qty4to5 <= 0) return false;
      if (br === '100' && r.qty5plus <= 0) return false;
      if (search) {
        var haystack = ((r.itemId || '') + ' ' + (r.description || '')).toLowerCase();
        if (haystack.indexOf(search) === -1) return false;
      }
      return true;
    });

    updateKPIs();
    updateCharts();
    renderTable();
    dom.rowCount.textContent = state.filteredData.length + ' items';
  }

  // ============================================================
  // KPIs
  // ============================================================
  function updateKPIs() {
    var data = state.filteredData;
    if (!data.length) {
      document.getElementById('kpiTotalParts').textContent = '-';
      document.getElementById('kpiAgingQty').textContent = 'aging qty';
      document.getElementById('kpiStockValue').textContent = '-';
      document.getElementById('kpiProvision').textContent = '-';
      document.getElementById('kpiProvisionPct').textContent = 'of aging value';
      document.getElementById('kpiEffective').textContent = '-';
      document.getElementById('kpiAvgAge').textContent = '-';
      return;
    }

    var totalOnHand = 0, totalAging = 0, totalStockVal = 0, totalAgingVal = 0, totalProv = 0, totalEff = 0;
    var totalQty3to4 = 0, totalQty4to5 = 0, totalQty5plus = 0;

    data.forEach(function (r) {
      totalOnHand += (r.onHandQty || 0);
      totalAging += (r.agingQty || 0);
      totalStockVal += (r.stockValue || 0);
      totalAgingVal += (r.agingStockValue || 0);
      totalProv += (r.provisionAmount || 0);
      totalEff += (r.effectiveValue || 0);
      totalQty3to4 += (r.qty3to4 || 0);
      totalQty4to5 += (r.qty4to5 || 0);
      totalQty5plus += (r.qty5plus || 0);
    });

    var provPct = totalAgingVal > 0 ? (totalProv / totalAgingVal * 100).toFixed(1) : '0.0';

    document.getElementById('kpiTotalParts').textContent = fmtNumber(data.length);
    document.getElementById('kpiAgingQty').textContent = fmtNumber(totalAging) + ' aging of ' + fmtNumber(totalOnHand) + ' total';
    document.getElementById('kpiStockValue').textContent = compactCurrency(totalAgingVal);
    document.getElementById('kpiProvision').textContent = compactCurrency(totalProv);
    document.getElementById('kpiProvisionPct').textContent = provPct + '% of aging value';
    document.getElementById('kpiEffective').textContent = compactCurrency(totalEff);
    document.getElementById('kpiAvgAge').textContent =
      fmtNumber(totalQty3to4) + ' / ' + fmtNumber(totalQty4to5) + ' / ' + fmtNumber(totalQty5plus);
  }

  // ============================================================
  // Charts
  // ============================================================
  function destroyCharts() {
    Object.keys(state.chartInstances).forEach(function (k) {
      if (state.chartInstances[k]) {
        state.chartInstances[k].destroy();
        delete state.chartInstances[k];
      }
    });
  }

  function updateCharts() {
    destroyCharts();
    if (!state.filteredData.length) return;

    renderBracketChart();
    renderBracketQtyChart();
    renderTopPartsChart();
  }

  function renderBracketChart() {
    var totals = { prov3to4: 0, prov4to5: 0, prov5plus: 0, val3to4: 0, val4to5: 0, val5plus: 0 };
    state.filteredData.forEach(function (r) {
      totals.prov3to4 += (r.prov3to4 || 0);
      totals.prov4to5 += (r.prov4to5 || 0);
      totals.prov5plus += (r.prov5plus || 0);
      totals.val3to4 += (r.qty3to4 || 0) * (r.unitCost || 0);
      totals.val4to5 += (r.qty4to5 || 0) * (r.unitCost || 0);
      totals.val5plus += (r.qty5plus || 0) * (r.unitCost || 0);
    });

    var labels = ['3-4 Yrs (10%)', '4-5 Yrs (40%)', '5+ Yrs (100%)'];
    var ctx = document.getElementById('chartBracket').getContext('2d');
    state.chartInstances.bracket = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Aging Stock Value',
            data: [Math.round(totals.val3to4), Math.round(totals.val4to5), Math.round(totals.val5plus)],
            backgroundColor: ['rgba(217, 119, 6, 0.25)', 'rgba(234, 88, 12, 0.25)', 'rgba(220, 38, 38, 0.25)'],
            borderColor: ['#d97706', '#ea580c', '#dc2626'],
            borderWidth: 1
          },
          {
            label: 'Provision Amount',
            data: [Math.round(totals.prov3to4), Math.round(totals.prov4to5), Math.round(totals.prov5plus)],
            backgroundColor: ['rgba(217, 119, 6, 0.85)', 'rgba(234, 88, 12, 0.85)', 'rgba(220, 38, 38, 0.85)'],
            borderColor: ['#d97706', '#ea580c', '#dc2626'],
            borderWidth: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return ctx.dataset.label + ': S$ ' + fmtCurrency(ctx.raw);
              }
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              callback: function (v) { return 'S$ ' + (v >= 1e6 ? (v/1e6).toFixed(1)+'M' : v >= 1e3 ? (v/1e3).toFixed(0)+'K' : v); }
            }
          }
        }
      }
    });
  }

  function renderBracketQtyChart() {
    var totals = { qty3to4: 0, qty4to5: 0, qty5plus: 0, qtyCurrent: 0 };
    state.filteredData.forEach(function (r) {
      totals.qtyCurrent += (r.qtyCurrent || 0);
      totals.qty3to4 += (r.qty3to4 || 0);
      totals.qty4to5 += (r.qty4to5 || 0);
      totals.qty5plus += (r.qty5plus || 0);
    });

    var ctx = document.getElementById('chartQtyBreakdown').getContext('2d');
    state.chartInstances.qtyBreakdown = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Current (<3yr)', '3-4 Yrs (10%)', '4-5 Yrs (40%)', '5+ Yrs (100%)'],
        datasets: [{
          data: [totals.qtyCurrent, totals.qty3to4, totals.qty4to5, totals.qty5plus],
          backgroundColor: ['#059669', '#d97706', '#ea580c', '#dc2626'],
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        aspectRatio: 1.6,
        plugins: {
          legend: {
            position: 'right',
            labels: { font: { size: 12 }, padding: 12 }
          },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                var total = ctx.dataset.data.reduce(function(s,v){return s+v;}, 0);
                var pct = total > 0 ? ((ctx.raw / total) * 100).toFixed(1) : 0;
                return ctx.label + ': ' + fmtNumber(ctx.raw) + ' (' + pct + '%)';
              }
            }
          }
        }
      }
    });
  }

  function renderTopPartsChart() {
    var sorted = state.filteredData.slice().sort(function (a, b) {
      return (b.provisionAmount || 0) - (a.provisionAmount || 0);
    });
    var top = sorted.slice(0, 15);

    var labels = top.map(function (r) {
      var desc = (r.description || r.itemId || '');
      return desc.length > 35 ? desc.substring(0, 33) + '...' : desc;
    });

    var ctx = document.getElementById('chartTopParts').getContext('2d');
    state.chartInstances.topParts = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Prov 10% (3-4yr)',
            data: top.map(function (r) { return Math.round(r.prov3to4 || 0); }),
            backgroundColor: 'rgba(217, 119, 6, 0.85)',
            borderColor: '#d97706',
            borderWidth: 1
          },
          {
            label: 'Prov 40% (4-5yr)',
            data: top.map(function (r) { return Math.round(r.prov4to5 || 0); }),
            backgroundColor: 'rgba(234, 88, 12, 0.85)',
            borderColor: '#ea580c',
            borderWidth: 1
          },
          {
            label: 'Prov 100% (5yr+)',
            data: top.map(function (r) { return Math.round(r.prov5plus || 0); }),
            backgroundColor: 'rgba(220, 38, 38, 0.85)',
            borderColor: '#dc2626',
            borderWidth: 1
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return ctx.dataset.label + ': S$ ' + fmtCurrency(ctx.raw);
              }
            }
          }
        },
        scales: {
          x: {
            stacked: true,
            beginAtZero: true,
            ticks: {
              callback: function (v) { return 'S$ ' + (v >= 1e6 ? (v/1e6).toFixed(1)+'M' : v >= 1e3 ? (v/1e3).toFixed(0)+'K' : v); }
            }
          },
          y: { stacked: true }
        }
      }
    });

    document.getElementById('chartTopParts').parentElement.style.height = Math.max(400, top.length * 32) + 'px';
  }

  // ============================================================
  // Table rendering
  // ============================================================
  function renderHeaders() {
    dom.headerRow.innerHTML = '';
    COLUMNS.forEach(function (col, idx) {
      var th = document.createElement('th');
      th.textContent = col.header;
      th.className = col.align === 'right' ? 'col-right' : col.align === 'center' ? 'col-center' : '';
      if (col.cssClass) th.className += ' ' + col.cssClass;

      var arrow = document.createElement('span');
      arrow.className = 'sort-arrow';
      arrow.textContent = ' \u25B4';
      th.appendChild(arrow);

      th.addEventListener('click', function () { sortBy(idx); });
      dom.headerRow.appendChild(th);
    });
  }

  function renderTable() {
    dom.dataBody.innerHTML = '';
    var data = state.filteredData;

    var frag = document.createDocumentFragment();
    data.forEach(function (row) {
      var tr = document.createElement('tr');

      COLUMNS.forEach(function (col) {
        var td = document.createElement('td');
        var val = row[col.key];
        td.className = col.align === 'right' ? 'col-right' : col.align === 'center' ? 'col-center' : '';

        // Zero-suppress aging columns
        if ((col.key === 'qty3to4' || col.key === 'qty4to5' || col.key === 'qty5plus' ||
             col.key === 'prov3to4' || col.key === 'prov4to5' || col.key === 'prov5plus') && (!val || val === 0)) {
          td.textContent = '-';
          td.className += ' col-zero';
        } else {
          td.textContent = fmtCellValue(col, val);
        }

        // Highlight aging qty columns
        if (col.key === 'qty5plus' && val > 0) td.className += ' highlight-100';
        if (col.key === 'qty4to5' && val > 0) td.className += ' highlight-40';
        if (col.key === 'qty3to4' && val > 0) td.className += ' highlight-10';

        tr.appendChild(td);
      });

      frag.appendChild(tr);
    });

    dom.dataBody.appendChild(frag);
  }

  // ============================================================
  // Sorting
  // ============================================================
  function sortBy(colIdx) {
    var col = COLUMNS[colIdx];
    if (state.sortColumn === colIdx) {
      state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      state.sortColumn = colIdx;
      state.sortDirection = 'asc';
    }

    var dir = state.sortDirection === 'asc' ? 1 : -1;
    var key = col.key;

    state.filteredData.sort(function (a, b) {
      var va = a[key], vb = b[key];
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb)) * dir;
    });

    renderTable();
    updateSortIndicators(colIdx);
  }

  function updateSortIndicators(activeIdx) {
    var ths = dom.headerRow.querySelectorAll('th');
    ths.forEach(function (th, idx) {
      var arrow = th.querySelector('.sort-arrow');
      th.classList.remove('sorted');
      if (idx === activeIdx) {
        th.classList.add('sorted');
        arrow.textContent = state.sortDirection === 'asc' ? ' \u25B4' : ' \u25BE';
      } else {
        arrow.textContent = ' \u25B4';
      }
    });
  }

  // ============================================================
  // Tab navigation
  // ============================================================
  function switchTab(tabName) {
    state.activeTab = tabName;

    dom.tabs.forEach(function (t) {
      t.classList.toggle('active', t.dataset.tab === tabName);
    });

    dom.dashboardView.classList.toggle('hidden', tabName !== 'dashboard');
    dom.tableView.classList.toggle('hidden', tabName !== 'table');
    dom.guideView.classList.toggle('hidden', tabName !== 'guide');
    dom.kpiContainer.classList.toggle('hidden', tabName === 'guide');

    if (tabName === 'dashboard' && state.filteredData.length) {
      updateCharts();
    }
  }

  // ============================================================
  // Excel export
  // ============================================================
  function exportToExcel() {
    if (!state.filteredData.length) return;

    var exportData = state.filteredData.map(function (r) {
      var row = {};
      COLUMNS.forEach(function (col) {
        row[col.header] = r[col.key];
      });
      return row;
    });

    var ws = XLSX.utils.json_to_sheet(exportData);
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Aging Items');

    var colWidths = COLUMNS.map(function (col) {
      return { wch: Math.max(col.header.length + 2, 12) };
    });
    ws['!cols'] = colWidths;

    var today = new Date().toISOString().split('T')[0];
    XLSX.writeFile(wb, 'Item_Provisioning_FIFO_' + today + '.xlsx');
  }

  // ============================================================
  // Initialize
  // ============================================================
  function init() {
    cacheDom();
    renderHeaders();

    dom.btnLoad.addEventListener('click', loadData);
    dom.btnExport.addEventListener('click', exportToExcel);

    dom.filterItemGroup.addEventListener('change', applyFilters);
    dom.filterBracket.addEventListener('change', applyFilters);

    var searchTimeout;
    dom.filterSearch.addEventListener('input', function () {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(applyFilters, 300);
    });

    dom.tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        switchTab(this.dataset.tab);
      });
    });

    loadData();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();

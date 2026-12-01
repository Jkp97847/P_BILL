import React, { useState, useMemo } from 'react';
import { useBilling } from '../../context/NonGstBillingContext';
import { useToast } from '../../context/NonGstToastContext';
import PrintableBill from '../NonGstPrintableBill';
import { 
  Search, 
  Printer, 
  Edit3, 
  Trash2, 
  Download, 
  Upload, 
  FileText, 
  Calendar, 
  IndianRupee, 
  Eye,
  TrendingUp,
  X,
  CheckCircle,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Lock
} from 'lucide-react';

import { 
  getAvailableFinancialYears, 
  getCurrentFinancialYear, 
  isDateInFinancialYear 
} from '../../../utils/financialYear';
import { useNavigationHistory } from '../../../context/NavigationHistoryContext';

export default function ReportTab() {
  const { navigate } = useNavigationHistory();
  const {
    bills,
    settings,
    deleteBill,
    startEditingBill,
    triggerPrint,
    triggerPrintReport,
    triggerPrintMultipleBills,
    exportUserData,
    importUserData
  } = useBilling();

  const [selectedBillIds, setSelectedBillIds] = useState([]);

  const handleEditBill = (bill) => {
    startEditingBill(bill);
    setPrintModalBill(null);
    navigate({ module: 'nongst_billing', tab: 'generate' });
  };

  const { showToast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  
  // Financial Year Filter State ('ALL' | e.g. '2026' for FY 2026-27: 1 Apr 2026 - 31 Mar 2027)
  const currentFY = useMemo(() => getCurrentFinancialYear(), []);
  const [selectedFY, setSelectedFY] = useState('ALL');

  // Sorting state for column headers (Title Tab)
  const [sortField, setSortField] = useState('date');
  const [sortDirection, setSortDirection] = useState('desc'); // 'asc' | 'desc'

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const renderSortIcon = (field) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60 inline ml-1 shrink-0" />;
    }
    return sortDirection === 'asc' 
      ? <ArrowUp className="w-3.5 h-3.5 text-indigo-600 inline ml-1 shrink-0 font-bold" />
      : <ArrowDown className="w-3.5 h-3.5 text-indigo-600 inline ml-1 shrink-0 font-bold" />;
  };

  const [printModalBill, setPrintModalBill] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [notification, setNotification] = useState(null);

  // Available Financial Years calculated dynamically from bills dates
  const availableFYs = useMemo(() => {
    const dates = (bills || []).map(b => b.date).filter(Boolean);
    return getAvailableFinancialYears(dates);
  }, [bills]);

  // Overall Statistics calculation
  const stats = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const totalBillsCount = bills.length;
    const totalAmount = bills.reduce((sum, b) => sum + Number(b.grandTotal || 0), 0);

    const todayBills = bills.filter(b => b.date === todayStr);
    const todayAmount = todayBills.reduce((sum, b) => sum + Number(b.grandTotal || 0), 0);

    return {
      totalBillsCount,
      totalAmount,
      todayCount: todayBills.length,
      todayAmount
    };
  }, [bills]);

  // Filtered Bills with Search, From/To Date Range, and Financial Year Filter
  const filteredBills = useMemo(() => {
    return bills.filter(bill => {
      const q = searchTerm.toLowerCase().trim();
      const matchSearch =
        !q ||
        (bill.billNo && bill.billNo.toLowerCase().includes(q)) ||
        (bill.customerName && bill.customerName.toLowerCase().includes(q)) ||
        (bill.customerMobile && bill.customerMobile.includes(q)) ||
        (bill.items && bill.items.some(it => it.name && it.name.toLowerCase().includes(q)));

      let matchDate = true;
      if (fromDate && bill.date < fromDate) matchDate = false;
      if (toDate && bill.date > toDate) matchDate = false;

      const matchFY = !selectedFY || selectedFY === 'ALL' || isDateInFinancialYear(bill.date, selectedFY);

      return matchSearch && matchDate && matchFY;
    });
  }, [bills, searchTerm, fromDate, toDate, selectedFY]);

  // Arranged / Sorted Bills (Ascending or Descending by Title Tab)
  const sortedBills = useMemo(() => {
    return [...filteredBills].sort((a, b) => {
      let diff = 0;
      if (sortField === 'billNo') {
        diff = (a.billNo || '').localeCompare(b.billNo || '', undefined, { numeric: true });
      } else if (sortField === 'customer') {
        diff = (a.customerName || '').localeCompare(b.customerName || '');
      } else if (sortField === 'mobile') {
        diff = (a.customerMobile || '').localeCompare(b.customerMobile || '');
      } else if (sortField === 'items') {
        diff = (a.items?.length || 0) - (b.items?.length || 0);
      } else if (sortField === 'amount') {
        diff = Number(a.grandTotal || 0) - Number(b.grandTotal || 0);
      } else {
        // 'date'
        diff = new Date(a.date || a.createdAt || 0) - new Date(b.date || b.createdAt || 0);
      }
      return sortDirection === 'asc' ? diff : -diff;
    });
  }, [filteredBills, sortField, sortDirection]);

  // Active Filtered Statistics (Reflects Financial Year or Single Date Selection)
  const activeStats = useMemo(() => {
    const totalBillsCount = filteredBills.length;
    const totalAmount = filteredBills.reduce((sum, b) => sum + Number(b.grandTotal || 0), 0);
    return {
      totalBillsCount,
      totalAmount
    };
  }, [filteredBills]);

  // Helper to get active period label for print
  const getActiveFilterLabel = () => {
    if (fromDate && toDate) {
      return `दिनांक: ${fromDate} से ${toDate}`;
    }
    if (fromDate) {
      return `दिनांक: ${fromDate} से आगे`;
    }
    if (toDate) {
      return `दिनांक: ${toDate} तक`;
    }
    if (selectedFY && selectedFY !== 'ALL') {
      const fyObj = availableFYs.find(f => f.key === selectedFY);
      return fyObj ? fyObj.displayTitle : `वित्तीय वर्ष: ${selectedFY}`;
    }
    return 'समस्त वित्तीय वर्ष एवं रिकॉर्ड (All Records)';
  };

  // Print current filtered list
  const handlePrintCurrentReport = () => {
    triggerPrintReport({
      items: filteredBills,
      filterDate: getActiveFilterLabel(),
      searchTerm,
      stats: activeStats,
      isYearly: selectedFY !== 'ALL'
    });
  };

  // Print full Yearly Report for FY (1 April to 31 March)
  const handlePrintYearlyReport = (fyStartYear = selectedFY !== 'ALL' ? selectedFY : currentFY.key) => {
    const fyObj = availableFYs.find(f => f.key === String(fyStartYear)) || currentFY;
    const fyItems = bills.filter(b => isDateInFinancialYear(b.date, fyObj.startYear));

    triggerPrintReport({
      items: fyItems,
      filterDate: fyObj.displayTitle,
      searchTerm: '',
      isYearly: true
    });
  };

  // Handle re-print
  const handleRePrint = (bill) => {
    triggerPrint(bill);
  };

  // Open Preview Modal
  const handleOpenPreviewModal = (bill) => {
    setPrintModalBill(bill);
  };

  // Handle delete (Strict Stack Order)
  const confirmDelete = (id) => {
    try {
      deleteBill(id);
      setSelectedBillIds(prev => prev.filter(bid => bid !== id));
      setDeleteConfirmId(null);
      showToast('warning', 'बिल सफलतापूर्वक हटा दिया गया!', 'बिल हटाया गया');
      setNotification('बिल सफलतापूर्वक हटा दिया गया!');
      setTimeout(() => setNotification(null), 3000);
    } catch (err) {
      setDeleteConfirmId(null);
      showToast('error', err.message || 'बिल हटाने में त्रुटि!', 'त्रुटि');
      setNotification(err.message);
      setTimeout(() => setNotification(null), 5000);
    }
  };

  // Handle personal JSON backup export
  const handleExport = () => {
    try {
      exportUserData();
      showToast('success', 'आपका व्यक्तिगत डेटा बैकअप (.json) सफलतापूर्वक डाउनलोड हो गया!', 'बैकअप डाउनलोड');
    } catch (err) {
      showToast('error', 'बैकअप डाउनलोड में त्रुटि: ' + err.message, 'त्रुटि');
    }
  };

  // Handle JSON backup import
  const handleFileImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target.result);
        const res = importUserData(json);
        if (res.success) {
          showToast('success', res.message || 'डेटा बैकअप सफलतापूर्वक रीस्टोर हो गया!', 'डेटा रीस्टोर सफल');
          setNotification('डेटा बैकअप सफलतापूर्वक रिस्टोर हो गया!');
        } else {
          showToast('error', res.message || 'फ़ाइल पढ़ने में त्रुटि!', 'रीस्टोर विफल');
        }
      } catch (err) {
        showToast('error', 'अमान्य JSON फ़ाइल: ' + err.message, 'अमान्य फाइल');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
    setTimeout(() => setNotification(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Success Notification */}
      {notification && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 px-4 py-3 rounded-lg flex items-center gap-2 font-medium">
          <CheckCircle className="w-5 h-5 text-emerald-600" />
          <span>{notification}</span>
        </div>
      )}

      {/* 1. Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Bills */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase">कुल जारी बिल</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {stats.totalBillsCount}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
            <FileText className="w-6 h-6" />
          </div>
        </div>

        {/* Total Turnover */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase">कुल बिक्री (Turnover)</p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              ₹{stats.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <IndianRupee className="w-6 h-6" />
          </div>
        </div>

        {/* Today's Bills */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase">आज के बिल</p>
            <p className="text-2xl font-extrabold text-blue-900 mt-1">
              {stats.todayCount}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <Calendar className="w-6 h-6" />
          </div>
        </div>

        {/* Today's Sales */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase">आज की कुल बिक्री</p>
            <p className="text-2xl font-extrabold text-amber-700 mt-1">
              ₹{stats.todayAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 2. Search, Financial Year & Date Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="w-full lg:w-64 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ग्राहक नाम, मोबाइल या बिल नं. खोजें..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>

        {/* Filters Group: Financial Year + Single Date */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Financial Year Filter (April to March) */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-indigo-200 px-2.5 py-1.5 rounded-lg">
            <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="text-xs font-bold text-indigo-950 shrink-0">वित्तीय वर्ष:</span>
            <select
              value={selectedFY}
              onChange={(e) => setSelectedFY(e.target.value)}
              className="text-xs font-bold text-slate-800 bg-transparent outline-none cursor-pointer pr-1"
              title="वित्तीय वर्ष (1 अप्रैल से 31 मार्च) अनुसार बिल फ़िल्टर करें"
            >
              <option value="ALL">सभी वित्तीय वर्ष (All Years)</option>
              {availableFYs.map(fy => (
                <option key={fy.key} value={fy.key}>
                  {fy.hindiLabel}
                </option>
              ))}
            </select>
          </div>

          {/* From Date and To Date Range Pickers */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 px-2.5 py-1.5 rounded-lg">
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">दिनांक से:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="text-xs bg-transparent text-slate-800 outline-none cursor-pointer font-medium"
              title="प्रारंभिक दिनांक (From Date) चुनें"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 px-2.5 py-1.5 rounded-lg">
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">तक:</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="text-xs bg-transparent text-slate-800 outline-none cursor-pointer font-medium"
              title="अंतिम दिनांक (To Date) चुनें"
            />
          </div>

          {/* Reset button */}
          {(fromDate || toDate || selectedFY !== 'ALL') && (
            <button
              onClick={() => {
                setFromDate('');
                setToDate('');
                setSelectedFY('ALL');
              }}
              className="text-xs text-rose-600 hover:bg-rose-50 font-bold px-2 py-1 rounded border border-rose-200 transition-colors cursor-pointer"
              title="फ़िल्टर हटाएं"
            >
              ✕ हटाएं
            </button>
          )}
        </div>

        {/* Print & Backup Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 justify-end">
          {/* Yearly Report Print Button */}
          <button
            type="button"
            onClick={() => handlePrintYearlyReport(selectedFY !== 'ALL' ? selectedFY : currentFY.key)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white font-black text-xs rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap"
            title="चयनित वित्तीय वर्ष (1 अप्रैल से 31 मार्च) की वार्षिक रिपोर्ट A4 साइज में प्रिंट करें"
          >
            <Printer className="w-4 h-4" />
            <span>🖨️ वार्षिक रिपोर्ट प्रिंट (April-March)</span>
          </button>

          {/* Selected Bills Multi-Print Button */}
          {selectedBillIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const toPrint = sortedBills.filter(b => selectedBillIds.includes(b.id));
                triggerPrintMultipleBills(toPrint);
              }}
              className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap"
              title="चयनित सभी बिलों को अलग-अलग पेज पर एक ही प्रिंट में निकालें"
            >
              <Printer className="w-4 h-4" />
              <span>🖨️ चयनित बिल प्रिंट करें ({selectedBillIds.length})</span>
            </button>
          )}

          {/* Current List Print */}
          <button
            type="button"
            onClick={handlePrintCurrentReport}
            className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap"
            title="वर्तमान स्क्रीन पर प्रदर्शित सभी बिलों की रिपोर्ट लिस्ट प्रिंट करें"
          >
            <Printer className="w-4 h-4" />
            <span>वर्तमान लिस्ट प्रिंट ({filteredBills.length})</span>
          </button>

          {/* Backup Buttons */}
          <button
            onClick={handleExport}
            title="अपने सभी बिलों व सेटिंग्स का बैकअप डाउनलोड करें"
            className="px-2.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>एक्सपोर्ट</span>
          </button>

          <label
            title="पुराना बैकअप रिस्टोर करें"
            className="px-2.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>आयात</span>
            <input
              type="file"
              accept=".json"
              onChange={handleFileImport}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Active Financial Year Banner Info */}
      {selectedFY !== 'ALL' && (
        <div className="bg-gradient-to-r from-indigo-50 via-indigo-100/70 to-emerald-50 border border-indigo-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <span className="font-black text-indigo-950 block">
                {availableFYs.find(f => f.key === selectedFY)?.displayTitle || `वित्तीय वर्ष ${selectedFY}`}
              </span>
              <span className="text-[11px] text-slate-600">
                1 अप्रैल से 31 मार्च तक का वार्षिक खुदरा बिक्री डेटा फ़िल्टर किया गया है
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-white px-3 py-1 rounded-lg border border-indigo-200 font-bold text-slate-800">
              कुल बिल: <span className="text-indigo-600 font-black">{filteredBills.length}</span>
            </div>
            <div className="bg-white px-3 py-1 rounded-lg border border-emerald-200 font-bold text-slate-800">
              कुल बिक्री राशि: <span className="text-emerald-700 font-black">₹{Math.round(activeStats.totalAmount || 0).toLocaleString('en-IN')}</span>
            </div>
            <button
              type="button"
              onClick={() => handlePrintYearlyReport(selectedFY)}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg flex items-center gap-1 shadow-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>यह वार्षिक रिपोर्ट प्रिंट करें</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. Bills Table */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <span>📋 पिछले सभी बिलों का विवरण</span>
            <span className="text-xs font-normal text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
              {filteredBills.length} रिकॉर्ड्स
            </span>
          </h3>
        </div>

        {filteredBills.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-bold text-slate-700">कोई बिल नहीं मिला</p>
            <p className="text-xs text-slate-400 mt-1">
              नया बिल बनाने के लिए 'बिल बनाएं' टैब पर जाएं।
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700 uppercase tracking-wider">
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={filteredBills.length > 0 && selectedBillIds.length === filteredBills.length}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedBillIds(filteredBills.map(b => b.id));
                        } else {
                          setSelectedBillIds([]);
                        }
                      }}
                      className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      title="सभी बिल चुनें / हटाएं"
                    />
                  </th>
                  <th 
                    onClick={() => handleSort('billNo')} 
                    className="py-3 px-4 cursor-pointer hover:bg-slate-200/70 transition-colors select-none"
                    title="बिल नंबर अनुसार छांटें"
                  >
                    <div className="flex items-center gap-1">
                      <span>बिल नं.</span>
                      {renderSortIcon('billNo')}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('date')} 
                    className="py-3 px-4 cursor-pointer hover:bg-slate-200/70 transition-colors select-none"
                    title="दिनांक अनुसार छांटें"
                  >
                    <div className="flex items-center gap-1">
                      <span>दिनांक</span>
                      {renderSortIcon('date')}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('customer')} 
                    className="py-3 px-4 cursor-pointer hover:bg-slate-200/70 transition-colors select-none"
                    title="ग्राहक नाम अनुसार छांटें"
                  >
                    <div className="flex items-center gap-1">
                      <span>ग्राहक का नाम</span>
                      {renderSortIcon('customer')}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('mobile')} 
                    className="py-3 px-4 cursor-pointer hover:bg-slate-200/70 transition-colors select-none"
                    title="मोबाइल नंबर अनुसार छांटें"
                  >
                    <div className="flex items-center gap-1">
                      <span>मोबाइल नं.</span>
                      {renderSortIcon('mobile')}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('items')} 
                    className="py-3 px-4 text-center cursor-pointer hover:bg-slate-200/70 transition-colors select-none"
                    title="सामान संख्या अनुसार छांटें"
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span>कुल सामान</span>
                      {renderSortIcon('items')}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('amount')} 
                    className="py-3 px-4 text-right cursor-pointer hover:bg-slate-200/70 transition-colors select-none"
                    title="राशि अनुसार छांटें"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>फाइनल राशि (₹)</span>
                      {renderSortIcon('amount')}
                    </div>
                  </th>
                  <th className="py-3 px-4 text-center">एक्शन (Action)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sortedBills.map((bill) => {
                  const isLatestBill = bill.id === bills[0]?.id;
                  return (
                  <tr key={bill.id} className="hover:bg-slate-50/70 transition-colors">
                    {/* Checkbox */}
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedBillIds.includes(bill.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedBillIds(prev => [...prev, bill.id]);
                          } else {
                            setSelectedBillIds(prev => prev.filter(id => id !== bill.id));
                          }
                        }}
                        className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                    </td>

                    {/* Bill No */}
                    <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span>{bill.billNo}</span>
                        {isLatestBill && (
                          <span className="text-[9px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.5 rounded border border-amber-300 whitespace-nowrap">
                            अंतिम बिल
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Date */}
                    <td className="py-3 px-4 text-slate-600 text-xs font-medium whitespace-nowrap">
                      {bill.date}
                    </td>

                    {/* Customer Name */}
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {bill.customerName || 'नकद ग्राहक'}
                    </td>

                    {/* Customer Mobile */}
                    <td className="py-3 px-4 font-mono text-slate-600 text-xs">
                      {bill.customerMobile || '—'}
                    </td>

                    {/* Items count */}
                    <td className="py-3 px-4 text-center">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 font-semibold text-slate-700">
                        {bill.items ? bill.items.length : 0} आइटम
                      </span>
                    </td>

                    {/* Grand Total */}
                    <td className="py-3 px-4 text-right font-mono font-extrabold text-emerald-700 text-base">
                      ₹{Number(bill.grandTotal || 0).toFixed(2)}
                    </td>

                    {/* Actions: Re-Print, Preview, Edit, Delete */}
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        {/* Instant Re-Print Button */}
                        <button
                          onClick={() => handleRePrint(bill)}
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md font-bold text-xs flex items-center gap-1 transition-colors shadow-xs cursor-pointer"
                          title="तुरंत दोबारा प्रिंट निकालें (Re-Print)"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>प्रिंट</span>
                        </button>

                        {/* View Preview Button */}
                        <button
                          onClick={() => handleOpenPreviewModal(bill)}
                          className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors cursor-pointer"
                          title="बिल का प्रीव्यू देखें"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {/* Edit Button - Always Available */}
                        <button
                          onClick={() => handleEditBill(bill)}
                          className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-md font-bold text-xs flex items-center gap-1 transition-colors border border-blue-200 cursor-pointer"
                          title="बिल में संशोधन करें (Edit)"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>एडिट</span>
                        </button>

                        {/* Delete Button - Stack Order (Only Last Bill Allowed) */}
                        {isLatestBill ? (
                          <button
                            onClick={() => setDeleteConfirmId(bill.id)}
                            className="p-1.5 text-rose-500 hover:text-white hover:bg-rose-600 rounded-md transition-colors cursor-pointer"
                            title="अंतिम बिल हटाएं (Delete Last Bill)"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              showToast('error', `⚠️ केवल सबसे अंतिम बिल (#${bills[0]?.billNo || ''}) ही हटाया जा सकता है! बीच के बिल हटाना प्रतिबंधित है। आवश्यकता होने पर आप बिल को एडिट कर सकते हैं।`, 'हटाना प्रतिबंधित');
                            }}
                            className="p-1.5 text-slate-300 hover:text-rose-500 rounded-md transition-colors cursor-not-allowed opacity-50"
                            title="⚠️ केवल सबसे अंतिम बिल ही हटाया जा सकता है! बीच के बिल डिलीट करना प्रतिबंधित है।"
                          >
                            <Lock className="w-3.5 h-3.5 inline mr-0.5" />
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h4 className="text-base font-bold text-slate-900">क्या आप इस बिल को हटाना चाहते हैं?</h4>
              <p className="text-xs text-slate-500 mt-1">
                यह बिल हमेशा के लिए हट जाएगा और इसे वापस नहीं लाया जा सकेगा।
              </p>
            </div>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                रद्द करें (Cancel)
              </button>
              <button
                onClick={() => confirmDelete(deleteConfirmId)}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm cursor-pointer"
              >
                हाँ, हटाएं (Delete)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Re-Print Preview Modal */}
      {printModalBill && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-100 rounded-2xl max-w-4xl w-full p-4 md:p-6 my-8 shadow-2xl relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-300 mb-4">
              <div>
                <h4 className="font-bold text-slate-900 text-lg flex items-center gap-2">
                  <Printer className="w-5 h-5 text-indigo-600" />
                  <span>बिल प्रीव्यू व प्रिंट (Invoice #{printModalBill.billNo})</span>
                </h4>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleEditBill(printModalBill)}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-md cursor-pointer transition-colors"
                  title="इस बिल को संशोधित / एडिट करें"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>बिल एडिट करें</span>
                </button>
                <button
                  onClick={() => triggerPrint(printModalBill)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>प्रिंट विंडो खोलें</span>
                </button>
                <button
                  onClick={() => setPrintModalBill(null)}
                  className="p-2 hover:bg-slate-200 rounded-lg text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Render Bill Paper inside Screen Modal */}
            <div className="bg-white p-2 rounded-xl shadow-inner max-h-[75vh] overflow-y-auto">
              <PrintableBill bill={printModalBill} settings={settings} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { triggerA4Print } from '../../utils/printA4Helper';
import {
  fetchShopSettingsFromCloud,
  saveShopSettingsToCloud,
  fetchRechargeBillsFromCloud,
  saveRechargeBillToCloud,
  deleteRechargeBillFromCloud,
  bulkSyncRechargeBillsToCloud
} from '../../lib/supabaseSync.js';

const RechargeContext = createContext();

export function calculateConvenienceFee(amount, settings) {
  const num = parseFloat(amount) || 0;
  if (num <= 0) return 0;
  
  const ruleType = settings?.feeRuleType || 'slab';
  if (ruleType === 'flat') {
    return parseFloat(settings?.flatFeeAmount) || 10;
  }
  if (ruleType === 'percent') {
    const pct = parseFloat(settings?.percentFeeRate) || 1;
    return Math.round((num * pct) / 100);
  }
  // Default tiered slab: ₹5 per ₹1000 (e.g. 1-1000 -> 5, 1001-2000 -> 10)
  const unit = parseFloat(settings?.feeSlabUnit) || 1000;
  const rate = parseFloat(settings?.feePerSlab) || 5;
  return Math.ceil(num / unit) * rate;
}

export function RechargeProvider({ children }) {
  const { currentUser, impersonatedSeller, users } = useAuth();
  const effectiveSeller = impersonatedSeller || currentUser;
  const isSuperAdmin = currentUser?.role === 'superadmin';
  const activeUserId = effectiveSeller?.id || effectiveSeller?.username || 'default_seller';

  // LocalStorage keys scoped to effective seller
  const storageKeyBills = `recharge_bills_${activeUserId}`;
  const storageKeySettings = `recharge_settings_${activeUserId}`;

  // Default initial settings per seller
  const getInitialSettings = () => {
    const isDemo = activeUserId === 'seller_demo' || activeUserId === 'seller1' || effectiveSeller?.username === 'seller1';
    try {
      const saved = localStorage.getItem(storageKeySettings);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...parsed,
          isConfigured: parsed.isConfigured !== undefined 
            ? Boolean(parsed.isConfigured) 
            : (isDemo || Boolean(parsed.shopName && parsed.ownerName))
        };
      }
    } catch {
      // ignore
    }

    if (isDemo) {
      return {
        shopName: 'स्मार्ट रिचार्ज & ई-मित्र केंद्र',
        shopPhone: '9784730824',
        ownerName: 'अधिकृत एजेंट',
        address: 'मुख्य बाजार, सीकर (राज.)',
        bankName: 'State Bank of India',
        accountNumber: '61098663856',
        ifscCode: 'SBIN0031338',
        upiId: '9784730824@upi',
        feeRuleType: 'slab',     // 'slab' | 'flat' | 'percent'
        feeSlabUnit: 1000,       // ₹1000
        feePerSlab: 5,           // ₹5 per ₹1000
        flatFeeAmount: 10,
        percentFeeRate: 1,
        paperSize: 'thermal80',  // 'thermal80' | 'thermal58' | 'a4'
        showBankOnSlip: true,
        showQrCodeOnSlip: true,
        showStampOnSlip: true,
        footerNote: 'यह एक कंप्यूटरीकृत सत्यापित रसीद है। लेन-देन सफलतापूर्वक संपन्न हुआ।',
        isConfigured: true
      };
    }

    return {
      shopName: '',
      shopPhone: effectiveSeller?.profile?.mobile || '',
      ownerName: '',
      address: '',
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      upiId: '',
      feeRuleType: 'slab',
      feeSlabUnit: 1000,
      feePerSlab: 5,
      flatFeeAmount: 10,
      percentFeeRate: 1,
      paperSize: 'thermal80',
      showBankOnSlip: true,
      showQrCodeOnSlip: true,
      showStampOnSlip: true,
      footerNote: 'यह एक कंप्यूटरीकृत सत्यापित रसीद है। लेन-देन सफलतापूर्वक संपन्न हुआ।',
      isConfigured: false
    };
  };

  const [settings, setSettings] = useState(() => getInitialSettings());

  const deletedStorageKey = `recharge_deleted_bills_${activeUserId}`;

  const loadDeletedTxnSet = () => {
    try {
      const raw = localStorage.getItem(deletedStorageKey);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return new Set(arr.map(String));
      }
    } catch {
      // ignore
    }
    return new Set();
  };

  const addDeletedTxnTombstone = (id) => {
    try {
      const set = loadDeletedTxnSet();
      if (id) set.add(String(id));
      localStorage.setItem(deletedStorageKey, JSON.stringify(Array.from(set)));
    } catch {
      // ignore
    }
  };

  const getInitialTransactions = () => {
    try {
      const saved = localStorage.getItem(storageKeyBills);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }

    const isDemo = activeUserId === 'seller_demo' || activeUserId === 'seller1' || effectiveSeller?.username === 'seller1';
    if (!isDemo) return [];

    // Default sample transaction on true first-time boot for demo
    return [
      {
        id: 'TXN-JVVNL-' + Date.now().toString(36).toUpperCase(),
        serviceType: 'electricity',
        operatorName: 'जयपुर डिस्कॉम (JVVNL)',
        operatorLogo: '/recharge_assets/jaipur_discom.svg',
        consumerNo: '110298471234',
        customerName: 'सुभाष चन्द्र वर्मा',
        billDate: new Date().toISOString().split('T')[0],
        billAmount: 1450,
        conveFee: 10,
        totalAmount: 1460,
        subDivision: 'सीकर ग्रामीण (A-1)',
        notes: 'बिजली बिल भुगतान सफल',
        createdAt: new Date().toISOString(),
        userId: activeUserId,
        sellerShop: effectiveSeller?.profile?.shopName || 'स्मार्ट रिचार्ज & ई-मित्र केंद्र'
      }
    ];
  };

  // Load transactions for effective seller
  const [transactions, setTransactions] = useState(() => getInitialTransactions());

  // Reload settings and transactions if active seller changes + Background Supabase Sync
  useEffect(() => {
    let isMounted = true;
    const initialSettings = getInitialSettings();
    const initialTxns = getInitialTransactions();
    setSettings(initialSettings);
    setTransactions(initialTxns);

    (async () => {
      try {
        const [cloudSettings, cloudBills] = await Promise.all([
          fetchShopSettingsFromCloud(activeUserId, 'recharge'),
          fetchRechargeBillsFromCloud(activeUserId)
        ]);

        if (!isMounted) return;

        if (cloudSettings) {
          setSettings(prev => ({ ...prev, ...cloudSettings }));
        } else if (initialSettings && initialSettings.shopName) {
          saveShopSettingsToCloud(activeUserId, 'recharge', initialSettings);
        }

        if (cloudBills && cloudBills.length > 0) {
          const deletedSet = loadDeletedTxnSet();
          cloudBills.forEach(cb => {
            if (deletedSet.has(String(cb.id))) {
              deleteRechargeBillFromCloud(cb.id);
            }
          });
          setTransactions(prev => {
            const byId = new Map();
            (prev || []).forEach(item => {
              if (item && item.id && !deletedSet.has(String(item.id))) {
                byId.set(String(item.id), item);
              }
            });
            cloudBills.forEach(cb => {
              if (!cb || !cb.id || deletedSet.has(String(cb.id))) return;
              const existing = byId.get(String(cb.id));
              if (!existing) {
                byId.set(String(cb.id), cb);
              } else {
                const localTime = Date.parse(existing.updatedAt || existing.createdAt || 0) || 0;
                const cloudTime = Date.parse(cb.updatedAt || cb.createdAt || 0) || 0;
                if (cloudTime > localTime) {
                  byId.set(String(cb.id), cb);
                }
              }
            });
            return Array.from(byId.values()).sort((a, b) => {
              const ta = Date.parse(a.createdAt || a.billDate || 0) || 0;
              const tb = Date.parse(b.createdAt || b.billDate || 0) || 0;
              return tb - ta;
            });
          });
        } else if (initialTxns && initialTxns.length > 0) {
          bulkSyncRechargeBillsToCloud(activeUserId, initialTxns);
        }
      } catch (err) {
        console.warn('Supabase Recharge sync warning:', err);
      }
    })();

    return () => { isMounted = false; };
  }, [activeUserId]);

  // Save transactions to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(storageKeyBills, JSON.stringify(transactions));
    } catch {
      // ignore
    }
  }, [transactions, storageKeyBills]);

  // Save settings to localStorage and Supabase Cloud
  const updateSettings = (newSettings) => {
    setSettings(prev => {
      const updated = {
        ...prev,
        ...newSettings,
        isConfigured: newSettings.isConfigured !== undefined ? Boolean(newSettings.isConfigured) : prev.isConfigured
      };
      try {
        localStorage.setItem(storageKeySettings, JSON.stringify(updated));
      } catch {
        // ignore
      }
      saveShopSettingsToCloud(activeUserId, 'recharge', updated);
      return updated;
    });
  };

  // Add new bill/recharge
  const addTransaction = (billData) => {
    const uniqueId = 'TXN-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(1000 + Math.random() * 9000);
    const newBill = {
      ...billData,
      id: billData.id || uniqueId,
      createdAt: billData.createdAt || new Date().toISOString(),
      userId: activeUserId,
      sellerShop: settings.shopName || effectiveSeller?.profile?.shopName
    };

    setTransactions(prev => [newBill, ...prev]);
    saveRechargeBillToCloud(activeUserId, newBill);
    return newBill;
  };

  // Active tab state
  const [activeTab, setActiveTab] = useState('generate');

  // Editing transaction state
  const [editingTransaction, setEditingTransaction] = useState(null);

  const startEditingTransaction = (bill) => {
    setEditingTransaction(bill);
    setActiveTab('generate');
  };

  const cancelEditingTransaction = () => {
    setEditingTransaction(null);
  };

  const updateTransaction = (updatedTxn) => {
    const stamped = {
      ...updatedTxn,
      updatedAt: new Date().toISOString()
    };
    setTransactions(prev => prev.map(t => (t.id === stamped.id ? stamped : t)));
    saveRechargeBillToCloud(activeUserId, stamped);
    setEditingTransaction(null);
    return stamped;
  };

  // Delete transaction (Strict Stack Order)
  const deleteTransaction = (id) => {
    if (transactions.length > 0 && transactions[0].id !== id) {
      throw new Error(`⚠️ केवल सबसे अंतिम रसीद (#${transactions[0].id}) ही हटाई जा सकती है! बीच के रिकॉर्ड हटाना प्रतिबंधित है। आप आवश्यकतानुसार रसीद को एडिट/अपडेट कर सकते हैं।`);
    }
    addDeletedTxnTombstone(id);
    setTransactions(prev => prev.filter(t => t.id !== id));
    deleteRechargeBillFromCloud(id);
    if (editingTransaction && editingTransaction.id === id) {
      setEditingTransaction(null);
    }
  };

  // Clear all transactions for active seller
  const clearAllTransactions = () => {
    setTransactions([]);
  };

  // Print slip states (Single & Multi-Slip A4 Auto-Fit)
  const [activePrintSlip, setActivePrintSlip] = useState(null);
  const [activePrintSlips, setActivePrintSlips] = useState([]);

  const printSlip = (bill) => {
    if (!bill) return;
    setActivePrintSlips([]);
    setActivePrintSlip(bill);
    triggerA4Print('#recharge-print-container', '.recharge-slip-wrapper', 180);
  };

  const printMultipleSlips = (billsList) => {
    if (!billsList || billsList.length === 0) return;
    setActivePrintSlip(null);
    setActivePrintSlips(billsList);
    triggerA4Print('#recharge-print-container', '.recharge-slip-wrapper', 250);
  };

  // Backup Export (.json)
  const exportUserData = () => {
    const backupPayload = {
      backupModule: 'recharge_utility',
      backupType: 'recharge_utility_backup',
      moduleName: 'रिचार्ज एवं यूटिलिटी बिल (Recharge & Utility Tab 3)',
      version: '2.0',
      userId: activeUserId,
      userShop: settings.shopName || 'Recharge_Center',
      ownerName: settings.ownerName || '',
      exportedAt: new Date().toISOString(),
      settings: settings,
      transactions: transactions
    };

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backupPayload, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    const safeShopName = (settings.shopName || 'recharge').replace(/[^a-zA-Z0-9_\u0900-\u097F]/g, '_');
    downloadAnchor.setAttribute(
      'download',
      `recharge_utility_backup_${safeShopName}_${new Date().toISOString().split('T')[0]}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    return true;
  };

  // Backup Import (.json)
  const importUserData = (jsonData) => {
    try {
      const parsed = typeof jsonData === 'string' ? JSON.parse(jsonData) : jsonData;

      if (!parsed || typeof parsed !== 'object') {
        throw new Error('अमान्य JSON फ़ाइल स्वरूप।');
      }

      // 1. Cross-check: Block GST Billing backups
      if (
        parsed.backupModule === 'gst_billing' ||
        parsed.backupType === 'gst_billing_backup' ||
        Boolean(parsed.gstBills || parsed.purchases)
      ) {
        throw new Error('⚠️ यह बैकअप फ़ाइल "जीएसटी बिलिंग (GST Billing / Tab 1)" की है! इसे रिचार्ज टैब में लोड नहीं किया जा सकता। कृपया इसे जीएसटी टैब में ही रीस्टोर करें।');
      }

      // 2. Cross-check: Block Non-GST backups
      if (
        parsed.backupModule === 'nongst_billing' ||
        parsed.backupType === 'nongst_billing_backup' ||
        parsed.backupType === 'user_personal_backup' ||
        (Boolean(parsed.bills) && !parsed.transactions)
      ) {
        throw new Error('⚠️ यह बैकअप फ़ाइल "नॉन-जीएसटी (Non-GST / Tab 2)" की है! इसे रिचार्ज टैब में लोड नहीं किया जा सकता। कृपया इसे नॉन-जीएसटी टैब में ही रीस्टोर करें।');
      }

      // 3. Super Admin master backup check
      if (parsed.backupType === 'master_database_backup') {
        throw new Error('⚠️ यह सुपर एडमिन का मास्टर डेटाबेस बैकअप है। इसे केवल सुपर एडमिन पोर्टल से रीस्टोर किया जा सकता है।');
      }

      // 4. Validate Recharge backup identity
      const isRechargeBackup =
        parsed.backupModule === 'recharge_utility' ||
        parsed.backupType === 'recharge_utility_backup' ||
        Boolean(parsed.transactions);

      if (!isRechargeBackup) {
        throw new Error('⚠️ अमान्य बैकअप फ़ाइल! इस फ़ाइल में रिचार्ज अथवा यूटिलिटी बिल का कोई डेटा नहीं मिला।');
      }

      const newSettings = parsed.settings;
      const newTransactions = parsed.transactions;

      if (!newSettings && !Array.isArray(newTransactions)) {
        throw new Error('इस बैकअप फ़ाइल में रिचार्ज अथवा सेटिंग्स का डेटा नहीं मिला।');
      }

      if (newSettings && typeof newSettings === 'object') {
        updateSettings(newSettings);
      }

      if (Array.isArray(newTransactions)) {
        try {
          localStorage.removeItem(deletedStorageKey);
        } catch {
          // ignore
        }
        setTransactions(newTransactions);
        try {
          localStorage.setItem(storageKeyBills, JSON.stringify(newTransactions));
        } catch {
          // ignore
        }
        bulkSyncRechargeBillsToCloud(activeUserId, newTransactions);
      }

      const count = Array.isArray(newTransactions) ? newTransactions.length : 0;
      return {
        success: true,
        message: `रिचार्ज डेटा बैकअप सफलतापूर्वक लोड हो गया! (${count} रसीदें रीस्टोर हुईं)`
      };
    } catch (err) {
      return { success: false, message: err.message || 'अमान्य बैकअप फाइल।' };
    }
  };

  return (
    <RechargeContext.Provider
      value={{
        effectiveSeller,
        isSuperAdmin,
        activeUserId,
        settings,
        updateSettings,
        transactions,
        addTransaction,
        deleteTransaction,
        clearAllTransactions,
        activePrintSlip,
        setActivePrintSlip,
        activePrintSlips,
        printSlip,
        printMultipleSlips,
        exportUserData,
        exportData: exportUserData,
        importUserData,
        importData: importUserData,
        activeTab,
        setActiveTab,
        editingTransaction,
        startEditingTransaction,
        cancelEditingTransaction,
        updateTransaction
      }}
    >
      {children}
    </RechargeContext.Provider>
  );
}

export function useRecharge() {
  const context = useContext(RechargeContext);
  if (!context) {
    throw new Error('useRecharge must be used within a RechargeProvider');
  }
  return context;
}

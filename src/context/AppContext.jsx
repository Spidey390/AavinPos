import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { onSnapshot } from 'firebase/firestore';
import confetti from 'canvas-confetti';
import { initialSettings } from '../data/initialData';
import { playSound } from '../utils/audio';
import { calculateBill, isMoney, roundMoney, validateTender } from '../domain/billing';
import { isCartQuantity, MAX_CART_QUANTITY, setItemQuantity } from '../domain/cart';
import { normalizePhone } from '../domain/customers';
import { categoryKey, mergeSavedCategories, removeSavedCategory } from '../domain/categories';
import { addonNameKey, mergeSavedAddons, removeSavedAddon } from '../domain/addons';
import { sanitizeText } from '../domain/sanitize';
import { newId } from '../domain/ids';
import { canOpen, homeView } from '../domain/access';
import { parseCounterDrafts } from '../domain/drafts';
import { finishStaffSession } from '../domain/staffSignOut';
import { publicError, reportError } from '../services/errors';
import { callFinancial } from '../services/functions';
import {
  workspaceRef, initializeWorkspace, watchConfig, watchRows, executeOrderTransaction, saveTableDraft, draftRevision,
  deleteTable, createTable, updateSettings, syncPublicBrand, createExpense, deleteRecord,
  saveUniqueRecord, deleteUniqueRecord, importProductsBatch, exportDatabaseJSON, importDatabaseJSON,
  resetDatabaseToCleanProduction, refundOrder, recordCustomerAccountPayment
} from '../db/db';

const AppContext = createContext();
const emptyList = [];
const emptyDraft = { items: [], customer: null, discountPercent: 0, fixedDiscount: 0 };
const currentView = role => {
  const view = window.location.hash.slice(1);
  return canOpen(role, view) ? view : homeView(role);
};

function loadCounterDrafts(key) {
  try {
    return parseCounterDrafts(sessionStorage.getItem(key));
  } catch {
    return {};
  }
}

function useRows(workspace, name, enabled, onError, attempt, recordedBy, publicOnly = false) {
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!workspace || !enabled) return;
    let active = true;
    const stop = watchRows(workspace, name, rows => {
      if (active) setState({ workspace, rows, attempt });
    }, error => { if (active) onError(error); }, recordedBy, publicOnly);
    return () => { active = false; stop(); };
  }, [workspace, name, enabled, onError, attempt, recordedBy, publicOnly]);

  const ready = state?.workspace === workspace && state?.attempt === attempt;
  return [enabled && ready ? state.rows : emptyList, !enabled || ready];
}

export function AppProvider({ children, operator, signOut }) {
  const isOwner = operator.role === 'owner';
  const signingOut = useRef(false);
  useEffect(() => {
    if (isOwner) return;
    let active = true, pending = false, retry;
    let attempts = 0;
    const register = async () => {
      if (!active || pending || signingOut.current) return;
      pending = true;
      try { await callFinancial('recordStaffLogin', {}); }
      catch (error) {
        reportError('staff-login-record-failed', error);
        if (active && attempts++ < 3) retry = setTimeout(register, attempts * 10000);
      } finally { pending = false; }
    };
    register();
    const heartbeat = setInterval(register, 60000);
    const onVisible = () => { if (document.visibilityState === 'visible') register(); };
    window.addEventListener('online', register);
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; clearTimeout(retry); clearInterval(heartbeat); window.removeEventListener('online', register); document.removeEventListener('visibilitychange', onVisible); };
  }, [isOwner, operator.uid]);
  const [workspace, setWorkspace] = useState(null);
  const [loadedConfig, setLoadedConfig] = useState(null);
  const [dbStatus, setDbStatus] = useState('loading');
  const [dbError, setDbError] = useState(null);
  const [bootAttempt, setBootAttempt] = useState(0);
  const settings = loadedConfig?.workspace === workspace ? loadedConfig.settings : initialSettings;
  const configReady = dbStatus === 'ready' && loadedConfig?.workspace === workspace;
  const onReadError = React.useCallback(error => {
    reportError('database-read-failed', error);
    setDbStatus('unavailable');
    setDbError(error);
  }, []);
  const [activeView, setActiveView] = useState(() => currentView(operator.role));
  const [activeModal, setActiveModal] = useState(null);
  const [modalData, setModalData] = useState(null);
  const readsOrders = ['orders', 'dashboard', 'reports', 'customers'].includes(activeView);
  const [tables, tablesReady] = useRows(workspace, 'tables', !isOwner || ['tables', 'dashboard'].includes(activeView), onReadError, bootAttempt);
  const [products, productsReady] = useRows(workspace, 'products', !isOwner || ['menu', 'reports', 'dashboard'].includes(activeView), onReadError, bootAttempt);
  const [publicCustomers, customersReady] = useRows(workspace, 'customers', !isOwner || ['customers', 'dashboard'].includes(activeView), onReadError, bootAttempt, undefined, !isOwner);
  const [privateAccounts, accountsReady] = useRows(workspace, 'customerAccounts', isOwner && activeView === 'customers', onReadError, bootAttempt);
  const customers = React.useMemo(() => publicCustomers.map(customer => {
    if (!isOwner) return customer;
    const account = privateAccounts.find(row => row.id === customer.id);
    return { ...customer, creditLimit: account?.creditLimit ?? 0, historyComplete: account?.historyComplete ?? false, openingBalance: account?.openingBalance ?? 0 };
  }), [publicCustomers, privateAccounts, isOwner]);
  const [orderRows, ordersReady] = useRows(workspace, 'orders', readsOrders, onReadError, bootAttempt);
  const orders = React.useMemo(() => [...orderRows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [orderRows]);
  const [expenses, expensesReady] = useRows(workspace, 'expenses', (['expenses', 'dashboard'].includes(activeView) || (isOwner && activeView === 'reports')), onReadError, bootAttempt, isOwner ? undefined : operator.uid);
  const isDbReady = configReady && tablesReady && productsReady && customersReady && ordersReady && expensesReady && accountsReady;
  const categories = React.useMemo(() => {
    const saved = mergeSavedCategories(settings.commonCategories || settings.categories);
    const fromProducts = products.map(p => p.category);
    return mergeSavedCategories(saved, fromProducts);
  }, [settings.commonCategories, settings.categories, products]);

  const [toast, setToast] = useState(null);
  const toastTimeout = useRef();
  useEffect(() => () => clearTimeout(toastTimeout.current), []);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const draftStorageKey = `brew-bite-counter-drafts:${operator.uid}:${workspace}`;
  const [counterState, setCounterState] = useState(null);
  const counterDrafts = React.useMemo(() => counterState?.key === draftStorageKey
    ? counterState.drafts : loadCounterDrafts(draftStorageKey), [counterState, draftStorageKey]);
  const [orderChannel, setChannel] = useState('Counter');
  const [selectedTableId, setSelectedTableId] = useState(null);
  const [isPaying, setIsPaying] = useState(false);
  const paymentLock = useRef(false);
  const draftLock = useRef(false);
  const [isDraftSaving, setIsDraftSaving] = useState(false);
  const quantitySave = useRef(null);
  const [quantityDraft, setQuantityDraft] = useState(null);
  const storedTable = tables.find(table => table.id === selectedTableId) || null;
  const selectedTable = storedTable && quantityDraft?.workspace === workspace && quantityDraft.tableId === storedTable.id
    ? { ...storedTable, activeOrder: quantityDraft.draft } : storedTable;
  const draft = (selectedTable ? selectedTable.activeOrder : counterDrafts[orderChannel]) || emptyDraft;
  const cart = draft.items;
  const draftVersion = draftRevision(draft);
  const { upiVpaId, upiQrImage, payeeName } = settings;
  const paymentRevision = React.useMemo(() => JSON.stringify([
    workspace, selectedTableId, orderChannel, draftVersion, upiVpaId, upiQrImage, payeeName
  ]), [workspace, selectedTableId, orderChannel, draftVersion, upiVpaId, upiQrImage, payeeName]);
  const selectedCustomer = draft.customer;
  const discountPercent = draft.discountPercent || 0;
  const fixedDiscount = draft.fixedDiscount || 0;
  const bill = calculateBill(cart, discountPercent, fixedDiscount);

  useEffect(() => {
    if (!quantityDraft || quantitySave.current) return;
    const table = tables.find(row => row.id === quantityDraft.tableId);
    // Retain the latest typed quantity until the table listener catches up. A newer
    // revision from another cashier must still replace our completed edit.
    if (quantityDraft.workspace !== workspace || !table || !quantityDraft.staleRevisions.includes(draftRevision(table.activeOrder))) {
      setQuantityDraft(null);
    }
  }, [tables, workspace, quantityDraft]);

  useEffect(() => {
    let running = true;
    let initializing = false;
    let cleanup = () => {};

    async function bootstrapAndConnect() {
      if (!running) return;

      cleanup = onSnapshot(workspaceRef, snapshot => {
        if (snapshot.exists()) {
          setWorkspace(snapshot.data().workspace);
          return;
        }
        if (snapshot.metadata.fromCache || initializing) return;
        if (!isOwner) {
          setDbStatus('setup-required');
          return;
        }
        initializing = true;
        initializeWorkspace().catch(error => { if (running) onReadError(error); });
      }, onReadError);
    }

    bootstrapAndConnect();
    return () => { running = false; cleanup(); };
  }, [isOwner, operator.uid, operator.name, operator.email, bootAttempt, onReadError]);

  useEffect(() => {
    if (!workspace) return;
    setSelectedTableId(null);
    setActiveModal(null);
    return watchConfig(workspace, next => {
      setLoadedConfig({ workspace, settings: next });
      setDbStatus('ready');
    }, onReadError);
  }, [workspace, bootAttempt, onReadError]);

  useEffect(() => {
    if (workspace && isOwner) {
      syncPublicBrand(workspace).catch(error => reportError('branding-sync-failed', error));
    }
  }, [workspace, isOwner]);

  useEffect(() => {
    const navigate = () => {
      const view = currentView(operator.role);
      setActiveView(view);
      if (!paymentLock.current) setActiveModal(null);
      if (view !== 'pos') setIsMobileCartOpen(false);
      setIsMobileMenuOpen(false);
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, [operator.role]);

  function navigate(view) {
    if (!canOpen(operator.role, view) || paymentLock.current) return;
    if (view !== activeView) window.location.hash = view;
    setActiveView(view);
    setIsMobileCartOpen(false);
    setIsMobileMenuOpen(false);
  }

  function showToast(message, type = 'success') {
    clearTimeout(toastTimeout.current);
    setToast({ message, type });
    toastTimeout.current = setTimeout(() => setToast(null), 4000);
  }

  async function signOutWithAttendance() {
    if (signingOut.current) return;
    signingOut.current = true;
    // Local sign-out must still work offline. Unconfirmed exits are reported as
    // interrupted and counted only through the last server-verified contact.
    try { await finishStaffSession({ isOwner, recordLogout: () => callFinancial('recordStaffLogout', {}, { timeout: 5000 }), signOut, onRecordError: error => reportError('staff-logout-record-failed', error) }); }
    catch (error) { signingOut.current = false; reportError('sign-out-failed', error); showToast('Could not sign out. Try again.', 'error'); }
  }

  async function commit(action, message) {
    if (!isDbReady) {
      showToast('Database unavailable. Try reconnecting before making changes.', 'error');
      return false;
    }
    try {
      await action();
      if (message) showToast(message);
      return true;
    } catch (error) {
      reportError('database-write-failed', error);
      showToast(publicError(error), 'error');
      return false;
    }
  }

  function updateCounterDrafts(next) {
    setCounterState({ key: draftStorageKey, drafts: next });
    try {
      sessionStorage.setItem(draftStorageKey, JSON.stringify(next));
    } catch {
      showToast('Browser storage could not save the counter draft across reloads.', 'warning');
    }
  }

  function buildDraft(current, changes) {
    const next = { ...current, ...changes };
    if (!next.items.length && !next.customer && !next.discountPercent && !next.fixedDiscount) return null;
    return {
      ...next,
      id: current.id || newId(),
      revision: newId(),
      ...calculateBill(next.items, next.discountPercent, next.fixedDiscount),
      updatedAt: new Date().toISOString()
    };
  }

  async function writeDraft(table, current, changes, message) {
    if (isOwner || draftLock.current || paymentLock.current) return false;
    const next = buildDraft(current, changes);
    if (!table) {
      updateCounterDrafts({ ...counterDrafts, [orderChannel]: next });
      if (message) showToast(message);
      return true;
    }

    draftLock.current = true;
    setIsDraftSaving(true);
    try {
      return await commit(
        () => saveTableDraft(workspace, table.id, draftRevision(table.activeOrder), next),
        message
      );
    } finally {
      draftLock.current = false;
      setIsDraftSaving(false);
    }
  }

  async function selectTable(table) {
    if (isOwner || draftLock.current || paymentLock.current) return false;
    const current = table && tables.find(row => row.id === table.id);
    if (table && !current) return false;
    const counter = counterDrafts['Dine-In'];
    if (current && !current.activeOrder?.items.length && counter?.items.length &&
        window.confirm(`Move the current dine-in bill to ${current.name}? Cancel keeps the bill at the counter.`)) {
      if (!await writeDraft(current, counter, {})) return false;
      updateCounterDrafts({ ...counterDrafts, 'Dine-In': null });
    }
    setSelectedTableId(current?.id ?? null);
    if (current) setChannel('Dine-In');
    return true;
  }

  function setOrderChannel(channel) {
    if (isOwner || channel === orderChannel || paymentLock.current || draftLock.current) return;
    setSelectedTableId(null);
    setChannel(channel);
  }

  function triggerAudio(sound = 'beep') {
    playSound(sound, settings.audioBeepsEnabled);
  }

  function addToCart(product, variant = null, selectedAddons = [], note = '') {
    const addonNames = selectedAddons.map(addon => addon.name);
    const addonPrice = selectedAddons.reduce((sum, addon) => sum + addon.price, 0);
    const basePrice = variant ? variant.price : product.price;
    const price = basePrice + addonPrice;
    const existing = cart.find(item =>
      item.productId === product.id && item.variant === (variant?.name ?? null) &&
      item.price === price && item.note === note &&
      JSON.stringify([...(item.addons ?? [])].sort()) === JSON.stringify([...addonNames].sort())
    );
    if (existing?.quantity >= MAX_CART_QUANTITY) {
      showToast(`An item can have at most ${MAX_CART_QUANTITY} units per bill.`, 'warning');
      return Promise.resolve(false);
    }
    const items = existing
      ? cart.map(item => item.id === existing.id ? { ...item, quantity: item.quantity + 1 } : item)
      : [...cart, {
          id: newId(), productId: product.id, name: product.name, category: product.category,
          variant: variant?.name ?? null, addons: addonNames, addonPrice, basePrice, price, quantity: 1, note
        }];
    return writeDraft(selectedTable, draft, { items }, `Added ${product.name} to bill`).then(saved => {
      if (saved) triggerAudio();
      return saved;
    });
  }

  function addCustomCartItem() {
    showToast('Custom items must first be saved in the catalog by the owner.', 'error');
    return false;
  }

  function editItems(table, transform) {
    const current = table ? table.activeOrder || emptyDraft : draft;
    return writeDraft(table, current, { items: transform(current.items) });
  }

  const adjustQuantity = (items, id, delta) => items
    .map(item => item.id === id ? { ...item, quantity: Math.min(MAX_CART_QUANTITY, item.quantity + delta) } : item)
    .filter(item => item.quantity > 0);
  const removeItem = (items, id) => items.filter(item => item.id !== id);
  const tableById = id => tables.find(row => row.id === id);

  function editTableItems(id, transform) {
    const table = tableById(id);
    if (table) return editItems(table, transform);
  }

  function setCartItemQuantity(id, quantity) {
    if (!isCartQuantity(quantity) || isOwner || paymentLock.current) return Promise.resolve(false);
    if (!selectedTable) return editItems(null, items => setItemQuantity(items, id, quantity));

    const pending = quantitySave.current;
    if (draftLock.current && (!pending || pending.tableId !== selectedTable.id)) return Promise.resolve(false);
    const current = pending?.latest || selectedTable.activeOrder || emptyDraft;
    const item = current.items.find(row => row.id === id);
    if (!item) return Promise.resolve(false);
    if (item.quantity === quantity) return pending?.promise || Promise.resolve(true);
    const next = buildDraft(current, { items: setItemQuantity(current.items, id, quantity) });
    const save = pending || {
      workspace, tableId: selectedTable.id, expectedRevision: draftRevision(current), staleRevisions: [draftRevision(current)]
    };
    save.latest = next;
    setQuantityDraft({ workspace, tableId: save.tableId, draft: next, staleRevisions: [...save.staleRevisions] });
    if (pending) return pending.promise;

    quantitySave.current = save;
    draftLock.current = true;
    setIsDraftSaving(true);
    save.promise = (async () => {
      try {
        while (true) {
          const writing = save.latest;
          const saved = await commit(() => saveTableDraft(save.workspace, save.tableId, save.expectedRevision, writing));
          if (!saved) { setQuantityDraft(null); return false; }
          save.expectedRevision = draftRevision(writing);
          if (save.latest === writing) {
            setQuantityDraft({ workspace: save.workspace, tableId: save.tableId, draft: writing, staleRevisions: [...save.staleRevisions] });
            return true;
          }
          save.staleRevisions.push(save.expectedRevision);
        }
      } finally {
        quantitySave.current = null;
        draftLock.current = false;
        setIsDraftSaving(false);
      }
    })();
    return save.promise;
  }

  async function clearCart() {
    if (cart.length && !window.confirm('Discard all items in this bill?')) return;
    if (await writeDraft(selectedTable, draft, emptyDraft)) setSelectedTableId(null);
  }

  function clearTableOrder(id) {
    const table = tableById(id);
    if (table) return writeDraft(table, table.activeOrder || emptyDraft, emptyDraft, `Order cleared for ${table.name}`);
  }

  function openModal(name, data = null) {
    setModalData(data);
    setActiveModal(name);
  }

  function closeModal() {
    if (paymentLock.current) return;
    setActiveModal(null);
    setModalData(null);
  }

  function reviewTableCart(table) {
    if (isOwner) return;
    const current = tableById(table.id);
    if (!current?.activeOrder?.items.length) {
      showToast('This table has no active order to bill.', 'warning');
      return;
    }
    if (draftLock.current || paymentLock.current) return;
    setSelectedTableId(current.id);
    setChannel('Dine-In');
    navigate('pos');
    setIsMobileCartOpen(!window.matchMedia('(min-width: 1024px)').matches);
  }

  function setCartCustomer(customer, expectedRevision = paymentRevision) {
    if (expectedRevision !== paymentRevision || (selectedTableId && !selectedTable)) {
      showToast('The bill changed. Review the cart before updating the customer.', 'error');
      return false;
    }
    return writeDraft(selectedTable, draft, { customer });
  }

  function setCartDiscount(value, expectedRevision) {
    if (operator.role !== 'staff') return false;
    if (!settings.allowCashierDiscounts) {
      showToast('Cashier discounts are disabled in Cafe Settings.', 'error');
      return false;
    }
    if (expectedRevision !== paymentRevision || (selectedTableId && !selectedTable)) {
      showToast('The bill changed. Reopen the discount editor and try again.', 'error');
      return false;
    }

    if (!Number.isFinite(value) || value < 0 || value > 100 || roundMoney(value) !== value) {
      showToast('Enter a percentage from 0 to 100 with up to two decimal places.', 'error');
      return false;
    }
    return writeDraft(selectedTable, draft, { discountPercent: value, fixedDiscount: 0 });
  }

  async function completePayment(paymentMethod, amountReceived, referenceNo, splitBreakdown, expectedRevision) {
    if (isOwner || paymentLock.current || draftLock.current) return false;
    if (expectedRevision !== paymentRevision || !isDbReady || !cart.length) {
      showToast('The bill is unavailable. Review the current order before settling.', 'error');
      return false;
    }
    const tenderError = validateTender(paymentMethod, bill.total, amountReceived, splitBreakdown);
    if (tenderError) {
      showToast(tenderError, 'error');
      return false;
    }

    paymentLock.current = true;
    setIsPaying(true);
    try {
      const now = new Date();
      const { brandName, streetAddress, city, state, pincode, phone, receiptFooterMessage,
        termsAndConditions, license } = settings;
      const order = await executeOrderTransaction(workspace, {
        order: {
          id: draft.id ? `ord-${draft.id}` : `ord-legacy-${selectedTable.id}-${draftRevision(draft)}`,
          draftRevision: draftRevision(draft),
          createdAt: now.toISOString(),
          displayDate: now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ' ' +
            now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }).toLowerCase(),
          channel: orderChannel, table: selectedTable?.name ?? '', tableId: selectedTable?.id ?? null,
          customerName: selectedCustomer?.name ?? 'Walk-in Guest', customerPhone: selectedCustomer?.phone ?? '',
          items: cart.map(({ productId, name, category, variant, addons, note, price, quantity }) =>
            ({ id: productId, name, category, variant, addons, note, price, quantity, total: price * quantity })),
          itemsSummary: cart.map(item => `${item.quantity}x ${item.name}`).join(', '),
          itemsCount: cart.reduce((total, item) => total + item.quantity, 0),
          discountPercent, fixedDiscount,
          ...bill,
          merchant: { brandName, streetAddress, city, state, pincode, phone, receiptFooterMessage,
            termsAndConditions, license },
          paymentMethod, splitBreakdown, amountReceived, referenceNo: sanitizeText(referenceNo, 120),
          status: 'Completed', cashierName: operator.name || operator.email, cashierUid: operator.uid
        },
        tableRevision: draftRevision(draft),
        customerId: selectedCustomer?.id
      });

      if (!selectedTable) updateCounterDrafts({ ...counterDrafts, [orderChannel]: null });
      setSelectedTableId(null);
      setIsMobileCartOpen(false);
      openModal('receipt', order);
      showToast(`Order ${order.invoiceNo} saved and completed.`);
      try {
        triggerAudio('checkout');
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          confetti({ particleCount: 75, spread: 60, origin: { y: 0.7 } });
        }
      } catch (error) {
        reportError('checkout-effects-failed', error);
      }
      return true;
    } catch (error) {
      reportError('checkout-failed', error);
      showToast(publicError(error, 'Bill was not saved. Keep the tender details and retry saving.'), 'error');
      return false;
    } finally {
      paymentLock.current = false;
      setIsPaying(false);
    }
  }

  function clearWorkspace() {
    updateCounterDrafts({});
    setSelectedTableId(null);
    setChannel('Dine-In');
    setActiveModal(null);
    setModalData(null);
  }

  async function exportDatabase() {
    await commit(async () => {
      const data = await exportDatabaseJSON(workspace);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `aavin-pos-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'Database backup downloaded.');
  }

  async function restoreWorkspace(action, message) {
    if (paymentLock.current || draftLock.current) return false;
    const saved = await commit(action, message);
    if (saved) clearWorkspace();
    return saved;
  }

  function saveCustomer(customer) {
    const phone = normalizePhone(customer.phone);
    if (!phone) {
      showToast('Enter a valid phone number.', 'error');
      return false;
    }
    return commit(() => saveUniqueRecord(workspace, 'customers', { ...customer, phone }), 'Customer saved.');
  }

  return (
    <AppContext.Provider value={{
      dbStatus, isDbReady, dbError, dbName: 'Cloud Firestore', operator, isOwner, signOut: signOutWithAttendance,
      retryDatabase: () => { setDbError(null); setDbStatus('loading'); setBootAttempt(attempt => attempt + 1); },
      workspaceId: workspace, settings, tables, products, customers, orders, expenses,
      categories,
      setSettings: changes => commit(() => updateSettings(workspace, changes), 'Settings saved.'),
      deleteSavedCategory: categoryName => commit(async () => {
        const targetKey = categoryKey(categoryName);
        const saved = settings.commonCategories || settings.categories || [];
        const next = removeSavedCategory(saved, categoryName);
        await updateSettings(workspace, { commonCategories: next, categories: next });

        const affected = products.filter(p => categoryKey(p.category) === targetKey);
        for (const prod of affected) {
          await saveUniqueRecord(workspace, 'products', { ...prod, category: '' });
        }
      }, `Category "${categoryName}" removed.`),
      saveSavedCategory: categoryName => commit(async () => {
        const clean = sanitizeText(categoryName, 50);
        if (!clean) throw new Error('Category name cannot be empty.');
        const next = mergeSavedCategories(settings.commonCategories || settings.categories, [clean]);
        await updateSettings(workspace, { commonCategories: next, categories: next });
      }, `Category "${categoryName}" saved.`),
      deleteSavedAddon: addonName => commit(async () => {
        const targetKey = addonNameKey(addonName);
        const next = removeSavedAddon(settings.commonAddons, addonName);
        await updateSettings(workspace, { commonAddons: next });

        const affected = products.filter(p => p.addons?.some(a => addonNameKey(a.name) === targetKey));
        for (const prod of affected) {
          const newAddons = (prod.addons || []).filter(a => addonNameKey(a.name) !== targetKey);
          await saveUniqueRecord(workspace, 'products', {
            ...prod,
            hasAddons: newAddons.length > 0,
            addons: newAddons
          });
        }
      }, `Saved add-on "${addonName}" removed.`),
      saveSavedAddon: addon => commit(async () => {
        const cleanName = sanitizeText(addon?.name, 50);
        const price = Number(addon?.price);
        if (!cleanName || !isMoney(price)) {
          throw new Error('Enter a valid add-on name and a price with up to two decimal places.');
        }
        const next = mergeSavedAddons(settings.commonAddons, [{ name: cleanName, price }]);
        await updateSettings(workspace, { commonAddons: next });
      }, `Saved add-on "${addon?.name}" saved.`),
      createTable: table => commit(() => createTable(workspace, table), 'Table created.'),
      deleteTable: id => commit(() => deleteTable(workspace, id), 'Table removed.'),
      saveProduct: product => commit(() => saveUniqueRecord(workspace, 'products', product), 'Product saved.'),
      deleteProduct: id => commit(() => deleteUniqueRecord(workspace, 'products', id), 'Product removed.'),
      clearAllProducts: () => commit(async () => {
        for (const product of products) {
          await deleteUniqueRecord(workspace, 'products', product.id);
        }
      }, 'All menu products removed.'),
      importProducts: productList => commit(() => importProductsBatch(workspace, productList), `${productList.length} products imported.`),
      saveCustomer,
      deleteCustomer: id => {
        if (!isOwner) {
          showToast('Only the store owner can delete customer profiles.', 'error');
          return false;
        }
        return commit(() => deleteUniqueRecord(workspace, 'customers', id), 'Customer removed.');
      },
      recordCustomerPayment: (customerId, paymentData) => commit(() => recordCustomerAccountPayment(workspace, customerId, paymentData), 'Customer account payment recorded.'),
      saveExpense: record => commit(() => createExpense(workspace, { ...record, recordedBy: operator.uid, recordedByName: operator.name || operator.email }), 'Expense recorded.'),
      deleteExpense: id => commit(() => deleteRecord(workspace, 'expenses', id), 'Expense removed.'),
      activeView, setActiveView: navigate, activeModal, openModal, closeModal, modalData, toast, showToast,
      isSidebarCollapsed, setIsSidebarCollapsed, isMobileCartOpen, setIsMobileCartOpen, isMobileMenuOpen, setIsMobileMenuOpen,
      cart, addToCart, addCustomCartItem, clearCart, orderChannel, setOrderChannel, selectedTable, setSelectedTable: selectTable,
      selectedCustomer, setCartCustomer, discountPercent, fixedDiscount, setCartDiscount,
      updateCartQuantity: (id, delta) => editItems(selectedTable, items => adjustQuantity(items, id, delta)),
      setCartItemQuantity, isQuantitySaving: Boolean(quantitySave.current),
      removeCartItem: id => editItems(selectedTable, items => removeItem(items, id)),
      updateCartItemNote: (id, note) => editItems(selectedTable,
        items => items.map(item => item.id === id ? { ...item, note } : item)),
      updateTableItemQuantity: (tableId, id, delta) => editTableItems(tableId, items => adjustQuantity(items, id, delta)),
      removeTableItem: (tableId, id) => editTableItems(tableId, items => removeItem(items, id)),
      clearTableOrder, reviewTableCart, isPaying, isDraftSaving, paymentRevision,
      refundOrder: (order, reason) => commit(() => refundOrder(workspace, order, {
        reason, recordedAt: new Date().toISOString(), cashierUid: operator.uid, cashierName: operator.name || operator.email
      }), 'Full refund recorded.'),
      cartSubtotal: bill.subtotal, discountAmount: bill.discount,
      cartTotal: bill.total, completePayment, exportDatabase, triggerAudio,
      importDatabase: text => restoreWorkspace(() => importDatabaseJSON(workspace, JSON.parse(text)), 'Database restored.'),
      resetDemoData: () => restoreWorkspace(() => resetDatabaseToCleanProduction(workspace), 'Database reset.')
    }}>{children}</AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}

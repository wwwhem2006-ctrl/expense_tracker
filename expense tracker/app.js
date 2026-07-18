// ============================================================
// 1. 🔥 YOUR FIREBASE CONFIG (Your real config is already here!)
// ============================================================
const firebaseConfig = {
  apiKey: "AIzaSyD6n4scC4B85bedDf1dnUoGxwf9B1O2uIw",
  authDomain: "cloud-notes-a88f1.firebaseapp.com",
  projectId: "cloud-notes-a88f1",
  storageBucket: "cloud-notes-a88f1.firebasestorage.app",
  messagingSenderId: "661918835589",
  appId: "1:661918835589:web:0410f12439b1b857a81aec"
};

// ============================================================
// 2. INIT FIREBASE
// ============================================================
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// Enable offline persistence (helps prevent hanging)
db.enablePersistence({ experimentalTabSynchronization: true })
  .catch(err => console.warn("Offline persistence error:", err));

// ============================================================
// 3. TIMEOUT HELPER (Prevents infinite loading)
// ============================================================
const SAVE_TIMEOUT = 10000; // 10 seconds

function withTimeout(promise, ms = SAVE_TIMEOUT) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`⏰ Operation timed out after ${ms/1000}s. Check your network.`)), ms)
    )
  ]);
}

// ============================================================
// 4. STATE
// ============================================================
const GUEST_UID = 'guest_user';
let currentEditId = null;
let currentFilter = 'all';

// ============================================================
// 5. DOM REFS
// ============================================================
const container = document.getElementById('tx-container');
const balanceEl = document.getElementById('total-balance');
const incomeEl = document.getElementById('total-income');
const expenseEl = document.getElementById('total-expenses');

const descInput = document.getElementById('tx-desc');
const amountInput = document.getElementById('tx-amount');
const categorySelect = document.getElementById('tx-category');
const cancelBtn = document.getElementById('cancel-edit-btn');

// ============================================================
// 6. ADD TRANSACTION (with timeout)
// ============================================================
async function addTransaction(type) {
  const desc = descInput.value.trim();
  const amount = parseFloat(amountInput.value);

  if (!desc || isNaN(amount) || amount <= 0) {
    alert('Please enter a description and a valid amount (>0).');
    return;
  }

  if (currentEditId) {
    // Update logic
    await updateTransaction(type, desc, amount);
    return;
  }

  // Add logic
  const btn = document.getElementById(type === 'income' ? 'add-income-btn' : 'add-expense-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

  try {
    const savePromise = db.collection('transactions').add({
      description: desc,
      amount: amount,
      type: type,
      category: categorySelect.value,
      uid: GUEST_UID,
      timestamp: firebase.firestore.FieldValue.serverTimestamp()
    });
    await withTimeout(savePromise);
    
    // Clear form only on success
    descInput.value = '';
    amountInput.value = '';
  } catch (err) {
    console.error("Add error:", err);
    alert('Error: ' + err.message);
  } finally {
    // ✅ GUARANTEED to run and reset the button!
    btn.disabled = false;
    btn.innerHTML = type === 'income' ? '<i class="fas fa-plus-circle"></i> Add Income' : '<i class="fas fa-minus-circle"></i> Add Expense';
  }
}

// ============================================================
// 7. UPDATE TRANSACTION (with timeout)
// ============================================================
async function updateTransaction(type, desc, amount) {
  const btn = document.getElementById(type === 'income' ? 'add-income-btn' : 'add-expense-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

  try {
    const updatePromise = db.collection('transactions').doc(currentEditId).update({
      description: desc,
      amount: amount,
      type: type,
      category: categorySelect.value,
      timestamp: firebase.firestore.FieldValue.serverTimestamp()
    });
    await withTimeout(updatePromise);
    cancelEdit();
  } catch (err) {
    console.error("Update error:", err);
    alert('Update error: ' + err.message);
  } finally {
    // ✅ GUARANTEED to run and reset the button!
    btn.disabled = false;
    btn.innerHTML = type === 'income' ? '<i class="fas fa-plus-circle"></i> Add Income' : '<i class="fas fa-minus-circle"></i> Add Expense';
  }
}

// ============================================================
// 8. EDIT
// ============================================================
function editTransaction(id, data) {
  currentEditId = id;
  descInput.value = data.description || '';
  amountInput.value = data.amount || '';
  categorySelect.value = data.category || 'Other';
  
  // Change buttons to "Update"
  document.getElementById('add-income-btn').innerHTML = '<i class="fas fa-pen"></i> Update';
  document.getElementById('add-expense-btn').innerHTML = '<i class="fas fa-pen"></i> Update';
  cancelBtn.style.display = 'flex';
  
  document.querySelector('.transaction-form').scrollIntoView({ behavior: 'smooth' });
}

// ============================================================
// 9. CANCEL
// ============================================================
function cancelEdit() {
  currentEditId = null;
  descInput.value = '';
  amountInput.value = '';
  cancelBtn.style.display = 'none';
  document.getElementById('add-income-btn').innerHTML = '<i class="fas fa-plus-circle"></i> Add Income';
  document.getElementById('add-expense-btn').innerHTML = '<i class="fas fa-minus-circle"></i> Add Expense';
}

// ============================================================
// 10. FILTER
// ============================================================
function setFilter(filter) {
  currentFilter = filter;
  document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
  // Safely get the clicked button
  const activeBtn = document.querySelector(`.filter-btn[onclick="setFilter('${filter}')"]`);
  if (activeBtn) activeBtn.classList.add('active');
  loadTransactions(); // Reload with filter
}

// ============================================================
// 11. LOAD TRANSACTIONS (Real-time + Filter)
// ============================================================
let unsubscribe = null;

function loadTransactions() {
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }

  let query = db.collection('transactions')
    .where('uid', '==', GUEST_UID)
    .orderBy('timestamp', 'desc');

  // Apply filter
  if (currentFilter !== 'all') {
    query = query.where('type', '==', currentFilter);
  }

  unsubscribe = query.onSnapshot(snapshot => {
    container.innerHTML = '';
    let totalIncome = 0;
    let totalExpenses = 0;
    let count = 0;

    if (snapshot.empty) {
      container.innerHTML = `<div class="empty-state"><i class="fas fa-receipt"></i>No transactions yet.</div>`;
    } else {
      snapshot.forEach(doc => {
        const data = doc.data();
        const id = doc.id;
        count++;
        
        if (data.type === 'income') totalIncome += data.amount;
        else totalExpenses += data.amount;

        const amountClass = data.type === 'income' ? 'income' : 'expense';
        const sign = data.type === 'income' ? '+' : '-';

        const div = document.createElement('div');
        div.className = 'tx-item';
        div.innerHTML = `
          <div class="tx-info">
            <h4>${escapeHTML(data.description)}</h4>
            <span class="category"><i class="fas fa-tag"></i> ${data.category || 'Other'}</span>
          </div>
          <div class="tx-amount ${amountClass}">${sign}₹${data.amount.toFixed(2)}</div>
          <div class="tx-actions">
            <button class="edit-btn" onclick="editTransaction('${id}', { description: '${escapeJSString(data.description)}', amount: ${data.amount}, category: '${data.category || 'Other'}' })" title="Edit">
              <i class="fas fa-edit"></i>
            </button>
            <button class="delete-btn" onclick="deleteTransaction('${id}')" title="Delete">
              <i class="fas fa-trash"></i>
            </button>
          </div>
        `;
        container.appendChild(div);
      });
    }

    // Update balances
    const balance = totalIncome - totalExpenses;
    balanceEl.textContent = `₹${balance.toFixed(2)}`;
    incomeEl.textContent = `₹${totalIncome.toFixed(2)}`;
    expenseEl.textContent = `₹${totalExpenses.toFixed(2)}`;

    if (balance < 0) balanceEl.style.color = '#ff6b6b';
    else balanceEl.style.color = '#00d4ff';

  }, error => {
    console.error('Firestore error:', error);
    container.innerHTML = `<div class="empty-state">⚠️ Error loading data: ${error.message}</div>`;
  });
}

// ============================================================
// 12. DELETE (with timeout)
// ============================================================
async function deleteTransaction(id) {
  if (!confirm('Delete this transaction?')) return;
  try {
    await withTimeout(db.collection('transactions').doc(id).delete());
    if (currentEditId === id) cancelEdit();
  } catch (err) {
    alert('Delete error: ' + err.message);
  }
}

// ============================================================
// 13. HELPERS
// ============================================================
function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/[&<>"]/g, m => {
    if (m === '&') return '&amp;';
    if (m === '<') return '&lt;';
    if (m === '>') return '&gt;';
    if (m === '"') return '&quot;';
    return m;
  });
}

function escapeJSString(str) {
  if (!str) return '';
  return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r');
}

// ============================================================
// 14. KEYBOARD SHORTCUT (Enter to add)
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  // Pressing Enter on amount field triggers the active button logic
  // But we'll use Ctrl+Enter or just let them click.
});

// ============================================================
// 15. START
// ============================================================
loadTransactions();

window.addTransaction = addTransaction;
window.editTransaction = editTransaction;
window.cancelEdit = cancelEdit;
window.deleteTransaction = deleteTransaction;
window.setFilter = setFilter;
import { useState, useEffect } from 'react';
import './App.css';

const STORAGE_KEY = 'apex_cloud_paid_receipts_v2';

const formatUSD = (amount) =>
  '$' +
  Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDisplayDate = (dateObj) =>
  dateObj.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

const getDefaultDueDate = () => {
  const due = new Date();
  due.setDate(due.getDate() + 14);
  return due.toISOString().split('T')[0];
};

const generateInvoiceId = () => {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `INV-${year}-${rand}`;
};

const detectCardBrand = (digits) => {
  if (digits.startsWith('4')) return 'Visa';
  if (digits.startsWith('5')) return 'Mastercard';
  if (digits.startsWith('3')) return 'American Express';
  if (digits.startsWith('6')) return 'Discover';
  return 'Card';
};

const encodeInvoiceData = (data) => {
  try {
    return btoa(encodeURIComponent(JSON.stringify(data)));
  } catch {
    return '';
  }
};

const decodeInvoiceData = (encoded) => {
  try {
    return JSON.parse(decodeURIComponent(atob(encoded)));
  } catch {
    return null;
  }
};

const getInitialSharedInvoice = () => {
  const params = new URLSearchParams(window.location.search);
  const invParam = params.get('inv');
  return invParam ? decodeInvoiceData(invParam) : null;
};

export default function App() {
  const sharedData = getInitialSharedInvoice();

  // Invoice Meta & Client States
  const [invoiceNumber, setInvoiceNumber] = useState(
    () => sharedData?.invoiceNumber || generateInvoiceId()
  );
  const [issueDate, setIssueDate] = useState(
    () => sharedData?.issueDate || formatDisplayDate(new Date())
  );
  const [dueDate, setDueDate] = useState(
    () => sharedData?.dueDate || getDefaultDueDate()
  );

  const [clientName, setClientName] = useState(
    () => sharedData?.clientName ?? 'NovaTech Systems'
  );
  const [clientEmail, setClientEmail] = useState(
    () => sharedData?.clientEmail ?? 'billing@novatech.io'
  );
  const [clientAddress, setClientAddress] = useState(
    () => sharedData?.clientAddress ?? '742 Evergreen Terrace, Austin, TX 78701'
  );
  const [taxRate, setTaxRate] = useState(() => sharedData?.taxRate ?? 8);
  const [discountRate, setDiscountRate] = useState(
    () => sharedData?.discountRate ?? 0
  );
  const [invoiceNotes, setInvoiceNotes] = useState(
    () =>
      sharedData?.invoiceNotes ??
      'Please settle this invoice via card before the due date. All amounts are in USD.'
  );

  // Dynamic Line Items
  const [items, setItems] = useState(
    () =>
      sharedData?.items || [
        {
          id: 1,
          description: 'Cloud Infrastructure Hosting (Pro)',
          qty: 1,
          price: 249.0,
        },
        {
          id: 2,
          description: 'Dedicated SSL & DDoS Protection',
          qty: 1,
          price: 50.0,
        },
      ]
  );

  // Shareable Link State
  const [shareUrl, setShareUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Card Payment & Active Receipt States
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [cardError, setCardError] = useState('');
  const [receipt, setReceipt] = useState(null);

  // Saved Receipts History
  const [receiptHistory, setReceiptHistory] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(receiptHistory));
    } catch (err) {
      console.error('Failed to save receipt history:', err);
    }
  }, [receiptHistory]);

  // Calculations (Subtotal -> Discount -> Tax -> Grand Total)
  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item.qty) || 0) * (Number(item.price) || 0),
    0
  );
  const discountAmount = subtotal * ((Number(discountRate) || 0) / 100);
  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxAmount = taxableAmount * ((Number(taxRate) || 0) / 100);
  const grandTotal = taxableAmount + taxAmount;

  const buildShareableUrl = () => {
    const payload = {
      invoiceNumber,
      issueDate,
      dueDate,
      clientName,
      clientEmail,
      clientAddress,
      taxRate,
      discountRate,
      invoiceNotes,
      items,
    };
    const encoded = encodeInvoiceData(payload);
    const url = `${window.location.origin}${window.location.pathname}?inv=${encoded}`;
    window.history.replaceState(null, '', `?inv=${encoded}`);
    setShareUrl(url);
    return url;
  };

  const handleCopyShareLink = () => {
    const url = buildShareableUrl();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 3000);
      });
    }
  };

  const handleWhatsAppShare = () => {
    const url = buildShareableUrl();
    const message = `Invoice ${invoiceNumber} for ${clientName || 'Client'} — Total Due: ${formatUSD(grandTotal)}. View & Pay here: ${url}`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(message)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  // Item Handlers
  const handleAddItem = () => {
    setItems([
      ...items,
      { id: Date.now(), description: '', qty: 1, price: 0 },
    ]);
  };

  const handleRemoveItem = (id) => {
    if (items.length > 1) {
      setItems(items.filter((item) => item.id !== id));
    }
  };

  const handleItemChange = (id, field, value) => {
    setItems(
      items.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  // Card Input Formatters
  const handleCardInput = (e) => {
    setCardError('');
    const digits = e.target.value.replace(/\D/g, '').slice(0, 16);
    const formatted = digits.replace(/(.{4})/g, '$1 ').trim();
    setCardNumber(formatted);
  };

  const handleExpiryInput = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) {
      setCardExpiry(`${digits.slice(0, 2)}/${digits.slice(2)}`);
    } else {
      setCardExpiry(digits);
    }
  };

  const handleCvcInput = (e) => {
    setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4));
  };

  // Process Payment (Triggers on Enter Key OR Pay Button Click)
  const processCardPayment = () => {
    const rawDigits = cardNumber.replace(/\D/g, '');

    if (rawDigits.length < 4) {
      setCardError('Please enter at least 4 digits of a card number.');
      return;
    }

    if (grandTotal <= 0) {
      setCardError('Invoice total must be greater than $0.00.');
      return;
    }

    const now = new Date();
    const brand = detectCardBrand(rawDigits);
    const newReceipt = {
      receiptNumber: 'REC-' + Math.floor(100000 + Math.random() * 900000),
      invoiceRef: invoiceNumber,
      amountPaid: formatUSD(grandTotal),
      date: now.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
      time: now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }),
      paymentMethod: `${brand} (•••• ${rawDigits.slice(-4)})`,
      billedTo: clientName.trim() || 'Valued Client',
      txnId: 'TXN-' + Date.now().toString().slice(-9),
    };

    setReceipt(newReceipt);
    setReceiptHistory((prev) => [newReceipt, ...prev]);
  };

  const handleCardKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      processCardPayment();
    }
  };

  const handleCreateNewInvoice = () => {
    setReceipt(null);
    setCardNumber('');
    setCardExpiry('');
    setCardCvc('');
    setCardError('');
    setShareUrl('');
    setCopiedLink(false);
    setInvoiceNumber(generateInvoiceId());
    setIssueDate(formatDisplayDate(new Date()));
    window.history.replaceState(null, '', window.location.pathname);
  };

  const handleDeleteReceipt = (e, receiptNumber) => {
    e.stopPropagation();
    setReceiptHistory((prev) =>
      prev.filter((item) => item.receiptNumber !== receiptNumber)
    );
    if (receipt?.receiptNumber === receiptNumber) {
      setReceipt(null);
    }
  };

  const handleClearAllHistory = () => {
    setReceiptHistory([]);
    if (receipt) {
      setReceipt(null);
    }
  };

  const rawCardDigits = cardNumber.replace(/\D/g, '');
  const detectedBrand = rawCardDigits ? detectCardBrand(rawCardDigits) : '';

  const formattedDueDate = dueDate
    ? formatDisplayDate(new Date(dueDate + 'T00:00:00'))
    : 'Upon Receipt';

  return (
    <div className="app-container">
      {/* Left Side: Invoice Builder Form + Saved Receipts History */}
      <div className="left-column no-print">
        <section className="builder-panel">
          <div className="brand-header">
            <div className="logo-badge">AC</div>
            <div>
              <h1>Apex Cloud Solutions Inc.</h1>
              <p>Enterprise Billing & Payment Portal</p>
            </div>
          </div>

          <div className="form-group">
            <h3>Client Details</h3>
            <input
              type="text"
              placeholder="Client Full Name / Company"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              disabled={!!receipt}
            />
            <input
              type="email"
              placeholder="Client Email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              disabled={!!receipt}
            />
            <input
              type="text"
              placeholder="Client Address"
              value={clientAddress}
              onChange={(e) => setClientAddress(e.target.value)}
              disabled={!!receipt}
            />
          </div>

          <div className="form-group">
            <h3>Invoice Items (USD)</h3>
            {items.map((item) => (
              <div className="item-row" key={item.id}>
                <input
                  type="text"
                  className="item-desc-input"
                  placeholder="Service / Item Description"
                  value={item.description}
                  onChange={(e) =>
                    handleItemChange(item.id, 'description', e.target.value)
                  }
                  disabled={!!receipt}
                />
                <div className="item-numbers-group">
                  <input
                    type="number"
                    placeholder="Qty"
                    min="1"
                    value={item.qty}
                    onChange={(e) =>
                      handleItemChange(item.id, 'qty', e.target.value)
                    }
                    disabled={!!receipt}
                  />
                  <input
                    type="number"
                    placeholder="Price ($)"
                    step="0.01"
                    min="0"
                    value={item.price}
                    onChange={(e) =>
                      handleItemChange(item.id, 'price', e.target.value)
                    }
                    disabled={!!receipt}
                  />
                  <button
                    type="button"
                    className="btn-remove"
                    onClick={() => handleRemoveItem(item.id)}
                    disabled={!!receipt}
                    aria-label="Remove item"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
            {!receipt && (
              <button
                type="button"
                className="btn-secondary"
                onClick={handleAddItem}
              >
                + Add Line Item
              </button>
            )}
          </div>

          <div className="form-row-three">
            <div className="form-group">
              <label htmlFor="discountRate">Discount (%)</label>
              <input
                id="discountRate"
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={discountRate}
                onChange={(e) => setDiscountRate(e.target.value)}
                disabled={!!receipt}
              />
            </div>
            <div className="form-group">
              <label htmlFor="taxRate">Tax (%)</label>
              <input
                id="taxRate"
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                disabled={!!receipt}
              />
            </div>
            <div className="form-group">
              <label htmlFor="dueDate">Due Date</label>
              <input
                id="dueDate"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                disabled={!!receipt}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="invoiceNotes">Invoice Notes / Terms</label>
            <textarea
              id="invoiceNotes"
              rows="2"
              placeholder="Payment terms or notes..."
              value={invoiceNotes}
              onChange={(e) => setInvoiceNotes(e.target.value)}
              disabled={!!receipt}
            />
          </div>

          {!receipt && (
            <div className="share-box">
              <div className="share-buttons-row">
                <button
                  type="button"
                  className="btn-share"
                  onClick={handleCopyShareLink}
                >
                  {copiedLink ? '✓ Link Copied!' : '🔗 Copy Invoice Link'}
                </button>
                <button
                  type="button"
                  className="btn-whatsapp"
                  onClick={handleWhatsAppShare}
                >
                  WhatsApp
                </button>
              </div>
              {shareUrl && (
                <input
                  type="text"
                  className="share-url-input"
                  value={shareUrl}
                  readOnly
                  onClick={(e) => e.target.select()}
                />
              )}
            </div>
          )}
        </section>

        {/* Paid Receipts History Panel */}
        <section className="history-panel">
          <div className="history-header">
            <div>
              <h3>Paid Receipts History ({receiptHistory.length})</h3>
              <p>Tap any receipt to view or print</p>
            </div>
            {receiptHistory.length > 0 && (
              <button
                type="button"
                className="btn-clear-history"
                onClick={handleClearAllHistory}
              >
                Clear All
              </button>
            )}
          </div>

          {receiptHistory.length === 0 ? (
            <div className="history-empty">
              No paid receipts recorded yet. Enter card number on the invoice
              to settle.
            </div>
          ) : (
            <div className="history-list">
              {receiptHistory.map((item) => {
                const isActive = receipt?.receiptNumber === item.receiptNumber;
                return (
                  <div
                    key={item.receiptNumber}
                    className={`history-item ${isActive ? 'active' : ''}`}
                    onClick={() => setReceipt(item)}
                  >
                    <div className="history-item-top">
                      <strong>{item.billedTo}</strong>
                      <span className="history-amount">{item.amountPaid}</span>
                    </div>
                    <div className="history-item-meta">
                      <span>
                        {item.receiptNumber} • {item.date} ({item.time})
                      </span>
                      <button
                        type="button"
                        className="btn-delete-item"
                        title="Remove from history"
                        onClick={(e) =>
                          handleDeleteReceipt(e, item.receiptNumber)
                        }
                      >
                        ×
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Right Side: Live Invoice OR Paid Receipt */}
      <section className="preview-panel">
        {!receipt ? (
          <div className="document-card">
            <div className="doc-top">
              <div className="company-info">
                <div className="doc-logo">APEX CLOUD</div>
                <p className="company-sub">Apex Cloud Solutions Inc.</p>
                <p>500 Howard Street, Suite 400</p>
                <p>San Francisco, CA 94105, United States</p>
                <p>Tax ID: US-94-3829104 | support@apexcloud.com</p>
              </div>
              <div className="invoice-meta">
                <h2>INVOICE</h2>
                <p>
                  <strong>Invoice #:</strong> {invoiceNumber}
                </p>
                <p>
                  <strong>Issue Date:</strong> {issueDate}
                </p>
                <p>
                  <strong>Due Date:</strong> {formattedDueDate}
                </p>
                <span className="status-badge unpaid">UNPAID</span>
              </div>
            </div>

            <div className="bill-to-box">
              <p className="section-label">BILL TO</p>
              <h4>{clientName.trim() || 'Valued Client'}</h4>
              <p>{clientEmail.trim() || 'accounts@client.com'}</p>
              <p>{clientAddress.trim() || 'United States'}</p>
            </div>

            <div className="table-responsive">
              <table className="invoice-table">
                <thead>
                  <tr>
                    <th>Description</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right">Unit Price</th>
                    <th className="text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const lineTotal =
                      (Number(item.qty) || 0) * (Number(item.price) || 0);
                    return (
                      <tr key={item.id}>
                        <td>
                          {item.description.trim() || 'Professional Service'}
                        </td>
                        <td className="text-right">{Number(item.qty) || 0}</td>
                        <td className="text-right">{formatUSD(item.price)}</td>
                        <td className="text-right">
                          <strong>{formatUSD(lineTotal)}</strong>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="totals-section">
              <div className="total-line">
                <span>Subtotal</span>
                <span>{formatUSD(subtotal)}</span>
              </div>
              {Number(discountRate) > 0 && (
                <div className="total-line discount-line">
                  <span>Discount ({Number(discountRate)}%)</span>
                  <span>-{formatUSD(discountAmount)}</span>
                </div>
              )}
              <div className="total-line">
                <span>Tax ({Number(taxRate) || 0}%)</span>
                <span>{formatUSD(taxAmount)}</span>
              </div>
              <div className="total-line grand-total">
                <span>Total Due (USD)</span>
                <span>{formatUSD(grandTotal)}</span>
              </div>
            </div>

            {invoiceNotes.trim() && (
              <div className="invoice-notes-box">
                <span className="section-label">NOTES & PAYMENT TERMS</span>
                <p>{invoiceNotes}</p>
              </div>
            )}

            {/* Card Payment Section */}
            <div className="payment-box no-print">
              <div className="payment-header">
                <span className="card-icon">💳</span>
                <div>
                  <h4>Pay via Credit / Debit Card</h4>
                  <p>Accepted: Visa, Mastercard, American Express</p>
                </div>
              </div>

              <div className="card-input-wrapper">
                <label htmlFor="cardNumberInput">
                  Type Card Number & Press <strong>Enter</strong> (or Tap Pay)
                </label>

                <div className="card-field-container">
                  <input
                    id="cardNumberInput"
                    type="text"
                    inputMode="numeric"
                    placeholder="Type Card Number (e.g. 4532 1234 5678 9012)"
                    maxLength={19}
                    autoComplete="off"
                    value={cardNumber}
                    onChange={handleCardInput}
                    onKeyDown={handleCardKeyDown}
                  />
                  {detectedBrand && (
                    <span className="card-brand-pill">{detectedBrand}</span>
                  )}
                </div>

                <div className="card-sub-fields">
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="MM/YY"
                    maxLength={5}
                    value={cardExpiry}
                    onChange={handleExpiryInput}
                    onKeyDown={handleCardKeyDown}
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="CVC"
                    maxLength={4}
                    value={cardCvc}
                    onChange={handleCvcInput}
                    onKeyDown={handleCardKeyDown}
                  />
                  <button
                    type="button"
                    className="btn-pay-now"
                    onClick={processCardPayment}
                  >
                    Pay {formatUSD(grandTotal)}
                  </button>
                </div>

                {cardError && <small className="error-msg">{cardError}</small>}
              </div>
            </div>
          </div>
        ) : (
          <div className="document-card receipt-card">
            <div className="receipt-banner">
              <div className="check-circle">✓</div>
              <h2>PAYMENT RECEIPT</h2>
              <p>Transaction Approved & Settled in USD</p>
            </div>

            <div className="receipt-company-row">
              <div>
                <strong>Apex Cloud Solutions Inc.</strong>
                <p>500 Howard Street, San Francisco, CA 94105</p>
              </div>
              <div className="text-right">
                <span className="status-badge paid">PAID IN FULL</span>
              </div>
            </div>

            <div className="receipt-amount-hero">
              <span>Amount Paid</span>
              <h1>{receipt.amountPaid}</h1>
              <small>United States Dollars (USD)</small>
            </div>

            <div className="receipt-details-grid">
              <div className="rec-row">
                <span>Receipt Number</span>
                <strong>{receipt.receiptNumber}</strong>
              </div>
              <div className="rec-row">
                <span>Invoice Reference</span>
                <strong>{receipt.invoiceRef}</strong>
              </div>
              <div className="rec-row">
                <span>Payment Date</span>
                <strong>{receipt.date}</strong>
              </div>
              <div className="rec-row">
                <span>Payment Time</span>
                <strong>{receipt.time}</strong>
              </div>
              <div className="rec-row">
                <span>Payment Method</span>
                <strong>{receipt.paymentMethod}</strong>
              </div>
              <div className="rec-row">
                <span>Billed To</span>
                <strong>{receipt.billedTo}</strong>
              </div>
              <div className="rec-row">
                <span>Transaction ID</span>
                <strong>{receipt.txnId}</strong>
              </div>
            </div>

            <div className="receipt-footer">
              <p>
                Thank you for your business. This is an official electronic
                payment receipt.
              </p>
              <div className="receipt-actions no-print">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => window.print()}
                >
                  Print / Save PDF Receipt
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleCreateNewInvoice}
                >
                  Create New Invoice
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
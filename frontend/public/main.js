const socket = io();

// Elements
const accountMode = document.getElementById('account-mode');
const currentPriceEl = document.getElementById('current-price');
const signalsList = document.getElementById('signals-list');
const ordersList = document.getElementById('orders-list');

// Connected
socket.on('connected', data => {
    accountMode.textContent = `Mode: ${data.mode}`;
});

// Live market data
socket.on('market_data', data => {
    currentPriceEl.textContent = data.price.toFixed(5);
});

// Trading signals
socket.on('trading_signal', data => {
    const li = document.createElement('li');
    li.textContent = `[${new Date().toLocaleTimeString()}] Symbol: ${data.symbol} | Signals: ${data.signals.map(s => s.type + ' (' + s.direction + ')').join(', ')}`;
    signalsList.prepend(li);
    if (signalsList.childNodes.length > 20) signalsList.removeChild(signalsList.lastChild);
});

// Executed orders
socket.on('order_executed', data => {
    const li = document.createElement('li');
    li.textContent = `[${new Date().toLocaleTimeString()}] Order Executed: ${JSON.stringify(data.order || data)}`;
    ordersList.prepend(li);
    if (ordersList.childNodes.length > 20) ordersList.removeChild(ordersList.lastChild);
});

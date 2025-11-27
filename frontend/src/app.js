class RealTimeTradingApp {
    constructor() {
        this.socket = io('http://localhost:3000');
        this.marketData = new Map();
        this.positions = new Map();
        this.signals = [];
        
        this.setupSocketListeners();
        this.setupUI();
        this.startRealTimeUpdates();
    }

    setupSocketListeners() {
        this.socket.on('market_data', (data) => {
            this.updateMarketData(data);
        });

        this.socket.on('trading_signal', (signal) => {
            this.handleTradingSignal(signal);
        });

        this.socket.on('order_executed', (order) => {
            this.updatePositions(order);
        });

        this.socket.on('initial_state', (state) => {
            this.marketData = new Map(state.marketData);
            this.positions = new Map(state.positions);
            this.renderDashboard();
        });
    }

    updateMarketData(data) {
        this.marketData.set(data.symbol, data);
        this.updatePriceDisplay(data);
        this.updateCharts(data);
    }

    handleTradingSignal(signal) {
        this.signals.unshift(signal);
        if (this.signals.length > 50) this.signals.pop();
        
        this.renderSignals();
        this.playSignalAlert(signal);
    }

    playSignalAlert(signal) {
        if (signal.confidence > 0.7) {
            const audio = new Audio('/alert.mp3');
            audio.play().catch(() => {}); // Silent fail if audio blocked
            
            // Browser notification
            if (Notification.permission === 'granted') {
                new Notification('Trading Signal', {
                    body: `${signal.symbol} ${signal.direction} @ ${signal.entry}`
                });
            }
        }
    }

    updatePriceDisplay(data) {
        const element = document.getElementById(`price-${data.symbol}`);
        if (element) {
            const previousPrice = element.dataset.previousPrice;
            const color = previousPrice ? 
                (data.price > previousPrice ? '#10b981' : '#ef4444') : '#6b7280';
            
            element.innerHTML = `
                <span style="color: ${color}">${data.price}</span>
                <small>${data.volume}</small>
            `;
            element.dataset.previousPrice = data.price;
        }
    }

    renderSignals() {
        const container = document.getElementById('signals-list');
        if (!container) return;

        container.innerHTML = this.signals.map(signal => `
            <div class="signal-item ${signal.direction}" data-confidence="${signal.confidence}">
                <div class="signal-header">
                    <span class="symbol">${signal.symbol}</span>
                    <span class="direction ${signal.direction}">${signal.direction.toUpperCase()}</span>
                    <span class="confidence">${Math.round(signal.confidence * 100)}%</span>
                </div>
                <div class="signal-details">
                    <span>Entry: ${signal.entry}</span>
                    <span>SL: ${signal.stopLoss}</span>
                    <span>TP: ${signal.takeProfit}</span>
                </div>
                <div class="signal-time">${new Date(signal.timestamp).toLocaleTimeString()}</div>
            </div>
        `).join('');
    }

    async placeManualOrder(orderData) {
        try {
            this.socket.emit('place_order', orderData);
        } catch (error) {
            console.error('Order error:', error);
            this.showNotification(`Order failed: ${error.message}`, 'error');
        }
    }

    showNotification(message, type = 'info') {
        // Implement notification system
        console.log(`[${type.toUpperCase()}] ${message}`);
    }

    startRealTimeUpdates() {
        // Update UI every 100ms for smooth real-time experience
        setInterval(() => {
            this.renderDashboard();
        }, 100);
    }

    renderDashboard() {
        // Update all real-time components
        this.updatePerformanceMetrics();
        this.updatePositionDisplay();
    }

    updatePerformanceMetrics() {
        const metrics = this.calculatePerformance();
        document.getElementById('win-rate').textContent = `${metrics.winRate}%`;
        document.getElementById('total-trades').textContent = metrics.totalTrades;
        document.getElementById('daily-pnl').textContent = `$${metrics.dailyPnl}`;
    }

    calculatePerformance() {
        // Calculate real-time performance metrics
        return {
            winRate: 65, // Example
            totalTrades: this.positions.size,
            dailyPnl: Array.from(this.positions.values())
                .reduce((sum, pos) => sum + (pos.pnl || 0), 0)
                .toFixed(2)
        };
    }
}

// Initialize app when page loads
document.addEventListener('DOMContentLoaded', () => {
    window.tradingApp = new RealTimeTradingApp();
    
    // Request notification permission
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }
});
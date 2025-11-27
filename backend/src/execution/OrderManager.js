import ccxt from 'ccxt';

export class OrderManager {
    constructor() {
        this.exchanges = new Map();
        this.positions = new Map();
        this.setupExchanges();
    }

    setupExchanges() {
        // Setup multiple exchange connections
        try {
            if (process.env.BINANCE_API_KEY) {
                this.exchanges.set('binance', new ccxt.binance({
                    apiKey: process.env.BINANCE_API_KEY,
                    secret: process.env.BINANCE_SECRET,
                    enableRateLimit: true
                }));
            }

            if (process.env.ALPACA_API_KEY) {
                // Alpaca integration
                this.exchanges.set('alpaca', this.setupAlpaca());
            }
        } catch (error) {
            console.error('Exchange setup error:', error);
        }
    }

    async executeOrder(signal) {
        try {
            const exchange = this.selectBestExchange(signal.symbol);
            if (!exchange) throw new Error('No suitable exchange found');

            // Calculate position size
            const positionSize = this.calculatePositionSize(signal, exchange);
            
            // Place order
            const order = await exchange.createOrder(
                signal.symbol,
                'market',
                signal.direction === 'bullish' ? 'buy' : 'sell',
                positionSize
            );

            // Place stop loss and take profit
            await this.placeBracketOrders(exchange, signal, order);

            this.trackPosition(signal, order);

            return order;

        } catch (error) {
            console.error('Order execution error:', error);
            throw error;
        }
    }

    calculatePositionSize(signal, exchange) {
        const accountBalance = 10000; // Get from exchange
        const riskPercent = 0.02; // 2% risk per trade
        const riskAmount = accountBalance * riskPercent;
        
        const stopDistance = Math.abs(signal.entry - signal.stopLoss);
        const positionSize = riskAmount / stopDistance;

        return this.adjustForLotSize(positionSize, signal.symbol, exchange);
    }

    adjustForLotSize(quantity, symbol, exchange) {
        // Adjust quantity to meet exchange lot size requirements
        const market = exchange.market(symbol);
        if (market.limits.amount) {
            const minAmount = market.limits.amount.min;
            const maxAmount = market.limits.amount.max;
            
            quantity = Math.max(quantity, minAmount);
            quantity = Math.min(quantity, maxAmount);
        }

        return quantity;
    }

    async placeBracketOrders(exchange, signal, mainOrder) {
        // Place stop loss
        await exchange.createOrder(
            signal.symbol,
            'stop_loss',
            signal.direction === 'bullish' ? 'sell' : 'buy',
            mainOrder.amount,
            null,
            { stopPrice: signal.stopLoss }
        );

        // Place take profit  
        await exchange.createOrder(
            signal.symbol,
            'limit',
            signal.direction === 'bullish' ? 'sell' : 'buy',
            mainOrder.amount,
            signal.takeProfit
        );
    }

    selectBestExchange(symbol) {
        // Select best exchange based on liquidity and fees
        for (const [name, exchange] of this.exchanges) {
            if (exchange.has['fetchTicker'] && exchange.symbols.includes(symbol)) {
                return exchange;
            }
        }
        return null;
    }

    trackPosition(signal, order) {
        this.positions.set(order.id, {
            ...signal,
            order,
            entryTime: Date.now(),
            status: 'open'
        });
    }

    async monitorPositions() {
        for (const [id, position] of this.positions) {
            if (position.status === 'open') {
                await this.checkPositionStatus(position);
            }
        }
    }

    async checkPositionStatus(position) {
        try {
            const exchange = this.exchanges.get(position.order.exchange);
            const orders = await exchange.fetchOrders(position.symbol);
            
            const mainOrder = orders.find(o => o.id === position.order.id);
            if (mainOrder && mainOrder.status === 'closed') {
                position.status = 'closed';
                this.emit('position_closed', position);
            }
        } catch (error) {
            console.error('Position monitoring error:', error);
        }
    }
}
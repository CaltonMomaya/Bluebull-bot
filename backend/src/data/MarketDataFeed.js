import WebSocket from 'ws';
import { RealTimeEngine } from '../core/RealTimeEngine.js';

export class MarketDataFeed {
    constructor() {
        this.engine = new RealTimeEngine();
        this.connections = new Map();
        this.symbols = ['BTC/USDT', 'ETH/USDT', 'AAPL', 'SPY'];
        
        this.setupDataFeeds();
    }

    setupDataFeeds() {
        // Binance WebSocket
        this.setupBinanceFeed();
        
        // Alpaca WebSocket  
        this.setupAlpacaFeed();
        
        // Custom data aggregator
        this.setupDataAggregator();
    }

    setupBinanceFeed() {
        const ws = new WebSocket('wss://stream.binance.com:9443/ws/btcusdt@ticker/ethusdt@ticker');
        
        ws.on('message', (data) => {
            const tick = JSON.parse(data);
            this.processBinanceData(tick);
        });

        ws.on('error', (error) => {
            console.error('Binance WS error:', error);
            this.reconnectBinance();
        });
    }

    processBinanceData(tick) {
        const formattedTick = {
            symbol: tick.s.replace('USDT', '/USDT'),
            price: parseFloat(tick.c),
            volume: parseFloat(tick.v),
            timestamp: tick.E,
            high: parseFloat(tick.h),
            low: parseFloat(tick.l),
            open: parseFloat(tick.o),
            close: parseFloat(tick.c),
            bid: parseFloat(tick.b),
            ask: parseFloat(tick.a)
        };

        // Send to real-time engine
        this.engine.processMarketData(formattedTick);
    }

    setupAlpacaFeed() {
        // Alpaca real-time data
        const ws = new WebSocket('wss://stream.data.alpaca.markets/v2/iex');
        
        ws.on('open', () => {
            ws.send(JSON.stringify({
                action: 'auth',
                key: process.env.ALPACA_API_KEY,
                secret: process.env.ALPACA_SECRET_KEY
            }));
            
            ws.send(JSON.stringify({
                action: 'subscribe',
                trades: ['AAPL', 'SPY'],
                quotes: ['AAPL', 'SPY']
            }));
        });

        ws.on('message', (data) => {
            const message = JSON.parse(data);
            this.processAlpacaData(message);
        });
    }

    processAlpacaData(message) {
        if (message[0].T === 't') { // Trade data
            const trade = message[0];
            const formattedTick = {
                symbol: trade.S,
                price: trade.p,
                volume: trade.s,
                timestamp: trade.t,
                exchange: 'alpaca'
            };

            this.engine.processMarketData(formattedTick);
        }
    }

    setupDataAggregator() {
        // Aggregate multiple data sources
        setInterval(() => {
            this.calculateMarketMetrics();
        }, 1000); // Every second
    }

    calculateMarketMetrics() {
        // Calculate real-time market metrics
        this.symbols.forEach(symbol => {
            const symbolData = this.engine.marketData.get(symbol);
            if (symbolData) {
                // Update volume profile
                // Calculate support/resistance
                // Detect market regime
            }
        });
    }

    reconnectBinance() {
        setTimeout(() => {
            this.setupBinanceFeed();
        }, 5000);
    }
}
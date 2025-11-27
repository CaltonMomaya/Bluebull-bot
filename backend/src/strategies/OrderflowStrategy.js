export class OrderflowStrategy {
    constructor() {
        this.volumeProfile = new Map();
        this.imbalanceHistory = new Map();
        this.liquidityLevels = new Map();
        this.setupIndicators();
    }

    setupIndicators() {
        this.indicators = {
            vwap: this.calculateVWAP?.bind(this),
            volumeDelta: this.calculateVolumeDelta.bind(this),
            orderImbalance: this.calculateOrderImbalance?.bind(this)
        };
    }

    analyze(symbol, marketData) {
        const analysis = {
            symbol,
            timestamp: Date.now(),
            signals: []
        };

        const liquiditySignal = this.analyzeLiquidity(symbol, marketData);
        if (liquiditySignal) analysis.signals.push(liquiditySignal);

        const volumeSignal = this.analyzeVolume(symbol, marketData);
        if (volumeSignal) analysis.signals.push(volumeSignal);

        const priceActionSignal = this.analyzePriceAction(symbol, marketData);
        if (priceActionSignal) analysis.signals.push(priceActionSignal);

        return analysis.signals.length ? analysis : null;
    }

    analyzeLiquidity(symbol, marketData) {
        const levels = this.calculateLiquidityLevels(marketData);
        const currentPrice = marketData.price;

        const aboveLiquidity = levels.filter(l => l.price > currentPrice).sort((a, b) => a.price - b.price)[0];
        const belowLiquidity = levels.filter(l => l.price < currentPrice).sort((a, b) => b.price - a.price)[0];

        if (aboveLiquidity && belowLiquidity) {
            const distanceToAbove = aboveLiquidity.price - currentPrice;
            const distanceToBelow = currentPrice - belowLiquidity.price;

            if (distanceToAbove < currentPrice * 0.005 || distanceToBelow < currentPrice * 0.005) {
                return {
                    type: 'liquidity_approach',
                    level: distanceToAbove < distanceToBelow ? aboveLiquidity : belowLiquidity,
                    direction: distanceToAbove < distanceToBelow ? 'bearish' : 'bullish',
                    confidence: 0.7
                };
            }
        }
        return null;
    }

    analyzeVolume(symbol, marketData) {
        const volumeDelta = this.calculateVolumeDelta(marketData);
        const volumeProfile = this.updateVolumeProfile(symbol, marketData);

        if (marketData.volume > volumeProfile.averageVolume * 2.5) {
            const direction = volumeDelta > 0 ? 'bullish' : 'bearish';
            return {
                type: 'volume_spike',
                direction,
                delta: volumeDelta,
                confidence: Math.min(Math.abs(volumeDelta) / 100, 0.8)
            };
        }
        return null;
    }

    analyzePriceAction(symbol, marketData) {
        const marketStructure = this.analyzeMarketStructure(marketData);

        if (marketStructure.breakout) {
            return {
                type: 'break_of_structure',
                direction: marketStructure.direction,
                level: marketStructure.breakoutLevel,
                confidence: 0.75
            };
        }
        return null;
    }

    calculateVolumeDelta(marketData) {
        if (!marketData.trades) return 0;
        return marketData.trades.reduce((delta, trade) => trade.side === 'buy' ? delta + trade.size : delta - trade.size, 0);
    }

    calculateLiquidityLevels(marketData) {
        const levels = [];
        if (marketData.orderBook) {
            const bidLiquidity = this.findLiquidityClusters(marketData.orderBook.bids);
            const askLiquidity = this.findLiquidityClusters(marketData.orderBook.asks);

            levels.push(...bidLiquidity.map(l => ({ ...l, type: 'bid_liquidity' })));
            levels.push(...askLiquidity.map(l => ({ ...l, type: 'ask_liquidity' })));
        }
        return levels;
    }

    findLiquidityClusters(orders, threshold = 0.001) {
        const clusters = [];
        let currentCluster = [];

        orders.forEach(order => {
            if (!currentCluster.length) {
                currentCluster.push(order);
            } else {
                const lastOrder = currentCluster[currentCluster.length - 1];
                const priceDiff = Math.abs(order.price - lastOrder.price) / lastOrder.price;

                if (priceDiff < threshold) {
                    currentCluster.push(order);
                } else {
                    if (currentCluster.length > 2) clusters.push(this.aggregateCluster(currentCluster));
                    currentCluster = [order];
                }
            }
        });
        if (currentCluster.length > 2) clusters.push(this.aggregateCluster(currentCluster));
        return clusters;
    }

    aggregateCluster(orders) {
        const totalVolume = orders.reduce((sum, o) => sum + o.volume, 0);
        const avgPrice = orders.reduce((sum, o) => sum + o.price * o.volume, 0) / totalVolume;
        return { price: avgPrice, volume: totalVolume, orders: orders.length };
    }

    analyzeMarketStructure(marketData) {
        const recentHigh = Math.max(...(marketData.recentHighs || [0]));
        const recentLow = Math.min(...(marketData.recentLows || [0]));
        const currentPrice = marketData.price;

        if (currentPrice > recentHigh) return { breakout: true, direction: 'bullish', breakoutLevel: recentHigh };
        if (currentPrice < recentLow) return { breakout: true, direction: 'bearish', breakoutLevel: recentLow };
        return { breakout: false };
    }

    updateVolumeProfile(symbol, marketData) {
        if (!this.volumeProfile.has(symbol)) this.volumeProfile.set(symbol, { totalVolume: 0, dataPoints: 0, averageVolume: 0 });
        const profile = this.volumeProfile.get(symbol);
        profile.totalVolume += marketData.volume;
        profile.dataPoints++;
        profile.averageVolume = profile.totalVolume / profile.dataPoints;
        return profile;
    }
}

export default new OrderflowStrategy();

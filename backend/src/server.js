import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import fetch from 'node-fetch';
import dotenv from 'dotenv';
import orderflowStrategy from './strategies/orderflow.js';

dotenv.config();

const TOKEN = process.env.OANDA_KEY;
const ACCOUNT = process.env.OANDA_ACCOUNT;
const PAIRS = process.env.PAIRS;

const OANDA_STREAM = `https://stream-fxpractice.oanda.com/v3/accounts/${ACCOUNT}/pricing/stream?instruments=${PAIRS}`;
const OANDA_ORDER = `https://api-fxpractice.oanda.com/v3/accounts/${ACCOUNT}/orders`;

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('frontend/public'));
app.use(express.json());

// Get account balance
app.get('/api/balance', async (req, res) => {
    const r = await fetch(`https://api-fxpractice.oanda.com/v3/accounts/${ACCOUNT}`, {
        headers: { Authorization: `Bearer ${TOKEN}` }
    });
    const data = await r.json();
    res.json({ balance: data.account.balance, equity: data.account.NAV });
});

// Place order
app.post('/api/place-order', async (req, res) => {
    const { side, size } = req.body;
    const order = {
        order: {
            units: side === "BUY" ? size.toString() : `-${size}`,
            instrument: PAIRS,
            type: "MARKET",
            timeInForce: "FOK",
            positionFill: "DEFAULT"
        }
    };

    const r = await fetch(OANDA_ORDER, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${TOKEN}` },
        body: JSON.stringify(order)
    });

    const data = await r.json();
    io.emit("order_executed", data);
    res.json(data);
});

// Socket connection
io.on('connection', (socket) => {
    console.log("Frontend connected.");
    socket.emit('connected', { mode: process.env.PAPER_TRADING ? "PAPER" : "LIVE" });
});

// Start OANDA stream
async function startOandaStream() {
    const res = await fetch(OANDA_STREAM, { headers: { Authorization: `Bearer ${TOKEN}` } });
    const reader = res.body.getReader();
    let buffer = '';

    while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += new TextDecoder().decode(value);
        const parts = buffer.split('\n');
        buffer = parts.pop();

        for (const msg of parts) {
            if (!msg.trim()) continue;
            const data = JSON.parse(msg);

            if (data.type === 'PRICE') {
                const marketData = {
                    price: parseFloat(data.bids[0].price),
                    volume: Math.random() * 5 + 1, // example, replace with real trades
                    trades: [
                        { side: 'buy', size: Math.random() * 2 },
                        { side: 'sell', size: Math.random() * 2 }
                    ],
                    orderBook: { bids: data.bids.map(b => ({ price: parseFloat(b.price), volume: parseFloat(b.liquidity) })), asks: data.asks.map(a => ({ price: parseFloat(a.price), volume: parseFloat(a.liquidity) })) },
                    recentHighs: [parseFloat(data.bids[0].price) + 10],
                    recentLows: [parseFloat(data.bids[0].price) - 10]
                };

                io.emit("market_data", { symbol: PAIRS, price: marketData.price });
                const analysis = orderflowStrategy.analyze(PAIRS, marketData);

                if (analysis) io.emit("trading_signal", analysis);
            }
        }
    }
}

server.listen(3000, () => {
    console.log("🚀 Server running on port 3000");
    startOandaStream();
});

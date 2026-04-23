import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

interface Product {
  id: string;
  name: string;
  price: number;
  image: string;
}

interface CartItem extends Product {
  quantity: number;
}

interface AppStatus {
  healthy: boolean;
  uptime: number;
  requestCount: number;
  phantomRequestCount: number;
  errorRate: number;
  logs: { timestamp: string; level: string; message: string }[];
  lastStartTime: number;
  cart: CartItem[];
  cpuUsage: number;
  latency: number;
  memoryUsage: number; 
  activeIncident: 'none' | 'overload' | 'memory_leak' | 'db_lock';
}

const GROCERY_PRODUCTS: Product[] = [
  { id: 'g1', name: 'Organic Bananas (Bunch)', price: 4.99, image: 'https://images.unsplash.com/photo-1603833665858-e61d17a86224?w=400&q=80' },
  { id: 'g2', name: 'Fresh Whole Milk 1gal', price: 3.49, image: 'https://images.unsplash.com/photo-1550583760-586910d0445?w=400&q=80' },
  { id: 'g3', name: 'Whole Grain Bread', price: 2.99, image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400&q=80' },
  { id: 'g4', name: 'Hass Avocados (4-pack)', price: 5.99, image: 'https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?w=400&q=80' },
  { id: 'g5', name: 'Greek Yogurt Twin Pack', price: 7.50, image: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=400&q=80' },
  { id: 'g6', name: 'Fresh Atlantic Salmon', price: 14.99, image: 'https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=400&q=80' },
];

const status: AppStatus = {
  healthy: true,
  uptime: 0,
  requestCount: 0,
  phantomRequestCount: 0,
  errorRate: 0,
  logs: [],
  lastStartTime: Date.now(),
  cart: [],
  cpuUsage: 12,
  latency: 48,
  memoryUsage: 256,
  activeIncident: 'none',
};

// --- Phantom Traffic Generator ---
setInterval(() => {
  if (!status.healthy) return;
  
  status.phantomRequestCount += Math.floor(Math.random() * 5);
  
  if (status.activeIncident === 'none') {
    status.cpuUsage = Math.max(5, Math.min(25, status.cpuUsage + (Math.random() * 4 - 2)));
    status.latency = Math.max(30, Math.min(80, status.latency + (Math.random() * 10 - 5)));
    status.memoryUsage = Math.max(200, Math.min(400, status.memoryUsage + (Math.random() * 2 - 1)));
  } else if (status.activeIncident === 'memory_leak') {
    status.memoryUsage += 15.5; 
    status.cpuUsage += 0.5;
    if (status.memoryUsage > 1500) {
      status.healthy = false;
      addLog("CRITICAL", "OOM-Killed: Container memory limit exceeded (Over 1.5GB)");
    }
  } else if (status.activeIncident === 'db_lock') {
    status.latency += 250;
    status.cpuUsage += 5;
  }
}, 2000);

function addLog(level: string, message: string) {
  const log = {
    timestamp: new Date().toISOString(),
    level,
    message,
  };
  status.logs.push(log);
  if (status.logs.length > 50) status.logs.shift();
  console.log(`[${level}] ${message}`);
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Enable CORS
  app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
    next();
  });
  app.use(express.json());

  app.get("/api/products", (req, res) => {
    status.requestCount++;
    res.json(GROCERY_PRODUCTS);
  });

  app.get("/api/search", (req, res) => {
    const { q } = req.query;
    status.requestCount++;
    
    if (q === 'chaos_db') {
      status.activeIncident = 'db_lock';
      addLog("WARNING", "Slow query detected: SELECT * FROM products WHERE name LIKE %chaos% JOIN meta JOIN orders...");
      return res.json({ message: "Searching..." });
    }
    
    if (q === 'chaos_mem') {
      status.activeIncident = 'memory_leak';
      addLog("INFO", "Analytical sub-process started with unbuffered output.");
      return res.json({ message: "Optimizing feed..." });
    }

    res.json([]);
  });

  app.post("/api/cart/add", (req, res) => {
    status.requestCount++;
    const { productId } = req.body;
    const product = GROCERY_PRODUCTS.find(p => p.id === productId);
    if (!product) return res.status(404).json({ error: "Product not found" });
    
    const existing = status.cart.find(item => item.id === productId);
    if (existing) {
      existing.quantity += 1;
    } else {
      status.cart.push({ ...product, quantity: 1 });
    }

    const totalItems = status.cart.reduce((sum, item) => sum + item.quantity, 0);
    addLog("INFO", `Cart updated: ${product.name} increased. Total items: ${totalItems}`);
    
    // Check for crash threshold
    if (totalItems >= 4 && status.activeIncident === 'none') {
      status.activeIncident = 'overload';
      status.healthy = false;
      status.cpuUsage = 99.8;
      status.latency = 12000;
      status.errorRate = 98;
      addLog("CRITICAL", "SYSTEM OVERLOAD: Cart processing service has crashed.");
      addLog("ERROR", "Fatal Exception in checkout-handler: ThreadExhaustion");
    }
    
    res.json(status.cart);
  });

  app.post("/api/cart/remove", (req, res) => {
    status.requestCount++;
    const { productId } = req.body;
    const index = status.cart.findIndex(item => item.id === productId);
    if (index !== -1) {
      if (status.cart[index].quantity > 1) {
        status.cart[index].quantity -= 1;
      } else {
        status.cart.splice(index, 1);
      }
    }
    res.json(status.cart);
  });

  app.post("/api/checkout", (req, res) => {
    status.requestCount++;
    const totalItems = status.cart.reduce((sum, item) => sum + item.quantity, 0);
    
    if (totalItems >= 4 || !status.healthy) {
      addLog("ERROR", "Checkout Failed: Service Unavailable (503)");
      return res.status(503).json({ error: "System Crash Detected" });
    }

    const totalValue = status.cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    status.cart = [];
    addLog("SUCCESS", `Order placed successfully. Total: $${totalValue.toFixed(2)}`);
    res.json({ status: "success", total: totalValue });
  });

  app.get("/api/status", (req, res) => {
    res.json({
      ...status,
      requestCount: status.requestCount + status.phantomRequestCount // Blend metrics
    });
  });

  app.post("/api/fix", (req, res) => {
    addLog("INFO", "SRE AUTO-HEALER: Initializing cluster recovery sequence...");
    setTimeout(() => {
      status.healthy = true;
      status.cart = [];
      status.activeIncident = 'none';
      status.cpuUsage = 15;
      status.latency = 45;
      status.memoryUsage = 312;
      status.errorRate = 0;
      addLog("SUCCESS", "System restored. Metrics returning to baseline.");
    }, 2000);
    res.json({ status: "fixing" });
  });

  // --- Metrics Simulation (Prometheus Style) ---
  app.get("/metrics", (req, res) => {
    const metrics = `
# HELP app_cpu_usage_percent Current CPU usage percentage
# TYPE app_cpu_usage_percent gauge
app_cpu_usage_percent ${status.cpuUsage}

# HELP app_latency_ms Current request latency in milliseconds
# TYPE app_latency_ms gauge
app_latency_ms ${status.latency}

# HELP app_errors_total Total number of failed transactions
# TYPE app_errors_total counter
app_errors_total ${status.errorRate}
    `;
    res.set("Content-Type", "text/plain");
    res.send(metrics);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    addLog("INFO", "System initialized and monitoring started.");
  });
}

startServer();

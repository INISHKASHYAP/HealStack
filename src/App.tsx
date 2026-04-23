import { useState, useEffect, useMemo } from 'react';
import { 
  Activity, 
  Terminal, 
  ShieldCheck, 
  ShieldAlert, 
  RefreshCw, 
  Zap, 
  AlertTriangle,
  History,
  Cpu,
  Server,
  CloudLightning,
  Play,
  Search,
  ShoppingCart
} from 'lucide-react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";

// Types
interface Product {
  id: string;
  name: string;
  price: number;
  image: string;
}

interface LogEntry {
  timestamp: string;
  level: string;
  message: string;
}

interface CartItem extends Product {
  quantity: number;
}

interface SystemStatus {
  healthy: boolean;
  uptime: number;
  requestCount: number;
  errorRate: number;
  logs: LogEntry[];
  cart: CartItem[];
  cpuUsage: number;
  latency: number;
  memoryUsage: number;
  activeIncident: 'none' | 'overload' | 'memory_leak' | 'db_lock';
}

interface AIAnalysis {
  issue: string;
  cause: string;
  solution: string;
}

export default function App() {
  const [activeApp, setActiveApp] = useState<'grocery' | 'sre' | 'crash'>('grocery');
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [history, setHistory] = useState<{ time: string, cpu: number, latency: number, mem: number, reqs: number }[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AIAnalysis | null>(null);
  const [isFixing, setIsFixing] = useState(false);
  const [showCart, setShowCart] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'card' | 'upi' | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const ai = useMemo(() => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! }), []);

  useEffect(() => {
    fetch('/api/products').then(res => res.json()).then(setProducts);

    const fetchData = async () => {
      try {
        const res = await fetch('/api/status');
        const data: SystemStatus = await res.json();
        setStatus(data);
        
        if (!data.healthy && activeApp === 'grocery') {
          setActiveApp('crash');
        }

        setHistory(prev => {
          const newPoint = { 
            time: new Date().toLocaleTimeString(), 
            cpu: data.cpuUsage,
            latency: data.latency,
            mem: data.memoryUsage,
            reqs: data.requestCount
          };
          const next = [...prev, newPoint];
          return next.slice(-30);
        });
      } catch (err) {
        console.error("Link to Grocery Service lost:", err);
      }
    };

    const interval = setInterval(fetchData, 2000);
    fetchData();
    return () => clearInterval(interval);
  }, [activeApp]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery) return;
    
    let q = searchQuery;
    // Hidden chaos commands
    if (searchQuery.toLowerCase() === 'debug cluster') q = 'chaos_db';
    if (searchQuery.toLowerCase() === 'memory report') q = 'chaos_mem';

    await fetch(`/api/search?q=${q}`);
    
    // Immediate status refresh
    const statusRes = await fetch('/api/status');
    const data = await statusRes.json();
    setStatus(data);
  };

  const addToCart = async (productId: string) => {
    try {
      const res = await fetch('/api/cart/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId })
      });
      if (!res.ok) throw new Error("Service Timeout");
      
      // Immediate status refresh for instant UI feedback
      const statusRes = await fetch('/api/status');
      const data = await statusRes.json();
      setStatus(data);

      const total = data.cart.reduce((s: number, i: any) => s + i.quantity, 0);
      if (total >= 4 && data.activeIncident === 'overload') setActiveApp('crash');
    } catch (err) {
      setActiveApp('crash');
    }
  };

  const removeFromCart = async (productId: string) => {
    await fetch('/api/cart/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId })
    });
    
    // Immediate status refresh
    const statusRes = await fetch('/api/status');
    const data = await statusRes.json();
    setStatus(data);
  };

  const placeOrder = async () => {
    if (!paymentMethod) return alert("Please select a payment method");
    
    try {
      const res = await fetch('/api/checkout', { method: 'POST' });
      if (!res.ok) throw new Error("Crash");
      alert(`Order placed successfully via ${paymentMethod.toUpperCase()}!`);
      setShowCart(false);
      setPaymentMethod(null);

      // Immediate status refresh
      const statusRes = await fetch('/api/status');
      const data = await statusRes.json();
      setStatus(data);
    } catch (err) {
      setActiveApp('crash');
    }
  };

  const analyzeLogs = async () => {
    if (!status) return;
    setIsAnalyzing(true);
    try {
      const logText = status.logs.map(l => `[${l.timestamp}] ${l.level}: ${l.message}`).join('\n');
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        config: {
          responseMimeType: "application/json",
          systemInstruction: `You are an AI SRE expert. Analyze logs/metrics to find which incident is active.
          INCIDENTS:
          1. Overload (Cart >= 4): Cart thread saturation. Solution: 'Flush cart and re-scale pods'.
          2. Memory Leak: Analytical sub-process consuming RAM. Solution: 'Terminate analytical process and clear telemetry buffer'.
          3. DB Lock: Query row lock. Solution: 'Force kill long SQL sessions'.
          
          Respond with JSON: {issue, cause, solution}`,
        },
        contents: [{ parts: [{ text: `Stats: CPU=${status.cpuUsage}%, MEM=${status.memoryUsage}MB, LAT=${status.latency}ms\nLogs:\n${logText}` }] }],
      });
      setAnalysis(JSON.parse(response.text || '{}'));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const triggerFix = async () => {
    setIsFixing(true);
    await fetch('/api/fix', { method: 'POST' });
    setAnalysis(null);
    setTimeout(() => {
      setIsFixing(false);
      setActiveApp('grocery');
    }, 2500);
  };

  const cartTotal = status?.cart.reduce((sum, item) => sum + (item.price * item.quantity), 0) || 0;
  const cartItemsCount = status?.cart.reduce((sum, item) => sum + item.quantity, 0) || 0;

  if (activeApp === 'crash') {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center">
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <div className="text-red-600 mb-6">
            <ShieldAlert size={80} className="mx-auto mb-4" />
            <h1 className="text-4xl font-black mb-2 uppercase tracking-tighter">503 SERVICE UNAVAILABLE</h1>
            <p className="text-gray-500 font-mono text-sm uppercase tracking-widest">HEALSTACK_INTERNAL_FATAL_ERROR: HEAP_BUFFER_OVERFLOW</p>
          </div>
          <div className="bg-gray-100 p-8 rounded-2xl border border-gray-200 max-w-lg mx-auto">
            <p className="text-gray-700 mb-6 leading-relaxed">
              We encountered a critical failure while processing your request. Our automated systems are currently investigating the impact on our cluster health.
            </p>
            <button 
              onClick={() => setActiveApp('sre')}
              className="bg-[#131921] hover:bg-black text-white px-8 py-3 rounded-lg font-bold shadow-xl transition-all"
            >
              Access HealStack SRE Dashboard
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  if (activeApp === 'grocery') {
    return (
      <div className="min-h-screen bg-gray-50 text-gray-900 font-sans flex flex-col">
        {/* Amazon-style Header */}
        <header className="bg-[#131921] h-16 flex items-center px-6 gap-8 shrink-0 relative z-[100]">
          <div className="flex items-center gap-2 text-white font-bold text-2xl group cursor-pointer" onClick={() => setActiveApp('sre')}>
            <span className="text-orange-400 group-hover:animate-bounce">🛒</span> HealStack<span className="text-orange-400">Fresh</span>
          </div>
          <form onSubmit={handleSearch} className="flex-grow max-w-2xl relative hidden md:block">
            <input 
              type="text" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search groceries, essentials..." 
              className="w-full h-10 rounded-md px-4 pr-12 focus:ring-2 focus:ring-orange-400 outline-none"
            />
            <button type="submit" className="absolute right-0 top-0 h-10 w-12 bg-orange-400 rounded-r-md flex items-center justify-center cursor-pointer hover:bg-orange-500">
              <Search size={20} className="text-black" />
            </button>
          </form>
          <div className="flex items-center gap-6 text-white text-sm">
            <div className="cursor-pointer hover:underline text-xs">
              <p>Hello, Inishkash</p>
              <p className="font-bold">Account & Lists</p>
            </div>
            <div className="relative cursor-pointer" onClick={() => setShowCart(true)}>
              <ShoppingCart size={32} />
              <span className="absolute -top-1 -right-1 bg-orange-400 text-black w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black">
                {cartItemsCount}
              </span>
            </div>
          </div>
        </header>

        {/* Grocery Layout */}
        <main className="flex-grow p-8 max-w-7xl mx-auto w-full">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
            {products.map(product => {
              const inCart = status?.cart.find(item => item.id === product.id);
              return (
                <div key={product.id} className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 hover:shadow-md transition-shadow flex flex-col group">
                  <div className="h-48 mb-4 overflow-hidden rounded-md">
                    <img src={product.image} className="w-full h-full object-cover group-hover:scale-105 transition-transform" alt={product.name} />
                  </div>
                  <h3 className="text-base font-bold mb-1 line-clamp-2">{product.name}</h3>
                  <div className="text-2xl font-bold mb-4 flex items-start">
                    <span className="text-xs mt-1">$</span>{product.price}
                  </div>
                  
                  {inCart ? (
                    <div className="mt-auto flex items-center justify-between border border-orange-400 rounded-full p-1 px-4">
                      <button onClick={() => removeFromCart(product.id)} className="text-xl font-bold bg-orange-50 w-8 h-8 rounded-full hover:bg-orange-100">-</button>
                      <span className="font-bold text-sm">Qty: {inCart.quantity}</span>
                      <button onClick={() => addToCart(product.id)} className="text-xl font-bold bg-orange-50 w-8 h-8 rounded-full hover:bg-orange-100">+</button>
                    </div>
                  ) : (
                    <button 
                      onClick={() => addToCart(product.id)}
                      className="mt-auto w-full bg-[#f7ca00] hover:bg-[#f2c200] text-black py-2 rounded-full text-sm font-medium shadow-sm active:scale-95 transition-all"
                    >
                      Add to Cart
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </main>

        {/* Cart Slide-over */}
        <AnimatePresence>
          {showCart && (
            <>
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                onClick={() => setShowCart(false)}
                className="fixed inset-0 bg-black/50 z-[1000] backdrop-blur-sm" 
              />
              <motion.div 
                initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
                className="fixed right-0 top-0 h-full w-full max-w-sm bg-white z-[1001] shadow-2xl flex flex-col p-6"
              >
                <div className="flex justify-between items-center mb-8 border-b pb-4">
                  <h2 className="text-2xl font-black uppercase tracking-tighter">Your Basket</h2>
                  <button onClick={() => setShowCart(false)} className="text-gray-400 hover:text-black">✖</button>
                </div>

                <div className="flex-grow overflow-y-auto space-y-4 mb-4">
                  {status?.cart.length === 0 ? (
                    <div className="text-center py-12 opacity-40">
                       <ShoppingCart size={48} className="mx-auto mb-4" />
                       <p className="font-bold uppercase text-xs tracking-widest">Basket is empty</p>
                    </div>
                  ) : status?.cart.map(item => (
                    <div key={item.id} className="flex gap-4 items-center bg-gray-50 p-3 rounded-xl border border-gray-100">
                       <img src={item.image} className="w-12 h-12 object-cover rounded-md" />
                       <div className="flex-grow">
                          <p className="text-xs font-bold line-clamp-1">{item.name}</p>
                          <p className="text-sm font-mono">${item.price} x {item.quantity}</p>
                       </div>
                       <button onClick={() => removeFromCart(item.id)} className="text-red-500 hover:bg-red-50 p-2 rounded-lg">
                          <Activity size={14} />
                       </button>
                    </div>
                  ))}
                </div>

                {status && status.cart.length > 0 && (
                  <div className="border-t pt-6 space-y-6">
                    <div className="flex justify-between items-end">
                       <span className="text-xs uppercase font-black text-gray-400">Grand Total</span>
                       <span className="text-3xl font-black tracking-tighter">${cartTotal.toFixed(2)}</span>
                    </div>

                    <div className="space-y-3">
                       <p className="text-[10px] font-black uppercase tracking-widest text-gray-500">Select Payment</p>
                       <div className="grid grid-cols-3 gap-2">
                          {['cod', 'card', 'upi'].map(m => (
                            <button 
                              key={m}
                              onClick={() => setPaymentMethod(m as any)}
                              className={`py-2 rounded-lg text-[10px] font-bold uppercase border transition-all ${paymentMethod === m ? 'bg-[#131921] text-white border-black' : 'hover:bg-gray-100 border-gray-200'}`}
                            >
                              {m}
                            </button>
                          ))}
                       </div>
                    </div>

                    <button 
                      onClick={placeOrder}
                      className="w-full bg-[#f7ca00] hover:bg-[#f2c200] text-black py-4 rounded-xl font-black uppercase text-sm tracking-widest shadow-xl active:scale-95 transition-all"
                    >
                      {cartItemsCount >= 4 ? 'Processing Load...' : 'Place Order Now'}
                    </button>
                    <p className="text-[9px] text-center text-gray-400 uppercase tracking-widest leading-loose">
                      By placing your order, you agree to HealStack's <br /> <span className="underline">Conditions of Use</span> and <span className="underline">Privacy Notice</span>.
                    </p>
                  </div>
                )}
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // SRE APP (HealStack Monitoring)
  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#F8FAFC] font-sans flex flex-col">
      <nav className="h-14 border-b border-[#30363D] bg-[#161B22] flex items-center px-8 justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 bg-[#58A6FF] rounded flex items-center justify-center">
            <Activity className="text-black" size={16} />
          </div>
          <h1 className="text-sm font-black tracking-widest">HEALSTACK <span className="text-[#58A6FF]">SRE</span></h1>
          <span className="mx-4 h-4 w-[1px] bg-[#30363D]" />
          <div className="flex gap-4">
             <button className="text-[10px] font-black uppercase text-[#8B949E] hover:text-white">Clusters</button>
             <button className="text-[10px] font-black uppercase text-white border-b-2 border-[#58A6FF] pb-1">Real-time Feed</button>
             <button className="text-[10px] font-black uppercase text-[#8B949E] hover:text-white">Incidents</button>
          </div>
        </div>
        <button 
          onClick={() => setActiveApp('grocery')}
          className="bg-[#30363D] hover:bg-[#484f58] px-4 py-1.5 rounded-lg text-xs font-bold transition-all"
        >
          View Live App
        </button>
      </nav>

      <main className="flex-grow p-8 grid grid-cols-12 gap-6 max-w-7xl mx-auto w-full h-full overflow-hidden">
        {/* SRE Bento Grid */}
        <div className="col-span-12 flex justify-between items-center mb-4">
           <div>
              <h2 className="text-2xl font-black uppercase tracking-tighter">Cluster Oversight</h2>
              <p className="text-[#8B949E] text-xs uppercase tracking-widest font-mono">Monitoring: HealStack Fresh (Instance ID: cloud-gro-77x)</p>
           </div>
           <div className={`px-4 py-1.5 rounded-full border text-[10px] font-black uppercase flex items-center gap-2 
             ${status?.healthy ? 'border-green-500/30 bg-green-500/10 text-green-500' : 'border-red-500/30 bg-red-500/10 text-red-500 animate-pulse'}`}>
             {status?.healthy ? <ShieldCheck size={14} /> : <AlertTriangle size={14} />}
             {status?.healthy ? 'Service Nominal' : 'Critical Outage'}
           </div>
        </div>

        {/* Telemetry */}
        <div className="col-span-8 flex flex-col gap-6">
           <div className="grid grid-cols-4 gap-6">
              <div className="bg-[#161B22] border border-[#30363D] p-5 rounded-2xl relative overflow-hidden group">
                 <p className="text-[10px] font-black text-[#8B949E] uppercase mb-4 tracking-widest">CPU Consumption</p>
                 <div className="text-3xl font-mono font-black">{status?.cpuUsage.toFixed(1)}%</div>
                 <div className="absolute right-0 bottom-0 opacity-10 group-hover:opacity-20 transition-opacity">
                    <Cpu size={64} className={status && status.cpuUsage > 80 ? 'text-red-500' : 'text-[#8B949E]'} />
                 </div>
              </div>
              <div className="bg-[#161B22] border border-[#30363D] p-5 rounded-2xl relative overflow-hidden group">
                 <p className="text-[10px] font-black text-[#8B949E] uppercase mb-4 tracking-widest">Latency (E2E)</p>
                 <div className="text-3xl font-mono font-black">{Math.floor(status?.latency || 0)}ms</div>
              </div>
              <div className="bg-[#161B22] border border-[#30363D] p-5 rounded-2xl">
                 <p className="text-[10px] font-black text-[#8B949E] uppercase mb-4 tracking-widest">Memory Allocation</p>
                 <div className="text-3xl font-mono font-black">{Math.floor(status?.memoryUsage || 0)}MB</div>
              </div>
              <div className="bg-[#161B22] border border-[#30363D] p-5 rounded-2xl">
                 <p className="text-[10px] font-black text-[#8B949E] uppercase mb-4 tracking-widest">Total Ops/s</p>
                 <div className="text-3xl font-mono font-black">{status?.requestCount}</div>
              </div>
           </div>

           <div className="grid grid-cols-2 gap-6 flex-grow">
              <div className="bg-[#161B22] border border-[#30363D] p-6 rounded-2xl">
                <p className="text-[10px] font-black text-[#8B949E] uppercase mb-6 tracking-widest">Latency Spectrum</p>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={history}>
                      <defs>
                        <linearGradient id="latencyGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#58A6FF" stopOpacity={0.2}/>
                          <stop offset="95%" stopColor="#58A6FF" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <Area type="monotone" dataKey="latency" stroke="#58A6FF" fill="url(#latencyGrad)" strokeWidth={2} isAnimationActive={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="bg-[#161B22] border border-[#30363D] p-6 rounded-2xl">
                <p className="text-[10px] font-black text-[#8B949E] uppercase mb-6 tracking-widest">Traffic Volume (Noise Corrected)</p>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={history}>
                      <Area type="stepAfter" dataKey="reqs" stroke="#238636" fill="#23863622" strokeWidth={2} isAnimationActive={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
           </div>
        </div>

        {/* AI & Logs */}
        <div className="col-span-4 flex flex-col gap-6 overflow-hidden">
           <div className="bg-[#161B22] border-2 border-[#58A6FF] rounded-2xl p-6 flex flex-col gap-4 shadow-[0_0_40px_rgba(88,166,255,0.05)]">
               <div className="flex items-center gap-2 text-[#58A6FF]">
                 <Zap size={18} fill="#58A6FF" />
                 <h3 className="text-[10px] font-black uppercase tracking-[0.2em]">SRE Intelligence Engine</h3>
               </div>
               
               <div className="bg-[#0D1117] border border-[#30363D] rounded-xl p-4 min-h-[200px]">
                  <AnimatePresence mode="wait">
                    {isAnalyzing ? (
                      <div className="flex flex-col items-center justify-center h-full gap-4 py-8">
                         <RefreshCw className="text-[#58A6FF] animate-spin" size={32} />
                         <p className="text-[10px] font-black uppercase text-[#8B949E] animate-pulse">Scanning pod memory heaps...</p>
                      </div>
                    ) : analysis ? (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
                         <div>
                            <p className="text-[9px] font-black uppercase text-[#8B949E] border-b border-[#30363D] pb-1 mb-2">Findings</p>
                            <p className="text-xs font-bold text-red-400">🚨 {analysis.issue}</p>
                            <p className="text-[10px] text-[#8B949E] mt-1 leading-relaxed">{analysis.cause}</p>
                         </div>
                         <div className="p-3 bg-[#161B22] rounded-lg border border-green-900/30">
                            <p className="text-[9px] font-black uppercase text-[#238636] mb-1">Proposed Fix</p>
                            <p className="text-[10px] italic">"{analysis.solution}"</p>
                         </div>
                         <button 
                           onClick={triggerFix}
                           className="w-full bg-[#238636] hover:bg-[#2ea043] text-white py-2 rounded-lg font-black uppercase text-xs tracking-tighter"
                         >
                           Execute Healing Path
                         </button>
                      </motion.div>
                    ) : (
                      <div className="flex flex-col items-center justify-center h-full gap-4 py-8 opacity-40">
                        <Terminal size={32} />
                        {!status?.healthy && (
                          <button 
                            onClick={analyzeLogs}
                            className="bg-[#58A6FF] text-black px-6 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest"
                          >
                            Diagnose Outage
                          </button>
                        )}
                      </div>
                    )}
                  </AnimatePresence>
               </div>
           </div>

           <div className="bg-[#161B22] border border-[#30363D] rounded-2xl p-6 flex flex-col flex-grow overflow-hidden">
               <p className="text-[10px] font-black text-[#8B949E] uppercase mb-4 tracking-widest">Cluster Log Stream</p>
               <div className="flex-grow overflow-y-auto space-y-3 scrollbar-hide">
                  {status?.logs.slice().reverse().map((log, i) => (
                    <div key={i} className={`text-[10px] font-mono leading-tight border-l-2 pl-3 py-0.5
                      ${log.level === 'CRITICAL' ? 'border-red-500 text-red-400' : 
                        log.level === 'ERROR' ? 'border-orange-500' : 
                        log.level === 'SUCCESS' ? 'border-green-500 text-green-500' : 
                        'border-[#30363D] opacity-40'}`}>
                      <p className="text-[8px] opacity-50 mb-1">{log.timestamp.split('T')[1].split('.')[0]}</p>
                      <p>{log.message}</p>
                    </div>
                  ))}
               </div>
           </div>
        </div>
      </main>

      {/* Deployment Helper Ticker */}
      <footer className="h-10 bg-[#010409] border-t border-[#30363D] px-8 flex items-center justify-between">
         <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
               <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
               <span className="text-[9px] font-mono text-[#8B949E] uppercase">Link: GRC-PROD-SOUTH-1 OK</span>
            </div>
            <div className="flex items-center gap-2">
               <div className="w-1.5 h-1.5 rounded-full bg-[#58A6FF]" />
               <span className="text-[9px] font-mono text-[#8B949E] uppercase">Scraper: Running (1s int)</span>
            </div>
         </div>
         <div className="text-[9px] font-mono text-[#8B949E]">
            HEALSTACK SRE v4.1.2 // HOST: ais-dev-preview
         </div>
      </footer>

      {/* Recovery Screen */}
      <AnimatePresence>
        {isFixing && (
           <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center p-10">
              <div className="max-w-xs w-full text-center">
                 <RefreshCw className="text-[#58A6FF] animate-spin mx-auto mb-8" size={64} strokeWidth={1} />
                 <h2 className="text-xl font-black uppercase tracking-widest mb-2">Cluster Reconstruction</h2>
                 <p className="text-[10px] text-[#8B949E] uppercase tracking-[0.4em] mb-10">Flushing cart buffers & re-scaling worker pods</p>
                 <div className="w-full bg-[#30363D] h-1 rounded-full overflow-hidden">
                    <motion.div initial={{ width: 0 }} animate={{ width: "100%" }} transition={{ duration: 2 }} className="h-full bg-[#58A6FF]" />
                 </div>
              </div>
           </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

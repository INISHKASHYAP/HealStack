# HealStack AI E-Commerce & Auto-Healer

A robust, full-stack demonstration of an AI-powered E-commerce application integrated with a DevOps SRE (Site Reliability Engineering) control panel. This system prioritizes **Architectural Honesty**, simulating real-world failures under load and recovering them using Gemini AI.

## 🚀 The Mission: Resilient Commerce
In a production environment, massive traffic spikes (like Black Friday) can lead to service degradation. HealStack demonstrates how an AI SRE can:
1.  **Detect Anomaly**: Identify when high cart activity is pushing the service toward failure.
2.  **Analyze Context**: Use Gemini to parse raw logs and identify root causes (e.g., thread pool exhaustion).
3.  **Execute Remediation**: Trigger an auto-healing sequence to clear buffers and restore system health.

## 🛠️ Tech Stack
*   **Frontend**: React 18, Vite, Tailwind CSS, Framer Motion (Animations), Recharts (Telemetry).
*   **Backend**: Node.js, Express (API Simulation), Prometheus Metrics.
*   **AI Engine**: Google Gemini (via `@google/genai`).
*   **Monitoring**: Prometheus & Grafana (Config included).

## 🎮 The Interactive Demo
1.  **Normal Operations**: Browse products in the **Storefront**. Add up to 5 items to your cart. Everything responds instantly.
2.  **Traffic Spike**: Add the **6th item**. The backend simulates a "Service Overload".
    *   CPU spikes to 92%.
    *   Latency jumps to 4.5s.
    *   Logs start reporting `CRITICAL` overload errors.
3.  **DevOps Detection**: Switch to the **DevOps Panel**. Observe the real-time telemetry charts turning red.
4.  **AI Analysis**: Click "Start Root-Cause Analysis". Gemini will parse the logs and confirm that the cart load was the trigger.
5.  **Auto-Healing**: Click "Deploy Auto-Healer". The system will execute a 2-second recovery sequence, resetting the state to operational status.

## 📦 Project Structure
*   `/src/App.tsx`: The dual-mode UI (Store vs. DevOps Control Center).
*   `/server.ts`: The simulated "Production Backend" with Prometheus `/metrics`.
*   `/docker-compose.yml`: Local infrastructure setup.
*   `/prometheus.yml`: Monitoring configuration.
*   `/PRODUCTION.md`: Blueprint for moving this to a real Kubernetes environment.

## ⚙️ Local Setup
1.  Set your AI Studio **GEMINI_API_KEY** in `.env`.
2.  Run `npm run dev`.
3.  (Optional) Run `docker-compose up` to start Prometheus and Grafana for external monitoring visualization.

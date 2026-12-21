# 🚨 ResponLink
### Unified Emergency Service Coordination & Smart Routing Platform

**ResponLink** is an intelligent emergency response coordination platform designed to connect people with verified emergency service providers through real-time communication and graph-based route optimization.

The platform uses **Graph Theory and Dijkstra's Shortest Path Algorithm** to identify and rank suitable emergency providers based on actual road travel time rather than straight-line distance. It enables users to request emergency assistance, track responders in real time, and receive continuously updated routes and estimated arrival times.

> ⚠️ **Academic Prototype:** ResponLink is developed for educational and academic purposes only. All service providers and demo accounts are fictional, and traffic conditions are simulated. It is not a real emergency service. In an actual emergency in India, call **112**.

---

## 🌟 Key Features

### 👤 User & Guest Module
- Request emergency assistance without mandatory registration.
- Select from multiple emergency service categories.
- Share location using GPS, address search, or interactive map selection.
- View ranked and verified emergency service providers.
- Compare estimated arrival times and road distances.
- Track assigned responders through live maps.
- Monitor request status and cancel requests when required.
- Directly contact service providers.

### 🚑 Emergency Service Provider Module
- Independent provider organization registration.
- Admin-based organization verification.
- Manage staff, vehicles, facilities, and resource availability.
- Receive emergency requests in real time.
- Accept or decline incoming requests.
- Share live GPS location.
- Simulate vehicle movement along calculated routes.
- Update emergency request statuses.

### 🛡️ Administrator Module
- Verify, reject, and suspend service organizations.
- Manage registered users and service providers.
- Monitor ongoing emergency requests.
- View system analytics and routing performance.
- Configure emergency service categories.
- Manage simulated traffic conditions and incident hotspots.
- Access system audit logs.

### 🗺️ Smart Route Optimization
- Implements Dijkstra's shortest path algorithm.
- Uses a real OpenStreetMap-derived road network.
- Considers road distance, speed limits, and simulated traffic.
- Ranks providers based on calculated road travel time.
- Uses a Binary Min-Heap for efficient priority queue operations.
- Supports live route recalculation when traffic conditions change.

### ⚡ Real-Time Communication
- Socket.IO-based communication.
- Live emergency request notifications.
- Provider response countdown.
- Real-time vehicle tracking.
- Dynamic ETA and route updates.

---

## 🧠 Core Algorithm – Dijkstra's Shortest Path

ResponLink implements its own Dijkstra routing engine instead of depending on external routing APIs.

The road network is represented as a directed, weighted graph:

**G = (V, E, w)**

Where:
- **V:** Road intersections (vertices).
- **E:** Road segments (edges).
- **w:** Travel time associated with each road segment.

The edge weight is calculated using:

\[
w(e)=\frac{\text{length}(e)}
{\text{speed}(e)\times\text{trafficFactor}(e)}
\]

**Algorithmic implementation:**
- Dijkstra's algorithm with a Binary Min-Heap.
- Lazy deletion for priority queue optimization.
- Strongly Connected Components using Kosaraju's algorithm.
- Geographic coordinate snapping to the nearest eligible road node.
- Provider ranking based on ETA, road distance, and capabilities.

**Time Complexity:**

\[
O((|V|+|E|)\log |V|)
\]

**Road Network Statistics:**
- 20,710 road intersections.
- 25,339 road segments.
- Approximately 12 × 11 km geographical coverage around VIT Bibwewadi, Pune.

---

## 🛠️ Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite 8 |
| Styling | Tailwind CSS 4 |
| Routing | React Router |
| Maps | Leaflet, React-Leaflet |
| Backend | Node.js 24, Express 5 |
| Language | TypeScript |
| Database | SQLite (`node:sqlite`) |
| Real-Time Communication | Socket.IO 4 |
| Authentication | JWT, bcrypt |
| Validation | Zod |
| Security | Helmet, Rate Limiting |
| Algorithms | Dijkstra, Binary Min-Heap, Kosaraju's SCC |
| Map Data | OpenStreetMap |
| Testing | Vitest, Supertest, Testing Library |

---

## 🏗️ System Architecture

The application follows a frontend-backend architecture with real-time communication.

```mermaid
flowchart TD
    A[User / Guest] --> B[React Frontend]
    C[Emergency Provider] --> B
    D[Administrator] --> B

    B --> E[Express Backend]
    B <--> F[Socket.IO]

    E --> G[Authentication & Authorization]
    E --> H[Emergency Request Management]
    E --> I[Provider Matching Engine]

    I --> J[Dijkstra Routing Engine]
    J --> K[OpenStreetMap Road Graph]

    E --> L[SQLite Database]
    F --> M[Real-Time Tracking & Notifications]
```

---

## 📂 Project Structure

```text
ResponLink/
│
├── backend/
│   ├── src/
│   │   ├── algorithms/     # Dijkstra, Min-Heap, SCC, Geo
│   │   ├── services/       # Routing, traffic, notifications
│   │   ├── modules/        # Authentication, requests, providers
│   │   ├── sockets/        # Real-time communication
│   │   └── db/             # Database schema, migrations, seed
│   ├── scripts/            # OSM import and benchmarking
│   └── tests/              # Backend tests
│
├── frontend/
│   └── src/
│       ├── pages/          # User, provider and admin pages
│       └── components/     # UI and map components
│
├── data/
│   └── road-network/       # OpenStreetMap road graph
│
├── docs/                   # Technical documentation
│
└── legacy/                 # Earlier Django prototype
```

---

## 🚀 Getting Started

### Prerequisites

Make sure you have installed:

- Node.js 24 or later
- npm 10 or later
- Git

Check your installed versions:

```bash
node -v
npm -v
```

### 1. Clone the Repository

```bash
git clone <repository-url>
cd ResponLink
```

### 2. Setup Backend

```bash
cd backend
npm install
npm run db:seed
npm run dev
```

The backend API and Socket.IO server will start on:

```text
http://localhost:4000
```

### 3. Setup Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend will be available at:

```text
http://localhost:5173
```

### 4. Access the Application

Open your browser and visit:

**http://localhost:5173**

The backend automatically initializes the database when it is empty. The seed command can also be used to reset the demonstration database.

---

## 🔑 Demo Credentials

The application provides predefined fictional accounts for testing different roles.

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@responlink.demo` | `Admin@1234` |
| User | `user@responlink.demo` | `User@1234` |
| Ambulance Owner | `ambulance@responlink.demo` | `Provider@1234` |
| Dispatcher | `dispatch@responlink.demo` | `Provider@1234` |
| Driver | `driver@responlink.demo` | `Provider@1234` |
| Hospital | `hospital@responlink.demo` | `Provider@1234` |
| Blood Bank | `lifestream@responlink.demo` | `Provider@1234` |

Additional demo accounts are available through the login page.

---

## 📱 Mobile Demonstration

ResponLink supports demonstrations across a laptop and mobile device connected to the same Wi-Fi network.

1. Start both frontend and backend servers.
2. Find your laptop's local IPv4 address using `ipconfig` on Windows.
3. Open the following address on your mobile browser:

```text
http://<YOUR-LAN-IP>:5173
```

For actual mobile GPS access, use the HTTPS development server:

```bash
cd frontend
npm run dev:https
```

Allow location permissions when prompted.

---

## 🧪 Testing & Validation

The project includes automated testing for both frontend and backend components.

**Backend Testing**
- Dijkstra algorithm validation.
- Provider matching logic.
- REST API testing.
- Multi-client Socket.IO communication.

**Frontend Testing**
- Component testing.
- UI interaction testing.
- Application functionality validation.

Run the backend tests:

```bash
cd backend
npm test
```

Run the frontend tests:

```bash
cd frontend
npm test
```

Additional commands:

```bash
npm run typecheck
npm run bench
```

---

## 🔮 Future Scope

- Integration with verified real-world emergency service organizations.
- Real-time traffic data integration.
- Expansion of geographical road network coverage.
- Integration with government emergency response systems.
- Advanced predictive analytics for emergency demand.
- Improved resource allocation and dispatch optimization.
- Deployment-ready infrastructure with enhanced security.

---

## ⚠️ Limitations & Disclaimer

- This project is an academic prototype and is not intended for actual emergency dispatch.
- All demonstration service providers are fictional.
- Traffic conditions and vehicle movement can be simulated.
- Road routing is limited to the imported OpenStreetMap network.
- GPS access on mobile browsers requires a secure HTTPS context.
- OpenStreetMap data is subject to its Open Database License.

**In India, always contact 112 for actual emergencies.**

---

## 📚 Documentation

Detailed technical documentation is available in the `docs/` directory:

- Project Report
- System Architecture
- Database Design
- API Documentation
- Algorithm Explanation
- Testing Report
- Performance Results
- Demonstration Script
- Project Limitations
- Research and Literature Review

---

## 👨‍💻 Academic Project

**ResponLink – Unified Emergency Service Coordination and Smart Routing Platform**

Developed as an academic project with a focus on:

- Data Structures and Algorithms
- Graph Theory
- Shortest Path Optimization
- Database Management
- Full-Stack Web Development
- Real-Time Systems

---

## 👨‍💻 Author

Swamiraj Deshpande

Student | Computer Science and Engineering (AI & ML) at VIT Pune

---

⭐ If you find this project interesting, consider starring the repository.

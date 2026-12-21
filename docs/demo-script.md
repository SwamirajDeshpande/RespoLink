# ResponLink demo script (laptop + phone)

A 10–12 minute live walkthrough. It shows two roles working against one backend at the same time over Wi-Fi: an ambulance provider on the laptop and a person needing help on the phone. Optional segments for the admin console, rejection and timeout, and traffic re-routing follow.

> Say this at the start: *"Everything you'll see uses fictional demo organisations and **simulated** traffic. This is an academic prototype. In a real emergency you call 112, and the app shows that number on every screen."*

---

## 0. Preparation (before the audience arrives)

| Step | Command / action |
|---|---|
| Reset demo data | `cd backend && npm run db:seed` |
| Start API | `cd backend && npm run dev` (it prints the LAN URLs) |
| Start frontend | `cd frontend && npm run dev:https` (HTTPS, so the phone may use GPS). Use `npm run dev` if you will place the location by hand. |
| Find the LAN IP | `ipconfig`, then the Wi-Fi adapter's IPv4 address, for example `192.168.31.162` |
| Phone | Join the same Wi-Fi. Open `https://<LAN-IP>:5173` and accept the self-signed certificate warning once. |
| Laptop tab 1 | `https://localhost:5173/login`, then **rapid@responlink.demo** / `Provider@1234` (Demo Rapid Response Ambulance, the operator nearest to VIT). Leave it on the **Live** tab. For the LifeLine dispatcher/driver flow, use `dispatch@` instead and place the incident further north. |
| Laptop tab 2 (optional) | `admin@responlink.demo` / `Admin@1234`, Admin console. Each tab keeps its own session. |
| Sound | Click anywhere once in the provider tab so the browser lets it play the new-request alert. |

Check: the connection dot in the header is green on both devices.

> The road map covers about 12 × 11 km centred on the VIT Bibwewadi campus. **On campus**, the phone's GPS (over HTTPS) lands inside the map, so you can use the real location. Elsewhere, use **tap the map** or search a Pune address. The UI explains the shaded boundary.

---

## 1. Landing page and the problem (phone), about 1 minute

1. Show the landing page: emergency numbers at the top, the service categories, and "How it works".
2. Explain the gap: people don't know which provider is *actually* closest **by road and time**, or whether it is available. Providers don't see requests in real time.

## 2. Request help (phone, user), about 3 minutes

1. Sign in as **user@responlink.demo** / `User@1234`, or continue as a guest.
2. **1 · What do you need?** Choose **Medical emergency**. Under requirements, tick **Advanced life support**.
3. **2 · Where?** Tap a point near the centre of the shaded map (or use GPS or address search). Drag the pin to adjust.
4. **4 · Best options** appears within a fraction of a second. Point out:
   - The **recommended** ambulance and its **road ETA and distance**, computed by our Dijkstra on 20,710 OSM intersections.
   - The **reason** text. At VIT (measured on the seeded demo data), the critical-care ambulance **RR-303** of *Demo Rapid Response* is recommended (≈2.7 min, 0.7 km), ahead of RR-301 (≈5.7 min) and AMB-104 (≈6.7 min). If the reason says the straight-line-nearest unit was not chosen, point out that the road layout and one-way streets made it slower.
   - **Excluded** providers and why: missing ALS capability, unavailable, outside the service area.
   - The route lines on the map, and the **Call** buttons (`tel:` links).
5. Tap **Send request to best available**, confirm, and you land on the live tracking page with an **offer countdown**.

## 3. Provider receives and accepts (laptop), about 2 minutes

1. The laptop plays a tone and shows a toast. The **incoming request card** has the description, required capabilities, the proposed unit, the ETA, the route to the incident and a countdown.
2. Privacy point: only the organisation currently being offered the request sees its location. Other providers never do.
3. Click **Accept**. On the phone, the status changes to **Accepted** immediately, and the responding unit and suggested **destination hospital** appear, with the reason it was chosen.

## 4. Live tracking (both), about 3 minutes

Choose **A** (repeatable) or **B** (real GPS).

**A. Simulated driving.** In the assignment panel on the laptop, choose a speed (4× is good; use 8× or 15× for a short slot) and click **Simulate driving**.
- On the phone, the ambulance marker moves along the road route, the **ETA and remaining distance count down**, and the status switches to **On the way** automatically.
- When the vehicle reaches the incident (within 40 m), the status becomes **Arrived**.

**B. Real GPS.** Open the provider console on a second phone (over HTTPS) as **dispatch@responlink.demo**. A dispatcher may operate any of the organisation's vehicles; a driver account such as `driver@…` may operate only their own vehicle (AMB-101). Then tap **Share this device's GPS location** on the assignment. The vehicle follows the phone, which overrides any running simulation. If it moves more than 60 m off the planned route, Dijkstra re-routes it. This only works physically inside the mapped area.

Then on the laptop: **Start transport to hospital**. The phone shows the second leg to the destination hospital. Finish with **Complete — handed over**.

## 5. Traffic changes the answer (laptop admin tab), about 2 minutes (optional)

1. Admin console → **Traffic simulation**. The congestion overlay shows the current **simulated** snapshot.
2. Pick **Peak hour**, add an **incident hotspot** on a main road near the active route (set it to *Blocked* or *Severe*), and click **Apply**.
3. Any active vehicle is immediately re-routed: the route line on the phone changes and the ETA jumps. New searches may now rank a different ambulance first.
4. Emphasise: the snapshot id is stored with every route calculation, and the UI labels the traffic as simulated. External traffic (Mapbox) can be configured **only for ETA comparison**. The routing is always our own Dijkstra.

## 6. Reliability features (optional, about 2 minutes)

- **Decline → next provider:** make a new request. On the laptop click **Decline**. The offer moves to the next-ranked provider (AMB-101, or another organisation's unit), and the phone shows the new pending provider.
- **Timeout:** ignore an offer for 60 s (or set `OFFER_TIMEOUT_SECONDS=20` before the demo). It expires and moves on automatically.
- **No double acceptance:** two dispatchers accepting at once still produce exactly one assignment. Atomic transactions and unique indexes enforce this.
- **Verification:** sign in as `bloodbank@responlink.demo`. The organisation shows *Pending verification* and is not visible to users. In the admin **Verification** tab, **Verify** it. The provider's banner updates live.

## 7. Wrap-up talking points

- Graph theory in practice: a directed weighted graph, Dijkstra with a binary heap in O((V+E) log V), and strongly connected components to guarantee reachability.
- Measured performance ([performance-results.md](performance-results.md)): point-to-point Dijkstra on this graph takes a few milliseconds; the socket path from request to provider takes tens of milliseconds on a laptop.
- Honest limits ([project-limitations.md](project-limitations.md)): fictional providers, simulated traffic, a single city box, self-declared availability, and no integration with 112/ERSS.

---

## Fallbacks during the demo

| Problem | Do this |
|---|---|
| Phone can't open the site | Check you're on the same Wi-Fi and using the IPv4 of the Wi-Fi adapter. Allow Node in the firewall. As a last resort, use a second laptop browser window at a phone size. |
| GPS denied or not HTTPS | Tap the map. The whole flow works without GPS. |
| Request goes to "No provider available" | In the provider console, set organisation availability to **Available**, and set units to available (Fleet tab → *Set available* / *Return to base*). Or reset with `npm run db:seed`. |
| Vehicle not at base after an earlier run | Fleet tab → **Return to base**. |
| Everything is in a strange state | Stop the backend, run `npm run db:seed`, start it again, and log in again. |

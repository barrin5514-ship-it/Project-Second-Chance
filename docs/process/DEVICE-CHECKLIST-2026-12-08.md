# Your device test checklist (computer and phone)

**Later on 2026-12-08:** you use Android. Follow `ANDROID-TEST-STEPS-2026-12-08.md`; the iPhone path below is not needed.

Written 2026-12-08. Use only the app's three sample documents. **Never open or type real papers, names or case numbers.**
The app must be updated to the latest verified work first; the morning report says which commit it is running.

## 1. How to open it

**Computer:** go to `http://127.0.0.1:5173`. Nothing to set up.

**Phone:** the app only answers this computer, so the phone needs one of the paths below.

| Your phone | How | What it changes |
| --- | --- | --- |
| Android (recommended) | USB cable and Chrome port forwarding (steps below) | Nothing in the app or your network |
| iPhone | Tailscale, a private link between your own devices | Needs your approval first (see below) |

Plain Wi-Fi is **not** recommended. Your network is set to "Public" on this computer, a firewall opening would be
needed, phones block the microphone on an unencrypted address, and others on the network could reach the app and use
your Myra minutes.

### Android over USB

1. On the phone, turn on Developer options (Settings, About phone, tap "Build number" seven times), then turn on
   **USB debugging**.
2. Plug the phone into the computer and accept the prompt on the phone.
3. On the computer, open Chrome at `chrome://inspect/#devices` and choose **Port forwarding**.
4. Add port `5173` going to `127.0.0.1:5173`, tick **Enable port forwarding**, and leave that tab open.
5. On the phone, open Chrome at `http://localhost:5173`.
6. When finished, untick port forwarding and turn USB debugging off again.

These steps have not been tried with your phone.

### iPhone

This needs Tailscale on the phone (same account as the computer), a Tailscale setting that you switch on, and a small
change that lets the app accept that one private address. The change is off unless switched on, but it widens a
security control, so it is not made without your approval. Switching on Tailscale's HTTPS also records the computer's
Tailscale name in a public certificate log. It has not been built or tried.

## 2. What to check

Mark each one on **computer (C)** and **phone (P)**.

| # | Do this | You should see | C | P |
| - | --- | --- | - | - |
| 1 | Open the first page, then create a test account with a made-up `@example.test` email | The dashboard | | |
| 2 | Scroll any page to the bottom | "Urgent help" and "Leave quickly" stay at the top | | |
| 3 | Open **Urgent help**. Read the numbers; **do not place a call** | Emergency, abuse, crisis and child-protection lines | | |
| 4 | Press **Leave quickly**, then sign in again | A weather page. The app also tries to sign you out; signing in should be needed again. Browser history is not erased | | |
| 5 | Switch to **Español**, look around, switch back | Pages and Myra's text in Spanish | | |
| 6 | Computer: scroll the dashboard. Phone: open **Menu** | Computer: navy sidebar to the bottom. Phone: menu opens and closes | | |
| 7 | **Document assistance**: open a sample, check the details, finish | A summary of what you confirmed | | |
| 8 | **Action plan**: tick a step, reload | The tick is still there | | |
| 9 | Write the reply draft, approve it, copy it | Copy works only after approval; nothing is sent | | |
| 10 | Ask Myra in writing: "I need help with child support" | Official links, Georgia and Nebraska notes, legal aid | | |
| 11 | Ask in writing: "I was served with court papers" | It says it cannot work out your deadline | | |
| 12 | **Legal support**: open "Help by topic" and one link | Every topic listed; the official page opens | | |
| 13 | **Court records**: pick a state, type a made-up name, search | Marked "Simulated search", with the official lookup | | |
| 14 | Open and minimise Myra on several pages | She never hides a button you need | | |
| 15 | Computer only: use Tab and Enter; zoom to 200% | Focus is visible; nothing is cut off | | – |

## 3. Live Myra (optional)

This uses your included Anam minutes. Check the balance first. The app counts 2 minutes 30 seconds for every call
started, even a short one.

| # | Do this | You should see | C | P |
| - | --- | --- | - | - |
| 16 | Start a live conversation, ask a general question, **Mute microphone**, then end it | A warning about the provider before consent; her face and voice; the microphone light goes off | | |
| 17 | In a call, ask about child support | Cards appear; she does not work out amounts or predict results | | |

Do not test the urgent-concern pause by describing a real event.

## 4. If something is wrong

Note the item number, the device, what you did and what you saw. A screenshot helps; check it shows nothing personal.

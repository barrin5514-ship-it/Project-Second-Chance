# Test the preview on your Android phone

Written 2026-12-08. The phone reaches this computer through a USB cable only. Nothing is published, and no network or
firewall setting changes. These steps have not been tried with your phone.

**Use only made-up information and the app's sample documents. Never real papers, names or case numbers.**

## Connect (about 10 minutes the first time)

1. On the phone: **Settings > About phone**, then tap **Build number** seven times. (Samsung: **About phone >
   Software information**.)
2. On the phone: open **Developer options** in Settings and turn on **USB debugging**.
3. Plug the phone into the computer with a USB cable. Unlock it and tap **Allow** when it asks about USB debugging.
4. On the computer, open **Chrome** and type `chrome://inspect/#devices` in the address bar. Tick **Discover USB
   devices**. Your phone should be listed.
5. Click **Port forwarding**. Enter port `5273` and address `127.0.0.1:5273`. Tick **Enable port forwarding**, then
   **Done**. Leave this tab open.
6. On the phone, open **Chrome** and go to `http://localhost:5273`.

You should see a yellow strip saying **PREVIEW, not accepted**. If you do not see the strip, stop: you are not on the
preview.

**If the phone is not listed:** try another cable (some only charge), and choose **File transfer** in the phone's USB
notice. If it still does not appear, Windows may need the phone maker's USB driver. Tell me before installing anything.

**If the page does not load:** the computer may have slept or restarted, which stops the preview. Ask me to start it.

## What to check

The preview starts empty, so create a test account with a made-up email such as `phone@example.test` and a password
you use nowhere else.

| # | Do this | You should see | OK? |
| - | --- | --- | - |
| 1 | Create the test account | The dashboard | |
| 2 | Scroll to the bottom of any page | **Urgent help** and **Leave quickly** stay at the top | |
| 3 | Open **Urgent help**. Read it; **do not place a call** | Emergency, abuse, crisis and child-protection lines | |
| 4 | Open Myra and type: `We are in danger of losing our home` | Urgent help, then housing and eviction links | |
| 5 | Then type: `I need help with child support` | Official links, Georgia and Nebraska notes, legal aid | |
| 6 | Press **Leave quickly**, then sign in again | A weather page. The app also tries to sign you out; check that you must sign in again. History is not erased | |
| 7 | Switch to **Español**, look around, switch back | Pages and Myra's text in Spanish | |
| 8 | Open **Menu**, then close it | The menu opens and closes | |
| 9 | **Document assistance**: open a sample and finish it | A summary of what you confirmed | |
| 10 | **Action plan**: tick a step, reload | The tick is still there | |
| 11 | Write the reply draft, approve it, copy it | Copy works only after approval; nothing is sent | |
| 12 | **Court records**: pick a state, type a made-up name, search | Marked "Simulated search", with the official lookup | |
| 13 | Open and minimise Myra on several pages | She never hides a button you need | |

If a sample says **"This document could not be read this time"**, note it. This happened twice in about 170 browser
tests and passed when repeated; the cause is not yet known.

Live Myra is switched off in the preview, so this uses none of your Anam minutes.

## When you finish

Untick **Enable port forwarding**, unplug the phone, and turn **USB debugging** off.

If something is wrong, note the number, what you did and what you saw.

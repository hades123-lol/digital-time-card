# Bundy: OJT time card

Pang-OJT na time card na puwedeng i-install na parang app. Frontend lang (HTML, CSS, JavaScript), walang server at walang kailangang i-`npm install`. Lahat ng records at photos ay naka-save sa device mo.

## Paano buksan sa VS Code

1. I-extract ang zip.
2. Sa VS Code: **File > Open Folder**, piliin ang `bundy` folder.
3. I-install ang extension na **Live Server** (ire-recommend ito ng VS Code).
4. Right-click sa `index.html`, tapos **Open with Live Server**. Bubukas sa `http://127.0.0.1:5500`.

Gagana rin kahit i-double click lang ang `index.html`, pero walang install at offline mode sa ganoong paraan. Magkahiwalay din ang saved data ng double-click at ng Live Server, kaya pumili ng isa at doon ka lang.

## Paano i-install na parang app

- **Computer (Chrome o Edge):** buksan gamit ang Live Server, tapos pindutin ang install icon sa address bar, o **Settings > Install** sa loob ng app.
- **Cellphone:** kailangan muna naka-upload online na may `https`. Ang `localhost` ng computer mo ay hindi maaabot ng phone bilang app.
  1. Gamitin ang **`bundy-upload` folder** (nasa labas ng zip, o patakbuhin ang `python3 tools/build.py` kung binago mo ang code). Anim na file lang ito at **walang subfolder**, kaya walang mawawala sa upload.
  2. Pumunta sa [app.netlify.com/drop](https://app.netlify.com/drop) (o GitHub Pages, Vercel, Cloudflare Pages) at i-drag ang buong folder. Sa GitHub, i-upload ang lahat ng file sa mismong root ng repo.
  3. Buksan ang link sa phone.
     - Android (Chrome): menu, tapos **Install app** o **Add to Home screen**.
     - iPhone (Safari): Share button, tapos **Add to Home Screen**.

Pagkatapos mabuksan nang isang beses, gagana na kahit walang internet.

## Mga feature

- **Punch clock:** time in, break out, break in, time out, at overtime. May undo.
- **Progress:** hours rendered, kulang pa, ilang duty days na lang, at estimated na tapos. May target date kung gusto mo.
- **Time card:** itsurang card na may harap (1 to 15) at likod (16 pataas). Pindutin ang araw para i-edit.
- **Add past days:** para sa nawalang time card, isang bagsakan ang pag-encode ng mga nakaraang araw.
- **Status:** absent, holiday, excused, suspended, at dagdag na credited hours.
- **Journal:** accomplishments at photos bawat araw, may search.
- **Reports:** Daily Time Record, Accomplishment Report, at summary. Print o save as PDF, at CSV para sa Excel.
- **Rules:** grace period, early time-in, overtime, max hours bawat araw, at rounding.
- **Holidays:** regular holidays ng Pilipinas, puwede kang magdagdag ng sarili.
- **Reminders:** calendar file (`.ics`) para sa time in at time out.
- **Backup:** download, share, at restore.
- Light, Dark o Automatic na theme (Settings > Appearance, o ang button sa taas na nav), 12 o 24 na oras, at punch sound.
- Loading screen at "Get started" na welcome bago ang fill-up.

## Mahalaga

- **Mag-backup lagi** (Settings > Backup and data). Nasa browser lang ng device ang data, kaya mawawala ito kapag nag-clear ng browser data, nag-uninstall, o nasira ang phone.
- Hindi nagsi-sync ang phone at computer. Para ilipat, mag-download ng backup sa isa at mag-restore sa kabila.
- Ang Eid'l Fitr, Eid'l Adha, at mga special non-working day ay idagdag mo sa **Settings > Holidays** kapag na-announce na.
- Tanungin ang coordinator kung paano nila binibilang ang oras, tapos i-set sa **Settings > How hours are counted**.
- Sa printing, piliin ang **A4** at **Save as PDF** kung PDF ang kailangan.
- Kung walang lumabas na print window sa phone, mag-backup sa phone, i-restore sa computer, at doon mag-print.

## Folder

```
bundy/
  index.html
  manifest.webmanifest   install settings
  sw.js                  offline support
  css/                   styles.css (screen), paper.css (print)
  js/                    core.js (computations), store.js, ui.js, backup.js, app.js
  js/views/              one file per screen
  assets/                fonts and icons
```

Kapag nag-edit ka ng files, i-upload lang ulit. Makukuha ng app ang bago sa susunod na bukas na may internet. Kapag may nadagdag kang bagong file, isama ito sa listahan sa `sw.js` para gumana offline.

Fonts: Geist, Geist Mono, Instrument Serif at Doto, lahat SIL Open Font License (nasa `assets/fonts`).

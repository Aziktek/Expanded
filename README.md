# Expanded 1.1

Modified firmware for the **Roland AIRA Compact P-6**.

[Open the web app](https://aziktek.github.io/Expanded/app/) · [Try the demo](https://aziktek.github.io/Expanded/app/#demo) · [Open the installer](https://aziktek.github.io/Expanded/)

Expanded lets all 48 pads share one sample library. Load a long break once, assign it to two pads, slice it differently on each and sequence the result over 128 steps. Each pad gets its own LFO, overdrive and three-band EQ, and every pattern can keep its own pad settings. GRANULAR gets its own set too.

**Try it first.** On the Expanded website, select **Try the app without a P-6**. Explore the editors with six synthesized sounds in Chrome or Edge. Demo changes disappear when you leave.

**Online.** Open the GitHub Pages site for this repository. The home page contains the installer. Choose **Web app** to connect your P-6, or bookmark the site's `app/` page. Allow MIDI access when prompted.

**Offline.** Download and extract the whole ZIP. Open `index.html` for the installer or `app/index.html` for the editor. Choose **Try without a P-6** to enter demo mode.

> [!WARNING]
> **Unofficial. You install this at your own risk.** A failed or interrupted update can leave your P-6 unusable. Roland did not make this and does not support it.
> This version has been tested on one P-6, but not every function has been checked there (see [Known limits](#known-limits)). **Setting up the pool erases every sample and clears all 48 pads.** Read [Installation](#installation) and [Going back](#going-back-to-rolands-firmware) before starting.

The installer runs in your browser and applies a patch to your own copy of Roland's 1.02 update. The download contains neither firmware image nor any encryption keys. Review the [Roland license and update instructions](https://www.roland.com/us/support/by_product/p-6/updates_drivers/e0aacf20-0561-4f1e-8d88-1e6b8a979ac8/) before proceeding.

## What's new in 1.1

Coming from 1.0? See [Upgrading from 1.0](#upgrading-from-10). Your samples, pads, chops and patterns stay.

**Faster**

| | 1.0 | 1.1 | |
|---|---|---|---|
| Processor load with nothing playing | 58% | 32% | Measured on a P-6 |
| Processor load with 16 voices | 65% | 40% | Measured on a P-6 |
| From hitting a pad to hearing it | 12 ms | 3 ms | Emulated |
| Start-up with samples and patterns loaded | 7.5 s | 3.7 s | Emulated |

The emulated figures come from running the real firmware on a simulated P-6. Most of the gain comes from removing repeated or unused work in the original firmware. It doesn't add voices: that limit is in the sound chip.

**New**

- [Pad settings per pattern](#pad-settings-per-pattern).
- [Longer recordings](#recording) on the P-6: 29 s in mono instead of 5.9 s.
- [Pattern chains](#chain-patterns) of up to 64 patterns.
- [Play only the page you see](#play-one-page).
- [Choose the note](#choose-the-note-of-a-step) a step plays.

**Fixed**

- GRANULAR drive, EQ and LFO are now saved with the pattern. In 1.0 they were lost.
- Restoring a pattern backup (`P6_PATTERN.BIN`) with Expanded installed no longer freezes the P-6.
- A restore that fails now shows `Err` instead of `donE`.
- Saving pads twice in a row from the web app no longer leaves the P-6 busy for up to 25 s.
- The MIDI clock the P-6 sends is steadier while the web app is open.
- `PErr` stays on the display long enough to read it.

## Stock vs. Expanded

| | Stock 1.02 | Expanded |
|---|---|---|
| **Sample memory** | 48 fixed slots, one per pad | One shared pool, about 280 s (44.1 kHz mono) |
| **Number of samples** | 48 | Up to 1024, in up to 128 folders and subfolders |
| **Longest sample** | About 5.9 s (44.1 kHz mono) | About 35 s at 44.1 kHz, 71 s at 22 kHz (loaded over USB) |
| **Same sample on several pads** | Every copy takes its own space | Pads share the audio, no extra memory |
| **Changing a pad's sample** | Delete it, then record or import again | Browse, listen and assign from a menu |
| **Recording** | Only onto an empty pad | Record first, then pick any pad or just keep it in the pool |
| **Loading samples** | Restart in IMPORT mode | Over USB while the P-6 is running |
| **Longest recording on the P-6** | 5.9 s mono, 3 s stereo (44.1 kHz) | 29 s mono, 17.8 s stereo (44.1 kHz), if the pool has room |
| **Chops** | 2 to 64 equal parts | Also [LazyChop](#lazychop) |
| **Settings per chop** | Shared by the whole pad | With LazyChop, each chop has its own pitch, start, end, level, envelopes, filter, pan and sends |
| **Steps per pattern** | 64 | 128 |
| **Pad settings** | The same in every pattern | Each pattern keeps its own |
| **Playing patterns** | One at a time | Also chains of up to 64, or just one page |
| **Note of a step** | Always the same one | The last one you played on the pad's keyboard |
| **Overdrive per pad** | – | Yes |
| **EQ per pad** | – | 3 bands with full kill |
| **Pad modulation** | Envelopes and sequencer motion | Adds an independent LFO for filter cutoff, pan, volume or pitch |
| **GRANULAR** | Granular engine with a pad as its source | Adds overdrive, EQ, an LFO with 34 destinations and a dedicated mixer channel in the app |
| **Pad response** | About 12 ms | About 3 ms (both emulated) |
| **Computer workflow** | Roland SampleTool and USB file transfer | Live pad, chop, GRANULAR and effects editing, library backups, level meters and load monitoring |

For the original controls and specifications see [Roland's P-6 overview](https://www.roland.com/us/products/p-6/) and [sequencer guide](https://articles.roland.com/getting-to-know-aira-compact-p-6-creative-sampler/).

**Stock bugs fixed along the way**

- IMPORT skipped banks when one of them had no `PAD_6` folder.
- A SysEx message longer than 512 bytes froze the P-6.

**What stays the same:** 16 sample voices and 4 GRANULAR voices, the sequencer, the effects and all the usual controls.

## Contents

- [Sample pool](#sample-pool)
- [Recording](#recording)
- [LazyChop](#lazychop)
- [128-step patterns](#128-step-patterns)
- [Working with patterns](#working-with-patterns)
- [Overdrive and EQ per pad](#overdrive-and-eq-per-pad)
- [Pad LFO](#pad-lfo)
- [GRANULAR](#granular)
- [IMPORT and EXPORT](#import-and-export)
- [Installation](#installation)
- [Going back to Roland's firmware](#going-back-to-rolands-firmware)
- [Display messages](#display-messages)
- [Known limits](#known-limits)
- [Companion web app](#companion-web-app)

## Sample pool

**Stock:** a sample lives in its pad. To use it elsewhere you copy it, and to replace it you delete it.
**Expanded:** samples live in folders. Pads just point to them.

Open the menu with **[SHIFT] + [OCT+]**; `PooL` is the first item. **[SHIFT] + [DELETE]** jumps straight to the folders. It opens at the selected pad's sample.

| Control | What it does |
|---|---|
| Turn VALUE | Next folder or sample. The pad plays the one you see |
| ENTER | Opens the folder. On a sample, assigns it to the pad and saves |
| EXIT | Goes up a level. If you didn't press ENTER, the pad gets its sample back |
| [DELETE] | The sample blinks. [DELETE] again removes it from the pool; EXIT cancels |

- Folders end with a dot (`KICK.`). Subfolders come first, then samples.
- **Put the same sample on another pad:** open `PooL`, press the target pad, then ENTER.
- **Clearing a pad doesn't delete its sample.** It stays in the pool.
- A sample used by another pad can't be deleted. The display shows which pad (`A-3`).
- While the sequencer runs you can only browse. Stop it to listen, assign or delete.

**No fragmentation.** All free space is always usable. If a sample fits in total but not in one piece, the P-6 moves others to make room and shows the progress (`t 45`). Don't turn it off meanwhile. If power is lost, it is designed to finish at the next start.

## Recording

**Stock:** you need an empty pad before you can record.
**Expanded:** record first, decide later.

1. Press **[SAMPLING]** to open the screen.
2. Press **[SAMPLING]** to start, and again to stop.
3. `SAvE` blinks. Choose one:
   - **A pad**, even if it's in use. Its old sample stays in the pool.
   - **ENTER** to keep it in the `REC` folder only.
   - **[DELETE] twice** to discard it.

**Length at 44.1 kHz:** up to 29 s in mono and 17.8 s in stereo. If the pool has less room than that, you can record whatever fits. Samples loaded over USB can be a little longer (35 s in mono).

## LazyChop

**Stock:** a chopped sample is split into equal parts, and all of them share the pad's settings.
**Expanded:** with LazyChop you cut while the sample plays, up to 64 chops per pad, each with its own settings. The display calls it `LAzY`. Equal chops are still there as `norM`.

**Make the cuts**

1. Select a pad and press **[SHIFT] + [G]** (VOICE). Go to `ChoP`, press ENTER, turn to `LAzY` and exit.
2. Turn on **[KYBD]** and press the first key. The sample plays from the start. That's chop 1.
3. While it plays, press unlit keys. Each one makes a cut there without stopping the sound.
4. Save with **WRITE**.

**Play and edit them**

- **Play:** lit keys have a chop. There are 13 per page; [OCT−] and [OCT+] change page. The pad itself plays chop 1.
- **Edit one:** PITCH, START, END, LEVEL, envelopes, filter, pan and sends change only the last chop you played.
- **START fully left** returns to the original cut. **END fully right** reaches the next chop.
- **Fine-tune:** for 4 seconds after you move START or END, VALUE moves that point in 1 ms steps, or 10 ms with [SHIFT]. It can also go past the cut, in case you pressed too late.
- **Delete one:** hold its key and press [DELETE] twice. Deleting chop 1 deletes them all.
- **Start from equal chops:** in an empty `LAzY`, ENTER shows `CoPy`. ENTER again copies the `norM` cuts.

Chops belong to the pad, so two pads can cut the same sample differently. Poly, Mute Group, LFO, overdrive and EQ apply to the whole pad. No cuts are made while you record a pattern.

## 128-step patterns

**Stock:** 64 steps. **Expanded:** 128, in 8 pages. Your existing patterns are converted at the first start.

- **Length:** [SHIFT] + [D] (LAST), then turn up to 128.
- **Double a 64-step pattern:** [KYBD] + [OCT+], choose `dUPL` and press ENTER.
- **Change page:** [SHIFT] + [E] or [F]. Past 64 steps the display shows, for example, `P5.8` (page 5 of 8).
- Steps from 100 on appear as `S.128`.

Copy, paste, step insert and motion work along the whole length.

## Working with patterns

### Pad settings per pattern

**Stock:** the 48 pads sound the same in every pattern.
**Expanded:** what you change in a pattern stays in that pattern. There's nothing to turn on.

- They are saved with the pattern. **WRITE → PAd**, or Save in the web app, also saves them, but only in the current pattern.
- Patterns you already had start with the settings the pads had when you installed 1.1.
- An empty pattern starts with whatever the pads have at that moment.
- Copying a pattern copies its settings.
- Each pad's sample is the same in every pattern. If you change it, the other patterns keep their settings except start, end and loop, which go back to the whole sample.
- **LazyChop cuts and their settings belong to the pad, not the pattern.** On those pads only overdrive, EQ and LFO change with the pattern.
- Notes already playing when you change pattern finish with the settings they had.

### Chain patterns

1. Press **[PATTERN]**, then **[●]**. The display shows `CHn` and the button stays lit.
2. Press the patterns in order. You can repeat them and change bank as usual (**[PATTERN]** + step 1 to 4). The display shows the place in the chain and the pattern's button, for example ` 3.05`.
3. **[DELETE]** removes the last one.
4. Press **[▶]** to play the chain from the start. It repeats until you stop it.

A chain holds up to 64 patterns. Choosing a pattern the usual way ends it. It isn't saved when you turn the P-6 off.

### Play one page

Go to the page you want, hold **[KYBD]** and press **[▶]**. The display shows `PG 2`, and only those 16 steps repeat. Change page and the new one comes in when the current one ends. While it plays, **[KYBD] + [▶]** switches between the page and the whole pattern (`ALL`). **[▶]** alone always plays the whole pattern.

### Choose the note of a step

Turn on **[KYBD]**, play a note, turn **[KYBD]** off and press a step. The step gets that note. Each pad remembers its own, and so does GRANULAR. On a chopped pad it's the last chop you played. After power-on they all start at C4, as on stock. Hitting the pad itself doesn't change the note.

## Overdrive and EQ per pad

**Stock:** neither exists per pad. **Expanded:** both are new items on the pad's MIXER screen, **[SHIFT] + [A]**.

| Item | Range | What it does |
|---|---|---|
| `Ov.dr` | 0 to 255 | Saturation with compensated volume. The pad's level acts after it, so turning the pad down really turns it down |
| `Eq` → `LOWS`, `MIdS`, `HIGH` | −127 to 127 | DJ-mixer EQ: up to +6 dB, and full kill at the bottom. All three at minimum is silence |

ENTER opens `Eq` and EXIT goes back. The crossovers are at 250 Hz and 3 kHz. With everything at 0, the pad bypasses both.

## Pad LFO

Select a pad, press **[SHIFT] + [A]**, turn VALUE to `LFO` and press ENTER. In the app, open **Pad → LFO**. Set a destination and raise Depth to hear the modulation. Save pad edits with WRITE on the device or Save in the app.

| Display | How to use it |
|---|---|
| `WAvE` | Choose sine for smooth motion, triangle for a steady sweep, saw for a ramp, square for two alternating values or random for a new value each cycle. |
| `SYnc` | Turn on to follow the pattern tempo. Turn off for a free-running rate. |
| `rAtE` | Choose 0.05–10 Hz or a whole, half, quarter, dotted quarter, eighth, dotted eighth, triplet eighth or sixteenth note. |
| `ASGn` | Select OFF, cutoff (`CUt`), pan (`PAn`), volume (`VoL`) or pitch (`Ptch`). Enable the filter for cutoff. Use fixed pan for panning. |
| `dEPt` | Set the amount from 0 to 127. Volume modulation only attenuates. Pitch stays within the fine-tuning range of ±100 cents. |
| `rtrG` | Turn on to restart the cycle on a pad hit, MIDI note or sequencer trigger. With retrigger off the cycle continues. All notes and chops on the same pad share the phase. |

**Try vibrato.** Set Fine and Random pitch to zero. Choose Pitch, sine, Sync off, about 5 Hz and Depth 10. In the app, drag the graph point horizontally for speed and vertically for depth.

## GRANULAR

1. Assign a sample to a pad and save it. In **Granular → Change sample**, choose that pad. Changing the source pad's audio also changes what GRANULAR plays.
2. Select GRANULAR on the P-6 and open **[SHIFT] + [A]**. After the usual mixer controls you'll find `Ov.dr`, `Eq` and `LFO`. The app groups these under **EQ and drive** and **LFO**.
3. Use the same LFO controls as on a pad. For a moving texture, choose Position, a slow triangle wave and a small Depth. Try Size or Density next. The 34 destinations include grain, pitch, filter, amp, pan, Lo-Fi and send controls. Enable the relevant section to hear its modulation.
4. **Save on the P-6 with WRITE → Ptn.** The source selection, EQ, drive and LFO belong to the pattern. Saving the sample library alone won't keep these edits. An empty pattern uses its own GRANULAR settings, as on stock.

Drive and EQ process the combined grains. Delay and reverb receive the signal before this processing, so you can still hear the returns with all three EQ bands at minimum. Turn both sends down to check the dry channel in Mixer.

## IMPORT and EXPORT

Roland's own USB modes still work and understand the pool. Imported samples go to the `IMP` folder and never overwrite others. IMPORT still cuts each pad to the stock length, and EXPORT is still limited by the P-6's 10 MB drive.

## Installation

You need a computer, a USB **data** cable, and Chrome or Edge for the last step.

### Upgrading from 1.0

1. **Save any pattern or pad you've changed** (**WRITE** on the P-6). Unsaved changes are lost when you turn it off to update.
2. Make a backup with the web app, and copy your patterns with the P-6's own backup.
3. [Build the file](#2-build-the-file) from Roland's original update, not from the 1.0 file.
4. [Install it](#3-install-it) on top of 1.0.

Your saved samples, pads, chops and patterns stay as they were. **Don't set up the pool again: it would erase them.** If you go back to 1.0 later, the pad settings of each pattern are lost; the patterns themselves stay.

### Installing for the first time

> [!IMPORTANT]
> **Setting up the pool deletes all samples on the P-6 and clears the 48 pads.** Make the full backup first.

### 1. Make the full backup

Do this **with Roland's firmware**, before installing anything. It's what lets you go back with your samples. It has three parts; repeat these steps with pads 1, 2 and 3:

1. With the P-6 off and connected over USB, hold **[▶] + [●] + the pad** and turn it on.
2. Wait until a drive named P-6 appears. It can take a few minutes.
3. Copy all files from `BACKUP_BIN` to a separate folder for that part on your computer. Keep the filenames and extensions unchanged.
4. Eject the drive and turn off the P-6.

Check for 11 nonempty files across the three folders before continuing. You need `P6_PATTERN.BIN`, `P6_PHRASE.BIN`, `P6_PAD.BIN` and `P6_BANK_A.BIN` through `P6_BANK_H.BIN`. Stop if any are missing.

> [!CAUTION]
> If the folder is called `RESTORE_BIN`, the pad wasn't detected. Copy nothing into it: eject the drive, turn off and try again.

### 2. Build the file

1. Download the [P-6 1.02 update](https://www.roland.com/us/support/by_product/p-6/updates_drivers/e0aacf20-0561-4f1e-8d88-1e6b8a979ac8/) from Roland. Keep the original in a separate folder for recovery.
2. Open the Expanded website in Chrome, Edge or Firefox. If you downloaded Expanded, extract the ZIP and open the top-level `index.html` instead.
3. Choose the file you downloaded, either the ZIP or the `P6_UPD.BIN` inside it.
4. Press **Save P6_UPD.BIN**.

The installer checks the SHA-256 of both files locally. A mismatch blocks the download. For an independent check, compare the BIN files (not the ZIP archives) with these values.

| File | SHA-256 |
|---|---|
| Roland 1.02 | `061d4152ed527d1026592c8b2704c30bdc2a270fa992356e54b6b289b93a33d7` |
| Expanded 1.1 | `1348d60598b7d1c5212ece1372febe45e511c324c4b941fefcc1af3478140b9d` |

### 3. Install it

1. Turn off the P-6 and connect it over USB.
2. Hold **[SHIFT]** and turn it on. A drive named P-6 appears.
3. Copy only the newly generated file to it, named exactly `P6_UPD.BIN`. Check for a suffix such as `(1)` added by your browser.
4. Eject the drive, press **[SHIFT]** and wait for `OK`. **Don't turn it off or unplug it before that.**
5. Turn it off, then hold **[PATTERN]** while turning it on. Expanded 1.1 should display `E1.10`. If it still reads `1.02`, stop and check which file you copied.
6. Turn it off and on normally. Coming from Roland's firmware, the first start takes a few seconds longer while your patterns are converted. Don't turn it off.

### 4. Set up the pool

1. With the P-6 on, choose **Web app** on the installer page in Chrome or Edge.
2. Press **Connect over USB** and allow MIDI access.
3. Press **Set up the pool** and confirm. This is the step that deletes the samples. Patterns stay, but make no sound until you put samples on the pads.

## Going back to Roland's firmware

1. Install the original `P6_UPD.BIN` as in [Install it](#3-install-it).
2. Hold **[▶] + [●]** while turning on the P-6, without any pad. The `RESTORE_BIN` folder appears.
3. Copy the files from part 1 of your backup into it, eject the drive, press **[KYBD]** and wait for `donE`. Turn it off.
4. Do the same with parts 2 and 3. Only one part fits at a time.

> [!CAUTION]
> Don't skip the restore. Roland's firmware doesn't understand the pool: pads would play the wrong audio, and recording could overwrite other samples. Anything you made with Expanded is not kept.

## Display messages

| Message | Meaning |
|---|---|
| `CHn` | You are writing a pattern chain |
| `PG 2`, `ALL` | Only that page plays, or the whole pattern |
| `USb` | The web app is reading or saving. The P-6 is silent and ignores its keys until it's done |
| `t 45` | Joining free space, with the percentage. Don't turn it off |
| `StoP` | Stop the sequencer first |
| `FULL` | The pool is full. Delete a sample |
| `PooL` | Leave the `PooL` menu before recording |
| `nonE` | The pool hasn't been set up yet |
| `Err` | Memory error. Turn the P-6 off and on |
| `CErr` | No room left to save more chops |
| `PErr` | **Patterns can't be saved.** The memory area this needs isn't free on your P-6. Go back to Roland's firmware |

## Known limits

- **Version 1.1 has been tested on one P-6**, over USB: samples, chops, overdrive, EQ, LFO, GRANULAR playback, the web app, pad settings per pattern, pattern changes and a full 29 s mono recording. It also passed 540 automated tests in the emulator. Start at low volume.
- **Not checked on a P-6 yet, only in the emulator:** stereo recording with this version, chains, playing one page, choosing the note of a step, the backup drives with Expanded installed, power loss, and pool IMPORT and EXPORT.
- The first step after a pattern change can be 6 to 10 ms late.
- **Recovering a P-6 that won't start is untested.** If it happens, try holding [SHIFT] while turning it on and install Roland's original file.
- With a lot of overdrive, pan has less effect than it should.
- Moving the EQ away from 0 while a note plays can click.
- The headroom of the sound chip with the heaviest MFX is calculated, not measured. If you hear dropouts, try another MFX.
- Exporting 64 patterns as text, all filled up to step 128, doesn't fit on the P-6's drive.
- LazyChop and the pool only exist in this firmware. They don't carry over to Roland's.

## Companion web app

You set up the pool and load samples with the web app in `app/`. It runs in Chrome or Edge, needs no installation, and talks to the P-6 over USB while it's on. Nothing you load leaves your computer.

- **Samples:** drop in files or folders, trim them, organize them and assign them to pads.
- **Pads, chops and GRANULAR:** edit settings on graphs and hear them at once.
- **Mixer:** level, pan and sends for all 48 pads, plus delay and reverb.
- **Meters:** levels measured by the P-6 itself, and how hard it is working.
- **Backup:** samples, folders, pads and chops in a ZIP. The pads go with the settings of the current pattern. It does **not** include patterns; use the P-6's own backup for those.

![The Pad screen of the web app](docs/pad.png)

### First session

1. **Connect.** Close other MIDI apps using the P-6, choose **Connect over USB** and grant MIDI access. If the browser blocks it, check the site's MIDI permissions and use a data cable. Use the app supplied with this release.
2. **Load.** In Samples, drop a folder onto the list. Select a sound, press Space to preview and drag the waveform ends to trim it. Choose the sample rate and mono or stereo to fit the free space. Drag a sound onto a pad in the top strip. Use Ctrl+Z and Ctrl+Y to undo or redo before saving.
3. **Edit.** Open Pad and choose Off, Equal or LazyChop. Select an individual chop or all chops. A hollow dot marks a setting that differs between chops. Drag an envelope point or a number, hold Shift for fine changes, click a number to type or double-click to reset. Use the wheel to zoom the waveform.
4. **Mix.** Drag the area outlined in the pad strip to scroll, or drag its edges to zoom. Adjust faders, pan and sends. Click Delay or Reverb to edit the effect. Compare Master with the output after the hardware volume knob. Use Loudness to balance pads and Peak to check for clipping. Click a meter reading to reset it.
5. **Monitor.** Open the load indicator to inspect processor use, sample reads, active voices and voice cuts over the last minute. If notes cut out, reduce overlapping samples or grains. Reset clears the meter history.
6. **Save and back up.** Stop playback and save pending edits. Open the connection menu and choose **Make a backup**. To restore, choose **Restore a backup…**, select your ZIP and review the changes before saving. Keep the three original backup folders separate.

### What gets saved

- Sample and pad changes wait until you press **Save**. Pad settings are heard live, but are lost at power-off unless you save them. They are saved in the current pattern, except LazyChop, which belongs to the pad. The sequencer must be stopped to save.
- GRANULAR settings belong to the pattern. Save them on the P-6 with **WRITE → Ptn**.
- Motion recorded in a pattern overrides what you change from the app while it plays.
- The connection menu also offers **Fetch all audio** for local previews and **Measure the speed** to diagnose slow transfers. Wait for transfers to finish before unplugging the P-6.
- The app loads the Instrument Sans font from Google Fonts. Offline, it uses the system font.

## Reporting problems

If the P-6 freezes or makes unexpected loud noise, turn it off and report it. Include the displayed version, browser, operating system, exact steps, expected result and what happened. Keep firmware images, personal backups and unrelated audio out of reports.

## What's in the download

| File | What it is |
|---|---|
| `index.html`, `installer.js` | The page that builds the firmware |
| `patch.js` | The differences from the official file. Useless without it |
| `app/` | The web app, plain JavaScript with no dependencies |

---

Roland, AIRA and P-6 are trademarks of Roland Corporation. This project is independent of Roland.

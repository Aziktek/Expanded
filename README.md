# Expanded 1.0 · Test release

Modified firmware for the **Roland AIRA Compact P-6**.

[Open the web app](https://aziktek.github.io/Expanded/app/) · [Try the demo](https://aziktek.github.io/Expanded/app/#demo) · [Open the installer](https://aziktek.github.io/Expanded/)

Expanded lets all 48 pads share one sample library. Load a long break once, assign it to two pads, slice it differently on each and sequence the result over 128 steps. Each pad gets its own LFO, overdrive and three-band EQ. GRANULAR gets its own set too.

**Try it first.** On the Expanded website, select **Try the app without a P-6**. Explore the editors with six synthesized sounds in Chrome or Edge. Demo changes disappear when you leave.

**Online.** Open the GitHub Pages site for this repository. The home page contains the installer. Choose **Web app** to connect your P-6, or bookmark the site's `app/` page. Allow MIDI access when prompted.

**Offline.** Download and extract the whole ZIP. Open `index.html` for the installer or `app/index.html` for the editor. Choose **Try without a P-6** to enter demo mode.

> [!WARNING]
> **Unofficial. You install this at your own risk.** A failed or interrupted update can leave your P-6 unusable. Roland did not make this and does not support it.
> This build needs hardware testing. **Setting up the pool erases every sample and clears all 48 pads.** Read [Installation](#installation) and [Going back](#going-back-to-rolands-firmware) before starting.

The installer runs in your browser and applies a patch to your own copy of Roland's 1.02 update. The download contains neither firmware image nor any encryption keys. Review the [Roland license and update instructions](https://www.roland.com/us/support/by_product/p-6/updates_drivers/e0aacf20-0561-4f1e-8d88-1e6b8a979ac8/) before proceeding.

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
| **Chops** | 2 to 64 equal parts | Also [LazyChop](#lazychop) |
| **Settings per chop** | Shared by the whole pad | With LazyChop, each chop has its own pitch, start, end, level, envelopes, filter, pan and sends |
| **Steps per pattern** | 64 | 128 |
| **Overdrive per pad** | – | Yes |
| **EQ per pad** | – | 3 bands with full kill |
| **Pad modulation** | Envelopes and sequencer motion | Adds an independent LFO for filter cutoff, pan, volume or pitch |
| **GRANULAR** | Granular engine with a pad as its source | Adds overdrive, EQ, an LFO with 34 destinations and a dedicated mixer channel in the app |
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

The longest recording you can make on the P-6 is the same as on stock. Longer samples are loaded over USB.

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
4. **Save on the P-6 with WRITE → Ptn.** The source selection, EQ, drive and LFO belong to the pattern. Saving the sample library alone won't keep these edits.

Drive and EQ process the combined grains. Delay and reverb receive the signal before this processing, so you can still hear the returns with all three EQ bands at minimum. Turn both sends down to check the dry channel in Mixer.

## IMPORT and EXPORT

Roland's own USB modes still work and understand the pool. Imported samples go to the `IMP` folder and never overwrite others. IMPORT still cuts each pad to the stock length, and EXPORT is still limited by the P-6's 10 MB drive.

## Installation

You need a computer, a USB **data** cable, and Chrome or Edge for the last step.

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
| Expanded 1.0 | `95fbce8616f376a96c20a7c42ddab2a0c92783d5b4a823cf4971e97fdd6e9515` |

### 3. Install it

1. Turn off the P-6 and connect it over USB.
2. Hold **[SHIFT]** and turn it on. A drive named P-6 appears.
3. Copy only the newly generated file to it, named exactly `P6_UPD.BIN`. Check for a suffix such as `(1)` added by your browser.
4. Eject the drive, press **[SHIFT]** and wait for `OK`. **Don't turn it off or unplug it before that.**
5. Turn it off, then hold **[PATTERN]** while turning it on. Expanded 1.0 should display `E1.00`. If it still reads `1.02`, stop and check which file you copied.
6. Turn it off and on normally. The first start takes a few seconds longer while your patterns are converted. Don't turn it off.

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

- **This release has yet to be verified on a physical P-6.** Earlier builds were tested on one unit. The latest GRANULAR routing change needs a listening test. Start at low volume. Power loss and pool IMPORT and EXPORT have only been tested in simulation.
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
- **Backup:** samples, folders, pads and chops in a ZIP. It does **not** include patterns; use the P-6's own backup for those.

![The Pad screen of the web app](docs/pad.png)

### First session

1. **Connect.** Close other MIDI apps using the P-6, choose **Connect over USB** and grant MIDI access. If the browser blocks it, check the site's MIDI permissions and use a data cable. Use the app supplied with this release.
2. **Load.** In Samples, drop a folder onto the list. Select a sound, press Space to preview and drag the waveform ends to trim it. Choose the sample rate and mono or stereo to fit the free space. Drag a sound onto a pad in the top strip. Use Ctrl+Z and Ctrl+Y to undo or redo before saving.
3. **Edit.** Open Pad and choose Off, Equal or LazyChop. Select an individual chop or all chops. A hollow dot marks a setting that differs between chops. Drag an envelope point or a number, hold Shift for fine changes, click a number to type or double-click to reset. Use the wheel to zoom the waveform.
4. **Mix.** Drag the area outlined in the pad strip to scroll, or drag its edges to zoom. Adjust faders, pan and sends. Click Delay or Reverb to edit the effect. Compare Master with the output after the hardware volume knob. Use Loudness to balance pads and Peak to check for clipping. Click a meter reading to reset it.
5. **Monitor.** Open the load indicator to inspect processor use, sample reads, active voices and voice cuts over the last minute. If notes cut out, reduce overlapping samples or grains. Reset clears the meter history.
6. **Save and back up.** Stop playback and save pending edits. Open the connection menu and choose **Make a backup**. To restore, choose **Restore a backup…**, select your ZIP and review the changes before saving. Keep the three original backup folders separate.

### What gets saved

- Sample and pad changes wait until you press **Save**. Pad settings are heard live, but are lost at power-off unless you save them. The sequencer must be stopped to save.
- GRANULAR settings belong to the pattern. Save them on the P-6 with **WRITE → Ptn**.
- Motion recorded in a pattern overrides what you change from the app while it plays.
- The connection menu also offers **Fetch all audio** for local previews and **Measure the speed** to diagnose slow transfers. Wait for transfers to finish before unplugging the P-6.
- The app loads the Instrument Sans font from Google Fonts. Offline, it uses the system font.

## Testing and reporting issues

Start with a short sample on two pads. Save, restart and check that each pad kept its own chops and modulation. For GRANULAR, turn down the sends, set all three EQ bands to minimum and listen for any remaining dry signal. Restore the EQ afterwards. Stop testing if the unit freezes or produces unexpected loud audio.

When reporting a problem, include the displayed version, browser, operating system, exact steps, expected result and what happened. Keep firmware images, personal backups and unrelated audio out of reports.

## What's in the download

| File | What it is |
|---|---|
| `index.html`, `installer.js` | The page that builds the firmware |
| `patch.js` | The differences from the official file. Useless without it |
| `app/` | The web app, plain JavaScript with no dependencies |

---

Roland, AIRA and P-6 are trademarks of Roland Corporation. This project is independent of Roland.

# Your data and backups

## Where Catervas keeps things

Everything Catervas stores lives in one folder, `.catervas` in your home folder. That includes your agents and their settings, their conversations, their project folders, and your keys and sign-ins in an encrypted vault. You never need to open this folder, and Catervas never asks you for a file path.

To keep this folder somewhere else, such as on another disk, stop Catervas, move the folder there, and put a link named `.catervas` in your home folder that leads to it (`ln -s /path/to/the/folder ~/.catervas`). Catervas follows the link and goes on recording everything under the folder's real place.

The key that unlocks the vault is kept apart from it, in your computer's own password store where there is one: the Keychain on a Mac, or the keyring of your desktop on Linux. Where there is none, for example on a server reached over ssh or in Windows Subsystem for Linux, the key stays in a file in Catervas's folder that only you can read. If your keyring is locked when Catervas starts, your computer may ask for your password first.

Once the key is in your keyring, start Catervas from your desktop session. Started over ssh or as a background service, Catervas may not be able to reach the keyring, and then it stops and says so instead of starting without your keys. Unlock the keyring, or start Catervas from the desktop, and it opens as before.

To keep it somewhere else, set the `CATERVAS_HOME` environment variable before starting Catervas.

## Making a backup

In the dashboard, open **Settings** at the foot of the sidebar, choose **Backups** and press **Make a backup now**. The same section lists every backup with its date and size. From a terminal, this does the same:

```bash
catervas backup
```

A backup holds your agents, conversations, keys, sign-ins, the shelf of connectors and skills, and each agent's own folder. It can be made while agents are working.

Project folders are not included, because they can be large and the code in them belongs in its repository. Push your agents' work before relying on a backup.

::: warning A backup is as sensitive as Catervas itself
A backup contains the key that opens your saved keys and sign-ins, even when that key is otherwise kept in your computer's password store, so that the backup can be restored on its own. It is kept inside Catervas's own folder. Treat any copy of it the way you would treat a password.
:::

## Listing and restoring

```bash
catervas backups
```

```bash
catervas stop
catervas restore <name>
```

Stop Catervas and its agents before restoring. The **Copy command** button beside each backup in Settings copies its `catervas restore` command for you.

## Exporting a workspace to your own storage

A backup stays on your computer, because it holds the key that opens every password and sign-in Catervas keeps. To keep your own copy of a workspace somewhere else, set up an **export** instead. An export holds the workspace's content and no passwords, keys or sign-ins.

An Owner sets it up on the workspace's settings tab, under **Export**. It needs storage that works like Amazon S3: Amazon S3 itself, Cloudflare R2, Backblaze or Wasabi. Give the storage's address, its region, the bucket, a folder in the bucket and an access key, then choose every day or every week, the time and how many exports to keep (30 unless you change it). **Export now** makes one straight away.

Each export is a folder named after the moment it was made. Inside are:

- each page as a text file in Markdown, and every earlier version in `pages/history.json`;
- each spreadsheet as an Excel file;
- each slide set and creative as a PowerPoint file, where pictures with rounded corners have square corners;
- the board in `board.md`, with its cards, sub-cards and comments;
- the whiteboards and the jobs;
- the pictures and attached files as they are, and the people of the workspace in `people.csv`;
- `catervas.json`, a copy Catervas can read back, and `manifest.json`, which lists every file.

Catervas checks that every file arrived before it counts an export as done. A failed export is tried again an hour later. After three failures in a row, the person who set it up gets a card on **Waiting on you**, which goes away by itself once an export works again. An export missed because the computer was off is made at the next start.

**A passphrase** locks the exports, so that nobody can open them without it, Catervas included. Catervas does not keep the passphrase. A lost passphrase therefore means exports nobody can open. To open a locked export, copy its folder from your storage onto your computer and run:

```
CATERVAS_EXPORT_PASSPHRASE="your passphrase" catervas unlock-export <folder>
```

The opened files are written into a folder beside it, whose name ends in `-opened`.

Catervas Cloud does not offer exports yet.

## Uninstalling

Uninstalling Catervas does not delete its folder. Delete `~/.catervas` yourself only when you are sure you no longer need anything in it. Deleting it removes Catervas's agents and their data, and nothing else on your computer.

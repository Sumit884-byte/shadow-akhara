---
name: keep-video-media-out-of-git
description: Never commit anything made for or used to make videos - rendered videos, recordings, frames, thumbnails, voice-overs, trailer music, and the scripts and tools that record or render them. Use before any git add, commit or push, when making a demo, trailer or promo video, and when asked to clean video files out of the repository or its history.
---

# Keep video work out of git

Videos, and everything made to produce them, don't belong in this repository. Its history is permanent, and everyone
who clones it downloads all of it. Never stage, commit or push video work. This applies to every AI agent working here,
whatever the task, even when a user asks to "commit everything".

## What counts as video work

Never track any of these:

- **Rendered or recorded video**, in any folder: `.mp4`, `.mov`, `.webm`, `.mkv`, `.avi` or `.m4v`, and animated `.gif`
  or `.webp` made from gameplay.
- **Frames and stills captured to make a video**: screenshot sequences, contact sheets, montages, preview stills and
  thumbnails (`.png`, `.jpg`, `.jpeg` or `.webp`).
- **Audio made or downloaded for a video**: voice-over clips, narration, trailer music and mixes (`.wav`, `.aiff`,
  `.mp3`, `.m4a`, `.flac` or `.ogg`).
- **Code and tools used to make videos**: storyboards, render scripts (for example a narrated-video engine),
  gameplay recorders, caption or voice-over generators, and YouTube or other upload scripts. Count anything that only
  exists to record, edit, render or publish a video, even if it is code.
- **By-products**: timelines, concat lists, session traces, caches and logs from recording or rendering.

The game's own files are not video work, and they stay tracked. That covers:

- art in `public/assets/`;
- `public/splash-v2.jpg`;
- the app icons (`public/icon.png`, `public/favicon-32.png`, `public/apple-touch-icon.png`) and `tools/make_icon.py`,
  which makes them;
- arena music in `public/assets/music/`;
- the Unity web build in `public/unity-v2/`.

If a file is used by the game, its pages or its build, it may be tracked. If it only exists to make a video, it may not.

## Where video work goes

- Finished videos: `demo/`.
- Video scripts and their inputs, such as trailer music: `video/`.
- Frames, recordings and other working files: the session's scratch or temporary folder, never the repository.

`demo/` and `video/` stay **untracked**. Don't add them, or any other video path, to `.gitignore`, a nested
`.gitignore` or `.git/info/exclude`: the repository shouldn't mention video work at all. They will show up in
`git status` as untracked. That's expected, so leave them alone and never stage them.

If a video's music has a licence that requires credit, put the credit in the video itself and in its description, for
example on YouTube. Don't add it to the repository.

## Before every commit

1. Stage files by name. Never use `git add -A`, `git add .`, `git add <folder>` or `git commit -a`: untracked video
   work sits in the working folder, so those would pick it up.
2. Check what is staged:

   ```bash
   git diff --cached --name-only | grep -iE '\.(mp4|mov|webm|mkv|avi|m4v|gif|wav|aiff|mp3|m4a|flac|ogg)$|(^|/)(demo|video|frames)/|(video|trailer|record|render|youtube|voiceover|storyboard)'
   ```

   Any output that isn't the game's own audio (`public/assets/music/`) must be unstaged with `git restore --staged <path>`.
3. Look at every staged `.png`, `.jpg` or `.webp` outside `public/`, and at every new script. Unstage any made for a video.

## If video work was already committed

- **Not pushed yet:** remove it from the commits with `git rm --cached <path>`, then amend or rebase before pushing.
- **Pushed:** removing it means rewriting history and force-pushing, which changes commit IDs for everyone. Ask the user
  first, and say which branch is affected. On a branch only the user works on, such as an open pull request, rewrite
  only the commits after `main`:

  1. Copy the files somewhere safe outside the repository first. Removing tracked files from history also deletes them
     from the working folder when git checks out the rewritten branch.
  2. Save a backup branch: `git branch backup/before-clean`.
  3. Rewrite, dropping any commits left empty:

     ```bash
     git filter-branch --force --prune-empty --index-filter \
       'git rm -r --cached --ignore-unmatch <path>' main..HEAD
     ```

  4. Put the copied files back, untracked. Don't add ignore rules for them.
  5. Check that no commit still contains the path: `git rev-list main..HEAD -- <path>` prints nothing.
  6. Run `git push --force-with-lease`.

  Never rewrite `main`, or any other shared branch, without the user's explicit agreement. Afterwards, tell the user that
  the old commits stay visible on GitHub until GitHub removes unreferenced data, for example in a pull request's history.
  If the files must disappear at once, they need to contact GitHub Support.
- Keep the user's local copies of the files. Only stop tracking them.

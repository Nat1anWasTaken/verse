# Lyricify Lyrics Helper (TypeScript port)

The code in this directory is a TypeScript port of
[Lyricify Lyrics Helper](https://github.com/WXRIW/Lyricify-Lyrics-Helper)
by WXRIW and contributors, licensed under the
[Apache License 2.0](https://github.com/WXRIW/Lyricify-Lyrics-Helper/blob/master/LICENSE).
Lyricify Lyrics Helper itself credits [LyricParser](https://github.com/HyPlayer/LyricParser) (MIT)
and [163MusicLyrics](https://github.com/jitwxs/163MusicLyrics) (Apache-2.0).

Each file names the C# file it was ported from and lists what changed.
Changes common to all files:

- C# classes, enums and extension methods became TypeScript objects,
  string unions and plain functions (`str.RemoveDuoSpaces()` → `removeDuoSpaces(str)`).
- Network calls go through `../http.ts`, so in the browser they pass through
  the app's proxy (`server/proxy.js`).
- Pronunciation data, the lyric generators and the TTML parser are not ported:
  `<am-lyrics>` from `synced-lyrics` reads Apple's TTML itself.
- The Traditional → Simplified Chinese table is generated from
  [OpenCC](https://github.com/BYVoid/OpenCC)'s `TSCharacters.txt` (Apache-2.0)
  instead of Microsoft's .NET `ChineseConverter`.

Where a live service no longer behaves as the C# code expects, the port
changes the request and says so in a comment.

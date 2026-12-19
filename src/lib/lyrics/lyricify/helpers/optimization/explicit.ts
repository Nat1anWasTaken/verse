// TypeScript port of Lyricify Lyrics Helper Helpers/Optimization/Explicit.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: the replacement chains are tables (same order). The FixExplicit
// patterns are the same regexes, compiled as JS RegExps (IgnoreCase → `i`).

const STRONG: [string, string][] = [
  ["bitches", "*****"],
  ["Bitches", "*****"],
  ["bitch", "*****"],
  ["Bitch", "*****"],
  ["damn", "****"],
  ["Damn", "****"],
  ["dammit", "******"],
  ["Dammit", "******"],
  ["dick", "****"],
  ["Dick", "****"],
  ["dope", "****"],
  ["Dope", "****"],
  ["fuck", "****"],
  ["Fuck", "****"],
  ["nigga", "*****"],
  ["Nigga", "*****"],
  ["nigras", "******"],
  ["Nigras", "******"],
  ["pussy", "*****"],
  ["Pussy", "*****"],
  ["sex", "***"],
  ["Sex", "***"],
  ["shit", "****"],
  ["Shit", "****"],
  ["weed", "****"],
  ["Weed", "****"],
  ["whore", "*****"],
  ["Whore", "*****"],
  ["cocaine", "*******"],
  ["Cocaine", "*******"],
  ["drug", "****"],
  ["Drug", "****"],
];

const WEAK: [string, string][] = [
  ["bitch", "b***h"],
  ["Bitch", "B***h"],
  ["damn", "d**n"],
  ["Damn", "D**n"],
  ["dammit", "D**mit"],
  ["Dammit", "D**mit"],
  ["dick", "d**k"],
  ["Dick", "D**k"],
  ["dope", "d**e"],
  ["Dope", "D**e"],
  ["fuck", "f**k"],
  ["Fuck", "F**k"],
  ["nigga", "n***a"],
  ["Nigga", "N***a"],
  ["nigras", "n***as"],
  ["Nigras", "N***as"],
  ["pussy", "p***y"],
  ["Pussy", "P***y"],
  ["sex", "s*x"],
  ["Sex", "S*x"],
  ["shit", "s**t"],
  ["Shit", "S**t"],
  ["weed", "w**d"],
  ["Weed", "W**d"],
  ["whore", "w***e"],
  ["Whore", "W***e"],
];

// Pattern (a .NET regex source) and its replacement.
const REPLACEMENTS: [string, string][] = [
  ["a\\*s", "ass"],
  ["a\\*\\*", "ass"],
  ["b\\*{3}h", "bitch"],
  ["b\\*{2}ch", "bitch"],
  ["b\\*{5}s", "bitches"],
  ["d\\*{2}n", "damn"],
  ["d\\*{2}mit", "dammit"],
  ["d\\*{2}k", "dick"],
  ["d\\*{2}e", "dope"],
  ["f\\*{2}k", "fuck"],
  ["f\\*ck", "fuck"],
  ["fu\\*k", "fuck"],
  ["h\\*e", "hoe"],
  ["h\\*{2}s", "hoes"],
  ["mother\\*{4}", "motherfuck"],
  ["n\\*{3}a", "nigga"],
  ["n\\*{2}ga", "nigga"],
  ["ni\\*{2}a", "nigga"],
  ["n\\*{3}as", "nigras"],
  ["p\\*{3}y", "pussy"],
  ["p\\*{2}sy", "pussy"],
  ["sh\\*t", "shit"],
  ["s\\*x", "sex"],
  ["s\\*{2}t", "shit"],
  ["w\\*{2}d", "weed"],
  ["w\\*{3}e", "whore"],
  ["c\\*{4}e", "cocaine"],
  ["d\\*{2}g", "drug"],
];

/** Masks a three-letter word that stands alone (bounded by start/end, space or '-'), like the C# "Fix ass" loops. */
function fixWord(str: string, word: string, mask: string): string {
  for (let i = 0; i < str.length - 2; i++) {
    if (str.slice(i, i + 3) === word) {
      if (i > 0 && str[i - 1] !== ' ' && str[i - 1] !== '-') {
        i += 2;
        continue;
      } else if (i + 3 < str.length && str[i + 3] !== ' ' && str[i + 3] !== '-') {
        i += 2;
        continue;
      }
      str = str.slice(0, i) + mask + str.slice(i + 3);
      i += 2;
    }
  }
  return str;
}

export function clean(str: string, strong = false): string {
  if (strong) {
    str = fixExplicit(str);
    for (const [a, b] of STRONG) str = str.replaceAll(a, b);
    str = fixWord(str, 'ass', '***');
    str = fixWord(str, 'Ass', '***');
    str = fixWord(str, 'hoe', '***');
  } else {
    for (const [a, b] of WEAK) str = str.replaceAll(a, b);
    str = fixWord(str, 'ass', 'a*s');
    str = fixWord(str, 'Ass', 'A*s');
    str = fixWord(str, 'hoe', 'h*e');
  }
  return str;
}

const isUpper = (c: string) => c !== c.toLowerCase() && c === c.toUpperCase();

export function fixExplicit(str: string): string {
  for (const [pattern, replacement] of REPLACEMENTS) {
    str = str.replace(new RegExp(pattern, 'gi'), (original) =>
      isUpper(original[0]) ? replacement[0].toUpperCase() + replacement.slice(1) : replacement,
    );
  }
  return str;
}

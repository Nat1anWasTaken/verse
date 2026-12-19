// opencc-js types its `core` entry but not the dictionary groups loaded with it (see lib/lyrics/chinese.ts).
declare module 'opencc-js/from/cn' {
  const groups: import('opencc-js/core').DictGroup[];
  export default groups;
}
declare module 'opencc-js/from/twp' {
  const groups: import('opencc-js/core').DictGroup[];
  export default groups;
}
declare module 'opencc-js/to/cn' {
  const groups: import('opencc-js/core').DictGroup[];
  export default groups;
}
declare module 'opencc-js/to/twp' {
  const groups: import('opencc-js/core').DictGroup[];
  export default groups;
}

const serial = String.raw`(?:PPSA|CUSA|(?:B[LC][EUJAK]S|BLJM|NP[EUJAHK][A-Z]))\d{5}`;
const title = serial + "(?:_\\d{2})?";
const content = "[A-Z]{2}\\d{4}-" + serial + "_\\d{2}-[A-Z0-9]{16}";
module.exports = {
  productId: new RegExp('^(?:' + title + '|' + content + ')$', 'i'),
  titleId: new RegExp('^' + title + '$', 'i'),
  contentId: new RegExp('^' + content + '$', 'i'),
  titleInText: new RegExp('\\b' + title + '\\b', 'i'),
  contentInFilename: new RegExp('^(' + content + ')(?:[._-]|$)', 'i'),
};
